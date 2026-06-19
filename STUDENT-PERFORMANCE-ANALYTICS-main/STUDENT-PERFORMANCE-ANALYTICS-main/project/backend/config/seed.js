const bcrypt = require('bcryptjs');
const db = require('./db');
const fs = require('fs');
const path = require('path');

async function seedDatabase() {
  if (db.isMock()) {
    console.log('Database is in mock mode. Seeding handled by db.js config.');
    return;
  }
  const pool = db.getPool();

  try {
    // 1. Read and execute schema.sql
    console.log('Running schema.sql...');
    const schemaSql = fs.readFileSync(path.join(__dirname, '../schema.sql'), 'utf8');
    
    // Split by semicolon, but handle comments and empty lines
    const statements = schemaSql
      .split(';')
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0);

    for (const stmt of statements) {
      await pool.query(stmt);
    }
    console.log('Tables created successfully.');

    // 2. Check if we have users already
    const [existingUsers] = await pool.query('SELECT id FROM users LIMIT 1');
    if (existingUsers.length > 0) {
      console.log('Database already has data. Skipping seeding.');
      return;
    }

    console.log('Database empty. Seeding mock data...');

    // Hash password
    const hashedPassword = await bcrypt.hash('password123', 10);

    // 3. Insert Teachers (Users)
    const teachers = [
      { name: 'Mr. Harrison', email: 'teacher@school.edu', password: hashedPassword, role: 'teacher' },
      { name: 'Mrs. Gable', email: 'teacher2@school.edu', password: hashedPassword, role: 'teacher' }
    ];

    const teacherIds = [];
    for (const t of teachers) {
      const [res] = await pool.query(
        'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
        [t.name, t.email, t.password, t.role]
      );
      teacherIds.push(res.insertId);
    }
    console.log(`Seeded ${teacherIds.length} teachers.`);

    // 4. Insert Subjects
    const subjects = [
      { name: 'Mathematics', teacher_id: teacherIds[0] }, // Mr. Harrison
      { name: 'History', teacher_id: teacherIds[0] },     // Mr. Harrison
      { name: 'Science', teacher_id: teacherIds[1] },     // Mrs. Gable
      { name: 'English', teacher_id: teacherIds[1] }      // Mrs. Gable
    ];

    const subjectIds = [];
    for (const s of subjects) {
      const [res] = await pool.query(
        'INSERT INTO subjects (name, teacher_id) VALUES (?, ?)',
        [s.name, s.teacher_id]
      );
      subjectIds.push(res.insertId);
    }
    console.log(`Seeded ${subjectIds.length} subjects.`);

    // 5. Insert Students (Users + Student Records)
    const studentsData = [
      {
        name: 'John Doe',
        email: 'student@school.edu',
        password: hashedPassword,
        role: 'student',
        class_name: 'Grade 10-A',
        attendance_pct: 82.50,
        enrolled_subjects: JSON.stringify([subjectIds[0], subjectIds[1], subjectIds[2], subjectIds[3]]), // all 4
        academic_year: '2025-2026',
        photo_url: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&auto=format&fit=crop&q=60'
      },
      {
        name: 'Emily Watson',
        email: 'emily@school.edu',
        password: hashedPassword,
        role: 'student',
        class_name: 'Grade 10-A',
        attendance_pct: 96.20,
        enrolled_subjects: JSON.stringify([subjectIds[0], subjectIds[1], subjectIds[2], subjectIds[3]]),
        academic_year: '2025-2026',
        photo_url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=60'
      },
      {
        name: 'Alex Rivera',
        email: 'alex@school.edu',
        password: hashedPassword,
        role: 'student',
        class_name: 'Grade 10-B',
        attendance_pct: 68.40, // Below 75% -> will trigger flag
        enrolled_subjects: JSON.stringify([subjectIds[0], subjectIds[2]]), // Math & Science only
        academic_year: '2025-2026',
        photo_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=60'
      },
      {
        name: 'Sarah Connor',
        email: 'sarah@school.edu',
        password: hashedPassword,
        role: 'student',
        class_name: 'Grade 10-B',
        attendance_pct: 91.50,
        enrolled_subjects: JSON.stringify([subjectIds[0], subjectIds[1], subjectIds[2], subjectIds[3]]),
        academic_year: '2025-2026',
        photo_url: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&auto=format&fit=crop&q=60'
      }
    ];

    const studentIds = [];
    for (const s of studentsData) {
      // Create user account
      const [userRes] = await pool.query(
        'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
        [s.name, s.email, s.password, s.role]
      );
      
      // Create student profile
      const [studentRes] = await pool.query(
        'INSERT INTO students (user_id, class_name, attendance_pct, enrolled_subjects, academic_year, photo_url) VALUES (?, ?, ?, ?, ?, ?)',
        [userRes.insertId, s.class_name, s.attendance_pct, s.enrolled_subjects, s.academic_year, s.photo_url]
      );
      studentIds.push({
        student_id: studentRes.insertId,
        user_id: userRes.insertId,
        name: s.name,
        enrolled: JSON.parse(s.enrolled_subjects)
      });
    }
    console.log(`Seeded ${studentIds.length} students profiles.`);

    // 6. Insert Mock Scores (Last 5 exams for each subject)
    // Exam dates: Exam 1 (2026-02-15), Exam 2 (2026-03-15), Exam 3 (2026-04-15), Exam 4 (2026-05-15), Exam 5 (2026-06-15)
    const examDates = [
      '2026-02-15',
      '2026-03-15',
      '2026-04-15',
      '2026-05-15',
      '2026-06-15'
    ];

    // Profile-specific exam score generator
    // John Doe: declining Math (flag target), decent English/Science/History
    // Emily Watson: excellent student (88-98%)
    // Alex Rivera: struggling student (55-65%)
    // Sarah Connor: average student (70-82%)
    
    const mockScores = [];

    for (const s of studentIds) {
      for (const subId of s.enrolled) {
        let baseScore = 75;
        if (s.name === 'John Doe') {
          if (subId === subjectIds[0]) baseScore = 85; // Math drops!
          else baseScore = 78;
        } else if (s.name === 'Emily Watson') {
          baseScore = 92;
        } else if (s.name === 'Alex Rivera') {
          baseScore = 60;
        } else if (s.name === 'Sarah Connor') {
          baseScore = 76;
        }

        for (let i = 0; i < examDates.length; i++) {
          let scoreVal;
          if (s.name === 'John Doe' && subId === subjectIds[0]) {
            // declining Math: 85, 82, 80, 78, 62 (20.5% drop on last exam)
            const scoresList = [85, 82, 80, 78, 62];
            scoreVal = scoresList[i];
          } else {
            // Add slight randomness (-4 to +4)
            const rand = Math.floor(Math.random() * 9) - 4;
            scoreVal = Math.min(100, Math.max(30, baseScore + rand + (i * 0.5))); // slight improvement trend
          }

          mockScores.push({
            student_id: s.student_id,
            subject_id: subId,
            score: scoreVal,
            exam_date: examDates[i]
          });
        }
      }
    }

    for (const score of mockScores) {
      await pool.query(
        'INSERT INTO scores (student_id, subject_id, score, exam_date) VALUES (?, ?, ?, ?)',
        [score.student_id, score.subject_id, score.score, score.exam_date]
      );
    }
    console.log(`Seeded ${mockScores.length} exam scores.`);

    // 7. Insert Intervention Flags
    // Flag 1: John Doe Math Drop (academic, At Risk)
    // Flag 2: Alex Rivera Low Attendance (attendance, Critical)
    const johnDoeObj = studentIds.find(s => s.name === 'John Doe');
    const alexObj = studentIds.find(s => s.name === 'Alex Rivera');

    await pool.query(
      'INSERT INTO flags (student_id, type, severity, note, status) VALUES (?, ?, ?, ?, ?)',
      [
        johnDoeObj.student_id,
        'academic',
        'At Risk',
        'Academic drop detected in Mathematics. Exam score dropped from 78.00% to 62.00% (-20.51% drop).',
        'active'
      ]
    );

    await pool.query(
      'INSERT INTO flags (student_id, type, severity, note, status) VALUES (?, ?, ?, ?, ?)',
      [
        alexObj.student_id,
        'attendance',
        'Critical',
        'Attendance is 68.40%, which is below the safe threshold of 75.00%.',
        'active'
      ]
    );
    console.log('Seeded initial intervention flags.');
    console.log('Database seeding completed successfully!');

  } catch (error) {
    console.error('Error during seeding database:', error);
  }
}

module.exports = { seedDatabase };
