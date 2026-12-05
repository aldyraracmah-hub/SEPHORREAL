-- ------------------------------------------------------------
-- 1. TABEL MASTER KATEGORI
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS kategori (
    id SERIAL PRIMARY KEY,
    nama_kategori VARCHAR(100) NOT NULL UNIQUE
);

-- ------------------------------------------------------------
-- 2. TABEL PRODUK
-- ------------------------------------------------------------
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
    id_kategori INTEGER NOT NULL
        REFERENCES kategori(id) ON UPDATE CASCADE ON DELETE RESTRICT,
    created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Menambahkan kolom yang mungkin belum ada pada tabel produk lama.
ALTER TABLE produk ADD COLUMN IF NOT EXISTS kode_produk VARCHAR(50);
ALTER TABLE produk ADD COLUMN IF NOT EXISTS deskripsi TEXT;
ALTER TABLE produk ADD COLUMN IF NOT EXISTS gambar TEXT;
ALTER TABLE produk ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE produk ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITHOUT TIME ZONE DEFAULT CURRENT_TIMESTAMP;

-- ------------------------------------------------------------
-- 3. TABEL PENGGUNA
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(10) NOT NULL DEFAULT 'pembeli'
        CHECK (role IN ('pembeli', 'penjual')),
    created_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (email, role)
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(16);
ALTER TABLE users ADD COLUMN IF NOT EXISTS address VARCHAR(200);

-- ------------------------------------------------------------
-- 4. RELASI PRODUK DENGAN PENJUAL
-- NULL berarti produk bawaan toko.
-- ------------------------------------------------------------
ALTER TABLE produk
    ADD COLUMN IF NOT EXISTS id_penjual INTEGER
    REFERENCES users(id) ON DELETE SET NULL;

-- ------------------------------------------------------------
-- 5. TABEL KERANJANG
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS carts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE
        REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cart_items (
    id SERIAL PRIMARY KEY,
    cart_id INTEGER NOT NULL
        REFERENCES carts(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL
        REFERENCES produk(id) ON DELETE CASCADE,
    qty INTEGER NOT NULL DEFAULT 1 CHECK (qty > 0),
    added_at TIMESTAMP DEFAULT NOW(),
    UNIQUE (cart_id, product_id)
);

-- ------------------------------------------------------------
-- 6. TABEL PESANAN
-- Status maju otomatis: berhasil -> (30 detik) diproses -> (30 detik) selesai
-- ------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS order_number_seq START 1;

CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    order_number VARCHAR(20) NOT NULL UNIQUE
        DEFAULT ('SPR-' || LPAD(nextval('order_number_seq')::text, 6, '0')),
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(10) NOT NULL DEFAULT 'berhasil',
    subtotal NUMERIC(14,2) NOT NULL CHECK (subtotal >= 0),
    total NUMERIC(14,2) NOT NULL CHECK (total >= 0),
    recipient_name VARCHAR(100) NOT NULL,
    recipient_phone VARCHAR(16),
    recipient_address VARCHAR(200),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    CONSTRAINT orders_status_check CHECK (status IN ('berhasil', 'diproses', 'selesai'))
);

CREATE TABLE IF NOT EXISTS order_items (
    id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES produk(id) ON DELETE SET NULL,
    kode_produk VARCHAR(50) NOT NULL,
    nama VARCHAR(200) NOT NULL,
    kategori VARCHAR(100),
    harga NUMERIC(14,2) NOT NULL CHECK (harga >= 0),
    qty INTEGER NOT NULL CHECK (qty > 0)
);

-- Untuk database yang tabel orders-nya sudah ada: kembalikan default dan
-- aturan status ke tiga status (CREATE TABLE di atas tidak mengubah tabel lama)
ALTER TABLE orders ALTER COLUMN status SET DEFAULT 'berhasil';
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE orders ADD CONSTRAINT orders_status_check
    CHECK (status IN ('berhasil', 'diproses', 'selesai'));


-- ------------------------------------------------------------
-- 7. INDEKS DAN VALIDASI TAMBAHAN PRODUK
-- ------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS ux_produk_kode ON produk(kode_produk);
CREATE INDEX IF NOT EXISTS idx_produk_kategori ON produk(id_kategori);
CREATE INDEX IF NOT EXISTS idx_produk_nama ON produk(nama);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_produk_harga') THEN
        ALTER TABLE produk ADD CONSTRAINT ck_produk_harga CHECK (harga >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_produk_stok') THEN
        ALTER TABLE produk ADD CONSTRAINT ck_produk_stok CHECK (stok >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_produk_diskon') THEN
        ALTER TABLE produk ADD CONSTRAINT ck_produk_diskon CHECK (diskon >= 0 AND diskon <= 100);
    END IF;
END $$;

-- ------------------------------------------------------------
-- 8. DATA AWAL KATEGORI
-- ------------------------------------------------------------
INSERT INTO kategori (nama_kategori) VALUES
    ('Makeup'),
    ('Skincare'),
    ('Rambut'),
    ('Parfum'),
    ('Tubuh')
ON CONFLICT (nama_kategori) DO NOTHING;

-- ------------------------------------------------------------
-- 9. 28 PRODUK BAWAAN
-- Produk dengan kode yang sudah ada tidak dimasukkan ulang.
-- ------------------------------------------------------------
INSERT INTO produk
    (kode_produk, nama, merek, id_kategori, harga, stok, diskon, gambar, deskripsi)
SELECT
    v.kode,
    v.nama,
    v.merek,
    k.id,
    v.harga,
    v.stok,
    v.diskon,
    v.gambar,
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

-- Isi deskripsi produk lama yang masih kosong.
UPDATE produk
SET deskripsi = nama || ' dari ' || merek || '. Produk original, siap dikirim.'
WHERE deskripsi IS NULL OR deskripsi = '';

-- ------------------------------------------------------------
-- 10. PEMERIKSAAN HASIL
-- ------------------------------------------------------------
--untuk ngecek tabel apa aja yg tersedia di database ini
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;

SELECT k.nama_kategori, COUNT(p.id) AS jumlah_produk
FROM kategori k
LEFT JOIN produk p ON p.id_kategori = k.id
GROUP BY k.nama_kategori
ORDER BY k.nama_kategori;

SELECT COUNT(*) AS total_produk FROM produk;

--nampilin update produk dari penjual
SELECT
    p.kode_produk,
    p.nama,
    p.merek,
    p.harga,
    p.stok,
    p.diskon,
    k.nama_kategori,
    p.id_penjual
FROM produk p
LEFT JOIN kategori k ON k.id = p.id_kategori
ORDER BY p.id DESC;

--nampilin hasil keranjang pengguna
SELECT
    u.id AS id_pengguna,
    u.name AS nama_pengguna,
    u.email,
    u.role,
    p.kode_produk,
    p.nama AS nama_produk,
    p.harga,
    ci.qty AS jumlah,
    p.diskon,
    ROUND(
        (p.harga * (1 - COALESCE(p.diskon, 0) / 100.0)) * ci.qty
    ) AS subtotal,
    c.updated_at AS terakhir_diubah
FROM carts c
JOIN users u ON u.id = c.user_id
JOIN cart_items ci ON ci.cart_id = c.id
JOIN produk p ON p.id = ci.product_id
WHERE u.role IN ('pembeli', 'penjual')
ORDER BY c.updated_at DESC;

--nampilin akun yg tercatat
SELECT id, name, email, role, phone, address
FROM users
ORDER BY id;
