require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());              // izinkan front-end dari Live Server (port 5500) juga
app.use(express.json({ limit: '2mb' })); // foto produk dikirim sebagai base64

app.use('/api/auth', require('./routes-auth'));
app.use('/api/cart', require('./routes-cart'));

app.use('/api/produk', require('./routes-produk'));
app.use('/api/kategori', require('./routes-kategori'));

// dan folder database TIDAK boleh bisa diunduh lewat browser.
const ROOT = path.join(__dirname, '..', '..');
['img', 'js', 'pages'].forEach((d) => app.use('/' + d, express.static(path.join(ROOT, d))));
['index.html', 'akun.html', 'logofix.png'].forEach((f) =>
  app.get('/' + f, (_req, res) => res.sendFile(path.join(ROOT, f))));
app.get('/', (_req, res) => res.sendFile(path.join(ROOT, 'index.html')));

// Rute /api yang tidak ada -> JSON (bukan halaman HTML)
app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint tidak ditemukan.' }));

// Body JSON rusak / terlalu besar -> pesan yang jelas
app.use((err, _req, res, _next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Ukuran data terlalu besar (foto maksimal 500 KB).' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Format data tidak valid.' });
  console.error(err);
  res.status(500).json({ error: 'Terjadi kesalahan server.' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`SEPHORREAL berjalan di http://localhost:${PORT}`));
