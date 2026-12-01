const express = require('express');
const crypto = require('crypto');
const db = require('./db');
const { requireAuth } = require('./auth');

const router = express.Router();

const SELECT = `SELECT p.kode_produk AS id, p.nama, p.merek, LOWER(k.nama_kategori) AS kategori,
                       p.harga, p.diskon, p.stok, p.gambar, p.id_penjual AS "penjualId"
                  FROM produk p LEFT JOIN kategori k ON k.id = p.id_kategori`;

// Hanya penjual yang boleh mengelola produk
const requirePenjual = (req, res, next) =>
  req.user.role === 'penjual' ? next() : res.status(403).json({ error: 'Hanya akun penjual yang boleh mengelola produk.' });

// GET /api/produk — katalog untuk semua pengunjung (produk bawaan + produk penjual)
router.get('/', async (_req, res) => {
  const { rows } = await db.query(`${SELECT} ORDER BY p.id`);
  res.json(rows);
});

// GET /api/produk/saya — produk milik penjual yang login
router.get('/saya', requireAuth, requirePenjual, async (req, res) => {
  const { rows } = await db.query(`${SELECT} WHERE p.id_penjual = $1 ORDER BY p.id DESC`, [req.user.id]);
  res.json(rows);
});

// POST /api/produk — tambah produk baru
router.post('/', requireAuth, requirePenjual, async (req, res) => {
  try {
    const b = req.body || {};
    const nama = String(b.nama || '').trim();
    const merek = String(b.merek || '').trim();
    const harga = Number(b.harga), stok = Number(b.stok), diskon = Number(b.diskon || 0);
    const gambar = String(b.gambar || '');

    if (!nama || !merek || nama.length > 100 || merek.length > 60
        || !Number.isSafeInteger(harga) || harga < 1
        || !Number.isSafeInteger(stok) || stok < 0
        || !Number.isInteger(diskon) || diskon < 0 || diskon > 99)
      return res.status(400).json({ error: 'Data produk tidak valid.' });
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(gambar) || gambar.length > 900000)
      return res.status(400).json({ error: 'Foto harus JPG, PNG, atau WebP maksimal 500 KB.' });

    const kat = await db.query('SELECT id FROM kategori WHERE LOWER(nama_kategori) = $1', [String(b.kategori || '').toLowerCase()]);
    if (!kat.rows[0]) return res.status(400).json({ error: 'Kategori tidak valid.' });

    const kode = 'pj-' + crypto.randomBytes(5).toString('hex'); // contoh: pj-a1b2c3d4e5
    await db.query(
      `INSERT INTO produk (kode_produk, nama, merek, harga, stok, diskon, gambar, id_kategori, id_penjual)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [kode, nama, merek, harga, stok, diskon, gambar, kat.rows[0].id, req.user.id]);
    const { rows } = await db.query(`${SELECT} WHERE p.kode_produk = $1`, [kode]);
    res.status(201).json(rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Terjadi kesalahan server.' });
  }
});

// DELETE /api/produk/:kode — hanya pemilik produk yang boleh menghapus
// (item di keranjang pembeli ikut terhapus otomatis lewat ON DELETE CASCADE)
router.delete('/:kode', requireAuth, requirePenjual, async (req, res) => {
  const r = await db.query('DELETE FROM produk WHERE kode_produk = $1 AND id_penjual = $2', [req.params.kode, req.user.id]);
  if (!r.rowCount) return res.status(404).json({ error: 'Produk tidak ditemukan atau bukan milikmu.' });
  res.json({ ok: true });
});

module.exports = router;
