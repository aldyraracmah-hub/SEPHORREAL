const express = require('express');
const crypto = require('crypto');
const db = require('./db');
const { requireAuth } = require('./auth');

const router = express.Router();

// Bentuk data produk yang dikirim ke front-end.
//  - id          = kode_produk (dipakai keranjang & katalog)
//  - kategori    = nama kategori huruf kecil (untuk filter katalog)
//  - id_kategori / nama_kategori / deskripsi = dipakai halaman penjual & detail produk
const SELECT = `SELECT p.kode_produk AS id, p.kode_produk, p.nama, p.merek,
                       LOWER(k.nama_kategori) AS kategori, k.nama_kategori, p.id_kategori,
                       p.harga, p.diskon, p.stok, p.deskripsi, p.gambar,
                       p.id_penjual AS "penjualId"
                  FROM produk p LEFT JOIN kategori k ON k.id = p.id_kategori`;

// Hanya penjual (pengelola toko) yang boleh menambah / mengubah / menghapus produk
const requirePenjual = (req, res, next) =>
  req.user.role === 'penjual' ? next() : res.status(403).json({ error: 'Hanya akun penjual yang boleh mengelola produk.' });

const serverError = (res, e) => {
  console.error(e);
  res.status(500).json({ error: 'Terjadi kesalahan server.' });
};

// ---------- Validasi input produk (dipakai POST & PUT) ----------
// Mengembalikan { data } kalau valid, atau { error } kalau tidak.
// withImage: true = foto wajib diisi (tambah produk); false = foto boleh kosong (ubah produk)
function validasiProduk(b, { fotoWajib }) {
  const nama = String(b.nama || '').trim();
  const merek = String(b.merek || '').trim();
  const deskripsi = String(b.deskripsi || '').trim();
  const harga = Number(b.harga);
  const stok = Number(b.stok);
  const diskon = Number(b.diskon === undefined || b.diskon === '' ? 0 : b.diskon);
  const gambar = b.gambar === undefined || b.gambar === null ? '' : String(b.gambar);

  if (!nama || nama.length > 100) return { error: 'Nama produk wajib diisi (maksimal 100 karakter).' };
  if (!merek || merek.length > 60) return { error: 'Merek wajib diisi (maksimal 60 karakter).' };
  if (deskripsi.length > 2000) return { error: 'Deskripsi maksimal 2000 karakter.' };
  if (!Number.isSafeInteger(harga) || harga < 1) return { error: 'Harga harus bilangan bulat minimal Rp1.' };
  if (!Number.isSafeInteger(stok) || stok < 0) return { error: 'Stok harus bilangan bulat, minimal 0.' };
  if (!Number.isInteger(diskon) || diskon < 0 || diskon > 99) return { error: 'Diskon harus bilangan bulat 0–99.' };

  if (gambar) {
    // Foto baru berupa data URL; foto bawaan (path img/...) tidak boleh dikirim ulang oleh klien
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(gambar) || gambar.length > 900000)
      return { error: 'Foto harus JPG, PNG, atau WebP maksimal 500 KB.' };
  } else if (fotoWajib) {
    return { error: 'Foto produk wajib diisi.' };
  }
  return { data: { nama, merek, deskripsi, harga, stok, diskon, gambar } };
}

// Cari id kategori dari id angka atau dari nama (halaman penjual di akun.html)
async function cariKategori(b) {
  if (b.id_kategori !== undefined && b.id_kategori !== '') {
    const r = await db.query('SELECT id FROM kategori WHERE id = $1', [Number(b.id_kategori) || 0]);
    return r.rows[0]?.id;
  }
  const r = await db.query('SELECT id FROM kategori WHERE LOWER(nama_kategori) = $1', [String(b.kategori || '').toLowerCase()]);
  return r.rows[0]?.id;
}

// Produk boleh diubah/dihapus kalau milik penjual itu sendiri, atau produk bawaan toko (id_penjual kosong)
const BOLEH_KELOLA = '(id_penjual = $2 OR id_penjual IS NULL)';

// ======================= READ =======================

// GET /api/produk — katalog untuk semua pengunjung.
// Filter opsional: ?q=kata&kategori=makeup|sale&min=10000&max=200000   (harga = harga SETELAH diskon)
router.get('/', async (req, res) => {
  try {
    const where = [], val = [];
    const q = String(req.query.q || '').trim().toLowerCase();
    if (q) {
      q.split(/\s+/).slice(0, 6).forEach((kata) => {
        val.push(`%${kata.replace(/[%_\\]/g, '\\$&')}%`);
        where.push(`LOWER(p.nama || ' ' || p.merek || ' ' || COALESCE(k.nama_kategori, '')) LIKE $${val.length}`);
      });
    }
    const kat = String(req.query.kategori || '').toLowerCase();
    if (kat === 'sale') where.push('p.diskon > 0');
    else if (kat && kat !== 'semua') { val.push(kat); where.push(`LOWER(k.nama_kategori) = $${val.length}`); }

    const AKHIR = '(p.harga * (1 - p.diskon / 100.0))';
    const min = Number(req.query.min), max = Number(req.query.max);
    if (req.query.min !== undefined && req.query.min !== '' && Number.isFinite(min)) { val.push(min); where.push(`${AKHIR} >= $${val.length}`); }
    if (req.query.max !== undefined && req.query.max !== '' && Number.isFinite(max)) { val.push(max); where.push(`${AKHIR} <= $${val.length}`); }

    const { rows } = await db.query(`${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY p.id`, val);
    res.json(rows);
  } catch (e) { serverError(res, e); }
});

