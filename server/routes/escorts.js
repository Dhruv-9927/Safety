const express = require('express');
const router = express.Router();
const { stmts } = require('../db');

// GET /api/escorts/:sessionId
router.get('/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  try {
    const contacts = stmts.selectEscorts.all(sessionId);
    res.json(contacts);
  } catch (error) {
    console.error('Error fetching escorts:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/escorts
router.post('/', (req, res) => {
  const { session_id, name, phone } = req.body;

  if (!session_id || !name || !phone) {
    return res.status(400).json({ error: 'session_id, name, and phone are required' });
  }

  try {
    const info = stmts.insertEscort.run(session_id, name, phone);
    res.status(201).json({ id: info.lastInsertRowid, session_id, name, phone });
  } catch (error) {
    console.error('Error creating escort:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/escorts/:id
router.delete('/:id', (req, res) => {
  const { id } = req.params;

  try {
    stmts.deleteEscort.run(id);
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting escort:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
