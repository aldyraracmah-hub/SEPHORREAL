-- Struktur database SEPHORREAL
-- Jalankan pada database PostgreSQL yang digunakan backend.

CREATE TABLE IF NOT EXISTS kategori (
    id SERIAL PRIMARY KEY,
    nama_kategori VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS produk (
    id SERIAL PRIMARY KEY,
    kode_produk VARCHAR(50) NOT NULL UNIQUE,
    nama VARCHAR(200) NOT NULL,
    merek VARCHAR(150) NOT NULL,
    harga NUMERIC(14,2) NOT NULL CHECK (harga >= 0),
    stok INTEGER NOT NULL DEFAULT 0 CHECK (stok >= 0),
    diskon NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (diskon >= 0 AND diskon <= 100),
    deskripsi TEXT,
    gambar TEXT,
    id_kategori INTEGER NOT NULL REFERENCES kategori(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Kategori awal yang dipakai pemetaan katalog pada js/kategori.js
INSERT INTO kategori (nama_kategori) VALUES
    ('Makeup'),
    ('Skincare'),
    ('Rambut'),
    ('Parfum'),
    ('Tubuh')
ON CONFLICT (nama_kategori) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_produk_kategori ON produk(id_kategori);
CREATE INDEX IF NOT EXISTS idx_produk_nama ON produk(nama);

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

-- =====================================================
-- SEPHORREAL - masukkan 28 produk bawaan ke database
-- Jalankan di pgAdmin: Query Tool > buka file ini > F5
-- Aman diulang: produk dengan kode yang sama dilewati (tidak ada yang dihapus/ditimpa).
-- Jalankan SETELAH database.sql dan update-database-produk.sql
-- =====================================================

INSERT INTO kategori (nama_kategori)
SELECT v.nama FROM (VALUES ('Makeup'), ('Skincare'), ('Rambut'), ('Parfum'), ('Tubuh')) AS v(nama)
 WHERE NOT EXISTS (SELECT 1 FROM kategori k WHERE LOWER(k.nama_kategori) = LOWER(v.nama));

INSERT INTO produk (kode_produk, nama, merek, id_kategori, harga, stok, diskon, gambar, deskripsi)
SELECT v.kode, v.nama, v.merek, k.id, v.harga, v.stok, v.diskon, v.gambar,
       v.nama || ' dari ' || v.merek || '. Produk original, siap dikirim.'
  FROM (VALUES
  ('mk-01', 'Velvet Matte Lipstick', 'OMG', 'makeup', 60000, 24, 0, 'img/omglipmate.jpeg'),
  ('mk-02', 'Lip Gloss', 'Wardah', 'makeup', 275000, 12, 20, 'img/wardahlipglosh.jpeg'),
  ('mk-03', 'Cushion Pink', 'Skintific', 'makeup', 149000, 4, 0, 'img/cushion skintific.jpeg'),
  ('mk-04', 'Eye Shadow', 'Salsa', 'makeup', 70000, 6, 10, 'img/eyeshadowsalsa.jpeg'),
  ('mk-05', 'Eye Lash', 'Milan Diary', 'makeup', 329000, 9, 0, 'img/eyelash.jpeg'),
  ('mk-06', 'Setting Spray', 'Dazzle Me', 'makeup', 329000, 9, 0, 'img/settingspraydazzle.jpeg'),
  ('mk-07', 'Compact Powder', 'G2G', 'makeup', 329000, 9, 0, 'img/powderg2g.jpeg'),
  ('sk-01', 'Moisturizer G2G', 'G2G', 'skincare', 299000, 31, 0, 'img/G2Gmoist.jpeg'),
  ('sk-02', 'Red Exfo 15% AHA', 'Scarlett', 'skincare', 119000, 40, 15, 'img/scarletexfo.jpeg'),
  ('sk-03', 'Face Toner', 'Viva', 'skincare', 175000, 5, 0, 'img/viva toner.jpeg'),
  ('sk-04', 'Sunscreen SPF 40', 'Glowbe', 'skincare', 139000, 18, 0, 'img/gloowbesuns.jpeg'),
  ('sk-05', 'Peel Off Mask', 'Fav Beauty', 'skincare', 139000, 18, 0, 'img/Favbeauty mask.jpeg'),
  ('rb-01', 'Repair Shampoo', 'L''Oreal', 'rambut', 129000, 28, 0, 'img/shampo.jpg'),
  ('rb-02', 'Coconut Oil', 'OGX', 'rambut', 135000, 15, 25, 'img/oilmist.jpg'),
  ('rb-03', 'L''Oreal Elseve', 'L''Oreal', 'rambut', 169000, 3, 0, 'img/lorealelseve.jpg'),
  ('rb-04', 'Hair Pack', 'Kerastase', 'rambut', 149000, 6, 0, 'img/kerastase.jpg'),
  ('pf-01', 'Bundling 100ml', 'N.co', 'parfum', 210000, 10, 2, 'img/N.coparfum.jpg'),
  ('pf-02', 'Velvet Rouge 50ml', 'Scarlett', 'parfum', 399000, 6, 13, 'img/scarletparfum.jpeg'),
  ('pf-03', 'Celebration and Couture 50ml', 'Vitalis', 'parfum', 189000, 22, 35, 'img/vitalis parfum.jpeg'),
  ('pf-04', 'Utopia 100ml', 'Mykonos', 'parfum', 849000, 2, 2, 'img/utopiaparfum.jpeg'),
  ('pf-05', 'Musk Aura 100ml', 'Mykonos', 'parfum', 849000, 2, 15, 'img/pinkparfum.jpg'),
  ('tb-01', 'Body Lotion G2G', 'G2G', 'tubuh', 159000, 20, 0, 'img/g2g.jpeg'),
  ('tb-02', 'Glutawhite 10X Extra Whitening', 'Glutawhite', 'tubuh', 99000, 33, 10, 'img/gluta.jpeg'),
  ('tb-03', 'Lavojoy 02 Warm Lotion', 'Lavojoy', 'tubuh', 129000, 5, 0, 'img/lavojoy.jpg'),
  ('tb-04', 'Glutathione Body Scrub', 'SkinFlair', 'tubuh', 109000, 14, 35, 'img/scrub.jpeg'),
  ('tb-05', 'Body Mask', 'Jejuby', 'tubuh', 100000, 10, 5, 'img/jejubybodymask.jpeg'),
  ('tb-06', 'Body Cleansing', 'Skinny Nice', 'tubuh', 50000, 10, 0, 'img/skinnicebody.jpeg'),
  ('tb-07', 'Body Wash', 'Wardah', 'tubuh', 359000, 7, 40, 'img/wardahcucimuka.jpeg')
  ) AS v(kode, nama, merek, kat, harga, stok, diskon, gambar)
  JOIN kategori k ON LOWER(k.nama_kategori) = v.kat
ON CONFLICT (kode_produk) DO NOTHING;

-- Cek hasil
SELECT k.nama_kategori, COUNT(p.id) AS jumlah_produk
  FROM kategori k LEFT JOIN produk p ON p.id_kategori = k.id
 GROUP BY k.nama_kategori ORDER BY 1;

SELECT id, name, email, role, phone, address
FROM users
ORDER BY id;