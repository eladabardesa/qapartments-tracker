const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Database connection
// Railway internal postgres doesn't use SSL
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: false
});

// Middleware
app.use(cors());
app.use(express.json());

// Serve static files from public directory
app.use(express.static('public'));

// Initialize database tables
async function initDatabase() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(100) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS config (
        id INTEGER PRIMARY KEY DEFAULT 1,
        devices JSONB DEFAULT '[]',
        sections JSONB DEFAULT '[]',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT single_row CHECK (id = 1)
      );

      CREATE TABLE IF NOT EXISTS apartments (
        number VARCHAR(50) PRIMARY KEY,
        section VARCHAR(100),
        devices JSONB DEFAULT '{}',
        comments TEXT,
        last_modified TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        last_modified_by VARCHAR(100)
      );

      -- Insert default config if not exists
      INSERT INTO config (id, devices, sections)
      VALUES (1, '["TV", "Refrigerator", "Microwave", "Coffee Maker", "Hair Dryer", "Iron", "Kettle", "Toaster", "Lamp (Bedside)", "Lamp (Desk)", "Air Conditioner Remote", "Phone Charger"]', '[]')
      ON CONFLICT (id) DO NOTHING;
    `);
    console.log('Database initialized successfully');
  } catch (error) {
    console.error('Database initialization error:', error);
  }
}

// Auth middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid token' });
    }
    req.user = user;
    next();
  });
}

// Routes

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Auth: Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }

    // Check if any users exist
    const userCountResult = await pool.query('SELECT COUNT(*) FROM users');
    const userCount = parseInt(userCountResult.rows[0].count);

    if (userCount === 0) {
      // First user - create account
      const hashedPassword = await bcrypt.hash(password, 10);
      await pool.query(
        'INSERT INTO users (username, password) VALUES ($1, $2)',
        [username, hashedPassword]
      );

      const token = jwt.sign({ username }, JWT_SECRET, { expiresIn: '7d' });
      return res.json({
        token,
        username,
        message: 'First user created successfully'
      });
    }

    // Existing users - validate credentials
    const result = await pool.query(
      'SELECT * FROM users WHERE username = $1',
      [username]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password);

    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign({ username }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, username });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get config (devices & sections)
app.get('/api/config', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT devices, sections FROM config WHERE id = 1');
    res.json(result.rows[0] || { devices: [], sections: [] });
  } catch (error) {
    console.error('Get config error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Update config
app.put('/api/config', authenticateToken, async (req, res) => {
  try {
    const { devices, sections } = req.body;
    
    await pool.query(
      'UPDATE config SET devices = $1, sections = $2, updated_at = CURRENT_TIMESTAMP WHERE id = 1',
      [JSON.stringify(devices || []), JSON.stringify(sections || [])]
    );

    res.json({ success: true });
  } catch (error) {
    console.error('Update config error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all users (for admin panel)
app.get('/api/users', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT username, created_at FROM users ORDER BY username');
    res.json(result.rows);
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Add user
app.post('/api/users', authenticateToken, async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }

    // Check if user exists
    const existing = await pool.query('SELECT username FROM users WHERE username = $1', [username]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Username already exists' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await pool.query(
      'INSERT INTO users (username, password) VALUES ($1, $2)',
      [username, hashedPassword]
    );

    res.json({ success: true, username });
  } catch (error) {
    console.error('Add user error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete user
app.delete('/api/users/:username', authenticateToken, async (req, res) => {
  try {
    const { username } = req.params;

    if (username === req.user.username) {
      return res.status(400).json({ error: 'Cannot delete your own account' });
    }

    await pool.query('DELETE FROM users WHERE username = $1', [username]);
    res.json({ success: true });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all apartments
app.get('/api/apartments', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT number, section, devices, comments, last_modified, last_modified_by
      FROM apartments
      ORDER BY number
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Get apartments error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get single apartment
app.get('/api/apartments/:number', authenticateToken, async (req, res) => {
  try {
    const { number } = req.params;
    const result = await pool.query(
      'SELECT * FROM apartments WHERE number = $1',
      [number]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Apartment not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get apartment error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Create or update apartment
app.put('/api/apartments/:number', authenticateToken, async (req, res) => {
  try {
    const { number } = req.params;
    const { section, devices, comments } = req.body;
    const username = req.user.username;

    await pool.query(`
      INSERT INTO apartments (number, section, devices, comments, last_modified, last_modified_by)
      VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP, $5)
      ON CONFLICT (number)
      DO UPDATE SET
        section = $2,
        devices = $3,
        comments = $4,
        last_modified = CURRENT_TIMESTAMP,
        last_modified_by = $5
    `, [number, section || '', JSON.stringify(devices || {}), comments || '', username]);

    res.json({ success: true });
  } catch (error) {
    console.error('Update apartment error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Rename apartment (change number)
app.patch('/api/apartments/:oldNumber/rename', authenticateToken, async (req, res) => {
  try {
    const { oldNumber } = req.params;
    const { newNumber } = req.body;
    const username = req.user.username;

    if (!newNumber || newNumber.trim() === '') {
      return res.status(400).json({ error: 'New apartment number is required' });
    }

    // Check if old apartment exists
    const oldApt = await pool.query('SELECT * FROM apartments WHERE number = $1', [oldNumber]);
    if (oldApt.rows.length === 0) {
      return res.status(404).json({ error: 'Apartment not found' });
    }

    // Check if new number already exists
    const newApt = await pool.query('SELECT * FROM apartments WHERE number = $1', [newNumber.trim()]);
    if (newApt.rows.length > 0) {
      return res.status(409).json({ error: 'An apartment with this number already exists' });
    }

    // Update the apartment number
    await pool.query(`
      UPDATE apartments 
      SET number = $1, last_modified = CURRENT_TIMESTAMP, last_modified_by = $2
      WHERE number = $3
    `, [newNumber.trim(), username, oldNumber]);

    res.json({ success: true, newNumber: newNumber.trim() });
  } catch (error) {
    console.error('Rename apartment error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Delete apartment
app.delete('/api/apartments/:number', authenticateToken, async (req, res) => {
  try {
    const { number } = req.params;
    await pool.query('DELETE FROM apartments WHERE number = $1', [number]);
    res.json({ success: true });
  } catch (error) {
    console.error('Delete apartment error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Catch-all route to serve index.html for client-side routing
app.get('*', (req, res) => {
  res.sendFile(__dirname + '/public/index.html');
});

// Start server
app.listen(PORT, async () => {
  console.log(`Server running on port ${PORT}`);
  await initDatabase();
});
