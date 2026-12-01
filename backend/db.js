
const { Pool } = require('pg');
require('dotenv').config();

const db = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
});

// Memeriksa koneksi database
db.connect()
    .then(koneksi => {
        console.log('Berhasil terhubung ke database PostgreSQL!');
        koneksi.release();
    })
    .catch(error => {
        console.error('Koneksi database gagal:', error.message);
    });

module.exports = db;
