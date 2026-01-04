// backend/server.js
// Express server with SQLite backend for storing waste hotspots.
// - Enables CORS and JSON requests.
// - Creates `hotspots` table automatically if missing.
// - Exposes POST /api/hotspots and GET /api/hotspots.
// - Serves frontend static files from ../frontend.

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const sqlite3 = require('sqlite3').verbose();

// Database file path (created automatically)
const dbPath = path.join(__dirname, 'hotspots.db');
const db = new sqlite3.Database(dbPath);

// Create table if it doesn't exist
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS hotspots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    latitude REAL,
    longitude REAL,
    wasteType TEXT,
    severity TEXT,
    description TEXT,
    createdAt TEXT
  )`);

  // Add imagePath column if it doesn't exist; ignore error if already added
  db.run('ALTER TABLE hotspots ADD COLUMN imagePath TEXT', (err) => {
    // ignore errors (column may already exist)
  });
});

const app = express();

// Middleware
app.use(cors()); // allow cross-origin requests
app.use(express.json()); // parse JSON bodies

// Ensure uploads directory exists and serve it
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

// Multer setup for file uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const safe = Date.now() + '-' + file.originalname.replace(/[^a-zA-Z0-9.\-]/g, '_');
    cb(null, safe);
  }
});
const upload = multer({ storage: storage, limits: { fileSize: 5 * 1024 * 1024 }, fileFilter: function (req, file, cb) {
  if (/^image\//.test(file.mimetype)) cb(null, true);
  else cb(null, false);
}});

// Serve frontend static files and uploaded images
app.use(express.static(path.join(__dirname, '..', 'frontend')));
app.use('/uploads', express.static(uploadsDir));

// POST /api/hotspots - create a new hotspot
// POST /api/hotspots - create a new hotspot (accepts optional file upload 'photo')
app.post('/api/hotspots', upload.single('photo'), (req, res) => {
  // If multipart, fields are in req.body; files in req.file
  const { name } = req.body;
  const latitude = parseFloat(req.body.latitude);
  const longitude = parseFloat(req.body.longitude);
  const wasteType = req.body.wasteType;
  const severity = req.body.severity;
  const description = req.body.description;

  // Basic validation
  if (!name || Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return res.status(400).json({ success: false, error: 'Missing required fields' });
  }

  const createdAt = new Date().toISOString();
  const imagePath = req.file ? `/uploads/${req.file.filename}` : '';

  const stmt = db.prepare(
    'INSERT INTO hotspots (name, latitude, longitude, wasteType, severity, description, createdAt, imagePath) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );

  stmt.run(name, latitude, longitude, wasteType || '', severity || '', description || '', createdAt, imagePath, function (err) {
    if (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json({ success: true, id: this.lastID });
  });

  stmt.finalize();
});

// GET /api/hotspots - return all hotspots
app.get('/api/hotspots', (req, res) => {
  db.all('SELECT * FROM hotspots ORDER BY createdAt DESC', (err, rows) => {
    if (err) {
      return res.status(500).json({ success: false, error: err.message });
    }
    res.json(rows);
  });
});

// DELETE /api/hotspots - delete all hotspots and uploaded files (requires ?confirm=yes)
app.delete('/api/hotspots', (req, res) => {
  if (req.query.confirm !== 'yes') {
    return res.status(400).json({ success: false, error: "To prevent accidental deletion add '?confirm=yes'" });
  }

  db.run('DELETE FROM hotspots', function (err) {
    if (err) {
      return res.status(500).json({ success: false, error: err.message });
    }

    const deleted = this.changes || 0;

    // Remove all files from uploads directory (ignore individual unlink errors)
    fs.readdir(uploadsDir, (readErr, files) => {
      if (readErr || !files || files.length === 0) {
        return res.json({ success: true, deleted, removedFiles: 0 });
      }

      let removed = 0;
      let pending = files.length;
      files.forEach((file) => {
        const p = path.join(uploadsDir, file);
        fs.unlink(p, (unlinkErr) => {
          if (!unlinkErr) removed++;
          pending--;
          if (pending === 0) {
            res.json({ success: true, deleted, removedFiles: removed });
          }
        });
      });
    });
  });
});

// Fallback: serve index.html for SPA routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});