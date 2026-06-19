const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');

// Apply admin guard (Teacher only handles admin panel)
router.use(verifyToken, requireRole('teacher'));

// ─── STUDENT CRUD ───────────────────────────────────────────

// Get all students list
router.get('/students', async (req, res) => {
  try {
    const students = await db.query(
      `SELECT s.*, u.name, u.email 
       FROM students s 
       JOIN users u ON s.user_id = u.id 
       ORDER BY u.name ASC`,
      []
    );
    res.json(students.map(s => ({
      ...s,
      enrolled_subjects: JSON.parse(s.enrolled_subjects || '[]'),
      attendance_pct: parseFloat(s.attendance_pct)
    })));
  } catch (error) {
    console.error('Admin get students error:', error);
    res.status(500).json({ message: 'Server error fetching students.' });
  }
});

// Add a student (User + Student record)
router.post('/students', async (req, res) => {
  const { name, email, password, class_name, attendance_pct, enrolled_subjects, academic_year, photo_url } = req.body;

  if (!name || !email || !password || !class_name || !academic_year) {
    return res.status(400).json({ message: 'Missing required student details.' });
  }

  try {
    // Check if email already used
    const existing = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(400).json({ message: 'Email already registered.' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user account
    const userRes = await db.query(
      'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
      [name, email, hashedPassword, 'student']
    );
    const userId = userRes.insertId;

    // Create student profile
    const att = attendance_pct !== undefined ? parseFloat(attendance_pct) : 100.00;
    const enrolls = Array.isArray(enrolled_subjects) ? enrolled_subjects : [];

    const studentRes = await db.query(
      `INSERT INTO students (user_id, class_name, attendance_pct, enrolled_subjects, academic_year, photo_url) 
       VALUES (?, ?, ?, ?, ?, ?)`,
      [userId, class_name, att, JSON.stringify(enrolls), academic_year, photo_url || '']
    );

    res.status(201).json({
      message: 'Student created successfully.',
      student_id: studentRes.insertId,
      user_id: userId
    });
  } catch (error) {
    console.error('Admin create student error:', error);
    res.status(500).json({ message: 'Server error creating student.' });
  }
});

// Edit student details
router.put('/students/:id', async (req, res) => {
  const studentId = parseInt(req.params.id);
  const { name, email, class_name, attendance_pct, enrolled_subjects, academic_year, photo_url } = req.body;

  try {
    // Get student details
    const students = await db.query('SELECT * FROM students WHERE id = ?', [studentId]);
    if (students.length === 0) {
      return res.status(404).json({ message: 'Student profile not found.' });
    }
    const student = students[0];

    // Update user details (name, email)
    if (name || email) {
      const emailCheck = await db.query('SELECT id FROM users WHERE email = ? AND id != ?', [email, student.user_id]);
      if (emailCheck.length > 0) {
        return res.status(400).json({ message: 'Email already in use by another user.' });
      }
      
      await db.query(
        'UPDATE users SET name = ?, email = ? WHERE id = ?',
        [name || '', email || '', student.user_id]
      );
    }

    // Update student details
    const att = attendance_pct !== undefined ? parseFloat(attendance_pct) : parseFloat(student.attendance_pct);
    const enrolls = Array.isArray(enrolled_subjects) ? enrolled_subjects : JSON.parse(student.enrolled_subjects || '[]');
    
    await db.query(
      `UPDATE students 
       SET class_name = ?, attendance_pct = ?, enrolled_subjects = ?, academic_year = ?, photo_url = ? 
       WHERE id = ?`,
      [
        class_name || student.class_name,
        att,
        JSON.stringify(enrolls),
        academic_year || student.academic_year,
        photo_url !== undefined ? photo_url : student.photo_url,
        studentId
      ]
    );

    res.json({ message: 'Student profile updated successfully.' });
  } catch (error) {
    console.error('Admin edit student error:', error);
    res.status(500).json({ message: 'Server error updating student.' });
  }
});

// Delete student
router.delete('/students/:id', async (req, res) => {
  const studentId = parseInt(req.params.id);

  try {
    const students = await db.query('SELECT user_id FROM students WHERE id = ?', [studentId]);
    if (students.length === 0) {
      return res.status(404).json({ message: 'Student not found.' });
    }
    
    // Delete user (will cascade delete student profile, scores, and flags)
    await db.query('DELETE FROM users WHERE id = ?', [students[0].user_id]);

    res.json({ message: 'Student deleted successfully.' });
  } catch (error) {
    console.error('Admin delete student error:', error);
    res.status(500).json({ message: 'Server error deleting student.' });
  }
});


// ─── SUBJECT CRUD ───────────────────────────────────────────

// Get all teachers (to choose from in subject creation)
router.get('/teachers', async (req, res) => {
  try {
    const teachers = await db.query('SELECT id, name, email FROM users WHERE role = "teacher"', []);
    res.json(teachers);
  } catch (error) {
    console.error('Admin get teachers error:', error);
    res.status(500).json({ message: 'Server error fetching teachers.' });
  }
});

// Get all subjects with teacher details
router.get('/subjects', async (req, res) => {
  try {
    const queryStr = `
      SELECT s.*, u.name as teacher_name 
      FROM subjects s
      JOIN users u ON s.teacher_id = u.id
      ORDER BY s.name ASC
    `;
    const subjects = await db.query(queryStr, []);
    res.json(subjects);
  } catch (error) {
    console.error('Admin get subjects error:', error);
    res.status(500).json({ message: 'Server error fetching subjects.' });
  }
});

// Create subject
router.post('/subjects', async (req, res) => {
  const { name, teacher_id } = req.body;

  if (!name || !teacher_id) {
    return res.status(400).json({ message: 'Missing subject name or teacher_id.' });
  }

  try {
    const result = await db.query(
      'INSERT INTO subjects (name, teacher_id) VALUES (?, ?)',
      [name, teacher_id]
    );
    res.status(201).json({
      message: 'Subject created successfully.',
      subject_id: result.insertId
    });
  } catch (error) {
    console.error('Admin create subject error:', error);
    res.status(500).json({ message: 'Server error creating subject.' });
  }
});

// Edit subject
router.put('/subjects/:id', async (req, res) => {
  const subjectId = parseInt(req.params.id);
  const { name, teacher_id } = req.body;

  try {
    await db.query(
      'UPDATE subjects SET name = ?, teacher_id = ? WHERE id = ?',
      [name, teacher_id, subjectId]
    );
    res.json({ message: 'Subject updated successfully.' });
  } catch (error) {
    console.error('Admin edit subject error:', error);
    res.status(500).json({ message: 'Server error updating subject.' });
  }
});

// Delete subject
router.delete('/subjects/:id', async (req, res) => {
  const subjectId = parseInt(req.params.id);

  try {
    await db.query('DELETE FROM subjects WHERE id = ?', [subjectId]);
    res.json({ message: 'Subject deleted successfully.' });
  } catch (error) {
    console.error('Admin delete subject error:', error);
    res.status(500).json({ message: 'Server error deleting subject.' });
  }
});

module.exports = router;
