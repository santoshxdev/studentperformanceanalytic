import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { useTheme } from '../context/ThemeContext';
import { getAdminSubjects, updateAdminStudent } from '../services/api';
import { User, Mail, GraduationCap, Calendar, Save, ArrowLeft, Camera, LogOut, Sun, Moon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function Profile() {
  const { user, logout, refreshUser } = useAuth();
  const { showToast } = useToast();
  const { dark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [className, setClassName] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [enrolledSubjects, setEnrolledSubjects] = useState([]);
  
  const [allSubjects, setAllSubjects] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setEmail(user.email || '');
      
      if (user.role === 'student' && user.studentProfile) {
        setClassName(user.studentProfile.class_name || '');
        setAcademicYear(user.studentProfile.academic_year || '');
        setPhotoUrl(user.studentProfile.photo_url || '');
        setEnrolledSubjects(user.studentProfile.enrolled_subjects || []);
      }
    }
  }, [user]);

  useEffect(() => {
    // If student, we want to fetch the subject names that they are enrolled in
    getAdminSubjects()
      .then(({ data }) => setAllSubjects(data))
      .catch(() => {});
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();

    // Basic Validation
    if (!name.trim()) {
      showToast('Name cannot be empty.', 'error');
      return;
    }
    if (!email.trim()) {
      showToast('Email cannot be empty.', 'error');
      return;
    }

    setSaving(true);

    try {
      if (user.role === 'student' && user.studentProfile) {
        // Students can update their profile details (Teacher can also do this in Admin)
        await updateAdminStudent(user.studentProfile.id, {
          name,
          email,
          class_name: className,
          attendance_pct: user.studentProfile.attendance_pct,
          enrolled_subjects: enrolledSubjects,
          academic_year: academicYear,
          photo_url: photoUrl
        });
        await refreshUser();
        showToast('Profile updated successfully!', 'success');
      } else {
        // Teacher profile (simple placeholder - we could add teacher-specific fields if needed)
        // Teachers usually manage themselves or students
        showToast('Profile save simulated. Profile is managed by admin.', 'success');
      }
    } catch (error) {
      const msg = error.response?.data?.message || 'Error updating profile.';
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const getSubjectNames = () => {
    return enrolledSubjects
      .map(id => {
        const sub = allSubjects.find(s => s.id === id);
        return sub ? sub.name : null;
      })
      .filter(Boolean)
      .join(', ') || 'None';
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors duration-300">
      {/* Top Navigation */}
      <nav className="glass border-b border-slate-200/50 dark:border-slate-800/50 px-6 py-4 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <button
            onClick={() => navigate('/dashboard')}
            className="flex items-center gap-2 text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 font-medium transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </button>
          
          <div className="flex items-center gap-3">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 transition"
              aria-label="Toggle Theme"
            >
              {dark ? <Sun className="h-5 w-5 text-amber-400" /> : <Moon className="h-5 w-5 text-slate-700" />}
            </button>
            <button
              onClick={logout}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border border-rose-150 dark:border-rose-900/30 hover:bg-rose-100/70 transition"
            >
              <LogOut className="h-4 w-4" />
              Log Out
            </button>
          </div>
        </div>
      </nav>

      {/* Main Container */}
      <main className="max-w-3xl mx-auto py-12 px-4 sm:px-6">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white">Profile Settings</h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            View and manage your academic profile information
          </p>
        </div>

        <div className="glass rounded-3xl p-8 shadow-xl">
          <form onSubmit={handleSave} className="space-y-6">
            
            {/* Avatar Section */}
            <div className="flex flex-col items-center gap-3 mb-8">
              <div className="relative group">
                <div className="h-28 w-28 rounded-full overflow-hidden border-4 border-white dark:border-slate-800 shadow-xl bg-slate-100 dark:bg-slate-900 flex items-center justify-center">
                  {photoUrl ? (
                    <img src={photoUrl} alt="Avatar" className="h-full w-full object-cover" />
                  ) : (
                    <User className="h-14 w-14 text-slate-400" />
                  )}
                </div>
                {user?.role === 'student' && (
                  <label className="absolute bottom-0 right-0 h-9 w-9 bg-indigo-600 hover:bg-indigo-500 text-white rounded-full flex items-center justify-center cursor-pointer shadow-md transition hover:scale-105 active:scale-95">
                    <Camera className="h-4 w-4" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (file) {
                          // Simple reader to load as Base64 for local viewing
                          const reader = new FileReader();
                          reader.onloadend = () => {
                            setPhotoUrl(reader.result);
                            showToast('Selected profile image!', 'info');
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                  </label>
                )}
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-brand-50 dark:bg-brand-950/30 text-indigo-600 dark:text-indigo-400 border border-brand-100 dark:border-brand-900/30">
                {user?.role} Role
              </span>
            </div>

            {/* Inputs Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
                  />
                </div>
              </div>

              {user?.role === 'student' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                      Class / Grade
                    </label>
                    <div className="relative">
                      <GraduationCap className="absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={className}
                        onChange={(e) => setClassName(e.target.value)}
                        className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                      Academic Year
                    </label>
                    <div className="relative">
                      <Calendar className="absolute left-3.5 top-3.5 h-5 w-5 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={academicYear}
                        onChange={(e) => setAcademicYear(e.target.value)}
                        className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            {user?.role === 'student' && (
              <div className="border-t border-slate-200/50 dark:border-slate-800/50 pt-6">
                <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Enrolled Subjects
                </span>
                <div className="bg-slate-100/50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3.5">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    {getSubjectNames()}
                  </p>
                </div>
              </div>
            )}

            {user?.role === 'teacher' && (
              <div className="border-t border-slate-200/50 dark:border-slate-800/50 pt-6">
                <span className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Assigned Classes
                </span>
                <div className="bg-slate-100/50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3.5">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                    Grade 10-A, Grade 10-B
                  </p>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full btn-primary flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl text-sm font-semibold mt-8"
            >
              {saving ? (
                <div className="spinner h-5 w-5 !border-t-white"></div>
              ) : (
                <>
                  <Save className="h-5 w-5" />
                  <span>Save Profile Changes</span>
                </>
              )}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
