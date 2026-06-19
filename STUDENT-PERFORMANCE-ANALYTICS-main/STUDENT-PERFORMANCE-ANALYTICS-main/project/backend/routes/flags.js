const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');

// @route   GET /api/flags
// @desc    Get all active intervention flags (Teachers get all; Students get their own)
router.get('/', verifyToken, async (req, res) => {
  const currentUser = req.user;

  try {
    let flags;
    if (currentUser.role === 'teacher') {
      // Teachers see all flags with student name and class name
      const queryStr = `
        SELECT f.*, s.class_name, u.name as student_name
        FROM flags f
        JOIN students s ON f.student_id = s.id
        JOIN users u ON s.user_id = u.id
        ORDER BY f.created_at DESC
      `;
      flags = await db.query(queryStr, []);
    } else {
      // Students see only their own active flags
      const studentProfile = await db.query('SELECT id FROM students WHERE user_id = ?', [currentUser.id]);
      if (studentProfile.length === 0) {
        return res.status(404).json({ message: 'Student profile not found.' });
      }
      
      const queryStr = `
        SELECT f.* 
        FROM flags f
        WHERE f.student_id = ? AND f.status = 'active'
        ORDER BY f.created_at DESC
      `;
      flags = await db.query(queryStr, [studentProfile[0].id]);
    }

    res.json(flags);
  } catch (error) {
    console.error('Error fetching flags:', error);
    res.status(500).json({ message: 'Server error fetching flags.' });
  }
});

// @route   PATCH /api/flags/:id
// @desc    Resolve a flag or update its note (Teacher only)
router.patch('/:id', verifyToken, requireRole('teacher'), async (req, res) => {
  const flagId = parseInt(req.params.id);
  const { note, status } = req.body;

  if (!note && !status) {
    return res.status(400).json({ message: 'Please provide status or note to update.' });
  }

  try {
    // Check if flag exists
    const flags = await db.query('SELECT * FROM flags WHERE id = ?', [flagId]);
    if (flags.length === 0) {
      return res.status(404).json({ message: 'Flag not found.' });
    }

    const currentFlag = flags[0];
    const finalStatus = status || currentFlag.status;
    const finalNote = note !== undefined ? note : currentFlag.note;

    if (finalStatus !== 'active' && finalStatus !== 'resolved') {
      return res.status(400).json({ message: 'Invalid status. Must be active or resolved.' });
    }

    await db.query(
      'UPDATE flags SET status = ?, note = ? WHERE id = ?',
      [finalStatus, finalNote, flagId]
    );

    res.json({
      message: 'Flag updated successfully.',
      flag: {
        id: flagId,
        status: finalStatus,
        note: finalNote
      }
    });
  } catch (error) {
    console.error('Error updating flag:', error);
    res.status(500).json({ message: 'Server error updating flag.' });
  }
});

module.exports = router;
