const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'dev-secret-ganti-di-env';

const signToken = (user) =>
  jwt.sign({ id: user.id, role: user.role }, SECRET, { expiresIn: '7d' });

// Middleware: hanya pengguna dengan token valid yang boleh lewat.
// req.user.id berasal dari TOKEN, bukan dari input klien,
// sehingga pengguna tidak bisa membuka keranjang milik orang lain.
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Silakan masuk terlebih dahulu.' });
  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Sesi berakhir. Silakan masuk lagi.' });
  }
}

module.exports = { signToken, requireAuth };