// GET /api/produk/saya — produk milik penjual yang login (dipakai halaman Akun)
router.get('/saya', requireAuth, requirePenjual, async (req, res) => {
  try {
    const { rows } = await db.query(`${SELECT} WHERE p.id_penjual = $1 ORDER BY p.id DESC`, [req.user.id]);
    res.json(rows);
  } catch (e) { serverError(res, e); }
});

// GET /api/produk/:kode — detail satu produk (halaman detail & form edit admin)
router.get('/:kode', async (req, res) => {
  try {
    const { rows } = await db.query(`${SELECT} WHERE p.kode_produk = $1`, [req.params.kode]);
    if (!rows[0]) return res.status(404).json({ error: 'Produk tidak ditemukan.' });
    res.json(rows[0]);
  } catch (e) { serverError(res, e); }
});

// ======================= CREATE =======================

// POST /api/produk — tambah produk baru
router.post('/', requireAuth, requirePenjual, async (req, res) => {
  try {
    const b = req.body || {};
    const v = validasiProduk(b, { fotoWajib: true });
    if (v.error) return res.status(400).json({ error: v.error });
    const idKategori = await cariKategori(b);
    if (!idKategori) return res.status(400).json({ error: 'Kategori tidak valid.' });

    // Kode produk boleh diisi penjual (contoh: mk-08); kalau kosong dibuat otomatis
    let kode = String(b.kode_produk || '').trim().toLowerCase();
    if (kode) {
      if (!/^[a-z0-9][a-z0-9-]{1,29}$/.test(kode))
        return res.status(400).json({ error: 'Kode produk hanya huruf kecil, angka, dan tanda "-" (2–30 karakter).' });
      const dup = await db.query('SELECT 1 FROM produk WHERE kode_produk = $1', [kode]);
      if (dup.rows.length) return res.status(409).json({ error: 'Kode produk sudah dipakai.' });
    } else {
      kode = 'pj-' + crypto.randomBytes(5).toString('hex');
    }

    const d = v.data;
    await db.query(
      `INSERT INTO produk (kode_produk, nama, merek, harga, stok, diskon, deskripsi, gambar, id_kategori, id_penjual)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [kode, d.nama, d.merek, d.harga, d.stok, d.diskon, d.deskripsi || null, d.gambar, idKategori, req.user.id]);
    const { rows } = await db.query(`${SELECT} WHERE p.kode_produk = $1`, [kode]);
    res.status(201).json(rows[0]);
  } catch (e) { serverError(res, e); }
});

// ======================= UPDATE =======================

// PUT /api/produk/:kode — ubah informasi produk (foto boleh dikosongkan = pakai foto lama)
router.put('/:kode', requireAuth, requirePenjual, async (req, res) => {
  const c = await db.connect();
  try {
    const b = req.body || {};
    const v = validasiProduk(b, { fotoWajib: false });
    if (v.error) return res.status(400).json({ error: v.error });
    const idKategori = await cariKategori(b);
    if (!idKategori) return res.status(400).json({ error: 'Kategori tidak valid.' });

    await c.query('BEGIN');
    const d = v.data;
    const r = await c.query(
      `UPDATE produk
          SET nama = $3, merek = $4, harga = $5, stok = $6, diskon = $7, deskripsi = COALESCE($8, deskripsi),
              id_kategori = $9, gambar = COALESCE(NULLIF($10, ''), gambar)
        WHERE kode_produk = $1 AND ${BOLEH_KELOLA}
        RETURNING id`,
      [req.params.kode, req.user.id, d.nama, d.merek, d.harga, d.stok, d.diskon, d.deskripsi || null, idKategori, d.gambar]);
    if (!r.rowCount) {
      await c.query('ROLLBACK');
      return res.status(404).json({ error: 'Produk tidak ditemukan atau bukan milikmu.' });
    }

    // Jaga konsistensi: jumlah di keranjang pembeli tidak boleh melebihi stok baru
    if (d.stok === 0) await c.query('DELETE FROM cart_items WHERE product_id = $1', [r.rows[0].id]);
    else await c.query('UPDATE cart_items SET qty = $2 WHERE product_id = $1 AND qty > $2', [r.rows[0].id, d.stok]);
    await c.query('COMMIT');

    const { rows } = await db.query(`${SELECT} WHERE p.kode_produk = $1`, [req.params.kode]);
    res.json(rows[0]);
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    serverError(res, e);
  } finally {
    c.release();
  }
});

// ======================= DELETE =======================

// DELETE /api/produk/:kode — hapus produk (milik sendiri atau produk bawaan toko)
// (item di keranjang pembeli ikut terhapus otomatis lewat ON DELETE CASCADE)
router.delete('/:kode', requireAuth, requirePenjual, async (req, res) => {
  try {
    const r = await db.query(`DELETE FROM produk WHERE kode_produk = $1 AND ${BOLEH_KELOLA}`, [req.params.kode, req.user.id]);
    if (!r.rowCount) return res.status(404).json({ error: 'Produk tidak ditemukan atau bukan milikmu.' });
    res.json({ ok: true });
  } catch (e) {
    // 23503 = produk masih dipakai tabel lain (mis. riwayat pesanan)
    if (e.code === '23503') return res.status(409).json({ error: 'Produk tidak bisa dihapus karena sudah dipakai di pesanan.' });
    serverError(res, e);
  }
});

module.exports = router;
