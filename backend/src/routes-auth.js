const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('./db');
const { signToken, requireAuth } = require('./auth');

const router = express.Router();
const normRole = (r) => (r === 'penjual' ? 'penjual' : 'pembeli');
const normEmail = (e) => String(e || '').trim().toLowerCase();

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

// POST /api/auth/register  { name, email, password, role }
router.post('/register', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = normEmail(req.body.email);
    const password = String(req.body.password || '');
    const role = normRole(req.body.role);
    if (!name || !email || password.length < 6)
      return res.status(400).json({ error: 'Nama, email, dan kata sandi (min. 6 karakter) wajib diisi.' });

    const dup = await db.query('SELECT id FROM users WHERE email = $1 AND role = $2', [email, role]);
    if (dup.rows.length) return res.status(409).json({ error: 'Email sudah terdaftar.' });

    const hash = await bcrypt.hash(password, 10);
    const r = await db.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id',
      [name, email, hash, role]
    );
    const user = { id: r.rows[0].id, name, email, role };
    res.status(201).json({ token: signToken(user), user: publicUser(user) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
});

// POST /api/auth/login  { email, password, role }
router.post('/login', async (req, res) => {
  try {
    const email = normEmail(req.body.email);
    const role = normRole(req.body.role);
    const { rows } = await db.query('SELECT * FROM users WHERE email = $1 AND role = $2', [email, role]);
    const u = rows[0];
    if (!u) return res.status(404).json({ error: 'Akun belum terdaftar.' });
    if (!(await bcrypt.compare(String(req.body.password || ''), u.password_hash)))
      return res.status(401).json({ error: 'Kata sandi salah.' });
    res.json({ token: signToken(u), user: publicUser(u) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  const { rows } = await db.query('SELECT id, name, email, role FROM users WHERE id = $1', [req.user.id]);
  if (!rows[0]) return res.status(401).json({ error: 'Akun tidak ditemukan.' });
  res.json({ user: rows[0] });
});

// POST /api/auth/password  { oldPassword, newPassword }
router.post('/password', requireAuth, async (req, res) => {
  const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [req.user.id]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(String(req.body.oldPassword || ''), u.password_hash)))
    return res.status(401).json({ error: 'Kata sandi lama tidak cocok.' });
  const newPw = String(req.body.newPassword || '');
  if (newPw.length < 6) return res.status(400).json({ error: 'Kata sandi baru minimal 6 karakter.' });
  await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [await bcrypt.hash(newPw, 10), u.id]);
  res.json({ ok: true });
});

module.exports = router;
