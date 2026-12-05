const express = require('express');
const db = require('./db');
const { requireAuth } = require('./auth');

const router = express.Router();
router.use(requireAuth); // semua endpoint pesanan wajib login

const fail = (status, message) => Object.assign(new Error(message), { status });

// Penanganan error seragam (dipakai semua endpoint)
const send = (res, e) => {
  if (e.status) return res.status(e.status).json({ error: e.message });
  console.error(e);
  res.status(500).json({ error: 'Terjadi kesalahan server.' });
};

// Ubah baris database menjadi bentuk yang dibaca front-end (js/akun.js)
function toOrder(o, items) {
  const timeline = [{ status: 'berhasil', at: o.created_at }];
  if (o.processed_at) timeline.push({ status: 'diproses', at: o.processed_at });
  if (o.completed_at) timeline.push({ status: 'selesai', at: o.completed_at });
  return {
    id: o.order_number,
    status: o.status,
    createdAt: o.created_at,
    subtotal: o.subtotal,
    total: o.total,
    items: items.map((i) => ({
      code: i.kode_produk, name: i.nama, category: i.kategori || '', qty: i.qty, price: i.harga,
    })),
    recipient: { name: o.recipient_name, phone: o.recipient_phone || '', address: o.recipient_address || '' },
    timeline,
  };
}

// Status pesanan maju otomatis berdasarkan waktu checkout:
//   berhasil --(30 detik)--> diproses --(30 detik)--> selesai
// Dihitung dari created_at, jadi tidak perlu timer di server dan tidak hilang
// kalau server restart. Dipanggil setiap kali pesanan dibaca.
const JEDA_DETIK = 30;
async function advanceOrders(client, userId) {
  await client.query(
    `UPDATE orders
        SET status = 'diproses', processed_at = created_at + ($2::int * INTERVAL '1 second')
      WHERE user_id = $1 AND status = 'berhasil'
        AND created_at + ($2::int * INTERVAL '1 second') <= NOW()`,
    [userId, JEDA_DETIK]);
  await client.query(
    `UPDATE orders
        SET status = 'selesai', completed_at = created_at + ($2::int * INTERVAL '1 second')
      WHERE user_id = $1 AND status = 'diproses'
        AND created_at + ($2::int * INTERVAL '1 second') <= NOW()`,
    [userId, JEDA_DETIK * 2]);
}

// Ambil pesanan milik user (client = koneksi / pool)
async function fetchOrders(client, userId, orderNumber) {
  const params = [userId];
  let where = 'user_id = $1';
  if (orderNumber) { params.push(orderNumber); where += ' AND order_number = $2'; }
  const orders = (await client.query(
    `SELECT * FROM orders WHERE ${where} ORDER BY created_at DESC, id DESC`, params)).rows;
  if (!orders.length) return [];
  const items = (await client.query(
    'SELECT * FROM order_items WHERE order_id = ANY($1::int[]) ORDER BY id',
    [orders.map((o) => o.id)])).rows;
  return orders.map((o) => toOrder(o, items.filter((i) => i.order_id === o.id)));
}

// READ semua: GET /api/orders  ->  { orders: [...] }
router.get('/', async (req, res) => {
  try {
    await advanceOrders(db, req.user.id);
    res.json({ orders: await fetchOrders(db, req.user.id) });
  } catch (e) { send(res, e); }
});

// READ satu: GET /api/orders/:nomor  ->  { order }
// Dicari berdasarkan nomor pesanan DAN user_id dari token,
// jadi pesanan milik orang lain selalu "tidak ditemukan".
router.get('/:nomor', async (req, res) => {
  try {
    await advanceOrders(db, req.user.id);
    const [order] = await fetchOrders(db, req.user.id, req.params.nomor);
    if (!order) throw fail(404, 'Pesanan tidak ditemukan.');
    res.json({ order });
  } catch (e) { send(res, e); }
});

// CREATE (checkout): POST /api/orders  { kode_produk: ["mk-01", ...] }
// Klien HANYA mengirim kode produk. Jumlah & harga diambil dari server.
router.post('/', async (req, res) => {
  const raw = req.body && req.body.kode_produk;
  const kodes = [...new Set(Array.isArray(raw) ? raw.map(String) : [])];
  if (!kodes.length || kodes.length > 100)
    return res.status(400).json({ error: 'Pilih minimal satu produk untuk checkout.' });

  const c = await db.connect();
  try {
    await c.query('BEGIN');

    // 1. Ambil produk terpilih DARI KERANJANG user ini + kunci baris produk (cek stok aman)
    const { rows } = await c.query(
      `SELECT ci.id AS item_id, ci.qty, p.id AS product_id, p.kode_produk, p.nama,
              p.harga, p.diskon, p.stok, k.nama_kategori
         FROM cart_items ci
         JOIN carts ct ON ct.id = ci.cart_id
         JOIN produk p ON p.id = ci.product_id
         LEFT JOIN kategori k ON k.id = p.id_kategori
        WHERE ct.user_id = $1 AND p.kode_produk = ANY($2::text[])
        ORDER BY ci.id
          FOR UPDATE OF p`,
      [req.user.id, kodes]);
    if (rows.length !== kodes.length)
      throw fail(400, 'Ada produk yang tidak ada di keranjangmu. Muat ulang keranjang.');

    // 2. Cek stok & hitung ulang total di server
    let subtotal = 0;
    const lines = rows.map((r) => {
      if (r.qty > r.stok)
        throw fail(409, r.stok > 0 ? `Stok ${r.nama} hanya ${r.stok}.` : `Stok ${r.nama} habis.`);
      const harga = Math.round(r.harga * (1 - (r.diskon || 0) / 100));
      subtotal += harga * r.qty;
      return { ...r, harga_akhir: harga };
    });

    // 3. Data penerima diambil dari profil user
    const u = (await c.query('SELECT name, phone, address FROM users WHERE id = $1', [req.user.id])).rows[0];

    // 4. Simpan pesanan (nomor pesanan dibuat otomatis oleh database)
    const order = (await c.query(
      `INSERT INTO orders (user_id, subtotal, total, recipient_name, recipient_phone, recipient_address)
       VALUES ($1, $2, $2, $3, $4, $5) RETURNING id, order_number`,
      [req.user.id, subtotal, u.name, u.phone, u.address])).rows[0];
    const orderId = order.id;

    for (const l of lines) {
      await c.query(
        `INSERT INTO order_items (order_id, product_id, kode_produk, nama, kategori, harga, qty)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [orderId, l.product_id, l.kode_produk, l.nama, l.nama_kategori, l.harga_akhir, l.qty]);
      // 5. Kurangi stok
      await c.query('UPDATE produk SET stok = stok - $1, updated_at = NOW() WHERE id = $2', [l.qty, l.product_id]);
    }

    // 6. Keluarkan produk yang dipesan dari keranjang
    await c.query('DELETE FROM cart_items WHERE id = ANY($1::int[])', [lines.map((l) => l.item_id)]);
    await c.query('UPDATE carts SET updated_at = NOW() WHERE user_id = $1', [req.user.id]);

    const [saved] = await fetchOrders(c, req.user.id, order.order_number);
    await c.query('COMMIT');
    res.status(201).json({ order: saved });
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    send(res, e);
  } finally {
    c.release();
  }
});

module.exports = router;
