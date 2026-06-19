const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

let pool = null;
let useMock = false;
const mockFilePath = path.join(__dirname, '../mock_db.json');
const allowMock = process.env.USE_MOCK_DB === 'true';

// Mock database in-memory state
let mockData = {
  users: [],
  students: [],
  subjects: [],
  scores: [],
  flags: []
};

// Save mock data to JSON file
function saveMockData() {
  fs.writeFileSync(mockFilePath, JSON.stringify(mockData, null, 2), 'utf8');
}

// Load mock data from JSON file or seed it
function loadMockData() {
  if (fs.existsSync(mockFilePath)) {
    try {
      mockData = JSON.parse(fs.readFileSync(mockFilePath, 'utf8'));
      console.log('Loaded mock database from mock_db.json');
      return;
    } catch (e) {
      console.error('Error reading mock_db.json, re-seeding...', e);
    }
  }
  
  // Seed initial mock data
  console.log('Seeding in-memory mock database...');
  
  // Hash for 'password123' generated using bcrypt
  const hashedPass = '$2a$10$Y5n2b.eE9aYV6d0H93Z6U.sF77uUf34WcW77zP8uN7e.7kK.2sN5m';
  
  // 1. Teachers
  mockData.users.push(
    { id: 1, name: 'Mr. Harrison', email: 'teacher@school.edu', password: hashedPass, role: 'teacher' },
    { id: 2, name: 'Mrs. Gable', email: 'teacher2@school.edu', password: hashedPass, role: 'teacher' }
  );

  // 2. Subjects
  mockData.subjects.push(
    { id: 1, name: 'Mathematics', teacher_id: 1 },
    { id: 2, name: 'History', teacher_id: 1 },
    { id: 3, name: 'Science', teacher_id: 2 },
    { id: 4, name: 'English', teacher_id: 2 }
  );

  // 3. Students (Users & profiles)
  mockData.users.push(
    { id: 3, name: 'John Doe', email: 'student@school.edu', password: hashedPass, role: 'student' },
    { id: 4, name: 'Emily Watson', email: 'emily@school.edu', password: hashedPass, role: 'student' },
    { id: 5, name: 'Alex Rivera', email: 'alex@school.edu', password: hashedPass, role: 'student' },
    { id: 6, name: 'Sarah Connor', email: 'sarah@school.edu', password: hashedPass, role: 'student' }
  );

  mockData.students.push(
    { id: 1, user_id: 3, class_name: 'Grade 10-A', attendance_pct: 82.50, enrolled_subjects: JSON.stringify([1, 2, 3, 4]), academic_year: '2025-2026', photo_url: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&auto=format&fit=crop&q=60' },
    { id: 2, user_id: 4, class_name: 'Grade 10-A', attendance_pct: 96.20, enrolled_subjects: JSON.stringify([1, 2, 3, 4]), academic_year: '2025-2026', photo_url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=60' },
    { id: 3, user_id: 5, class_name: 'Grade 10-B', attendance_pct: 68.40, enrolled_subjects: JSON.stringify([1, 3]), academic_year: '2025-2026', photo_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=60' },
    { id: 4, user_id: 6, class_name: 'Grade 10-B', attendance_pct: 91.50, enrolled_subjects: JSON.stringify([1, 2, 3, 4]), academic_year: '2025-2026', photo_url: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&auto=format&fit=crop&q=60' }
  );

  // 4. Scores (Last 5 exams)
  const examDates = ['2026-02-15', '2026-03-15', '2026-04-15', '2026-05-15', '2026-06-15'];
  
  // John Doe Math drops (85, 82, 80, 78, 62)
  const johnDoeMath = [85, 82, 80, 78, 62];
  let scoreId = 1;
  
  // Seed scores for each student
  const studentEnrollments = [
    { student_id: 1, enrolled: [1, 2, 3, 4], base: 75, name: 'John Doe' },
    { student_id: 2, enrolled: [1, 2, 3, 4], base: 92, name: 'Emily Watson' },
    { student_id: 3, enrolled: [1, 3], base: 60, name: 'Alex Rivera' },
    { student_id: 4, enrolled: [1, 2, 3, 4], base: 76, name: 'Sarah Connor' }
  ];

  studentEnrollments.forEach(se => {
    se.enrolled.forEach(subId => {
      examDates.forEach((date, i) => {
        let scoreVal;
        if (se.name === 'John Doe' && subId === 1) {
          scoreVal = johnDoeMath[i];
        } else {
          // slight variation
          const rand = ((i * 7 + subId * 13) % 9) - 4;
          scoreVal = Math.min(100, Math.max(30, se.base + rand + (i * 0.8)));
        }
        mockData.scores.push({
          id: scoreId++,
          student_id: se.student_id,
          subject_id: subId,
          score: parseFloat(scoreVal.toFixed(2)),
          exam_date: date
        });
      });
    });
  });

  // 5. Flags
  mockData.flags.push(
    {
      id: 1,
      student_id: 1, // John Doe
      type: 'academic',
      severity: 'At Risk',
      note: 'Academic drop detected in Mathematics. Exam score dropped from 78.00% to 62.00% (-20.51% drop).',
      status: 'active'
    },
    {
      id: 2,
      student_id: 3, // Alex Rivera
      type: 'attendance',
      severity: 'Critical',
      note: 'Attendance is 68.40%, which is below the safe threshold of 75.00%.',
      status: 'active'
    }
  );

  saveMockData();
  console.log('Mock database seeded and saved to mock_db.json.');
}

async function initializeDatabase() {
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = process.env.DB_PORT || 3306;
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || '';
  const database = process.env.DB_NAME || 'school_performance';

  try {
    // Attempt connecting to MySQL
    const connection = await mysql.createConnection({
      host,
      port,
      user,
      password,
      charset: 'utf8mb4',
      timezone: '+00:00',
      connectTimeout: 5000
    });

    console.log(`Connected to MySQL server at ${host}:${port}.`);
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${database}\`;`);
    await connection.end();

    pool = mysql.createPool({
      host,
      port,
      user,
      password,
      database,
      charset: 'utf8mb4',
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    });

    console.log(`Database "${database}" initialized successfully.`);
    useMock = false;
    return pool;
  } catch (error) {
    console.warn('----------------------------------------------------------------------');
    console.warn(`WARNING: MySQL connection failed: ${error.message}`);
    if (allowMock) {
      console.warn('Falling back to local persistent JSON file-based database for development.');
      console.warn('----------------------------------------------------------------------');
      useMock = true;
      loadMockData();
      return;
    }
    console.error('MySQL connection failed and USE_MOCK_DB is not enabled.');
    console.error('Please start your MySQL server and verify DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, and DB_NAME in the .env file.');
    console.warn('----------------------------------------------------------------------');
    throw error;
  }
}

function getPool() {
  if (useMock) return null;
  return pool;
}

// Custom SQL Query simulator for JSON database
async function mockQuery(sql, params = []) {
  const cleanSql = sql.replace(/\s+/g, ' ').trim();
  
  // 1. SELECT * FROM users WHERE email = ?
  if (cleanSql.match(/SELECT \* FROM `?users`? WHERE `?email`? = \?/i)) {
    const email = params[0];
    const user = mockData.users.find(u => u.email.toLowerCase() === email.toLowerCase());
    return user ? [user] : [];
  }

  // 2. INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)
  if (cleanSql.match(/INSERT INTO `?users`? \(`?name`?, `?email`?, `?password`?, `?role`?\) VALUES \(\?, \?, \?, \?\)/i)) {
    const [name, email, password, role] = params;
    const newId = mockData.users.reduce((max, u) => Math.max(max, u.id), 0) + 1;
    const newUser = { id: newId, name, email, password, role };
    mockData.users.push(newUser);
    saveMockData();
    return { insertId: newId };
  }

  // 3. SELECT s.*, u.name, u.email FROM students s JOIN users u ON s.user_id = u.id
  if (cleanSql.match(/SELECT s\.\*, u\.name, u\.email FROM `?students`? s JOIN `?users`? u ON s\.user_id = u\.id/i)) {
    const results = mockData.students.map(s => {
      const u = mockData.users.find(user => user.id === s.user_id);
      return {
        ...s,
        name: u ? u.name : '',
        email: u ? u.email : ''
      };
    });
    return results;
  }

  // 4. SELECT s.*, u.name, u.email FROM students s JOIN users u ON s.user_id = u.id WHERE s.id = ?
  if (cleanSql.match(/WHERE s\.id = \?/i)) {
    const id = parseInt(params[0]);
    const s = mockData.students.find(student => student.id === id);
    if (!s) return [];
    const u = mockData.users.find(user => user.id === s.user_id);
    return [{
      ...s,
      name: u ? u.name : '',
      email: u ? u.email : ''
    }];
  }

  // 5. SELECT s.*, u.name, u.email FROM students s JOIN users u ON s.user_id = u.id WHERE u.id = ?
  if (cleanSql.match(/WHERE u\.id = \?/i)) {
    const userId = parseInt(params[0]);
    const s = mockData.students.find(student => student.user_id === userId);
    if (!s) return [];
    const u = mockData.users.find(user => user.id === s.user_id);
    return [{
      ...s,
      name: u ? u.name : '',
      email: u ? u.email : ''
    }];
  }

  // 6. INSERT INTO students (user_id, class_name, attendance_pct, enrolled_subjects, academic_year, photo_url) VALUES (?, ?, ?, ?, ?, ?)
  if (cleanSql.includes('INSERT INTO students')) {
    const [userId, className, attendancePct, enrolledSubjects, academicYear, photoUrl] = params;
    const newId = mockData.students.reduce((max, s) => Math.max(max, s.id), 0) + 1;
    const newStudent = {
      id: newId,
      user_id: parseInt(userId),
      class_name: className,
      attendance_pct: parseFloat(attendancePct || 100),
      enrolled_subjects: enrolledSubjects,
      academic_year: academicYear,
      photo_url: photoUrl || ''
    };
    mockData.students.push(newStudent);
    saveMockData();
    return { insertId: newId };
  }

  // 7. UPDATE students SET class_name = ?, attendance_pct = ?, enrolled_subjects = ?, academic_year = ?, photo_url = ? WHERE id = ?
  if (cleanSql.includes('UPDATE students SET')) {
    const [className, attendancePct, enrolledSubjects, academicYear, photoUrl, id] = params;
    const sIdx = mockData.students.findIndex(student => student.id === parseInt(id));
    if (sIdx !== -1) {
      mockData.students[sIdx].class_name = className;
      mockData.students[sIdx].attendance_pct = parseFloat(attendancePct);
      mockData.students[sIdx].enrolled_subjects = enrolledSubjects;
      mockData.students[sIdx].academic_year = academicYear;
      mockData.students[sIdx].photo_url = photoUrl;
      saveMockData();
    }
    return { affectedRows: 1 };
  }

  // 8. DELETE FROM students WHERE id = ?
  if (cleanSql.includes('DELETE FROM students WHERE id = ?')) {
    const id = parseInt(params[0]);
    mockData.students = mockData.students.filter(student => student.id !== id);
    saveMockData();
    return { affectedRows: 1 };
  }

  // 9. SELECT * FROM subjects
  if (cleanSql.includes('SELECT * FROM subjects') || cleanSql.includes('SELECT * FROM `subjects`')) {
    return mockData.subjects;
  }

  // 10. INSERT INTO subjects (name, teacher_id) VALUES (?, ?)
  if (cleanSql.includes('INSERT INTO subjects')) {
    const [name, teacherId] = params;
    const newId = mockData.subjects.reduce((max, s) => Math.max(max, s.id), 0) + 1;
    mockData.subjects.push({ id: newId, name, teacher_id: parseInt(teacherId) });
    saveMockData();
    return { insertId: newId };
  }

  // 11. UPDATE subjects SET name = ?, teacher_id = ? WHERE id = ?
  if (cleanSql.includes('UPDATE subjects SET')) {
    const [name, teacherId, id] = params;
    const sIdx = mockData.subjects.findIndex(sub => sub.id === parseInt(id));
    if (sIdx !== -1) {
      mockData.subjects[sIdx].name = name;
      mockData.subjects[sIdx].teacher_id = parseInt(teacherId);
      saveMockData();
    }
    return { affectedRows: 1 };
  }

  // 12. DELETE FROM subjects WHERE id = ?
  if (cleanSql.includes('DELETE FROM subjects WHERE id = ?')) {
    const id = parseInt(params[0]);
    mockData.subjects = mockData.subjects.filter(sub => sub.id !== id);
    saveMockData();
    return { affectedRows: 1 };
  }

  // 13. SELECT * FROM scores WHERE student_id = ? ORDER BY exam_date ASC
  if (cleanSql.includes('FROM scores WHERE student_id = ?') || cleanSql.includes('FROM `scores` WHERE student_id = ?')) {
    const studentId = parseInt(params[0]);
    return mockData.scores
      .filter(s => s.student_id === studentId)
      .sort((a, b) => new Date(a.exam_date) - new Date(b.exam_date));
  }

  // 14. INSERT INTO scores (student_id, subject_id, score, exam_date) VALUES (?, ?, ?, ?)
  if (cleanSql.includes('INSERT INTO scores')) {
    const [studentId, subjectId, score, examDate] = params;
    const newId = mockData.scores.reduce((max, s) => Math.max(max, s.id), 0) + 1;
    mockData.scores.push({
      id: newId,
      student_id: parseInt(studentId),
      subject_id: parseInt(subjectId),
      score: parseFloat(score),
      exam_date: examDate
    });
    saveMockData();
    return { insertId: newId };
  }

  // 15. SELECT * FROM flags
  if (cleanSql.includes('SELECT * FROM flags') || cleanSql.includes('SELECT * FROM `flags`')) {
    if (cleanSql.includes('WHERE student_id = ?')) {
      const studentId = parseInt(params[0]);
      return mockData.flags.filter(f => f.student_id === studentId);
    }
    return mockData.flags;
  }

  // 16. INSERT INTO flags (student_id, type, severity, note, status) VALUES (?, ?, ?, ?, ?)
  if (cleanSql.includes('INSERT INTO flags')) {
    const [studentId, type, severity, note, status] = params;
    const newId = mockData.flags.reduce((max, f) => Math.max(max, f.id), 0) + 1;
    mockData.flags.push({
      id: newId,
      student_id: parseInt(studentId),
      type,
      severity,
      note,
      status: status || 'active'
    });
    saveMockData();
    return { insertId: newId };
  }

  // 17. UPDATE flags SET status = ?, note = ? WHERE id = ?
  if (cleanSql.includes('UPDATE flags SET')) {
    const [status, note, id] = params;
    const fIdx = mockData.flags.findIndex(f => f.id === parseInt(id));
    if (fIdx !== -1) {
      mockData.flags[fIdx].status = status;
      mockData.flags[fIdx].note = note;
      saveMockData();
    }
    return { affectedRows: 1 };
  }

  // 18. SELECT id FROM users WHERE email = ?
  if (cleanSql.includes('SELECT id FROM users WHERE email = ?')) {
    const email = params[0];
    const u = mockData.users.find(user => user.email.toLowerCase() === email.toLowerCase());
    return u ? [{ id: u.id }] : [];
  }

  // 19. SELECT id FROM users WHERE email = ? AND id != ? (email uniqueness check in admin edit)
  if (cleanSql.match(/SELECT id FROM users WHERE email = \? AND id != \?/i)) {
    const [email, excludeId] = params;
    const u = mockData.users.find(user =>
      user.email.toLowerCase() === email.toLowerCase() && user.id !== parseInt(excludeId)
    );
    return u ? [{ id: u.id }] : [];
  }

  // 20. SELECT id FROM users ..
  if (cleanSql.includes('SELECT id FROM users')) {
    return mockData.users.map(u => ({ id: u.id }));
  }

  // 21. SELECT id, name, email FROM users WHERE role = "teacher"
  if (cleanSql.match(/SELECT id, name, email FROM `?users`? WHERE `?role`? = ["']teacher["']/i)) {
    return mockData.users
      .filter(u => u.role === 'teacher')
      .map(u => ({ id: u.id, name: u.name, email: u.email }));
  }

  // 22. SELECT id, name, email FROM users WHERE role = ?
  if (cleanSql.match(/SELECT id, name, email FROM `?users`? WHERE `?role`? = \?/i)) {
    const role = params[0];
    return mockData.users
      .filter(u => u.role === role)
      .map(u => ({ id: u.id, name: u.name, email: u.email }));
  }

  // 23. SELECT id, name, email FROM users WHERE id = ?
  if (cleanSql.match(/SELECT id, name, email FROM `?users`? WHERE id = \?/i)) {
    const id = parseInt(params[0]);
    const u = mockData.users.find(user => user.id === id);
    return u ? [{ id: u.id, name: u.name, email: u.email }] : [];
  }

  // 24. SELECT id, name, email FROM users (all)
  if (cleanSql.match(/SELECT id, name, email FROM `?users`?/i)) {
    return mockData.users.map(u => ({ id: u.id, name: u.name, email: u.email }));
  }

  // 25. SELECT name FROM subjects WHERE id = ?
  if (cleanSql.match(/SELECT name FROM `?subjects`? WHERE id = \?/i)) {
    const id = parseInt(params[0]);
    const sub = mockData.subjects.find(s => s.id === id);
    return sub ? [{ name: sub.name }] : [];
  }

  // 26. SELECT s.*, sub.name as subject_name FROM scores s JOIN subjects ...
  if (cleanSql.match(/FROM `?scores`? s.+JOIN `?subjects`? sub ON s\.subject_id = sub\.id/i)) {
    const studentId = parseInt(params[0]);
    const filteredScores = mockData.scores.filter(s => s.student_id === studentId);
    return filteredScores.map(s => {
      const sub = mockData.subjects.find(sub => sub.id === s.subject_id);
      return {
        ...s,
        subject_name: sub ? sub.name : 'Unknown',
        exam_date: new Date(s.exam_date)
      };
    }).sort((a, b) => a.exam_date - b.exam_date);
  }

  // 27. SELECT s.*, sub.name as subject_name FROM scores ... WHERE s.student_id = ? AND s.subject_id = ?
  if (cleanSql.match(/FROM `?scores`? s.+WHERE s\.student_id = \? AND s\.subject_id = \?/i)) {
    const studentId = parseInt(params[0]);
    const subjectId = parseInt(params[1]);
    return mockData.scores
      .filter(s => s.student_id === studentId && s.subject_id === subjectId)
      .map(s => ({ ...s, exam_date: new Date(s.exam_date) }))
      .sort((a, b) => b.exam_date - a.exam_date);
  }

  // 28. SELECT s.id, s.score, s.exam_date, sub.name as subject_name, sub.id as subject_id FROM scores s JOIN subjects...
  if (cleanSql.match(/FROM `?scores`? s.+JOIN `?subjects`? sub.+WHERE s\.student_id = \?/i)) {
    const studentId = parseInt(params[0]);
    return mockData.scores
      .filter(s => s.student_id === studentId)
      .map(s => {
        const sub = mockData.subjects.find(sub => sub.id === s.subject_id);
        return {
          id: s.id,
          score: s.score,
          exam_date: new Date(s.exam_date),
          subject_name: sub ? sub.name : 'Unknown',
          subject_id: s.subject_id
        };
      })
      .sort((a, b) => a.exam_date - b.exam_date);
  }

  // 29. SELECT * FROM scores (all for peer comparison)
  if (cleanSql.match(/SELECT \* FROM `?scores`?$/i)) {
    return mockData.scores.map(s => ({ ...s, exam_date: new Date(s.exam_date) }));
  }

  // 30. SELECT s.*, sub.name as subject_name, sub.id as subject_id FROM scores s JOIN subjects (report)
  if (cleanSql.match(/FROM `?scores`? s.+JOIN `?subjects`? sub.+ORDER BY s\.exam_date ASC/i)) {
    const studentId = parseInt(params[0]);
    return mockData.scores
      .filter(s => s.student_id === studentId)
      .map(s => {
        const sub = mockData.subjects.find(sub => sub.id === s.subject_id);
        return {
          id: s.id,
          score: s.score,
          exam_date: new Date(s.exam_date),
          subject_name: sub ? sub.name : 'Unknown',
          subject_id: s.subject_id
        };
      })
      .sort((a, b) => a.exam_date - b.exam_date);
  }

  // 31. SELECT s.*, u.name as teacher_name FROM subjects s JOIN users u ON s.teacher_id = u.id
  if (cleanSql.match(/FROM `?subjects`? s.+JOIN `?users`? u ON s\.teacher_id = u\.id/i)) {
    return mockData.subjects.map(s => {
      const teacher = mockData.users.find(u => u.id === s.teacher_id);
      return { ...s, teacher_name: teacher ? teacher.name : 'Unknown' };
    });
  }

  // 32. SELECT * FROM flags ... ORDER BY created_at DESC (all flags with student info for teacher)
  if (cleanSql.match(/FROM `?flags`? f.+JOIN `?students`? s.+JOIN `?users`? u/i)) {
    return mockData.flags.map(f => {
      const student = mockData.students.find(s => s.id === f.student_id);
      const user = student ? mockData.users.find(u => u.id === student.user_id) : null;
      return {
        ...f,
        student_name: user ? user.name : 'Unknown',
        class_name: student ? student.class_name : 'Unknown',
        created_at: new Date()
      };
    });
  }

  // 33. SELECT * FROM flags WHERE student_id = ? ORDER BY created_at DESC
  if (cleanSql.match(/SELECT \* FROM `?flags`? WHERE student_id = \?.+ORDER BY created_at DESC/i)) {
    const studentId = parseInt(params[0]);
    return mockData.flags
      .filter(f => f.student_id === studentId)
      .map(f => ({ ...f, created_at: new Date() }));
  }

  // 34. SELECT * FROM flags WHERE student_id = ? AND type = ... (check active academic flag)
  if (cleanSql.match(/SELECT id FROM `?flags`? WHERE student_id = \? AND type = ["']academic["'] AND status = ["']active["'] AND note LIKE \?/i)) {
    const [studentId, likePattern] = params;
    const subName = likePattern.replace(/%/g, '');
    return mockData.flags.filter(f =>
      f.student_id === parseInt(studentId) &&
      f.type === 'academic' &&
      f.status === 'active' &&
      f.note.includes(subName)
    ).map(f => ({ id: f.id }));
  }

  // 35. SELECT id FROM flags WHERE student_id = ? AND type = "attendance" AND status = "active"
  if (cleanSql.match(/SELECT id FROM `?flags`? WHERE student_id = \? AND type = ["']attendance["'] AND status = ["']active["']/i)) {
    const studentId = parseInt(params[0]);
    return mockData.flags.filter(f =>
      f.student_id === studentId && f.type === 'attendance' && f.status === 'active'
    ).map(f => ({ id: f.id }));
  }

  // 36. SELECT * FROM flags WHERE student_id = ? AND status = "active"
  if (cleanSql.match(/SELECT \* FROM `?flags`? WHERE student_id = \? AND status = ["']active["']/i)) {
    const studentId = parseInt(params[0]);
    return mockData.flags
      .filter(f => f.student_id === studentId && f.status === 'active')
      .map(f => ({ ...f, created_at: new Date() }));
  }

  // 37. SELECT score, exam_date FROM scores WHERE student_id = ? AND subject_id = ? AND exam_date < ? ORDER BY exam_date DESC LIMIT 1
  if (cleanSql.match(/SELECT score, exam_date FROM `?scores`? WHERE student_id = \? AND subject_id = \? AND exam_date < \?/i)) {
    const [studentId, subjectId, examDate] = params;
    const filtered = mockData.scores
      .filter(s =>
        s.student_id === parseInt(studentId) &&
        s.subject_id === parseInt(subjectId) &&
        new Date(s.exam_date) < new Date(examDate)
      )
      .sort((a, b) => new Date(b.exam_date) - new Date(a.exam_date));
    return filtered.length > 0
      ? [{ score: filtered[0].score, exam_date: new Date(filtered[0].exam_date) }]
      : [];
  }

  // 38. SELECT * FROM students WHERE id = ? (for score validation in scores.js)
  if (cleanSql.match(/SELECT \* FROM `?students`? WHERE id = \?/i)) {
    const id = parseInt(params[0]);
    const s = mockData.students.find(student => student.id === id);
    return s ? [s] : [];
  }

  // 39. SELECT name FROM subjects WHERE id = ? (for scores.js flag message)
  if (cleanSql.match(/SELECT name FROM `?subjects`? WHERE id = \?/i)) {
    const id = parseInt(params[0]);
    const sub = mockData.subjects.find(s => s.id === id);
    return sub ? [{ name: sub.name }] : [];
  }

  // 40. UPDATE users SET name = ?, email = ? WHERE id = ?
  if (cleanSql.match(/UPDATE `?users`? SET `?name`? = \?, `?email`? = \? WHERE id = \?/i)) {
    const [name, email, id] = params;
    const uIdx = mockData.users.findIndex(u => u.id === parseInt(id));
    if (uIdx !== -1) {
      mockData.users[uIdx].name = name;
      mockData.users[uIdx].email = email;
      saveMockData();
    }
    return { affectedRows: 1 };
  }

  // 41. SELECT user_id FROM students WHERE id = ?
  if (cleanSql.match(/SELECT user_id FROM `?students`? WHERE id = \?/i)) {
    const id = parseInt(params[0]);
    const s = mockData.students.find(student => student.id === id);
    return s ? [{ user_id: s.user_id }] : [];
  }

  // 42. SELECT id FROM students WHERE user_id = ?
  if (cleanSql.match(/SELECT id FROM `?students`? WHERE user_id = \?/i)) {
    const userId = parseInt(params[0]);
    const s = mockData.students.find(student => student.user_id === userId);
    return s ? [{ id: s.id }] : [];
  }

  // 43. DELETE FROM users WHERE id = ?
  if (cleanSql.match(/DELETE FROM `?users`? WHERE id = \?/i)) {
    const id = parseInt(params[0]);
    mockData.users = mockData.users.filter(u => u.id !== id);
    // Cascade: remove linked student, their scores, flags
    const student = mockData.students.find(s => s.user_id === id);
    if (student) {
      mockData.scores = mockData.scores.filter(sc => sc.student_id !== student.id);
      mockData.flags = mockData.flags.filter(f => f.student_id !== student.id);
      mockData.students = mockData.students.filter(s => s.user_id !== id);
    }
    saveMockData();
    return { affectedRows: 1 };
  }

  console.warn(`SQL Query simulated generically (returned empty array): ${sql}`);
  return [];
}

module.exports = {
  initializeDatabase,
  getPool,
  isMock: () => useMock,
  getMockData: () => mockData,
  saveMockData,
  query: async (sql, params) => {
    if (useMock) {
      return mockQuery(sql, params);
    }
    const activePool = getPool();
    const [results] = await activePool.execute(sql, params);
    return results;
  }
};
