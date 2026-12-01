require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());              // izinkan front-end dari Live Server (port 5500) juga
app.use(express.json({ limit: '2mb' })); // foto produk dikirim sebagai base64

app.use('/api/auth', require('./routes-auth'));
app.use('/api/cart', require('./routes-cart'));

app.use('/api/produk', require('./routes-produk'));

// Sajikan front-end (folder SEPHORREAL-main) dari server yang sama
app.use(express.static(path.join(__dirname, '..', '..')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`SEPHORREAL berjalan di http://localhost:${PORT}`));
