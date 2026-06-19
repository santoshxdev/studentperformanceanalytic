const express = require('express');
const cors = require('cors');
const { initializeDatabase, isMock } = require('./config/db');
const { seedDatabase } = require('./config/seed');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Request logger middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Import routes
const authRoutes = require('./routes/auth');
const studentRoutes = require('./routes/students');
const scoreRoutes = require('./routes/scores');
const flagRoutes = require('./routes/flags');
const reportRoutes = require('./routes/reports');
const adminRoutes = require('./routes/admin');

// Mount routes
app.use('/api/auth', authRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/scores', scoreRoutes);
app.use('/api/flags', flagRoutes);
app.use('/api/report', reportRoutes);
app.use('/api/admin', adminRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date() });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err);
  res.status(500).json({ message: 'Internal Server Error. Please contact support.' });
});

// Initialize DB and start server
async function startServer() {
  try {
    await initializeDatabase();

    // Run schema creation + seed data (no-op if mock mode or data already exists)
    await seedDatabase();

    app.listen(PORT, () => {
      const mode = isMock() ? '📁 JSON file (Mock mode — MySQL not connected)' : '🗄️  MySQL database';
      console.log(`===================================================`);
      console.log(`  School Performance Backend running on port ${PORT}`);
      console.log(`  Database: ${mode}`);
      console.log(`  Health Check: http://localhost:${PORT}/api/health`);
      console.log(`===================================================`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
