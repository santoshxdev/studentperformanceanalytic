import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../hooks/useToast';
import { useTheme } from '../context/ThemeContext';
import { useNavigate } from 'react-router-dom';
import {
  getStudentPerformance,
  getFlags,
  updateFlag,
  getReport,
  getAdminStudents,
  createAdminStudent,
  updateAdminStudent,
  deleteAdminStudent,
  getAdminTeachers,
  getAdminSubjects,
  createAdminSubject,
  updateAdminSubject,
  deleteAdminSubject,
  createScore
} from '../services/api';
import SubjectPerformanceModal from '../components/SubjectPerformanceModal';
import {
  User, Search, Plus, Edit2, Trash2, Download, AlertTriangle, CheckCircle,
  BookOpen, TrendingUp, Clock, Settings, Sun, Moon, LogOut, FileText,
  ChevronLeft, ChevronRight, X, UserPlus, BookOpen as BookIcon, GraduationCap, BarChart2
} from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis,
  CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';

export default function Dashboard() {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const { dark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  // Common UI State
  const [loading, setLoading] = useState(true);

  // Student specific data
  const [studentPerf, setStudentPerf] = useState(null);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Teacher specific data (Admin Panel)
  const [teacherStudents, setTeacherStudents] = useState([]);
  const [teacherSubjects, setTeacherSubjects] = useState([]);
  const [teacherTeachers, setTeacherTeachers] = useState([]);
  const [flags, setFlags] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  // Modals & Forms state
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [scoreModalOpen, setScoreModalOpen] = useState(false);
  const [selectedStudentForScore, setSelectedStudentForScore] = useState(null);

  // Form Fields - Student
  const [editingStudentId, setEditingStudentId] = useState(null);
  const [studName, setStudName] = useState('');
  const [studEmail, setStudEmail] = useState('');
  const [studPass, setStudPass] = useState('');
  const [studClass, setStudClass] = useState('Grade 10-A');
  const [studYear, setStudYear] = useState('2025-2026');
  const [studAttendance, setStudAttendance] = useState('90.0');
  const [studEnrolled, setStudEnrolled] = useState([]);
  const [studPhoto, setStudPhoto] = useState('');

  // Form Fields - Subject
  const [editingSubjectId, setEditingSubjectId] = useState(null);
  const [subName, setSubName] = useState('');
  const [subTeacherId, setSubTeacherId] = useState('');

  // Form Fields - Score
  const [scoreVal, setScoreVal] = useState('');
  const [scoreSubId, setScoreSubId] = useState('');
  const [scoreDate, setScoreDate] = useState(new Date().toISOString().split('T')[0]);

  // Load dashboard data based on role
  useEffect(() => {
    fetchData();
  }, [user]);

  const fetchData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      if (user.role === 'student') {
        const studentId = user.studentProfile?.id;
        if (studentId) {
          const { data } = await getStudentPerformance(studentId);
          setStudentPerf(data);
        } else {
          showToast('Student profile not found. Please contact admin.', 'error');
        }
      } else {
        // Teacher view
        const [studRes, subRes, teachRes, flagRes] = await Promise.all([
          getAdminStudents(),
          getAdminSubjects(),
          getAdminTeachers(),
          getFlags()
        ]);
        setTeacherStudents(studRes.data);
        setTeacherSubjects(subRes.data);
        setTeacherTeachers(teachRes.data);
        setFlags(flagRes.data);
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      showToast('Error loading dashboard data. Please try again.', 'error');
    } finally {
      setLoading(false);
    }
  };

  // ─── STUDENT DASHBOARD FUNCTIONS ───────────────────────────

  const handleBarClick = (data) => {
    if (data && data.subject_id) {
      setSelectedSubject({ id: data.subject_id, name: data.subject });
      setModalOpen(true);
    }
  };

  // Date Filtering Helper
  const getFilteredScores = (rawScores) => {
    return rawScores.filter(s => {
      const sDate = new Date(s.exam_date);
      if (startDate && sDate < new Date(startDate)) return false;
      if (endDate && sDate > new Date(endDate)) return false;
      return true;
    });
  };

  // CSV Export
  const downloadCSV = async () => {
    const studentId = user.studentProfile?.id;
    if (!studentId) return;

    try {
      const { data } = await getReport(studentId);
      const filteredScores = getFilteredScores(data.scores);
      
      if (filteredScores.length === 0) {
        showToast('No scores found in the selected date range to export.', 'error');
        return;
      }

      let csvContent = 'data:text/csv;charset=utf-8,';
      csvContent += 'Student Name,Subject,Score (%),Exam Date\n';
      
      filteredScores.forEach(s => {
        csvContent += `"${data.student.name}","${s.subject}",${s.score},${s.exam_date}\n`;
      });

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `${data.student.name.replace(/\s+/g, '_')}_grades.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('CSV downloaded successfully!', 'success');
    } catch (e) {
      showToast('Error downloading CSV.', 'error');
    }
  };

  // PDF Export using jsPDF + AutoTable
  const downloadPDF = async () => {
    const studentId = user.studentProfile?.id;
    if (!studentId) return;

    try {
      const { data } = await getReport(studentId);
      const filteredScores = getFilteredScores(data.scores);
      
      if (filteredScores.length === 0) {
        showToast('No scores found in the selected date range to export.', 'error');
        return;
      }

      const doc = new jsPDF();
      
      // Premium Design Styling
      doc.setFillColor(79, 70, 229); // Primary Indigo
      doc.rect(0, 0, 210, 40, 'F');
      
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(22);
      doc.setFont('helvetica', 'bold');
      doc.text('ACADEMIC REPORT CARD', 14, 26);
      
      doc.setTextColor(100, 116, 139); // Slate 500
      doc.setFontSize(10);
      doc.setFont('helvetica', 'normal');
      
      doc.setFillColor(248, 250, 252); // Background panel
      doc.roundedRect(14, 48, 182, 38, 3, 3, 'F');
      
      doc.setTextColor(15, 23, 42); // Dark slate
      doc.setFont('helvetica', 'bold');
      doc.text('STUDENT PROFILE', 18, 56);
      doc.setFont('helvetica', 'normal');
      doc.text(`Name: ${data.student.name}`, 18, 64);
      doc.text(`Class: ${data.student.class_name}`, 18, 70);
      doc.text(`Academic Year: ${data.student.academic_year}`, 18, 76);
      doc.text(`Attendance: ${data.student.attendance_pct}%`, 110, 64);
      doc.text(`Email: ${data.student.email}`, 110, 70);
      doc.text(`Report Date: ${new Date().toLocaleDateString()}`, 110, 76);

      // Add scores table
      doc.autoTable({
        startY: 94,
        head: [['Subject', 'Score (%)', 'Exam Date', 'Status']],
        body: filteredScores.map((s, index) => [
          s.subject,
          `${s.score}%`,
          s.exam_date,
          s.score >= 60 ? 'Pass' : 'Fail'
        ]),
        headStyles: {
          fillColor: [79, 70, 229],
          textColor: [255, 255, 255],
          fontSize: 10,
          fontStyle: 'bold'
        },
        bodyStyles: {
          fontSize: 9
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252]
        },
        margin: { left: 14, right: 14 }
      });
      
      // Save PDF
      doc.save(`${data.student.name.replace(/\s+/g, '_')}_academic_report.pdf`);
      showToast('PDF Report exported successfully!', 'success');
    } catch (e) {
      console.error(e);
      showToast('Error exporting PDF report.', 'error');
    }
  };

  // ─── TEACHER ADMIN FUNCTIONS ───────────────────────────────

  // Student CRUD Submit
  const handleStudentSubmit = async (e) => {
    e.preventDefault();

    if (!studName || !studEmail || (!editingStudentId && !studPass)) {
      showToast('Please fill in all required user fields.', 'error');
      return;
    }

    const attendanceNum = parseFloat(studAttendance);
    if (isNaN(attendanceNum) || attendanceNum < 0 || attendanceNum > 100) {
      showToast('Attendance must be a number between 0 and 100.', 'error');
      return;
    }

    const payload = {
      name: studName,
      email: studEmail,
      class_name: studClass,
      attendance_pct: attendanceNum,
      enrolled_subjects: studEnrolled,
      academic_year: studYear,
      photo_url: studPhoto
    };

    if (!editingStudentId) {
      payload.password = studPass;
    }

    try {
      if (editingStudentId) {
        await updateAdminStudent(editingStudentId, payload);
        showToast('Student updated successfully!', 'success');
      } else {
        await createAdminStudent(payload);
        showToast('Student registered successfully!', 'success');
      }
      setStudentModalOpen(false);
      clearStudentForm();
      fetchData();
    } catch (error) {
      showToast(error.response?.data?.message || 'Error saving student.', 'error');
    }
  };

  const handleEditStudentClick = (student) => {
    setEditingStudentId(student.id);
    setStudName(student.name);
    setStudEmail(student.email);
    setStudPass('');
    setStudClass(student.class_name);
    setStudYear(student.academic_year);
    setStudAttendance(String(student.attendance_pct));
    setStudEnrolled(student.enrolled_subjects || []);
    setStudPhoto(student.photo_url || '');
    setStudentModalOpen(true);
  };

  const handleDeleteStudent = async (id) => {
    if (window.confirm('Are you sure you want to delete this student? All grades and flags will be deleted.')) {
      try {
        await deleteAdminStudent(id);
        showToast('Student deleted successfully!', 'success');
        fetchData();
      } catch (e) {
        showToast('Error deleting student.', 'error');
      }
    }
  };

  const clearStudentForm = () => {
    setEditingStudentId(null);
    setStudName('');
    setStudEmail('');
    setStudPass('');
    setStudClass('Grade 10-A');
    setStudYear('2025-2026');
    setStudAttendance('90.0');
    setStudEnrolled([]);
    setStudPhoto('');
  };

  // Subject CRUD Submit
  const handleSubjectSubmit = async (e) => {
    e.preventDefault();

    if (!subName || !subTeacherId) {
      showToast('Please enter subject name and choose a teacher.', 'error');
      return;
    }

    const payload = { name: subName, teacher_id: parseInt(subTeacherId) };

    try {
      if (editingSubjectId) {
        await updateAdminSubject(editingSubjectId, payload);
        showToast('Subject updated successfully!', 'success');
      } else {
        await createAdminSubject(payload);
        showToast('Subject created successfully!', 'success');
      }
      setSubjectModalOpen(false);
      clearSubjectForm();
      fetchData();
    } catch (e) {
      showToast('Error saving subject.', 'error');
    }
  };

  const handleEditSubjectClick = (sub) => {
    setEditingSubjectId(sub.id);
    setSubName(sub.name);
    setSubTeacherId(String(sub.teacher_id));
    setSubjectModalOpen(true);
  };

  const handleDeleteSubject = async (id) => {
    if (window.confirm('Are you sure you want to delete this subject?')) {
      try {
        await deleteAdminSubject(id);
        showToast('Subject deleted successfully!', 'success');
        fetchData();
      } catch (e) {
        showToast('Error deleting subject.', 'error');
      }
    }
  };

  const clearSubjectForm = () => {
    setEditingSubjectId(null);
    setSubName('');
    setSubTeacherId('');
  };

  // Score posting
  const handleScoreSubmit = async (e) => {
    e.preventDefault();

    if (!scoreSubId || !scoreVal || !scoreDate) {
      showToast('Please enter subject, score, and exam date.', 'error');
      return;
    }

    const scoreNum = parseFloat(scoreVal);
    if (isNaN(scoreNum) || scoreNum < 0 || scoreNum > 100) {
      showToast('Score must be a number between 0 and 100.', 'error');
      return;
    }

    try {
      const { data } = await createScore({
        student_id: selectedStudentForScore.id,
        subject_id: parseInt(scoreSubId),
        score: scoreNum,
        exam_date: scoreDate
      });

      if (data.flagsCreated && data.flagsCreated.length > 0) {
        showToast(`Score recorded! Auto-flagged: ${data.flagsCreated.map(f => f.type).join(', ')}`, 'warning');
      } else {
        showToast('Score recorded successfully!', 'success');
      }
      
      setScoreModalOpen(false);
      setScoreVal('');
      setScoreSubId('');
      fetchData();
    } catch (error) {
      showToast(error.response?.data?.message || 'Error recording score.', 'error');
    }
  };

  // Resolve Intervention Flag
  const handleResolveFlag = async (id, currentNote) => {
    const note = window.prompt('Add a resolution note:', currentNote);
    if (note === null) return; // cancelled

    try {
      await updateFlag(id, { note, status: 'resolved' });
      showToast('Flag marked as resolved!', 'success');
      fetchData();
    } catch (e) {
      showToast('Error resolving flag.', 'error');
    }
  };

  // Search and Pagination logic
  const filteredStudents = teacherStudents.filter(s =>
    s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.class_name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPages = Math.ceil(filteredStudents.length / itemsPerPage);
  const paginatedStudents = filteredStudents.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors duration-300">
      
      {/* Navbar */}
      <nav className="glass border-b border-slate-200/50 dark:border-slate-800/50 px-6 py-4 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 bg-indigo-600 text-white rounded-xl flex items-center justify-center font-bold shadow-md shadow-indigo-600/10">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <span className="font-bold text-lg text-slate-900 dark:text-white">Academia Tracker</span>
              <span className="hidden sm:inline-block ml-2 text-xs bg-slate-100 dark:bg-slate-900 px-2 py-0.5 rounded-full text-slate-500 font-semibold border dark:border-slate-800">
                v1.0
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/profile')}
              className="flex items-center gap-2 hover:text-indigo-600 dark:hover:text-indigo-400 font-semibold text-sm transition"
            >
              <User className="h-4 w-4" />
              <span className="hidden sm:inline">{user?.name}</span>
            </button>
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 transition"
              aria-label="Toggle Theme"
            >
              {dark ? <Sun className="h-5 w-5 text-amber-400" /> : <Moon className="h-5 w-5 text-slate-700" />}
            </button>
            <button
              onClick={logout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-450 border border-rose-100 dark:border-rose-900/30 hover:bg-rose-100/70 transition"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-6 py-8">
        
        {loading ? (
          // Skeletons
          <div className="space-y-6 animate-pulse">
            <div className="h-10 bg-slate-200 dark:bg-slate-850 rounded-xl w-1/4"></div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="h-32 bg-slate-200 dark:bg-slate-850 rounded-2xl"></div>
              <div className="h-32 bg-slate-200 dark:bg-slate-850 rounded-2xl"></div>
              <div className="h-32 bg-slate-200 dark:bg-slate-850 rounded-2xl"></div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 h-[350px] bg-slate-200 dark:bg-slate-850 rounded-3xl"></div>
              <div className="h-[350px] bg-slate-200 dark:bg-slate-850 rounded-3xl"></div>
            </div>
          </div>
        ) : user.role === 'student' ? (
          
          // ─── STUDENT DASHBOARD VIEW ──────────────────────────
          
          <div className="space-y-8">
            {/* Student Profile Card Header */}
            <div className="glass rounded-3xl p-6 shadow-lg flex flex-col sm:flex-row items-center gap-6">
              <div className="h-20 w-20 rounded-2xl bg-indigo-50 dark:bg-indigo-950 flex items-center justify-center overflow-hidden border-2 border-indigo-200 dark:border-indigo-800">
                {studentPerf?.student.photo_url ? (
                  <img src={studentPerf.student.photo_url} alt="Profile" className="h-full w-full object-cover" />
                ) : (
                  <User className="h-10 w-10 text-indigo-500" />
                )}
              </div>
              <div className="text-center sm:text-left flex-1">
                <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Hello, {studentPerf?.student.name}!</h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {studentPerf?.student.class_name} | Academic Year: {studentPerf?.student.academic_year}
                </p>
              </div>
              
              {/* Date Filters & Download Reports */}
              <div className="flex flex-wrap items-center gap-3 bg-slate-100/50 dark:bg-slate-900/40 p-3 rounded-2xl border dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <span>From:</span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded px-2 py-1 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <span>To:</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded px-2 py-1 focus:ring-1 focus:ring-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={downloadPDF}
                    className="p-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl shadow-md transition"
                    title="Export Report PDF"
                  >
                    <FileText className="h-4 w-4" />
                  </button>
                  <button
                    onClick={downloadCSV}
                    className="p-2 bg-slate-100 dark:bg-slate-800 border dark:border-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl transition"
                    title="Export CSV Data"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Attendance & Prediction Panel */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              
              {/* Attendance Donut Chart */}
              <div className="glass rounded-3xl p-6 shadow-lg flex flex-col items-center justify-center min-h-[160px]">
                <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2 self-start">
                  Attendance Percentage
                </h4>
                <div className="relative h-28 w-28">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={[
                          { name: 'Attended', value: studentPerf?.student.attendance_pct || 100 },
                          { name: 'Absent', value: 100 - (studentPerf?.student.attendance_pct || 100) }
                        ]}
                        cx="50%"
                        cy="50%"
                        innerRadius={36}
                        outerRadius={46}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        <Cell fill="#6366f1" />
                        <Cell fill={dark ? '#334155' : '#e2e8f0'} />
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-lg font-extrabold text-slate-900 dark:text-white">
                      {studentPerf?.student.attendance_pct}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Grade Prediction (Next Exam) */}
              {studentPerf?.predictions.map((p) => (
                <div key={p.subject_id} className="glass rounded-3xl p-6 shadow-lg flex flex-col justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                      Predicted {p.subject} Score
                    </span>
                    <div className="mt-3 flex items-baseline gap-1.5">
                      <span className={`text-4xl font-black ${p.isBelowPassing ? 'text-rose-600 dark:text-rose-500' : 'text-indigo-600 dark:text-indigo-400'}`}>
                        {p.predicted !== null ? `${p.predicted}%` : 'N/A'}
                      </span>
                      <span className="text-xs text-slate-400">weighted avg</span>
                    </div>
                  </div>

                  {/* Progress/Gauge indicator */}
                  <div className="mt-4">
                    <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full transition-all duration-300 ${p.isBelowPassing ? 'bg-rose-500' : 'bg-indigo-600'}`}
                        style={{ width: `${p.predicted || 0}%` }}
                      ></div>
                    </div>
                    
                    {/* Warn message */}
                    {p.isBelowPassing && (
                      <div className="mt-2 flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-450 font-bold bg-rose-50 dark:bg-rose-950/20 px-2 py-1 rounded-lg">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>Warning: Below passing mark (60%)</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* GPA trend & Subject score list */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Recharts GPA Line Chart */}
              <div className="lg:col-span-2 glass rounded-3xl p-6 shadow-lg">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4">GPA Trend Over Last 5 Exams</h3>
                {studentPerf?.gpaTrend.length === 0 ? (
                  <div className="h-64 flex items-center justify-center">
                    <span className="text-slate-400">No score history.</span>
                  </div>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={studentPerf?.gpaTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis dataKey="date" stroke="#94a3b8" tick={{ fontSize: 10 }} />
                        <YAxis domain={[0, 100]} stroke="#94a3b8" tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Line
                          type="monotone"
                          dataKey="gpa"
                          stroke="#6366f1"
                          strokeWidth={4}
                          activeDot={{ r: 8 }}
                          dot={{ r: 5, strokeWidth: 2 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Focus Areas panel (Module 6) */}
              <div className="glass rounded-3xl p-6 shadow-lg">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Focus Areas</h3>
                {studentPerf?.flags.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-slate-400 text-center gap-2">
                    <CheckCircle className="h-10 w-10 text-emerald-500" />
                    <p className="text-sm font-semibold">You're doing great!</p>
                    <p className="text-xs">No active performance flags at the moment.</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {studentPerf?.flags.map(f => (
                      <div
                        key={f.id}
                        className={`p-4 rounded-2xl border flex gap-3 ${
                          f.severity === 'Critical'
                            ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-100 dark:border-rose-900/30 text-rose-800 dark:text-rose-200'
                            : f.severity === 'At Risk'
                            ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-100 dark:border-amber-900/30 text-amber-800 dark:text-amber-200'
                            : 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-100 dark:border-indigo-900/30 text-indigo-800 dark:text-indigo-200'
                        }`}
                      >
                        <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold text-xs uppercase tracking-wider block mb-1">
                            {f.severity} • {f.type} flag
                          </span>
                          <p className="text-xs leading-relaxed">{f.note}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>

            {/* Subject scores bar chart and peer comparisons */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* Recharts Subject Scores Bar Chart (Clickable) */}
              <div className="lg:col-span-2 glass rounded-3xl p-6 shadow-lg">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Subject-wise Scores</h3>
                  <span className="text-xs text-slate-500">Click a bar to see exam details</span>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={studentPerf?.subjectScores} onClick={(e) => {
                      if (e.activePayload && e.activePayload[0]) {
                        handleBarClick(e.activePayload[0].payload);
                      }
                    }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="subject" stroke="#94a3b8" tick={{ fontSize: 10 }} />
                      <YAxis domain={[0, 100]} stroke="#94a3b8" tick={{ fontSize: 10 }} />
                      <Tooltip cursor={{ fill: 'transparent' }} />
                      <Bar dataKey="score" radius={[8, 8, 0, 0]} cursor="pointer">
                        {studentPerf?.subjectScores.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={entry.score >= 85 ? '#10b981' : entry.score >= 60 ? '#6366f1' : '#f43f5e'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Peer Comparison (Module 4) */}
              <div className="glass rounded-3xl p-6 shadow-lg">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Peer Comparison</h3>
                <div className="space-y-4">
                  {studentPerf?.peerComparison.map(pc => (
                    <div key={pc.subject_id} className="p-3 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border dark:border-slate-800">
                      <div className="flex justify-between items-center mb-1">
                        <span className="text-sm font-bold text-slate-800 dark:text-slate-200">{pc.subject}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600">
                          {pc.percentileRankText}
                        </span>
                      </div>
                      
                      {/* Bar side-by-side indicator */}
                      <div className="mt-2.5 space-y-1">
                        <div className="flex items-center text-xs gap-3">
                          <span className="w-16 text-slate-400">My Score:</span>
                          <div className="flex-1 bg-slate-200 dark:bg-slate-800 rounded-full h-2">
                            <div className="bg-indigo-600 h-2 rounded-full" style={{ width: `${pc.studentScore}%` }}></div>
                          </div>
                          <span className="font-bold text-slate-700 dark:text-slate-200 w-8 text-right">{pc.studentScore}%</span>
                        </div>
                        <div className="flex items-center text-xs gap-3">
                          <span className="w-16 text-slate-400">Class Avg:</span>
                          <div className="flex-1 bg-slate-200 dark:bg-slate-800 rounded-full h-2">
                            <div className="bg-slate-400 dark:bg-slate-600 h-2 rounded-full" style={{ width: `${pc.classAverage}%` }}></div>
                          </div>
                          <span className="font-bold text-slate-500 w-8 text-right">{pc.classAverage}%</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            </div>

            {/* Subject Performance detail Modal popup */}
            {selectedSubject && (
              <SubjectPerformanceModal
                open={modalOpen}
                onClose={() => {
                  setModalOpen(false);
                  setSelectedSubject(null);
                }}
                studentId={user.studentProfile?.id}
                subjectId={selectedSubject.id}
                subjectName={selectedSubject.name}
              />
            )}

          </div>

        ) : (
          
          // ─── TEACHER ADMIN PANEL VIEW ──────────────────────────
          
          <div className="space-y-8">
            
            {/* Quick stats grid */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className="glass rounded-3xl p-6 shadow-lg flex items-center gap-4">
                <div className="p-3 bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 rounded-2xl shadow-sm">
                  <User className="h-6 w-6" />
                </div>
                <div>
                  <span className="block text-2xl font-black text-slate-900 dark:text-white">{teacherStudents.length}</span>
                  <span className="text-xs text-slate-500">Students Enrolled</span>
                </div>
              </div>

              <div className="glass rounded-3xl p-6 shadow-lg flex items-center gap-4">
                <div className="p-3 bg-brand-50 dark:bg-brand-950 text-indigo-600 dark:text-indigo-400 rounded-2xl shadow-sm">
                  <BookOpen className="h-6 w-6" />
                </div>
                <div>
                  <span className="block text-2xl font-black text-slate-900 dark:text-white">{teacherSubjects.length}</span>
                  <span className="text-xs text-slate-500">Subjects Created</span>
                </div>
              </div>

              <div className="glass rounded-3xl p-6 shadow-lg flex items-center gap-4">
                <div className="p-3 bg-rose-50 dark:bg-rose-950 text-rose-600 dark:text-rose-450 rounded-2xl shadow-sm">
                  <AlertTriangle className="h-6 w-6 animate-pulse" />
                </div>
                <div>
                  <span className="block text-2xl font-black text-rose-600 dark:text-rose-450">
                    {flags.filter(f => f.status === 'active').length}
                  </span>
                  <span className="text-xs text-slate-500">Active Interventions</span>
                </div>
              </div>

              <div className="glass rounded-3xl p-6 shadow-lg flex items-center gap-4">
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 rounded-2xl shadow-sm">
                  <CheckCircle className="h-6 w-6" />
                </div>
                <div>
                  <span className="block text-2xl font-black text-emerald-600">
                    {flags.filter(f => f.status === 'resolved').length}
                  </span>
                  <span className="text-xs text-slate-500">Resolved Alerts</span>
                </div>
              </div>
            </div>

            {/* Action buttons bar */}
            <div className="flex flex-wrap items-center gap-4 bg-white/50 dark:bg-slate-900/40 p-4 rounded-3xl border dark:border-slate-800 shadow-md">
              <button
                onClick={() => {
                  clearStudentForm();
                  setStudentModalOpen(true);
                }}
                className="btn-primary flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold"
              >
                <UserPlus className="h-5 w-5" />
                Add New Student
              </button>
              
              <button
                onClick={() => {
                  clearSubjectForm();
                  setSubjectModalOpen(true);
                }}
                className="flex items-center gap-2 px-5 py-3 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-sm font-semibold transition"
              >
                <Plus className="h-5 w-5" />
                Add New Subject
              </button>
            </div>

            {/* Students Paginated Table (CRUD & View) */}
            <div className="glass rounded-3xl shadow-xl overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-200/50 dark:border-slate-800/50 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">All Students Directory</h3>
                  <p className="text-xs text-slate-500">Manage profiles, enrollments, and record exam marks</p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3.5 top-3.5 h-4.5 w-4.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Search name, class, email..."
                    className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition"
                  />
                </div>
              </div>

              {paginatedStudents.length === 0 ? (
                <div className="text-center py-16">
                  <span className="text-5xl">👥</span>
                  <p className="mt-3 text-slate-500 dark:text-slate-400">No students matching search query.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-900/40 text-slate-500 text-xs font-bold uppercase tracking-wider border-b border-slate-200/30 dark:border-slate-800/30">
                        <th className="px-6 py-4">Student</th>
                        <th className="px-6 py-4">Class</th>
                        <th className="px-6 py-4">Attendance</th>
                        <th className="px-6 py-4">Academic Year</th>
                        <th className="px-6 py-4">Active Flags</th>
                        <th className="px-6 py-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-900/40">
                      {paginatedStudents.map(student => {
                        const studentFlags = flags.filter(f => f.student_id === student.id && f.status === 'active');
                        return (
                          <tr key={student.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/20 transition">
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-full overflow-hidden border dark:border-slate-800 bg-slate-100 dark:bg-slate-900 flex items-center justify-center">
                                  {student.photo_url ? (
                                    <img src={student.photo_url} alt="Profile" className="h-full w-full object-cover" />
                                  ) : (
                                    <User className="h-5 w-5 text-slate-400" />
                                  )}
                                </div>
                                <div>
                                  <span className="block font-bold text-slate-800 dark:text-slate-100 text-sm">{student.name}</span>
                                  <span className="block text-xs text-slate-400">{student.email}</span>
                                </div>
                              </div>
                            </td>
                            <td className="px-6 py-4 text-sm font-semibold text-slate-700 dark:text-slate-300">
                              {student.class_name}
                            </td>
                            <td className="px-6 py-4">
                              <span className={`text-sm font-bold ${student.attendance_pct < 75 ? 'text-rose-600 dark:text-rose-500' : 'text-indigo-600 dark:text-indigo-400'}`}>
                                {student.attendance_pct}%
                              </span>
                            </td>
                            <td className="px-6 py-4 text-sm text-slate-500">
                              {student.academic_year}
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex flex-wrap gap-1.5">
                                {studentFlags.length === 0 ? (
                                  <span className="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase bg-emerald-50 dark:bg-emerald-950/20 text-emerald-600">
                                    Healthy
                                  </span>
                                ) : (
                                  studentFlags.map(f => (
                                    <span key={f.id} className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                                      f.severity === 'Critical'
                                        ? 'bg-rose-50 dark:bg-rose-950/20 text-rose-600'
                                        : f.severity === 'At Risk'
                                        ? 'bg-amber-50 dark:bg-amber-950/20 text-amber-600'
                                        : 'bg-indigo-50 dark:bg-indigo-950/20 text-indigo-600'
                                    }`}>
                                      {f.severity}
                                    </span>
                                  ))
                                )}
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => {
                                    setSelectedStudentForScore(student);
                                    setScoreModalOpen(true);
                                  }}
                                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold shadow-sm transition"
                                >
                                  + Record Score
                                </button>
                                <button
                                  onClick={() => handleEditStudentClick(student)}
                                  className="p-1.5 border dark:border-slate-800 text-slate-500 hover:text-indigo-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900 transition"
                                  title="Edit Student"
                                >
                                  <Edit2 className="h-4 w-4" />
                                </button>
                                <button
                                  onClick={() => handleDeleteStudent(student.id)}
                                  className="p-1.5 border dark:border-slate-800 text-slate-500 hover:text-rose-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900 transition"
                                  title="Delete Student"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Pagination controls */}
              {totalPages > 1 && (
                <div className="px-6 py-4 border-t border-slate-200/50 dark:border-slate-800/50 flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    Showing {(currentPage - 1) * itemsPerPage + 1} - {Math.min(currentPage * itemsPerPage, filteredStudents.length)} of {filteredStudents.length} Students
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      className="p-1.5 border rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900 transition disabled:opacity-50"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Page {currentPage} of {totalPages}
                    </span>
                    <button
                      disabled={currentPage === totalPages}
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      className="p-1.5 border rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900 transition disabled:opacity-50"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Subjects & Flags section */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              
              {/* Subjects CRUD Card */}
              <div className="lg:col-span-1 glass rounded-3xl p-6 shadow-lg flex flex-col max-h-[450px]">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Subjects Created</h3>
                </div>
                <div className="overflow-y-auto space-y-3 flex-1 pr-1">
                  {teacherSubjects.map(sub => (
                    <div key={sub.id} className="p-3 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border dark:border-slate-800 flex items-center justify-between">
                      <div>
                        <span className="block font-bold text-sm text-slate-850 dark:text-slate-100">{sub.name}</span>
                        <span className="block text-[10px] text-slate-400">Teacher: {sub.teacher_name}</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleEditSubjectClick(sub)}
                          className="p-1 text-slate-450 hover:text-indigo-600 rounded hover:bg-slate-100 dark:hover:bg-slate-900 transition"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteSubject(sub.id)}
                          className="p-1 text-slate-450 hover:text-rose-600 rounded hover:bg-slate-100 dark:hover:bg-slate-900 transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Active Flags Intervention panel */}
              <div className="lg:col-span-2 glass rounded-3xl p-6 shadow-lg flex flex-col max-h-[450px]">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-4">Flags Intervention Alerts</h3>
                <div className="overflow-y-auto space-y-4 flex-1 pr-1">
                  {flags.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                      <CheckCircle className="h-10 w-10 text-emerald-500 mb-2" />
                      <p className="text-sm font-semibold">No flags alerts in the school.</p>
                    </div>
                  ) : (
                    flags.map(f => (
                      <div
                        key={f.id}
                        className={`p-4 rounded-2xl border flex items-start justify-between gap-4 ${
                          f.status === 'resolved'
                            ? 'bg-slate-100/50 dark:bg-slate-900/20 border-slate-200 dark:border-slate-800 text-slate-500'
                            : f.severity === 'Critical'
                            ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-100 dark:border-rose-900/30 text-rose-800 dark:text-rose-200'
                            : f.severity === 'At Risk'
                            ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-100 dark:border-amber-900/30 text-amber-800 dark:text-amber-200'
                            : 'bg-indigo-50/50 dark:bg-indigo-950/20 border-indigo-100 dark:border-indigo-900/30 text-indigo-800 dark:text-indigo-200'
                        }`}
                      >
                        <div className="flex gap-3">
                          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-bold text-xs uppercase tracking-wider block mb-1">
                              {f.student_name} ({f.class_name}) • {f.severity} Alert ({f.type})
                            </span>
                            <p className="text-xs leading-relaxed mb-1.5">{f.note}</p>
                            <span className="text-[10px] bg-white/50 dark:bg-slate-850 border dark:border-slate-800 px-2.5 py-0.5 rounded-full font-bold">
                              Status: {f.status}
                            </span>
                          </div>
                        </div>
                        
                        {f.status === 'active' && (
                          <button
                            onClick={() => handleResolveFlag(f.id, f.note)}
                            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold shadow-sm transition whitespace-nowrap"
                          >
                            Resolve Alert
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>

            {/* Student Create/Edit Modal */}
            {studentModalOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setStudentModalOpen(false)}></div>
                <div className="relative glass w-full max-w-xl rounded-3xl shadow-2xl p-6 animate-fadeIn max-h-[90vh] overflow-y-auto">
                  <div className="flex justify-between items-center mb-6">
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                      {editingStudentId ? 'Edit Student Profile' : 'Add New Student'}
                    </h3>
                    <button onClick={() => setStudentModalOpen(false)} className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-xl transition">
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <form onSubmit={handleStudentSubmit} className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Student Name</label>
                        <input
                          type="text"
                          required
                          value={studName}
                          onChange={(e) => setStudName(e.target.value)}
                          placeholder="John Doe"
                          className="w-full px-3 py-2 border rounded-xl dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Email</label>
                        <input
                          type="email"
                          required
                          value={studEmail}
                          onChange={(e) => setStudEmail(e.target.value)}
                          placeholder="student@school.edu"
                          className="w-full px-3 py-2 border rounded-xl dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    {!editingStudentId && (
                      <div>
                        <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Password</label>
                        <input
                          type="password"
                          required
                          value={studPass}
                          onChange={(e) => setStudPass(e.target.value)}
                          placeholder="••••••••"
                          className="w-full px-3 py-2 border rounded-xl dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Class/Grade</label>
                        <input
                          type="text"
                          required
                          value={studClass}
                          onChange={(e) => setStudClass(e.target.value)}
                          className="w-full px-3 py-2 border rounded-xl dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Academic Year</label>
                        <input
                          type="text"
                          required
                          value={studYear}
                          onChange={(e) => setStudYear(e.target.value)}
                          className="w-full px-3 py-2 border rounded-xl dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Attendance %</label>
                        <input
                          type="text"
                          required
                          value={studAttendance}
                          onChange={(e) => setStudAttendance(e.target.value)}
                          className="w-full px-3 py-2 border rounded-xl dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Profile Photo URL (Optional)</label>
                      <input
                        type="text"
                        value={studPhoto}
                        onChange={(e) => setStudPhoto(e.target.value)}
                        placeholder="https://example.com/photo.jpg"
                        className="w-full px-3 py-2 border rounded-xl dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white"
                      />
                    </div>

                    {/* Enroll subjects */}
                    <div>
                      <span className="block text-xs font-semibold uppercase text-slate-500 mb-2">Enroll Subjects</span>
                      <div className="grid grid-cols-2 gap-3 max-h-[140px] overflow-y-auto border dark:border-slate-800 p-3 rounded-xl bg-white/30 dark:bg-slate-900/30">
                        {teacherSubjects.map(sub => (
                          <label key={sub.id} className="flex items-center gap-2 cursor-pointer text-sm text-slate-800 dark:text-slate-200">
                            <input
                              type="checkbox"
                              checked={studEnrolled.includes(sub.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setStudEnrolled([...studEnrolled, sub.id]);
                                } else {
                                  setStudEnrolled(studEnrolled.filter(id => id !== sub.id));
                                }
                              }}
                              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 h-4.5 w-4.5"
                            />
                            <span>{sub.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="w-full btn-primary py-3 rounded-xl text-sm font-semibold mt-4"
                    >
                      {editingStudentId ? 'Save Changes' : 'Create Student Profile'}
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* Subject Create/Edit Modal */}
            {subjectModalOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setSubjectModalOpen(false)}></div>
                <div className="relative glass w-full max-w-md rounded-3xl shadow-2xl p-6 animate-fadeIn">
                  <div className="flex justify-between items-center mb-6">
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                      {editingSubjectId ? 'Edit Subject' : 'Add New Subject'}
                    </h3>
                    <button onClick={() => setSubjectModalOpen(false)} className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-xl transition">
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <form onSubmit={handleSubjectSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Subject Name</label>
                      <input
                        type="text"
                        required
                        value={subName}
                        onChange={(e) => setSubName(e.target.value)}
                        placeholder="e.g. Mathematics, Chemistry"
                        className="w-full px-3 py-2.5 border rounded-xl dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Assign Teacher</label>
                      <select
                        required
                        value={subTeacherId}
                        onChange={(e) => setSubTeacherId(e.target.value)}
                        className="w-full px-3 py-2.5 border rounded-xl dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white focus:outline-none"
                      >
                        <option value="">-- Choose Teacher --</option>
                        {teacherTeachers.map(t => (
                          <option key={t.id} value={t.id}>{t.name} ({t.email})</option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="w-full btn-primary py-3 rounded-xl text-sm font-semibold mt-4"
                    >
                      {editingSubjectId ? 'Save Subject Details' : 'Create Subject'}
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* Score Posting Modal */}
            {scoreModalOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setScoreModalOpen(false)}></div>
                <div className="relative glass w-full max-w-md rounded-3xl shadow-2xl p-6 animate-fadeIn">
                  <div className="flex justify-between items-center mb-4">
                    <div>
                      <h3 className="text-xl font-bold text-slate-900 dark:text-white">Record Exam Score</h3>
                      <p className="text-xs text-slate-500">Student: {selectedStudentForScore?.name}</p>
                    </div>
                    <button onClick={() => setScoreModalOpen(false)} className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-xl transition">
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <form onSubmit={handleScoreSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Subject</label>
                      <select
                        required
                        value={scoreSubId}
                        onChange={(e) => setScoreSubId(e.target.value)}
                        className="w-full px-3 py-2.5 border rounded-xl dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white"
                      >
                        <option value="">-- Choose Enrolled Subject --</option>
                        {selectedStudentForScore?.enrolled_subjects.map(id => {
                          const sub = teacherSubjects.find(s => s.id === id);
                          return sub ? <option key={sub.id} value={sub.id}>{sub.name}</option> : null;
                        })}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Score (%)</label>
                        <input
                          type="number"
                          step="0.01"
                          required
                          value={scoreVal}
                          onChange={(e) => setScoreVal(e.target.value)}
                          placeholder="e.g. 85.5"
                          className="w-full px-3 py-2.5 border rounded-xl dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Exam Date</label>
                        <input
                          type="date"
                          required
                          value={scoreDate}
                          onChange={(e) => setScoreDate(e.target.value)}
                          className="w-full px-3 py-2.5 border rounded-xl dark:border-slate-800 bg-white/50 dark:bg-slate-900/50 text-slate-900 dark:text-white focus:outline-none"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="w-full btn-primary py-3 rounded-xl text-sm font-semibold mt-4"
                    >
                      Save Score & Update Flags
                    </button>
                  </form>
                </div>
              </div>
            )}

          </div>
        )}
      </main>
    </div>
  );
}
