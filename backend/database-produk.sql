-- =====================================================
-- SEPHORREAL - update database untuk bagian Produk (Ira)
-- Jalankan SEKALI di pgAdmin: klik database "Sephoreal" > Query Tool > paste > F5
-- Aman dijalankan berulang kali (memakai IF NOT EXISTS).
-- =====================================================

-- 1. Kolom deskripsi (dipakai halaman detail produk & form admin)
ALTER TABLE produk ADD COLUMN IF NOT EXISTS deskripsi TEXT;

-- 2. Kolom penanda pemilik produk (sudah ada di database.sql, diulang agar aman)
ALTER TABLE produk ADD COLUMN IF NOT EXISTS id_penjual INTEGER REFERENCES users(id) ON DELETE SET NULL;

-- 3. Kode produk harus unik (API memakai kode_produk untuk mencari produk)
CREATE UNIQUE INDEX IF NOT EXISTS ux_produk_kode ON produk(kode_produk);

-- 4. Validasi di level database: harga, stok, diskon tidak boleh tidak masuk akal
--    (dibungkus DO agar tidak error kalau constraint sudah ada)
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

-- 5. Isi deskripsi untuk produk bawaan yang masih kosong
UPDATE produk SET deskripsi = nama || ' dari ' || merek || '. Produk original, siap dikirim.'
 WHERE deskripsi IS NULL OR deskripsi = '';

-- 6. Pastikan 5 kategori yang dipakai katalog ada
INSERT INTO kategori (nama_kategori)
SELECT v.nama FROM (VALUES ('Makeup'), ('Skincare'), ('Rambut'), ('Parfum'), ('Tubuh')) AS v(nama)
 WHERE NOT EXISTS (SELECT 1 FROM kategori k WHERE LOWER(k.nama_kategori) = LOWER(v.nama));

-- Cek hasil: harus tampil 5 kategori dan jumlah produk
SELECT k.id, k.nama_kategori, COUNT(p.id) AS jumlah_produk
  FROM kategori k LEFT JOIN produk p ON p.id_kategori = k.id
 GROUP BY k.id, k.nama_kategori ORDER BY k.id;
