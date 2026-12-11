const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'inventar-dev-secret-change-me';

const catalogPath = path.join(__dirname, 'data', 'catalog.json');
const seedCatalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: false
});

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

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
        catalog JSONB DEFAULT '[]',
        sections JSONB DEFAULT '[]',
        meta JSONB DEFAULT '{}',
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT single_row CHECK (id = 1)
      );

      CREATE TABLE IF NOT EXISTS apartments (
        number VARCHAR(50) PRIMARY KEY,
        section VARCHAR(100),
        items JSONB DEFAULT '{}',
        comments TEXT,
        last_modified TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        last_modified_by VARCHAR(100)
      );
    `);

    const existing = await pool.query('SELECT id FROM config WHERE id = 1');
    if (existing.rows.length === 0) {
      await pool.query(
        `INSERT INTO config (id, catalog, sections, meta)
         VALUES (1, $1, $2, $3)`,
        [
          JSON.stringify(seedCatalog.items),
          JSON.stringify(seedCatalog.sections || []),
          JSON.stringify({
            templateSheet: seedCatalog.templateSheet,
            templateLabel: seedCatalog.templateLabel,
            categories: seedCatalog.categories
          })
        ]
      );
    }

    const aptCount = await pool.query('SELECT COUNT(*) FROM apartments');
    if (parseInt(aptCount.rows[0].count, 10) === 0 && Array.isArray(seedCatalog.apartments)) {
      for (const apt of seedCatalog.apartments) {
        await pool.query(
          `INSERT INTO apartments (number, section, items, comments, last_modified_by)
           VALUES ($1, $2, '{}', '', 'seed')
           ON CONFLICT (number) DO NOTHING`,
          [apt.number, apt.section || '']
        );
      }
      console.log(`Seeded ${seedCatalog.apartments.length} apartments`);
    }

    console.log('Inventar database initialized');
  } catch (error) {
    console.error('Database initialization error:', error);
  }
}

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Invalid token' });
    req.user = user;
    next();
  });
}

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'inventar',
    cacheBust: process.env.CACHE_BUST || null,
    timestamp: new Date().toISOString()
  });
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }

    const userCountResult = await pool.query('SELECT COUNT(*) FROM users');
    const userCount = parseInt(userCountResult.rows[0].count, 10);

    if (userCount === 0) {
      const hashedPassword = await bcrypt.hash(password, 10);
      await pool.query(
        'INSERT INTO users (username, password) VALUES ($1, $2)',
        [username, hashedPassword]
      );
      const token = jwt.sign({ username }, JWT_SECRET, { expiresIn: '7d' });
      return res.json({ token, username, message: 'First user created successfully' });
    }

    const result = await pool.query('SELECT * FROM users WHERE username = $1', [username]);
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

app.get('/api/config', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT catalog, sections, meta FROM config WHERE id = 1');
    const row = result.rows[0] || { catalog: [], sections: [], meta: {} };
    res.json({
      catalog: row.catalog || [],
      sections: row.sections || [],
      meta: row.meta || {}
    });
  } catch (error) {
    console.error('Get config error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/config', authenticateToken, async (req, res) => {
  try {
    const { catalog, sections, meta } = req.body;
    await pool.query(
      `UPDATE config
       SET catalog = $1, sections = $2, meta = COALESCE($3, meta), updated_at = CURRENT_TIMESTAMP
       WHERE id = 1`,
      [
        JSON.stringify(catalog || []),
        JSON.stringify(sections || []),
        meta ? JSON.stringify(meta) : null
      ]
    );
    res.json({ success: true });
  } catch (error) {
    console.error('Update config error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/config/reset-catalog', authenticateToken, async (req, res) => {
  try {
    await pool.query(
      `UPDATE config
       SET catalog = $1,
           sections = $2,
           meta = $3,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = 1`,
      [
        JSON.stringify(seedCatalog.items),
        JSON.stringify(seedCatalog.sections || []),
        JSON.stringify({
          templateSheet: seedCatalog.templateSheet,
          templateLabel: seedCatalog.templateLabel,
          categories: seedCatalog.categories
        })
      ]
    );
    res.json({ success: true, count: seedCatalog.items.length });
  } catch (error) {
    console.error('Reset catalog error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/users', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT username, created_at FROM users ORDER BY username');
    res.json(result.rows);
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/users', authenticateToken, async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }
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

app.get('/api/apartments', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT number, section, items, comments, last_modified, last_modified_by
      FROM apartments
      ORDER BY number
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Get apartments error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/apartments/:number', authenticateToken, async (req, res) => {
  try {
    const { number } = req.params;
    const result = await pool.query('SELECT * FROM apartments WHERE number = $1', [number]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Apartment not found' });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get apartment error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/apartments/:number', authenticateToken, async (req, res) => {
  try {
    const { number } = req.params;
    const { section, items, comments } = req.body;
    const username = req.user.username;
    await pool.query(`
      INSERT INTO apartments (number, section, items, comments, last_modified, last_modified_by)
      VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP, $5)
      ON CONFLICT (number)
      DO UPDATE SET
        section = $2,
        items = $3,
        comments = $4,
        last_modified = CURRENT_TIMESTAMP,
        last_modified_by = $5
    `, [number, section || '', JSON.stringify(items || {}), comments || '', username]);
    res.json({ success: true });
  } catch (error) {
    console.error('Update apartment error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

app.patch('/api/apartments/:oldNumber/rename', authenticateToken, async (req, res) => {
  try {
    const { oldNumber } = req.params;
    const { newNumber } = req.body;
    const username = req.user.username;
    if (!newNumber || !String(newNumber).trim()) {
      return res.status(400).json({ error: 'New apartment number is required' });
    }
    const oldApt = await pool.query('SELECT * FROM apartments WHERE number = $1', [oldNumber]);
    if (oldApt.rows.length === 0) {
      return res.status(404).json({ error: 'Apartment not found' });
    }
    const trimmed = String(newNumber).trim();
    const newApt = await pool.query('SELECT * FROM apartments WHERE number = $1', [trimmed]);
    if (newApt.rows.length > 0) {
      return res.status(409).json({ error: 'An apartment with this number already exists' });
    }
    await pool.query(`
      UPDATE apartments
      SET number = $1, last_modified = CURRENT_TIMESTAMP, last_modified_by = $2
      WHERE number = $3
    `, [trimmed, username, oldNumber]);
    res.json({ success: true, newNumber: trimmed });
  } catch (error) {
    console.error('Rename apartment error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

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

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, async () => {
  console.log(`Inventar server running on port ${PORT}`);
  await initDatabase();
});
