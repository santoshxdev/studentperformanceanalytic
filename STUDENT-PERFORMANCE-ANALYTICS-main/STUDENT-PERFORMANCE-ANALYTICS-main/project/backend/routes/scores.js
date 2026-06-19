const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');

// @route   POST /api/scores
// @desc    Record student score & trigger auto-flag checks (Teacher only)
router.post('/', verifyToken, requireRole('teacher'), async (req, res) => {
  const { student_id, subject_id, score, exam_date } = req.body;

  // Form validation
  if (!student_id || !subject_id || score === undefined || !exam_date) {
    return res.status(400).json({ message: 'Please provide student_id, subject_id, score, and exam_date.' });
  }

  const scoreNum = parseFloat(score);
  if (isNaN(scoreNum) || scoreNum < 0 || scoreNum > 100) {
    return res.status(400).json({ message: 'Score must be a number between 0 and 100.' });
  }

  try {
    // 1. Verify student exists
    const students = await db.query('SELECT * FROM students WHERE id = ?', [student_id]);
    if (students.length === 0) {
      return res.status(404).json({ message: 'Student not found.' });
    }
    const student = students[0];

    // 2. Verify subject exists
    const subjects = await db.query('SELECT name FROM subjects WHERE id = ?', [subject_id]);
    if (subjects.length === 0) {
      return res.status(404).json({ message: 'Subject not found.' });
    }
    const subjectName = subjects[0].name;

    // 3. Insert new score
    const result = await db.query(
      'INSERT INTO scores (student_id, subject_id, score, exam_date) VALUES (?, ?, ?, ?)',
      [student_id, subject_id, scoreNum, exam_date]
    );

    // 4. Trigger Auto-Flag checks
    const flagsCreated = [];

    // --- Check A: Academic Score Drop (15%+) ---
    // Fetch the previous score in this subject (by exam_date)
    const prevScores = await db.query(
      'SELECT score, exam_date FROM scores WHERE student_id = ? AND subject_id = ? AND exam_date < ? ORDER BY exam_date DESC LIMIT 1',
      [student_id, subject_id, exam_date]
    );

    if (prevScores.length > 0) {
      const prevScore = parseFloat(prevScores[0].score);
      const newScore = scoreNum;
      
      if (newScore < prevScore) {
        const dropPct = (prevScore - newScore) / prevScore;
        
        if (dropPct >= 0.15) {
          // Calculate severity
          let severity = 'Watch';
          if (dropPct >= 0.30) severity = 'Critical';
          else if (dropPct >= 0.20) severity = 'At Risk';

          const pctText = (dropPct * 100).toFixed(2);
          const noteText = `Academic drop detected in ${subjectName}. Exam score dropped from ${prevScore.toFixed(2)}% to ${newScore.toFixed(2)}% (-${pctText}% drop).`;

          // Check if there is already an identical active flag to avoid spamming
          const activeFlags = await db.query(
            'SELECT id FROM flags WHERE student_id = ? AND type = "academic" AND status = "active" AND note LIKE ?',
            [student_id, `%${subjectName}%`]
          );

          if (activeFlags.length === 0) {
            const flagRes = await db.query(
              'INSERT INTO flags (student_id, type, severity, note, status) VALUES (?, ?, ?, ?, ?)',
              [student_id, 'academic', severity, noteText, 'active']
            );
            flagsCreated.push({ id: flagRes.insertId, type: 'academic', severity, note: noteText });
          }
        }
      }
    }

    // --- Check B: Low Attendance (< 75%) ---
    const attendance = parseFloat(student.attendance_pct);
    if (attendance < 75.0) {
      let severity = 'Watch';
      if (attendance < 60.0) severity = 'Critical';
      else if (attendance < 70.0) severity = 'At Risk';

      const noteText = `Attendance is ${attendance.toFixed(2)}%, which is below the safe threshold of 75.00%.`;

      // Check for active attendance flag
      const activeAttendanceFlags = await db.query(
        'SELECT id FROM flags WHERE student_id = ? AND type = "attendance" AND status = "active"',
        [student_id]
      );

      if (activeAttendanceFlags.length === 0) {
        const flagRes = await db.query(
          'INSERT INTO flags (student_id, type, severity, note, status) VALUES (?, ?, ?, ?, ?)',
          [student_id, 'attendance', severity, noteText, 'active']
        );
        flagsCreated.push({ id: flagRes.insertId, type: 'attendance', severity, note: noteText });
      }
    }

    res.status(201).json({
      message: 'Score recorded successfully.',
      score_id: result.insertId,
      flagsCreated
    });
  } catch (error) {
    console.error('Error recording score:', error);
    res.status(500).json({ message: 'Server error recording score.' });
  }
});

module.exports = router;
