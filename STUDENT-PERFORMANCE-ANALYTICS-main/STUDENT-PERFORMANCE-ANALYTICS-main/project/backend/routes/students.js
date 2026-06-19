const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');

// Helper to calculate percentile
function calculatePercentile(score, allScores) {
  if (allScores.length === 0) return 100;
  if (allScores.length === 1) return 100;
  
  // Sort scores ascending
  const sorted = [...allScores].sort((a, b) => a - b);
  const count = sorted.filter(s => s < score).length;
  const equals = sorted.filter(s => s === score).length;
  
  // Percentile formula: (count + 0.5 * equals) / total * 100
  const percentile = ((count + 0.5 * equals) / sorted.length) * 100;
  return Math.round(percentile);
}

// Helper to calculate predicted next score
function predictNextScore(lastScores) {
  if (lastScores.length === 0) return null;
  if (lastScores.length === 1) return lastScores[0];
  if (lastScores.length === 2) {
    return (lastScores[0] * 0.6) + (lastScores[1] * 0.4);
  }
  // 3 or more scores: weight 50% most recent, 30% second, 20% third
  return (lastScores[0] * 0.5) + (lastScores[1] * 0.3) + (lastScores[2] * 0.2);
}

// @route   GET /api/students/:id/performance
// @desc    Get detailed student performance data for dashboard (accessible by Student themselves or any Teacher)
router.get('/:id/performance', verifyToken, async (req, res) => {
  const studentId = parseInt(req.params.id);
  const currentUser = req.user;

  try {
    // 1. Get Student profile details
    const studentProfileQuery = `
      SELECT s.*, u.name, u.email 
      FROM students s 
      JOIN users u ON s.user_id = u.id 
      WHERE s.id = ?
    `;
    const students = await db.query(studentProfileQuery, [studentId]);
    if (students.length === 0) {
      return res.status(404).json({ message: 'Student profile not found.' });
    }
    const student = students[0];

    // Auth Guard: Student can only view their own performance. Teacher can view any student.
    if (currentUser.role === 'student') {
      const studentUser = await db.query('SELECT id FROM users WHERE email = ?', [currentUser.email]);
      if (studentUser.length === 0 || student.user_id !== studentUser[0].id) {
        return res.status(403).json({ message: 'Access denied. You can only view your own performance.' });
      }
    }

    const enrolledSubjects = JSON.parse(student.enrolled_subjects || '[]');

    // 2. Fetch all scores for this student
    const scoresQuery = `
      SELECT s.*, sub.name as subject_name 
      FROM scores s
      JOIN subjects sub ON s.subject_id = sub.id
      WHERE s.student_id = ?
      ORDER BY s.exam_date ASC
    `;
    const studentScores = await db.query(scoresQuery, [studentId]);

    // 3. GPA Trend (Average score per exam date across all subjects, over the last 5 exam dates)
    const scoresByDate = {};
    studentScores.forEach(score => {
      const dateStr = score.exam_date.toISOString().split('T')[0];
      if (!scoresByDate[dateStr]) {
        scoresByDate[dateStr] = [];
      }
      scoresByDate[dateStr].push(parseFloat(score.score));
    });

    const uniqueDates = Object.keys(scoresByDate).sort((a, b) => new Date(a) - new Date(b));
    const last5Dates = uniqueDates.slice(-5);
    const gpaTrend = last5Dates.map(date => {
      const dayScores = scoresByDate[date];
      const avg = dayScores.reduce((sum, s) => sum + s, 0) / dayScores.length;
      return {
        date,
        gpa: parseFloat(avg.toFixed(2))
      };
    });

    // 4. Subject-wise Scores, Grade Prediction, and Peer Comparison
    const subjectWiseData = [];
    const predictions = [];
    const peerComparison = [];

    // Fetch all scores in the system to calculate averages and percentiles
    const allSystemScores = await db.query('SELECT * FROM scores', []);

    for (const subId of enrolledSubjects) {
      const subject = await db.query('SELECT name FROM subjects WHERE id = ?', [subId]);
      if (subject.length === 0) continue;
      const subName = subject[0].name;

      // Filter student scores for this subject, sorted by date DESC for predictions
      const subScores = studentScores
        .filter(s => s.subject_id === subId)
        .sort((a, b) => new Date(b.exam_date) - new Date(a.exam_date));

      const latestScoreObj = subScores[0];
      const latestScore = latestScoreObj ? parseFloat(latestScoreObj.score) : 0;

      // Subject-wise Scores list (latest score)
      subjectWiseData.push({
        subject_id: subId,
        subject: subName,
        score: latestScore,
        hasScores: subScores.length > 0
      });

      // Grade Prediction (weighted average of last 3 exams)
      const last3Scores = subScores.slice(0, 3).map(s => parseFloat(s.score));
      const predictedScore = predictNextScore(last3Scores);
      predictions.push({
        subject_id: subId,
        subject: subName,
        predicted: predictedScore !== null ? parseFloat(predictedScore.toFixed(2)) : null,
        passingMark: 60,
        isBelowPassing: predictedScore !== null && predictedScore < 60
      });

      // Peer Comparison (Student latest score vs Class average on latest date)
      if (latestScoreObj) {
        const latestExamDateStr = latestScoreObj.exam_date.toISOString().split('T')[0];
        
        // Find all scores in this subject on the latest exam date
        const classScoresOnLatestDate = allSystemScores
          .filter(s => s.subject_id === subId && s.exam_date.toISOString().split('T')[0] === latestExamDateStr)
          .map(s => parseFloat(s.score));

        const classAverage = classScoresOnLatestDate.reduce((sum, s) => sum + s, 0) / classScoresOnLatestDate.length;
        const percentile = calculatePercentile(latestScore, classScoresOnLatestDate);
        
        peerComparison.push({
          subject_id: subId,
          subject: subName,
          studentScore: latestScore,
          classAverage: parseFloat(classAverage.toFixed(2)),
          percentile,
          percentileRankText: `Top ${Math.max(1, 100 - percentile)}% in ${subName}`
        });
      } else {
        peerComparison.push({
          subject_id: subId,
          subject: subName,
          studentScore: 0,
          classAverage: 0,
          percentile: 0,
          percentileRankText: 'No exams recorded'
        });
      }
    }

    // 5. Flags (Focus Areas for student)
    const flags = await db.query('SELECT * FROM flags WHERE student_id = ? AND status = "active"', [studentId]);

    // Compile entire packet
    res.json({
      student: {
        id: student.id,
        name: student.name,
        email: student.email,
        class_name: student.class_name,
        attendance_pct: parseFloat(student.attendance_pct),
        academic_year: student.academic_year,
        photo_url: student.photo_url
      },
      gpaTrend,
      subjectScores: subjectWiseData,
      predictions,
      peerComparison,
      flags: flags.map(f => ({
        id: f.id,
        type: f.type,
        severity: f.severity,
        note: f.note,
        created_at: f.created_at
      }))
    });

  } catch (error) {
    console.error('Error fetching student performance details:', error);
    res.status(500).json({ message: 'Server error fetching student performance.' });
  }
});

module.exports = router;
