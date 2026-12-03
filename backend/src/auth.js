const jwt = require('jsonwebtoken');
const db = require('./db');

function secret() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || process.env.JWT_SECRET.startsWith('ganti_'))
    throw new Error('Isi JWT_SECRET acak minimal 32 karakter di .env');
  return process.env.JWT_SECRET;
}

const signToken = (user) =>
  jwt.sign({ id: user.id, role: user.role }, secret(), { expiresIn: '7d' });

// Middleware: hanya pengguna dengan token valid yang boleh lewat.
// req.user.id berasal dari TOKEN, bukan dari input klien,
// sehingga pengguna tidak bisa membuka keranjang milik orang lain.
async function requireAuth(req, res, next) {
  const match = /^Bearer (\S+)$/.exec(req.headers.authorization || '');
  if (!match) return res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
  try {
    const payload = jwt.verify(match[1], secret(), { algorithms: ['HS256'] });
    if (!Number.isSafeInteger(payload.id) || payload.id < 1 || !['pembeli', 'penjual'].includes(payload.role))
      return res.status(401).json({ error: 'Sesi tidak valid.' });
    const { rows } = await db.query('SELECT id, role FROM users WHERE id = $1', [payload.id]);
    if (!rows[0] || rows[0].role !== payload.role)
      return res.status(401).json({ error: 'Sesi tidak valid.' });
    req.user = { id: rows[0].id, role: rows[0].role };
    next();
  } catch (error) {
    if (['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name))
      return res.status(401).json({ error: 'Sesi berakhir. Silakan masuk lagi.' });
    next(error);
  }
}

function requireRole(...roles) {
  return (req, res, next) => roles.includes(req.user?.role)
    ? next() : res.status(403).json({ error: 'Akses tidak diizinkan.' });
}

module.exports = { signToken, requireAuth, requireRole };
