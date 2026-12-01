const express = require('express');
const db = require('./db');
const { requireAuth } = require('./auth');

const router = express.Router();
router.use(requireAuth); // semua endpoint keranjang wajib login

const posInt = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const fail = (status, message) => Object.assign(new Error(message), { status });

// Ambil (atau buat) keranjang milik user yang sedang login
async function getCartId(c, userId) {
  await c.query('INSERT INTO carts (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [userId]);
  const { rows } = await c.query('SELECT id FROM carts WHERE user_id = $1', [userId]);
  return rows[0].id;
}

// Susun isi keranjang + subtotal/total (harga selalu dihitung dari database)
async function buildCart(c, userId) {
  const cartId = await getCartId(c, userId);
  const { rows } = await c.query(
    `SELECT p.kode_produk AS id, p.nama, p.merek, p.gambar, p.harga, p.diskon, p.stok,
            k.nama_kategori AS kategori, ci.qty
       FROM cart_items ci
       JOIN produk p ON p.id = ci.product_id
       LEFT JOIN kategori k ON k.id = p.id_kategori
      WHERE ci.cart_id = $1
      ORDER BY ci.added_at, ci.id`, [cartId]);
  let totalQty = 0, subtotal = 0, savings = 0;
  const items = rows.map((r) => {
    const diskon = r.diskon || 0;
    const hargaAkhir = Math.round(r.harga * (1 - diskon / 100));
    const sub = hargaAkhir * r.qty;
    totalQty += r.qty;
    subtotal += sub;
    savings += (r.harga - hargaAkhir) * r.qty;
    return { ...r, diskon, harga_akhir: hargaAkhir, subtotal: sub };
  });
  return { items, total_qty: totalQty, subtotal, savings, total: subtotal };
}

// Satu koneksi + transaksi + penanganan error seragam
const handler = (fn) => async (req, res) => {
  const c = await db.connect();
  try {
    await c.query('BEGIN');
    const result = await fn(c, req);
    await c.query('COMMIT');
    res.json(result);
  } catch (e) {
    await c.query('ROLLBACK');
    if (e.status) return res.status(e.status).json({ error: e.message });
    console.error(e);
    res.status(500).json({ error: 'Terjadi kesalahan server.' });
  } finally {
    c.release();
  }
};

// Kunci baris produk (FOR UPDATE) supaya cek stok aman saat banyak permintaan bersamaan
async function lockProduct(c, kode) {
  const { rows } = await c.query(
    'SELECT id, nama, stok FROM produk WHERE kode_produk = $1 FOR UPDATE', [kode]);
  if (!rows[0]) throw fail(404, 'Produk tidak ditemukan.');
  return rows[0];
}

// READ: GET /api/cart
router.get('/', handler((c, req) => buildCart(c, req.user.id)));

// CREATE: POST /api/cart  { kode_produk, qty? }
router.post('/', handler(async (c, req) => {
  const kode = String(req.body.kode_produk || '');
  const qty = req.body.qty === undefined ? 1 : posInt(req.body.qty);
  if (!kode || !qty) throw fail(400, 'Data produk atau jumlah tidak valid.');

  const p = await lockProduct(c, kode);
  if (p.stok <= 0) throw fail(409, `Stok ${p.nama} habis.`);

  const cartId = await getCartId(c, req.user.id);
  const ex = await c.query(
    'SELECT qty FROM cart_items WHERE cart_id = $1 AND product_id = $2', [cartId, p.id]);
  const newQty = (ex.rows[0]?.qty || 0) + qty;
  if (newQty > p.stok) throw fail(409, `Stok ${p.nama} hanya ${p.stok}.`);

  await c.query(
    `INSERT INTO cart_items (cart_id, product_id, qty) VALUES ($1, $2, $3)
     ON CONFLICT (cart_id, product_id) DO UPDATE SET qty = EXCLUDED.qty`,
    [cartId, p.id, newQty]);
  await c.query('UPDATE carts SET updated_at = NOW() WHERE id = $1', [cartId]);
  return buildCart(c, req.user.id);
}));

// UPDATE: PATCH /api/cart/:kode  { qty }
router.patch('/:kode', handler(async (c, req) => {
  const qty = posInt(req.body.qty);
  if (!qty) throw fail(400, 'Jumlah harus bilangan bulat minimal 1.');

  const p = await lockProduct(c, req.params.kode);
  if (qty > p.stok) throw fail(409, `Stok ${p.nama} hanya ${p.stok}.`);

  const cartId = await getCartId(c, req.user.id);
  const r = await c.query(
    'UPDATE cart_items SET qty = $1 WHERE cart_id = $2 AND product_id = $3', [qty, cartId, p.id]);
  if (!r.rowCount) throw fail(404, 'Produk tidak ada di keranjang.');
  await c.query('UPDATE carts SET updated_at = NOW() WHERE id = $1', [cartId]);
  return buildCart(c, req.user.id);
}));

// DELETE: DELETE /api/cart/:kode
router.delete('/:kode', handler(async (c, req) => {
  const cartId = await getCartId(c, req.user.id);
  await c.query(
    `DELETE FROM cart_items ci USING produk p
      WHERE ci.product_id = p.id AND ci.cart_id = $1 AND p.kode_produk = $2`,
    [cartId, req.params.kode]);
  return buildCart(c, req.user.id);
}));

// DELETE banyak: POST /api/cart/remove  { kode_produk: [..] }
router.post('/remove', handler(async (c, req) => {
  const kodes = Array.isArray(req.body.kode_produk) ? req.body.kode_produk.map(String) : [];
  if (!kodes.length) throw fail(400, 'Tidak ada produk yang dipilih.');
  const cartId = await getCartId(c, req.user.id);
  await c.query(
    `DELETE FROM cart_items ci USING produk p
      WHERE ci.product_id = p.id AND ci.cart_id = $1 AND p.kode_produk = ANY($2::text[])`,
    [cartId, kodes]);
  return buildCart(c, req.user.id);
}));

module.exports = router;
