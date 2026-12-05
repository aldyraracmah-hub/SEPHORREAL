/* SRApi — autentikasi dan permintaan ke Express/PostgreSQL. */
(function (w) {
  'use strict';
  var TOKEN = 'sr_token';
  var BASE = (w.SR_API_BASE || (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && location.port !== '3000'
    ? 'http://localhost:3000' : '')).replace(/\/$/, '');
  var account = null, pending = null;
  function token() { try { return localStorage.getItem(TOKEN); } catch (_) { return null; } }
  function setCount(n) {
    document.querySelectorAll('[data-cart-count]').forEach(function (el) { el.textContent = n; });
  }
  function setToken(t) {
    var previous = token();
    try { t ? localStorage.setItem(TOKEN, t) : localStorage.removeItem(TOKEN); } catch (_) {}
    if (previous && previous !== t) {
      try { sessionStorage.removeItem('sephorreal_checkout_selection'); sessionStorage.removeItem('sr_return'); } catch (_) {}
    }
    account = null; pending = null; setCount(0);
    w.dispatchEvent(new Event('sr:auth'));
  }
  function request(method, path, body) {
    var sent = token(), headers = { 'Content-Type': 'application/json' };
    if (sent) headers.Authorization = 'Bearer ' + sent;
    return fetch(BASE + path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body) })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (data) {
          if (sent && token() !== sent) throw new Error('Sesi telah berganti. Ulangi permintaan.');
          if (r.status === 401 && sent && token() === sent) setToken(null);
          if (!r.ok) { var e = new Error(data.error || 'Permintaan gagal.'); e.status = r.status; throw e; }
          return data;
        });
      }, function () { throw new Error('Tidak bisa terhubung ke server. Periksa koneksi atau jalankan backend.'); });
  }
  function me() {
    var sent = token();
    if (!sent) return Promise.resolve(null);
    if (account) return Promise.resolve(account);
    if (pending) return pending;
    pending = request('GET', '/api/auth/me').then(function (r) {
      if (token() === sent) account = r.user;
      return token() === sent ? account : null;
    }).finally(function () { pending = null; });
    return pending;
  }
  function cartCall(method, path, body) {
    return request(method, '/api/cart' + path, body).then(function (cart) {
      setCount(cart.total_qty); return cart;
    });
  }
  function authResult(r) {
    if (!r.token || !r.user || !Number.isSafeInteger(r.user.id)) throw new Error('Respons autentikasi tidak valid.');
    setToken(r.token); account = r.user; w.dispatchEvent(new Event('sr:auth')); return r;
  }
  w.SRApi = {
    base: BASE, token: token, setToken: setToken, setCount: setCount,
    currentUser: function () { return account; },
    isLoggedIn: function () { return !!token(); },
    me: me,
    register: function (d) { return request('POST', '/api/auth/register', d).then(authResult); },
    login: function (d) { return request('POST', '/api/auth/login', d).then(authResult); },
    logout: function () {
      setToken(null);
      try { ['sr_users', 'sr_session', 'sr_orders', 'sephorreal_orders'].forEach(function (k) { localStorage.removeItem(k); }); } catch (_) {}
    },
    updateProfile: function (p) { return request('PATCH', '/api/auth/me', p).then(function (r) { account = r.user; w.dispatchEvent(new Event('sr:auth')); return r.user; }); },
    changePassword: function (o, n) { return request('POST', '/api/auth/password', { oldPassword: o, newPassword: n }); },
    getOrders: function () { return request('GET', '/api/orders'); },
    getOrder: function (id) { return request('GET', '/api/orders/' + encodeURIComponent(id)); },
    checkout: function (kodes) {
      return request('POST', '/api/orders', { kode_produk: kodes }).then(function (r) {
        w.SRApi.refreshCount().catch(function () {});
        return r;
      });
    },
    getCart: function () { return cartCall('GET', ''); },
    add: function (kode, qty) { return cartCall('POST', '', { kode_produk: kode, qty: qty || 1 }); },
    setQty: function (kode, qty) { return cartCall('PATCH', '/' + encodeURIComponent(kode), { qty: qty }); },
    remove: function (kode) { return cartCall('DELETE', '/' + encodeURIComponent(kode)); },
    removeMany: function (kodes) { return cartCall('POST', '/remove', { kode_produk: kodes }); },
    myProducts: function () { return request('GET', '/api/produk/saya'); },
    addProduct: function (p) { return request('POST', '/api/produk', p); },
    deleteProduct: function (kode) { return request('DELETE', '/api/produk/' + encodeURIComponent(kode)); },
    refreshCount: function () { return me().then(function (u) {
      if (!u) { setCount(0); return 0; }
      return cartCall('GET', '').then(function (c) { return c.total_qty; });
    }); },
    requireLogin: function (message) {
      alert(message || 'Masuk dulu untuk melanjutkan.');
      try { sessionStorage.setItem('sr_return', location.pathname.indexOf('/pages/') > -1 ? 'pages/' + location.pathname.split('/').pop() + location.search : 'index.html'); } catch (_) {}
      location.href = (location.pathname.indexOf('/pages/') > -1 ? '../' : '') + 'akun.html#/login';
    }
  };
  w.addEventListener('storage', function (e) { if (e.key === TOKEN) location.reload(); });
})(window);
