const express = require('express');
const cors = require('cors');
const path = require('path');
const { db } = require('./db');

const signalsRouter = require('./routes/signals');
const scoreRoutesRouter = require('./routes/score');
const escortsRouter = require('./routes/escorts');
const cowalkRouter = require('./routes/cowalk');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve static files from '../client' with no-cache for instant development updates
app.use(express.static(path.join(__dirname, '../client'), {
  etag: false,
  maxAge: 0,
  setHeaders: (res) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  }
}));

// Config endpoint for client tokens
app.get('/api/config', (req, res) => {
  res.json({
    mapboxToken: process.env.MAPBOX_TOKEN || '',
  });
});

// API Routes
app.use('/api/signals', signalsRouter);
app.use('/api/score-routes', scoreRoutesRouter);
app.use('/api/escorts', escortsRouter);
app.use('/api/cowalk', cowalkRouter);

// Return 404 for unmatched API routes
app.all('/api/*', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// Root route for UI
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/index.html'));
});

// Graceful shutdown — close SQLite before process exit to prevent
// better-sqlite3 assertion crash on Node v24
function shutdown() {
  try { db.close(); } catch (e) { /* already closed */ }
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// Start server if not running in a serverless environment
if (process.env.NODE_ENV !== 'production' || !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`Server started. Listening on http://localhost:${PORT}`);
    console.log(`Using database at ${db.name}`);
  });
}

module.exports = app;
