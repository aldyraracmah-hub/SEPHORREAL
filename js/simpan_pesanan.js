/* Jembatan checkout: transaksi hanya sah setelah API pesanan tersedia. */
(function (w) {
  var script = document.currentScript;
  var root = (script && script.dataset.root) || '../';
  w.SRSave = {
    isLoggedIn: function () { return !!(w.SRApi && w.SRApi.isLoggedIn()); },
    verify: function () { return w.SRApi.me(); },
    save: function () { return Promise.reject(new Error('API checkout belum tersedia. Pesanan belum disimpan.')); },
    loginUrl: root + 'akun.html#/login',
    historyUrl: root + 'akun.html#/riwayat'
  };
})(window);
