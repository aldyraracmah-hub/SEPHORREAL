const express = require('express');
const db = require('./db');

const router = express.Router();

// GET /api/kategori — daftar kategori (dipakai dropdown di halaman admin)
router.get('/', async (_req, res) => {
  try {
    const { rows } = await db.query('SELECT id, nama_kategori FROM kategori ORDER BY id');
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
});

module.exports = router;
