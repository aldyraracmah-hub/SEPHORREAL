
// Dibuka dari server backend (port 3000) -> alamat relatif; dari tempat lain -> arahkan ke port 3000
const API = (window.SR_API_BASE || (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && location.port !== '3000' ? 'http://localhost:3000' : '')).replace(/\/$/, '') + '/api';

// Token login penjual (disimpan api.js saat login di halaman Akun)
function ambilToken() {
    try { return localStorage.getItem('sr_token'); } catch (e) { return null; }
}

// Pembungkus fetch: kirim token, tangani server mati, dan baca pesan error dari backend
async function panggilApi(alamat, opsi = {}) {
    const headers = { 'Content-Type': 'application/json' };
    const token = ambilToken();
    if (token) headers.Authorization = 'Bearer ' + token;

    let respons;
    try {
        respons = await fetch(API + alamat, { ...opsi, headers });
    } catch (e) {
        throw new Error('Tidak bisa terhubung ke server. Jalankan backend (npm start) lalu buka halaman ini lewat http://localhost:3000/pages/admin-produk.html');
    }

    const hasil = await respons.json().catch(() => ({}));
    if (!respons.ok) {
        if (respons.status === 401 || respons.status === 403) {
            throw new Error(hasil.error || 'Masuk dulu sebagai akun penjual di halaman Akun.');
        }
        throw new Error(hasil.error || hasil.pesan || 'Permintaan gagal.');
    }
    return hasil;
}

// Foto bawaan berupa path (img/...), foto unggahan berupa data URL
function alamatGambar(g) {
    return /^data:image\//.test(g) ? g : '../' + g;
}

const form = document.getElementById('form-produk');
const daftarProduk = document.getElementById('daftar-produk');
const pilihanKategori = document.getElementById('id_kategori');
const pesan = document.getElementById('pesan');

const inputGambar = document.getElementById('gambar');
const pratinjau = document.getElementById('pratinjau-gambar');

let produkSedangDiedit = null;
let gambarLama = '';

