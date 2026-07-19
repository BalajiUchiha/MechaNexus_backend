import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import pool from './config/db.js';
import authRoutes from './routes/auth.routes.js';
import profileRoutes from './routes/profile.routes.js';
import studentRoutes from './routes/student.routes.js';
import advisorRoutes from './routes/advisor.routes.js';
import hodRoutes from './routes/hod.routes.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS with configurations
app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true,
}));

app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api', profileRoutes);
app.use('/api', studentRoutes);
app.use('/api', advisorRoutes);
app.use('/api', hodRoutes);



// API Health Check & Database connection test
app.get('/api/health', async (req, res) => {
  try {
    // Simple query to verify database connection pool
    const result = await pool.query('SELECT NOW()');
    res.json({
      status: 'UP',
      timestamp: new Date(),
      database: 'CONNECTED',
      dbTime: result.rows[0].now,
    });
  } catch (error) {
    console.error('Health check failed', error);
    res.status(500).json({
      status: 'DOWN',
      timestamp: new Date(),
      database: 'ERROR',
      error: error.message,
    });
  }
});

// Default 404 Route
app.use((req, res, next) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Global Error Handler Middleware
app.use((err, req, res, next) => {
  console.error('Unhandled Error:', err.stack);
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
  });
});

app.listen(PORT, () => {
  console.log(`Mecha Nexus V3 Backend running on port ${PORT}`);
});
