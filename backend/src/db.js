require('dotenv').config();
const { Pool, types } = require('pg');

// NUMERIC (harga, diskon) dikembalikan sebagai angka, bukan string
types.setTypeParser(1700, parseFloat);

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'Sephoreal',
  max: 10,
});

module.exports = pool;
