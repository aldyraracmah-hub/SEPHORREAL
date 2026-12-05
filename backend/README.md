# Backend SEPHORREAL (Keranjang + PostgreSQL)

## 1. Siapkan database (pgAdmin)
1. Buka pgAdmin, klik kanan database **Sephoreal** > **Query Tool**.
2. Buka isi `database.sql`, paste, lalu **F5**. Ini membuat tabel `users`, `carts`, `cart_items`.
   (Tabel `kategori` dan `produk` sudah ada dari data_kelompok_labBD.sql.)

## 2. Jalankan backend
```
cd backend
npm install
copy .env.example .env     (Mac/Linux: cp .env.example .env)
```
Edit `.env`: isi `DB_PASSWORD` (password user postgres), pastikan `DB_NAME` sama persis dengan nama database di pgAdmin, dan isi `JWT_SECRET`.
```
npm start
```
Buka http://localhost:3000

## 3. Endpoint keranjang (wajib login)
GET /api/cart | POST /api/cart | PATCH /api/cart/:kode | DELETE /api/cart/:kode | POST /api/cart/remove

## 4. Checkout & pesanan (wajib login)
Jalankan `database-pesanan.sql` di pgAdmin (membuat tabel `orders` dan `order_items`).

POST /api/orders  { kode_produk: [...] }  -> checkout produk terpilih dari keranjang (stok berkurang, produk keluar dari keranjang)
GET /api/orders | GET /api/orders/:nomor  -> riwayat dan detail pesanan milik user yang login

## 5. Hosting (Render)
Satu Web Service (Express melayani front-end dan API) + satu PostgreSQL.
Root Directory: `backend`, Build: `npm install`, Start: `npm start`.
Environment variable: `DATABASE_URL` (Internal Database URL dari Render Postgres) dan `JWT_SECRET`.
