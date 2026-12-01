
const express = require('express');
const cors = require('cors');
const db = require('./db');

const app = express();

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// FUNGSI VALIDASI DATA PRODUK
function validasiProduk(data, untukUpdate = false) {
    const {
        kode_produk,
        nama,
        merek,
        harga,
        stok,
        diskon = 0,
        id_kategori
    } = data;

    if (
        typeof kode_produk !== 'string' || !kode_produk.trim() ||
        typeof nama !== 'string' || !nama.trim() ||
        typeof merek !== 'string' || !merek.trim() ||
        harga === undefined || harga === null || harga === '' ||
        stok === undefined || stok === null || stok === '' ||
        id_kategori === undefined || id_kategori === null || id_kategori === ''
    ) {
        return 'Kode produk, nama, merek, harga, stok, dan kategori wajib diisi';
    }

    if (
        !Number.isFinite(Number(harga)) ||
        Number(harga) < 0 ||
        !Number.isInteger(Number(stok)) ||
        Number(stok) < 0 ||
        !Number.isFinite(Number(diskon)) ||
        Number(diskon) < 0 ||
        Number(diskon) > 100 ||
        !Number.isInteger(Number(id_kategori)) ||
        Number(id_kategori) < 1
    ) {
        return 'Harga, stok, diskon, atau kategori tidak valid';
    }

    return null;
}

// HALAMAN UTAMA
app.get('/', (req, res) => {
    res.json({
        pesan: 'API SEPHORREAL berhasil dijalankan!'
    });
});

// READ: MENAMPILKAN SEMUA PRODUK
app.get('/api/produk', async (req, res) => {
    try {
        const hasil = await db.query(`
            SELECT p.*, k.nama_kategori
            FROM produk p
            LEFT JOIN kategori k ON p.id_kategori = k.id
            ORDER BY p.id
        `);

        res.json(hasil.rows);

    } catch (error) {
        console.error(error);
        res.status(500).json({
            pesan: 'Gagal mengambil data produk'
        });
    }
});

// READ: MENAMPILKAN DETAIL PRODUK
app.get('/api/produk/:id', async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^\d+$/.test(id) || Number(id) < 1) {
            return res.status(400).json({
                pesan: 'ID produk tidak valid'
            });
        }

        const hasil = await db.query(`
            SELECT p.*, k.nama_kategori
            FROM produk p
            LEFT JOIN kategori k ON p.id_kategori = k.id
            WHERE p.id = $1
        `, [id]);

        if (hasil.rows.length === 0) {
            return res.status(404).json({
                pesan: 'Produk tidak ditemukan'
            });
        }

        res.json(hasil.rows[0]);

    } catch (error) {
        console.error(error);
        res.status(500).json({
            pesan: 'Gagal mengambil detail produk'
        });
    }
});

// CREATE: MENAMBAHKAN PRODUK
app.post('/api/produk', async (req, res) => {
    try {
        const data = req.body || {};
        const kesalahan = validasiProduk(data);

        if (kesalahan) {
            return res.status(400).json({
                pesan: kesalahan
            });
        }

        const {
            kode_produk,
            nama,
            merek,
            harga,
            stok,
            diskon = 0,
            deskripsi,
            gambar,
            id_kategori
        } = data;

        const hasil = await db.query(`
            INSERT INTO produk
            (kode_produk, nama, merek, harga, stok,
             diskon, deskripsi, gambar, id_kategori)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
            RETURNING *
        `, [
            kode_produk.trim(),
            nama.trim(),
            merek.trim(),
            Number(harga),
            Number(stok),
            Number(diskon),
            deskripsi || null,
            gambar || null,
            Number(id_kategori)
        ]);

        res.status(201).json({
            pesan: 'Produk berhasil ditambahkan',
            data: hasil.rows[0]
        });

    } catch (error) {
        console.error(error);

        if (error.code === '23505') {
            return res.status(409).json({
                pesan: 'Kode produk sudah digunakan'
            });
        }

        if (error.code === '23503') {
            return res.status(400).json({
                pesan: 'Kategori produk tidak ditemukan'
            });
        }

        res.status(500).json({
            pesan: 'Gagal menambahkan produk'
        });
    }
});

// UPDATE: MENGUBAH PRODUK
app.put('/api/produk/:id', async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^\d+$/.test(id) || Number(id) < 1) {
            return res.status(400).json({
                pesan: 'ID produk tidak valid'
            });
        }

        const data = req.body || {};
        const kesalahan = validasiProduk(data, true);

        if (kesalahan) {
            return res.status(400).json({
                pesan: kesalahan
            });
        }

        const {
            kode_produk,
            nama,
            merek,
            harga,
            stok,
            diskon = 0,
            deskripsi,
            gambar,
            id_kategori
        } = data;

        const hasil = await db.query(`
            UPDATE produk
            SET kode_produk = $1,
                nama = $2,
                merek = $3,
                harga = $4,
                stok = $5,
                diskon = $6,
                deskripsi = $7,
                gambar = COALESCE($8, gambar),
                id_kategori = $9
            WHERE id = $10
            RETURNING *
        `, [
            kode_produk.trim(),
            nama.trim(),
            merek.trim(),
            Number(harga),
            Number(stok),
            Number(diskon),
            deskripsi || null,
            gambar || null,
            Number(id_kategori),
            id
        ]);

        if (hasil.rows.length === 0) {
            return res.status(404).json({
                pesan: 'Produk tidak ditemukan'
            });
        }

        res.json({
            pesan: 'Produk berhasil diperbarui',
            data: hasil.rows[0]
        });

    } catch (error) {
        console.error(error);

        if (error.code === '23505') {
            return res.status(409).json({
                pesan: 'Kode produk sudah digunakan'
            });
        }

        if (error.code === '23503') {
            return res.status(400).json({
                pesan: 'Kategori produk tidak ditemukan'
            });
        }

        res.status(500).json({
            pesan: 'Gagal memperbarui produk'
        });
    }
});

// DELETE: MENGHAPUS PRODUK
app.delete('/api/produk/:id', async (req, res) => {
    try {
        const { id } = req.params;

        if (!/^\d+$/.test(id) || Number(id) < 1) {
            return res.status(400).json({
                pesan: 'ID produk tidak valid'
            });
        }

        const hasil = await db.query(
            'DELETE FROM produk WHERE id = $1 RETURNING *',
            [id]
        );

        if (hasil.rows.length === 0) {
            return res.status(404).json({
                pesan: 'Produk tidak ditemukan'
            });
        }

        res.json({
            pesan: 'Produk berhasil dihapus',
            data: hasil.rows[0]
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            pesan: 'Gagal menghapus produk'
        });
    }
});

// MENAMPILKAN DAFTAR KATEGORI
app.get('/api/kategori', async (req, res) => {
    try {
        const hasil = await db.query(
            'SELECT * FROM kategori ORDER BY id'
        );

        res.json(hasil.rows);

    } catch (error) {
        console.error(error);
        res.status(500).json({
            pesan: 'Gagal mengambil data kategori'
        });
    }
});

// MENJALANKAN SERVER
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server berjalan di http://localhost:${PORT}`);
});
