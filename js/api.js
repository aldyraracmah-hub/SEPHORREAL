/* SRApi — penghubung front-end ke backend (Express + MySQL).
   Dimuat SEBELUM components.js di semua halaman. */
(function (w) {
  'use strict';
  var TOKEN = 'sr_token', COUNT = 'sr_cart_count';

  // Dibuka dari server backend (port 3000) -> alamat relatif.
  // Dibuka dari Live Server / file lain -> arahkan ke backend di port 3000.
  var BASE = location.port === '3000' ? '' : 'http://localhost:3000';

  function token() { try { return localStorage.getItem(TOKEN); } catch (e) { return null; } }
  function setToken(t) { try { t ? localStorage.setItem(TOKEN, t) : localStorage.removeItem(TOKEN); } catch (e) {} }

  function setCount(n) {
    try { localStorage.setItem(COUNT, String(n)); } catch (e) {}
    document.querySelectorAll('[data-cart-count]').forEach(function (el) { el.textContent = n; });
  }

  function request(method, path, body) {
    var headers = { 'Content-Type': 'application/json' };
    if (token()) headers.Authorization = 'Bearer ' + token();
    return fetch(BASE + path, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (data) {
          if (r.status === 401 && token()) setToken(null); // token kedaluwarsa
          if (!r.ok) { var e = new Error(data.error || 'Permintaan gagal.'); e.status = r.status; throw e; }
          return data;
        });
      }, function () { throw new Error('Tidak bisa terhubung ke server. Jalankan backend (npm start).'); });
  }

  function cartCall(method, path, body) {
    return request(method, '/api/cart' + path, body).then(function (cart) {
      setCount(cart.total_qty);
      return cart;
    });
  }

  w.SRApi = {
    base: BASE,
    isLoggedIn: function () { return !!token(); },
    setToken: setToken,

    // ---- auth ----
    register: function (d) { return request('POST', '/api/auth/register', d).then(function (r) { setToken(r.token); return r; }); },
    login: function (d) { return request('POST', '/api/auth/login', d).then(function (r) { setToken(r.token); return r; }); },
    logout: function () { setToken(null); setCount(0); },
    changePassword: function (o, n) { return request('POST', '/api/auth/password', { oldPassword: o, newPassword: n }); },

    // ---- keranjang (CRUD) ----
    getCart: function () { return cartCall('GET', ''); },
    add: function (kode, qty) { return cartCall('POST', '', { kode_produk: kode, qty: qty || 1 }); },
    setQty: function (kode, qty) { return cartCall('PATCH', '/' + encodeURIComponent(kode), { qty: qty }); },
    remove: function (kode) { return cartCall('DELETE', '/' + encodeURIComponent(kode)); },
    removeMany: function (kodes) { return cartCall('POST', '/remove', { kode_produk: kodes }); },

    // ---- produk penjual ----
    myProducts: function () { return request('GET', '/api/produk/saya'); },
    addProduct: function (p) { return request('POST', '/api/produk', p); },
    deleteProduct: function (kode) { return request('DELETE', '/api/produk/' + encodeURIComponent(kode)); },

    // ---- indikator jumlah di ikon keranjang ----
    refreshCount: function () {
      if (!token()) { setCount(0); return Promise.resolve(0); }
      return cartCall('GET', '').then(function (c) { return c.total_qty; }, function () { return 0; });
    },
    setCount: setCount,

    // Arahkan ke halaman masuk lalu kembali ke halaman ini
    requireLogin: function (msg) {
      alert(msg || 'Masuk dulu untuk memakai keranjang.');
      try { sessionStorage.setItem('sr_return', location.pathname.indexOf('/pages/') > -1 ? 'pages/' + location.pathname.split('/').pop() + location.search : 'index.html'); } catch (e) {}
      location.href = (location.pathname.indexOf('/pages/') > -1 ? '../' : '') + 'akun.html#/login';
    }
  };
})(window);
