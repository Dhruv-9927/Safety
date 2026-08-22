const express = require('express');
const router = express.Router();
const {
  db,
  insertSignal,
  logMicroPulse,
  getAllSafeHavens,
  getStats,
} = require('../db');

// POST /api/signals (Anonymous Discomfort & Incident Logging with Proof-of-Walk verification)
router.post('/', (req, res) => {
  const { lat, lng, light_tag, severity, note, user_lat, user_lng } = req.body;

  if (typeof lat !== 'number' || typeof lng !== 'number') {
    return res.status(400).json({ error: 'lat and lng must be numbers' });
  }

  if (!['well_lit', 'dim', 'dark'].includes(light_tag)) {
    return res.status(400).json({ error: 'Invalid light_tag' });
  }

  if (!['discomfort', 'incident'].includes(severity)) {
    return res.status(400).json({ error: 'Invalid severity' });
  }

  // Proof-of-Walk Anti-Spam Check
  let proofVerified = true;
  if (typeof user_lat === 'number' && typeof user_lng === 'number') {
    const dLat = Math.abs(lat - user_lat);
    const dLng = Math.abs(lng - user_lng);
    if (dLat > 0.05 || dLng > 0.05) {
      proofVerified = false;
    }
  }

  try {
    const newSignal = insertSignal({
      lat,
      lng,
      light_tag,
      severity,
      note,
      proof_of_walk_verified: proofVerified,
    });
    res.status(201).json({ ...newSignal, proof_of_walk_verified: proofVerified });
  } catch (error) {
    console.error('Error inserting signal:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/signals/stats
router.get('/stats', (req, res) => {
  try {
    const stats = getStats();
    res.json(stats);
  } catch (error) {
    console.error('Error fetching stats:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/signals/havens (Fetch Safe Havens & Medical Centres for map display)
router.get('/havens', (req, res) => {
  try {
    const havens = getAllSafeHavens();
    res.json(havens);
  } catch (error) {
    console.error('Error fetching Safe Havens:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/signals/micropulse (1-Tap Post-Walk Micro-Pulse)
router.post('/micropulse', (req, res) => {
  const { lat, lng, route_name, felt_safe, lux_reading } = req.body;
  if (!felt_safe) {
    return res.status(400).json({ error: 'felt_safe rating is required' });
  }

  try {
    const result = logMicroPulse({
      lat: lat || 17.4455,
      lng: lng || 78.3489,
      route_name: route_name || 'Walk Route',
      felt_safe,
      lux_reading,
    });
    res.json({ success: true, pulse: result });
  } catch (error) {
    console.error('Error logging micropulse:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
