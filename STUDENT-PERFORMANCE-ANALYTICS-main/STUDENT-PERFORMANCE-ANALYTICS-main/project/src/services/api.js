import axios from 'axios';

const API = axios.create({
  baseURL: 'http://localhost:5000/api',
  timeout: 10000,
});

// Attach token to every request
API.interceptors.request.use((config) => {
  const token = localStorage.getItem('school_tracker_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Handle 401 globally (Session expired)
API.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('school_tracker_token');
      // If we are not on login page already, redirect
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login?expired=true';
      }
    }
    return Promise.reject(err);
  }
);

// ─── Auth ─────────────────────────────────
export const login = (data) => API.post('/auth/login', data);
export const register = (data) => API.post('/auth/register', data);
export const getMe = () => API.get('/auth/me');

// ─── Student Dashboard ────────────────────
export const getStudentPerformance = (id) => API.get(`/students/${id}/performance`);

// ─── Scores ───────────────────────────────
export const createScore = (data) => API.post('/scores', data);

// ─── Intervention Flags ───────────────────
export const getFlags = () => API.get('/flags');
export const updateFlag = (id, data) => API.patch(`/flags/${id}`, data);

// ─── Reports ──────────────────────────────
export const getReport = (studentId) => API.get(`/report/${studentId}`);

// ─── Admin Panel (Teacher operations) ─────
export const getAdminStudents = () => API.get('/admin/students');
export const createAdminStudent = (data) => API.post('/admin/students', data);
export const updateAdminStudent = (id, data) => API.put(`/admin/students/${id}`, data);
export const deleteAdminStudent = (id) => API.delete(`/admin/students/${id}`);

export const getAdminTeachers = () => API.get('/admin/teachers');
export const getAdminSubjects = () => API.get('/admin/subjects');
export const createAdminSubject = (data) => API.post('/admin/subjects', data);
export const updateAdminSubject = (id, data) => API.put(`/admin/subjects/${id}`, data);
export const deleteAdminSubject = (id) => API.delete(`/admin/subjects/${id}`);

export default API;
