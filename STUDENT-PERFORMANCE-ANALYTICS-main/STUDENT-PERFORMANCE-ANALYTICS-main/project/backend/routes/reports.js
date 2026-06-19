const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');

// @route   GET /api/report/:studentId
// @desc    Get complete performance report data for exporting (PDF/CSV)
router.get('/:studentId', verifyToken, async (req, res) => {
  const studentId = parseInt(req.params.studentId);
  const currentUser = req.user;

  try {
    // 1. Fetch Student profile details
    const studentQuery = `
      SELECT s.*, u.name, u.email 
      FROM students s 
      JOIN users u ON s.user_id = u.id 
      WHERE s.id = ?
    `;
    const students = await db.query(studentQuery, [studentId]);
    if (students.length === 0) {
      return res.status(404).json({ message: 'Student profile not found.' });
    }
    const student = students[0];

    // Auth Guard: Student can only view their own report. Teacher can view any.
    if (currentUser.role === 'student') {
      const studentUser = await db.query('SELECT id FROM users WHERE email = ?', [currentUser.email]);
      if (studentUser.length === 0 || student.user_id !== studentUser[0].id) {
        return res.status(403).json({ message: 'Access denied. You can only access your own report.' });
      }
    }

    // 2. Fetch all raw exam scores for the student, sorted chronologically
    const scoresQuery = `
      SELECT s.id, s.score, s.exam_date, sub.name as subject_name, sub.id as subject_id
      FROM scores s
      JOIN subjects sub ON s.subject_id = sub.id
      WHERE s.student_id = ?
      ORDER BY s.exam_date ASC
    `;
    const scores = await db.query(scoresQuery, [studentId]);

    // 3. Fetch all active or resolved flags for context
    const flags = await db.query('SELECT * FROM flags WHERE student_id = ? ORDER BY created_at DESC', [studentId]);

    // 4. Compile data packet
    res.json({
      student: {
        id: student.id,
        name: student.name,
        email: student.email,
        class_name: student.class_name,
        attendance_pct: parseFloat(student.attendance_pct),
        academic_year: student.academic_year,
        enrolled_subjects: JSON.parse(student.enrolled_subjects || '[]')
      },
      scores: scores.map(s => ({
        id: s.id,
        subject_id: s.subject_id,
        subject: s.subject_name,
        score: parseFloat(s.score),
        exam_date: s.exam_date.toISOString().split('T')[0]
      })),
      flags: flags.map(f => ({
        id: f.id,
        type: f.type,
        severity: f.severity,
        note: f.note,
        status: f.status,
        created_at: f.created_at.toISOString().split('T')[0]
      }))
    });

  } catch (error) {
    console.error('Error generating report data:', error);
    res.status(500).json({ message: 'Server error generating report.' });
  }
});

module.exports = router;
