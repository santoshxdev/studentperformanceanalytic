const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');
require('dotenv').config();

// Helper to generate token
const generateToken = (user) => {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET || 'supersecretjwtkeyforstudenttracker123',
    { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
  );
};

// @route   POST /api/auth/register
// @desc    Register a new teacher or student
router.post('/register', async (req, res) => {
  const { name, email, password, role, className, academicYear } = req.body;

  // Basic validation
  if (!name || !email || !password || !role) {
    return res.status(400).json({ message: 'Please enter all required fields.' });
  }

  if (role !== 'teacher' && role !== 'student') {
    return res.status(400).json({ message: 'Invalid role. Must be teacher or student.' });
  }

  try {
    // Check if user exists
    const existingUsers = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existingUsers.length > 0) {
      return res.status(400).json({ message: 'User already exists with this email.' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Insert user
    const userResult = await db.query(
      'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
      [name, email, hashedPassword, role]
    );
    const userId = userResult.insertId;

    let studentProfile = null;

    // If role is student, create student profile
    if (role === 'student') {
      const cls = className || 'Grade 10-A';
      const year = academicYear || '2025-2026';
      
      const studentResult = await db.query(
        'INSERT INTO students (user_id, class_name, attendance_pct, enrolled_subjects, academic_year, photo_url) VALUES (?, ?, ?, ?, ?, ?)',
        [userId, cls, 100.00, JSON.stringify([]), year, '']
      );
      
      studentProfile = {
        id: studentResult.insertId,
        class_name: cls,
        attendance_pct: 100.00,
        enrolled_subjects: [],
        academic_year: year
      };
    }

    const user = { id: userId, name, email, role };
    const token = generateToken(user);

    res.status(201).json({
      token,
      user: {
        ...user,
        studentProfile
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ message: 'Server error during registration.' });
  }
});

// @route   POST /api/auth/login
// @desc    Authenticate user & get token
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Please enter all fields.' });
  }

  try {
    // Find user
    const users = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    if (users.length === 0) {
      return res.status(400).json({ message: 'Invalid credentials.' });
    }

    const user = users[0];

    // Check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid credentials.' });
    }

    let studentProfile = null;
    if (user.role === 'student') {
      const profiles = await db.query('SELECT * FROM students WHERE user_id = ?', [user.id]);
      if (profiles.length > 0) {
        const p = profiles[0];
        studentProfile = {
          ...p,
          enrolled_subjects: JSON.parse(p.enrolled_subjects || '[]')
        };
      }
    }

    const token = generateToken(user);

    // Don't return password
    delete user.password;

    res.json({
      token,
      user: {
        ...user,
        studentProfile
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Server error during login.' });
  }
});

// @route   GET /api/auth/me
// @desc    Get current user profile
router.get('/me', verifyToken, async (req, res) => {
  try {
    const user = req.user;
    let studentProfile = null;

    if (user.role === 'student') {
      const profiles = await db.query('SELECT * FROM students WHERE user_id = ?', [user.id]);
      if (profiles.length > 0) {
        const p = profiles[0];
        studentProfile = {
          ...p,
          enrolled_subjects: JSON.parse(p.enrolled_subjects || '[]')
        };
      }
    }

    res.json({
      user: {
        ...user,
        studentProfile
      }
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ message: 'Server error.' });
  }
});

module.exports = router;
