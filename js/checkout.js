(() => {
  'use strict';
  const SELECTION_KEY = 'sephorreal_checkout_selection';
  const $ = id => document.getElementById(id);
  const rupiah = value => 'Rp' + Math.round(Number(value) || 0).toLocaleString('id-ID');
  const products = Array.isArray(window.PRODUK) ? window.PRODUK : [];
  let selection = [];
  let total = 0;
  let lastOrderId = '';
  let done = false;
  const STATUS_LABEL = { berhasil: 'Checkout Berhasil', diproses: 'Sedang Diproses', selesai: 'Selesai' };

  try { selection = JSON.parse(sessionStorage.getItem(SELECTION_KEY) || '[]'); } catch (_) { selection = []; }
  if (!Array.isArray(selection)) selection = [];

  const items = selection.map(item => {
    const product = products.find(p => p.id === item.id && (!item.nama || p.nama === item.nama));
    const qty = Math.max(1, Math.floor(Number(item.qty) || 1));
    const price = product ? Math.round(product.harga * (1 - (product.diskon || 0) / 100)) : Math.max(0, Number(item.harga) || 0);
    return { id: item.id, nama: product?.nama || item.nama || 'Produk', merek: product?.merek || item.merek || '', gambar: product?.gambar || item.gambar || '', qty, harga: price, subtotal: price * qty };
  }).filter(item => item.qty > 0);

  const list = $('checkout-list');
  if (!items.length) {
    $('checkout-content').classList.add('hidden');
    $('empty-state').classList.remove('hidden');
  } else {
    total = items.reduce((sum, item) => sum + item.subtotal, 0);
    $('item-count').textContent = `${items.reduce((sum, item) => sum + item.qty, 0)} item`;
    $('subtotal').textContent = rupiah(total);
    $('grand-total').textContent = rupiah(total);
    items.forEach(item => {
      const row = document.createElement('article'); row.className = 'product-row';
      const img = document.createElement('img');
      if (item.gambar) img.src = urlGambarProduk(item.gambar);
      img.alt = item.nama; img.onerror = () => { img.style.display = 'none'; };
      const info = document.createElement('div');
      const name = document.createElement('p'); name.className = 'text-sm font-bold leading-5'; name.textContent = item.nama;
      const brand = document.createElement('p'); brand.className = 'mt-1 text-xs text-gray-500'; brand.textContent = item.merek;
      const qty = document.createElement('p'); qty.className = 'mt-2 text-xs text-gray-500'; qty.textContent = `Jumlah: ${item.qty}`;
      info.append(name, brand, qty);
      const price = document.createElement('strong'); price.className = 'text-sm whitespace-nowrap'; price.textContent = rupiah(item.subtotal);
      row.append(img, info, price); list.append(row);
    });
  }

  $('confirm-checkout').addEventListener('click', async () => {
    if (!items.length || done) return;
    const button = $('confirm-checkout');
    const original = button.innerHTML;
    button.disabled = true;
    button.textContent = 'Memproses pesanan…';
    try {
      const user = await SRSave.verify();
      if (!user) {
        try { sessionStorage.setItem('sr_return', 'pages/checkout.html'); } catch (_) {}
        window.location.href = SRSave.loginUrl;
        return;
      }

      const data = await SRSave.save(items.map(item => item.id));
      showSuccess(data.order);
    } catch (error) {
      alert(error.message);
      if (error.status === 401) window.location.href = SRSave.loginUrl;
      else if (error.status === 400 || error.status === 409) window.location.href = 'keranjang.html';
    } finally {
      if (!done) { button.disabled = false; button.innerHTML = original; }
    }
  });

  function showSuccess(order) {
    done = true;
    lastOrderId = order.id;
    $('order-number').textContent = order.id;
    $('success-total').textContent = rupiah(order.total);
    $('success-count').textContent = order.items.reduce((sum, item) => sum + item.qty, 0);
    $('success-status').textContent = STATUS_LABEL[order.status] || order.status;
    try { sessionStorage.removeItem(SELECTION_KEY); } catch (_) {}
    $('success-overlay').classList.add('show');
    document.body.style.overflow = 'hidden';
    celebrate();
  }

  function leave() {
    window.location.href = 'konfirmasi.html?no=' + encodeURIComponent(lastOrderId);
  }

  function celebrate() {
    const colors = ['#242424', '#555555', '#eeeeee', '#d6d6d6', '#ffffff'];
    for (let i = 0; i < 65; i++) {
      const bit = document.createElement('i'); bit.className = 'confetti';
      bit.style.left = Math.random() * 100 + 'vw'; bit.style.background = colors[i % colors.length];
      bit.style.animationDelay = (Math.random() * 1.2) + 's'; bit.style.transform = `rotate(${Math.random() * 360}deg)`;
      document.body.append(bit); setTimeout(() => bit.remove(), 4300);
    }
  }

  $('finish-button').addEventListener('click', leave);

  $('success-overlay').addEventListener('click', event => { if (event.target === $('success-overlay') && done) leave(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && done) leave(); });
})();
