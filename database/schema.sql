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
