require('dotenv').config();
const { Pool, types } = require('pg');

// NUMERIC (harga, diskon) dikembalikan sebagai angka, bukan string
types.setTypeParser(1700, parseFloat);

// Di hosting (Render, dll.) database diberikan sebagai satu alamat: DATABASE_URL.
// Di laptop sendiri tetap memakai DB_HOST, DB_USER, dst. dari file .env.
const pool = new Pool(process.env.DATABASE_URL
  ? {
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false },
      max: 10,
    }
  : {
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT) || 5432,
      user: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'Sephoreal',
      max: 10,
    });

module.exports = pool;
