-- =====================================================
-- SEPHORREAL - tambahan tabel untuk keranjang (PostgreSQL)
-- Jalankan di pgAdmin: klik database "Sephoreal" > Query Tool > paste > F5
-- Tabel kategori & produk sudah ada dari data_kelompok_labBD.sql
-- =====================================================

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(10) NOT NULL DEFAULT 'pembeli' CHECK (role IN ('pembeli','penjual')),
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (email, role)
);

-- Aman dijalankan pada database yang sudah berisi pengguna.
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(16);
ALTER TABLE users ADD COLUMN IF NOT EXISTS address VARCHAR(200);

-- CARTS: satu user = satu keranjang
CREATE TABLE IF NOT EXISTS carts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- CART_ITEMS: isi keranjang
CREATE TABLE IF NOT EXISTS cart_items (
  id SERIAL PRIMARY KEY,
  cart_id INTEGER NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES produk(id) ON DELETE CASCADE,
  qty INTEGER NOT NULL DEFAULT 1 CHECK (qty > 0),
  added_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (cart_id, product_id)
);

-- PRODUK PENJUAL: tandai produk milik penjual (NULL = produk toko bawaan)
ALTER TABLE produk ADD COLUMN IF NOT EXISTS id_penjual INTEGER REFERENCES users(id) ON DELETE SET NULL;

-- DESKRIPSI PRODUK (halaman detail & admin)
ALTER TABLE produk ADD COLUMN IF NOT EXISTS deskripsi TEXT;
-- Untuk database yang sudah berjalan, jalankan juga update-database-produk.sql

-- Cek hasilnya
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'public' ORDER BY table_name;