// Mengamankan teks sebelum ditampilkan
function aman(teks) {
    return String(teks ?? '').replace(/[&<>"']/g, karakter => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[karakter]);
}

// Format harga rupiah
function rupiah(angka) {
    return 'Rp' + Number(angka).toLocaleString('id-ID');
}

// Menampilkan pesan
function tampilkanPesan(teks, berhasil = true) {
    pesan.textContent = teks;
    pesan.style.color = berhasil ? 'green' : 'red';
}

// Memilih dan menampilkan pratinjau gambar
inputGambar.addEventListener('change', function() {
    const file = this.files[0];

    if (!file) return;

    // Disamakan dengan aturan backend (routes-produk.js)
    const formatDiizinkan = [
        'image/jpeg',
        'image/png',
        'image/webp'
    ];

    if (!formatDiizinkan.includes(file.type)) {
        tampilkanPesan(
            'Format gambar harus JPG, PNG, atau WEBP.',
            false
        );
        this.value = '';
        return;
    }

    if (file.size > 500 * 1024) {
        tampilkanPesan(
            'Ukuran gambar maksimal 500 KB.',
            false
        );
        this.value = '';
        return;
    }

    const pembaca = new FileReader();

    pembaca.onload = function(event) {
        pratinjau.src = event.target.result;
        pratinjau.style.display = 'block';
        tampilkanPesan('Gambar berhasil dipilih.');
    };

    pembaca.onerror = function() {
        tampilkanPesan('Gagal membaca gambar.', false);
    };

    pembaca.readAsDataURL(file);
});

// Membaca gambar menjadi Data URL
function bacaGambar(file) {
    return new Promise((resolve, reject) => {
        if (!file) {
            // Tidak pilih foto baru -> kirim kosong; backend otomatis memakai foto lama
            resolve('');
            return;
        }

        const pembaca = new FileReader();

        pembaca.onload = () => resolve(pembaca.result);
        pembaca.onerror = () => reject(
            new Error('Gagal membaca gambar')
        );

        pembaca.readAsDataURL(file);
    });
}

// Mengambil data kategori
async function ambilKategori() {
    try {
        const kategori = await panggilApi('/kategori');

        pilihanKategori.innerHTML =
            '<option value="">Pilih kategori</option>';

        kategori.forEach(item => {
            pilihanKategori.innerHTML += `
                <option value="${item.id}">
                    ${aman(item.nama_kategori)}
                </option>
            `;
        });

    } catch (error) {
        tampilkanPesan(error.message, false);
    }
}

// Mengambil dan menampilkan produk
async function ambilProduk() {
    try {
        const produk = await panggilApi('/produk');

        document.getElementById('jumlah-produk').textContent =
            `Jumlah produk: ${produk.length}`;

        if (produk.length === 0) {
            daftarProduk.innerHTML = `
                <tr>
                    <td colspan="8">Belum ada produk.</td>
                </tr>
            `;
            return;
        }

        daftarProduk.innerHTML = produk.map(item => `
            <tr>
                <td>
                    ${
                        item.gambar
                        ? `<img class="gambar-produk"
                            src="${aman(alamatGambar(item.gambar))}"
                            alt="${aman(item.nama)}"
                            onerror="this.style.display='none'">`
                        : 'Tidak ada gambar'
                    }
                </td>

                <td>${aman(item.kode_produk)}</td>
                <td>${aman(item.nama)}</td>
                <td>${aman(item.merek)}</td>
                <td>${rupiah(item.harga)}</td>
                <td>${aman(item.stok)}</td>
                <td>${aman(item.nama_kategori)}</td>

                <td>
                    <button class="tombol-edit"
                        onclick="editProduk(decodeURIComponent('${encodeURIComponent(item.kode_produk)}'))">
                        Edit
                    </button>

                    <button class="tombol-hapus"
                        onclick="hapusProduk(decodeURIComponent('${encodeURIComponent(item.kode_produk)}'))">
                        Hapus
                    </button>
                </td>
            </tr>
        `).join('');

    } catch (error) {
        daftarProduk.innerHTML = `
            <tr>
                <td colspan="8">${aman(error.message)}</td>
            </tr>
        `;
    }
}

// Mengosongkan form
function kosongkanForm() {
    form.reset();

    produkSedangDiedit = null;
    gambarLama = '';

    pratinjau.src = '';
    pratinjau.style.display = 'none';

    document.getElementById('judul-form').textContent =
        'Tambah Produk';

    document.getElementById('tombol-simpan').textContent =
        'Simpan Produk';

    document.getElementById('tombol-batal').hidden = true;

    document.getElementById('diskon').value = 0;
}

// Menambahkan atau mengubah produk
form.addEventListener('submit', async function(event) {
    event.preventDefault();

    const data = {
        kode_produk: document.getElementById('kode_produk').value.trim(),
        nama: document.getElementById('nama').value.trim(),
        merek: document.getElementById('merek').value.trim(),
        harga: Number(document.getElementById('harga').value),
        stok: Number(document.getElementById('stok').value),
        diskon: Number(document.getElementById('diskon').value),
        deskripsi: document.getElementById('deskripsi').value.trim(),
        id_kategori: Number(pilihanKategori.value)
    };

    if (
        !data.kode_produk ||
        !data.nama ||
        !data.merek ||
        !pilihanKategori.value ||
        !Number.isFinite(data.harga) ||
        data.harga < 0 ||
        !Number.isInteger(data.stok) ||
        data.stok < 0 ||
        !Number.isFinite(data.diskon) ||
        data.diskon < 0 ||
        data.diskon > 100
    ) {
        tampilkanPesan(
            'Periksa kembali informasi produk.',
            false
        );
        return;
    }

    try {
        data.gambar = await bacaGambar(inputGambar.files[0]);

        const sedangEdit = produkSedangDiedit !== null;

        const alamat = sedangEdit
            ? `/produk/${encodeURIComponent(produkSedangDiedit)}`
            : '/produk';

        await panggilApi(alamat, {
            method: sedangEdit ? 'PUT' : 'POST',
            body: JSON.stringify(data)
        });

        tampilkanPesan(sedangEdit
            ? 'Produk berhasil diperbarui.'
            : 'Produk berhasil ditambahkan dan tampil di halaman belanja.');

        kosongkanForm();
        await ambilProduk();

    } catch (error) {
        tampilkanPesan(error.message, false);
    }
});

// Mengisi form ketika tombol Edit ditekan
async function editProduk(id) {
    try {
        const produk = await panggilApi(`/produk/${encodeURIComponent(id)}`);

        produkSedangDiedit = id;

        document.getElementById('kode_produk').value =
            produk.kode_produk;

        document.getElementById('nama').value =
            produk.nama;

        document.getElementById('merek').value =
            produk.merek;

        document.getElementById('harga').value =
            produk.harga;

        document.getElementById('stok').value =
            produk.stok;

        document.getElementById('diskon').value =
            produk.diskon;

        document.getElementById('deskripsi').value =
            produk.deskripsi || '';

        pilihanKategori.value =
            produk.id_kategori;

        // Menyimpan gambar lama
        gambarLama = produk.gambar || '';

        // Menampilkan gambar lama
        if (gambarLama) {
            pratinjau.src = alamatGambar(gambarLama);
            pratinjau.style.display = 'block';
        } else {
            pratinjau.src = '';
            pratinjau.style.display = 'none';
        }

        document.getElementById('judul-form').textContent =
            'Ubah Produk';

        document.getElementById('tombol-simpan').textContent =
            'Simpan Perubahan';

        document.getElementById('tombol-batal').hidden = false;

        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });

    } catch (error) {
        tampilkanPesan(error.message, false);
    }
}

// Menghapus produk
async function hapusProduk(id) {
    const setuju = confirm(
        'Apakah kamu yakin ingin menghapus produk ini?'
    );

    if (!setuju) return;

    try {
        await panggilApi(`/produk/${encodeURIComponent(id)}`, {
            method: 'DELETE'
        });

        tampilkanPesan('Produk berhasil dihapus.');

        await ambilProduk();

    } catch (error) {
        tampilkanPesan(error.message, false);
    }
}

// Tombol batal edit
document.getElementById('tombol-batal')
    .addEventListener('click', kosongkanForm);

// Menjalankan halaman admin
async function mulaiAdmin() {
    await ambilKategori();
    await ambilProduk();
}

mulaiAdmin();
