const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('./db');
const { signToken, requireAuth } = require('./auth');

const router = express.Router();
const emailOf = (v) => typeof v === 'string' ? v.trim().toLowerCase() : '';
const validEmail = (e) => e.length <= 150 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const validPassword = (p) => typeof p === 'string' && p.length >= 6 && p.length <= 72;
const validRole = (r) => r === 'pembeli' || r === 'penjual';
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role,
  phone: u.phone || '', address: u.address || '', createdAt: u.created_at });
const SELECT = 'SELECT id, name, email, role, phone, address, created_at FROM users WHERE id = $1';
const handle = (fn) => async (req, res, next) => { try { await fn(req, res); } catch (e) { next(e); } };
router.use((req, res, next) => {
  if (req.method !== 'GET' && (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)))
    return res.status(400).json({ error: 'Body harus berupa objek JSON.' });
  next();
});

router.post('/register', handle(async (req, res) => {
  const { password, role } = req.body;
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const email = emailOf(req.body.email);
  if (name.length < 2 || name.length > 100 || !validEmail(email) || !validPassword(password) || !validRole(role))
    return res.status(400).json({ error: 'Nama, email, kata sandi (6–72 karakter), atau role tidak valid.' });
  try {
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await db.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id',
      [name, email, hash, role]);
    const user = publicUser((await db.query(SELECT, [rows[0].id])).rows[0]);
    res.status(201).json({ token: signToken(user), user });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Email sudah terdaftar untuk role ini.' });
    throw e;
  }
}));

router.post('/login', handle(async (req, res) => {
  const email = emailOf(req.body.email);
  const { password, role } = req.body;

  if (!validEmail(email) || typeof password !== 'string' || !password || !validRole(role))
    return res.status(400).json({ error: 'Email, kata sandi, atau role tidak valid.' });

  const { rows } = await db.query(
    'SELECT id, password_hash FROM users WHERE email = $1 AND role = $2',
    [email, role]
  );

  if (!rows[0])
    return res.status(404).json({
      error: 'Akun belum terdaftar sebagai ' + role + '. Silakan daftar terlebih dahulu.'
    });

  if (!(await bcrypt.compare(password, rows[0].password_hash)))
    return res.status(401).json({ error: 'Kata sandi salah.' });

  const user = publicUser((await db.query(SELECT, [rows[0].id])).rows[0]);
  res.json({ token: signToken(user), user });
}));

router.get('/me', requireAuth, handle(async (req, res) => {
  const { rows } = await db.query(SELECT, [req.user.id]);
  res.json({ user: publicUser(rows[0]) });
}));

router.patch('/me', requireAuth, handle(async (req, res) => {
  if (!req.body || Object.keys(req.body).some((k) => !['name', 'phone', 'address'].includes(k)))
    return res.status(400).json({ error: 'Hanya nama, nomor HP, dan alamat dapat diubah.' });
  const name = req.body.name, phone = req.body.phone, address = req.body.address;
  if ((name !== undefined && (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100)) ||
      (phone !== undefined && (typeof phone !== 'string' || (phone.trim() && !/^[0-9+\-\s]{8,16}$/.test(phone.trim())))) ||
      (address !== undefined && (typeof address !== 'string' || address.trim().length > 200)))
    return res.status(400).json({ error: 'Nama, nomor HP, atau alamat tidak valid.' });
  const { rows } = await db.query(
    `UPDATE users SET name = COALESCE($1, name), phone = COALESCE($2, phone), address = COALESCE($3, address)
     WHERE id = $4 RETURNING id, name, email, role, phone, address, created_at`,
    [name === undefined ? null : name.trim(), phone === undefined ? null : phone.trim(),
      address === undefined ? null : address.trim(), req.user.id]);
  res.json({ user: publicUser(rows[0]) });
}));

router.post('/password', requireAuth, handle(async (req, res) => {
  const { oldPassword, newPassword } = req.body;
  if (typeof oldPassword !== 'string' || !validPassword(newPassword))
    return res.status(400).json({ error: 'Kata sandi lama wajib diisi; kata sandi baru 6–72 karakter.' });
  const { rows } = await db.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!rows[0] || !(await bcrypt.compare(oldPassword, rows[0].password_hash)))
    return res.status(400).json({ error: 'Kata sandi lama tidak cocok.' });
  await db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [await bcrypt.hash(newPassword, 10), req.user.id]);
  res.json({ ok: true });
}));

module.exports = router;
