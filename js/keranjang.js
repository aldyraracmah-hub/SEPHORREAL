(() => {
  'use strict';

  // =====================================================
  // KERANJANG BELANJA — data disimpan di database MySQL
  // lewat API (js/api.js). Tidak lagi memakai localStorage.
  // =====================================================

  const $ = id => document.getElementById(id);
  const money = n => 'Rp' + Math.round(n).toLocaleString('id-ID');
  const catalog = window.PRODUK || [];            // hanya untuk rekomendasi
  const priceOf = p => Math.round(p.harga * (1 - (p.diskon || 0) / 100));

  let cart = [];                                   // isi keranjang dari server
  let selected = new Set();                        // produk yang dicentang
  let busy = false;                                // cegah klik ganda saat menunggu server

  const notice = s => { $('cart-message').textContent = s || ''; };

  function escapeHTML(v) {
    return String(v ?? '').replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Terapkan data keranjang terbaru dari server
  function apply(data, selectNew) {
    const before = new Set(cart.map(i => i.id));
    cart = data.items;
    if (selectNew) cart.forEach(i => { if (!before.has(i.id)) selected.add(i.id); });
    selected = new Set([...selected].filter(id => cart.some(i => i.id === id)));
    render();
  }

  // Jalankan aksi ke server dengan penanganan error seragam
  async function run(action, selectNew) {
    if (busy) return false;
    busy = true;
    try {
      apply(await action(), selectNew);
      return true;
    } catch (e) {
      if (e.status === 401) { SRApi.requireLogin('Sesi berakhir. Silakan masuk lagi.'); return false; }
      notice(e.message);
      // Sinkronkan ulang supaya tampilan sama dengan stok terbaru di server
      try { apply(await SRApi.getCart()); } catch (_) {}
      return false;
    } finally {
      busy = false;
    }
  }

  // =====================================================
  // TAMPILAN
  // =====================================================
  function render() {
    const count = cart.reduce((n, i) => n + i.qty, 0);

    $('heading-count').textContent = `(${count})`;
    $('cart-toolbar').classList.toggle('hidden', !cart.length);
    $('empty-cart').classList.toggle('hidden', !!cart.length);
    $('recommendations').classList.toggle('hidden', !catalog.length);

    $('cart-items').innerHTML = cart.map(i => {
      const stock = Math.max(0, i.stok);
      const checked = selected.has(i.id);
      return `
        <article class="flex gap-3 border-b border-gray-200 py-6 sm:gap-5" data-id="${escapeHTML(i.id)}">
          <input aria-label="Pilih ${escapeHTML(i.nama)}" data-action="select" type="checkbox"
                 ${checked ? 'checked' : ''} class="mt-2 h-4 w-4 shrink-0">

          <div class="h-28 w-24 shrink-0 bg-gray-50 sm:h-36 sm:w-32">
            <img src="${escapeHTML(urlGambarProduk(i.gambar))}" alt="${escapeHTML(i.nama)}"
                 class="h-full w-full object-contain" loading="lazy">
          </div>

          <div class="min-w-0 flex-1">
            <div class="flex justify-between gap-3">
              <div>
                <p class="text-[11px] font-bold uppercase tracking-[.15em] text-gray-500">${escapeHTML(i.merek)}</p>
                <h3 class="mt-1 text-sm font-bold sm:text-base">${escapeHTML(i.nama)}</h3>
                ${i.diskon > 0 ? `<span class="mt-2 inline-block bg-black px-2 py-1 text-[10px] font-bold text-white">-${Number(i.diskon)}%</span>` : ''}
                <p class="mt-2 text-xs ${stock <= 5 ? 'text-red-600' : 'text-gray-500'}">
                  ${stock === 0 ? 'Stok habis' : stock <= 5 ? `Sisa ${stock} stok` : 'Tersedia'}
                </p>
              </div>
              <button data-action="remove" aria-label="Hapus ${escapeHTML(i.nama)}" title="Hapus produk"
                      class="h-8 shrink-0 text-xl text-gray-500 hover:text-black">×</button>
            </div>

            <div class="mt-4 flex flex-wrap items-end justify-between gap-3">
              <div>
                <strong class="text-sm">${money(i.harga_akhir)}</strong>
                ${i.harga > i.harga_akhir ? `<span class="ml-2 text-xs text-gray-400 line-through">${money(i.harga)}</span>` : ''}
                <p class="mt-1 text-xs text-gray-500">Subtotal: <strong class="text-black">${money(i.subtotal)}</strong></p>
              </div>

              <div class="flex h-10 items-center border border-gray-300">
                <button class="qty-btn h-full w-9 text-lg" data-action="minus"
                        ${i.qty <= 1 ? 'disabled' : ''} aria-label="Kurangi ${escapeHTML(i.nama)}">−</button>
                <span class="w-9 text-center text-sm font-semibold">${i.qty}</span>
                <button class="qty-btn h-full w-9 text-lg" data-action="plus"
                        ${i.qty >= stock ? 'disabled' : ''} aria-label="Tambah ${escapeHTML(i.nama)}">+</button>
              </div>
            </div>
          </div>
        </article>`;
    }).join('');

    // Ringkasan: hanya produk yang dicentang
    const chosen = cart.filter(i => selected.has(i.id));
    const qty = chosen.reduce((n, i) => n + i.qty, 0);
    const subtotal = chosen.reduce((n, i) => n + i.subtotal, 0);
    const savings = chosen.reduce((n, i) => n + (i.harga - i.harga_akhir) * i.qty, 0);

    $('selected-count').textContent = `(${chosen.length}/${cart.length})`;
    $('select-all').checked = !!cart.length && chosen.length === cart.length;
    $('select-all').indeterminate = chosen.length > 0 && chosen.length < cart.length;
    $('delete-selected').disabled = !chosen.length;
    $('summary-count').textContent = qty;
    $('subtotal').textContent = money(subtotal);
    $('savings').textContent = '-' + money(savings);
    $('total').textContent = money(subtotal);
    $('checkout-count').textContent = qty;
    $('checkout').disabled = !qty || chosen.some(i => i.qty > i.stok);

    renderSuggestions();
  }

  function renderSuggestions() {
    const existing = new Set(cart.map(i => i.id));
    $('suggestions').innerHTML = catalog
      .filter(p => p.stok > 0 && !existing.has(p.id))
      .slice(0, 4)
      .map(p => `
        <article class="border border-gray-200 p-3">
          <img src="${escapeHTML(urlGambarProduk(p.gambar))}" alt="${escapeHTML(p.nama)}" loading="lazy"
               class="mb-3 aspect-square w-full bg-gray-50 object-contain">
          <p class="text-[10px] font-bold uppercase tracking-wider text-gray-500">${escapeHTML(p.merek)}</p>
          <h3 class="mt-1 min-h-10 text-sm font-semibold">${escapeHTML(p.nama)}</h3>
          <p class="my-3 text-sm font-bold">${money(priceOf(p))}</p>
          <button data-add="${escapeHTML(p.id)}"
                  class="w-full border border-black px-2 py-3 text-[11px] font-bold uppercase hover:bg-black hover:text-white">+ Tambah</button>
        </article>`).join('');
  }

  // =====================================================
  // EVENT: tambah, kurang, hapus
  // =====================================================
  $('cart-items').addEventListener('click', e => {
    const b = e.target.closest('[data-action]');
    if (!b || b.dataset.action === 'select') return;
    const id = b.closest('[data-id]').dataset.id;
    const i = cart.find(x => x.id === id);
    if (!i) return;
    notice('');

    if (b.dataset.action === 'plus') {
      if (i.qty >= i.stok) return notice('Jumlah sudah mencapai batas stok.');
      run(() => SRApi.setQty(id, i.qty + 1));
    } else if (b.dataset.action === 'minus') {
      if (i.qty > 1) run(() => SRApi.setQty(id, i.qty - 1));
    } else if (b.dataset.action === 'remove') {
      if (!confirm(`Hapus ${i.nama} dari keranjang?`)) return;
      run(() => SRApi.remove(id)).then(ok => ok && notice('Produk dihapus dari keranjang.'));
    }
  });

  $('cart-items').addEventListener('change', e => {
    if (e.target.dataset.action !== 'select') return;
    const id = e.target.closest('[data-id]').dataset.id;
    e.target.checked ? selected.add(id) : selected.delete(id);
    render();
  });

  $('select-all').addEventListener('change', e => {
    selected = e.target.checked ? new Set(cart.map(i => i.id)) : new Set();
    render();
  });

  $('delete-selected').addEventListener('click', () => {
    if (!selected.size || !confirm(`Hapus ${selected.size} produk terpilih dari keranjang?`)) return;
    const ids = [...selected];
    run(() => SRApi.removeMany(ids)).then(ok => ok && notice('Produk terpilih berhasil dihapus.'));
  });

  $('suggestions').addEventListener('click', e => {
    const b = e.target.closest('[data-add]');
    if (!b) return;
    const p = catalog.find(x => x.id === b.dataset.add);
    if (!p) return;
    notice('');
    run(() => SRApi.add(p.id, 1), true).then(ok => ok && notice(p.nama + ' ditambahkan ke keranjang.'));
  });

  // =====================================================
  // CHECKOUT — kirim produk terpilih ke halaman checkout
  // =====================================================
  $('checkout').addEventListener('click', () => {
    const items = cart.filter(i => selected.has(i.id));
    if (!items.length) return;
    sessionStorage.setItem('sephorreal_checkout_selection', JSON.stringify(
      items.map(i => ({ id: i.id, nama: i.nama, merek: i.merek, gambar: i.gambar, harga: i.harga_akhir, qty: i.qty }))
    ));
    window.location.href = 'checkout.html';
  });

  window.addEventListener('produk:dimuat', render);
  window.muatProduk();

  // =====================================================
  // MULAI: wajib login, lalu muat keranjang dari database
  // =====================================================
  if (!SRApi.isLoggedIn()) {
    SRApi.requireLogin('Masuk dulu untuk melihat keranjangmu.');
  } else {
    SRApi.getCart().then(data => {
      selected = new Set(data.items.map(i => i.id));  // awalnya semua tercentang
      apply(data);
    }).catch(e => {
      if (e.status === 401) return SRApi.requireLogin('Sesi berakhir. Silakan masuk lagi.');
      render();
      notice(e.message);
    });
  }
})();
