(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const rupiah = value => 'Rp' + Math.round(Number(value) || 0).toLocaleString('id-ID');
  const STATUS_LABEL = { berhasil: 'Checkout Berhasil', diproses: 'Sedang Diproses', selesai: 'Selesai' };
  const orderNumber = new URLSearchParams(window.location.search).get('no') || '';

  function showError(message) {
    $('loading').classList.add('hidden');
    $('content').classList.add('hidden');
    $('error-text').textContent = message;
    $('error').classList.remove('hidden');
  }

  function render(order) {
    const qty = order.items.reduce((sum, item) => sum + item.qty, 0);
    const user = SRApi.currentUser();
    document.title = 'Konfirmasi ' + order.id + ' | SEPHORREAL';

    $('who').textContent = (user && user.name ? user.name : order.recipient.name || 'pembeli').split(' ')[0];
    $('order-id').textContent = order.id;
    $('order-date').textContent = new Date(order.createdAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
    $('status-badge').textContent = '✓ ' + (STATUS_LABEL[order.status] || order.status);
    $('qty').textContent = qty;
    $('subtotal').textContent = rupiah(order.subtotal);
    $('total').textContent = rupiah(order.total);
    $('r-name').textContent = order.recipient.name || '-';
    $('r-phone').textContent = order.recipient.phone || 'Nomor HP belum diisi';
    $('r-address').textContent = order.recipient.address || 'Alamat belum diisi';
    $('detail-link').href = '../akun.html#/pesanan/' + encodeURIComponent(order.id);

    // textContent dipakai (bukan innerHTML) supaya nama produk tidak bisa menyisipkan HTML.
    const list = $('items');
    list.textContent = '';
    order.items.forEach(item => {
      const li = document.createElement('li');
      li.className = 'flex items-start gap-4 py-4';
      const tile = document.createElement('span');
      tile.className = 'grid h-14 w-14 shrink-0 place-items-center border-2 border-black bg-gray-100 font-display text-lg font-bold';
      tile.textContent = String(item.name || '?').charAt(0).toUpperCase();
      const info = document.createElement('div');
      info.className = 'min-w-0 flex-1';
      const name = document.createElement('p');
      name.className = 'font-medium';
      name.textContent = item.name;
      const meta = document.createElement('p');
      meta.className = 'text-[13px] text-gray-700';
      meta.textContent = (item.category ? item.category + ' · ' : '') + item.qty + ' × ' + rupiah(item.price);
      info.append(name, meta);
      const sub = document.createElement('p');
      sub.className = 'shrink-0 font-display text-base font-bold';
      sub.textContent = rupiah(item.price * item.qty);
      li.append(tile, info, sub);
      list.append(li);
    });

    $('loading').classList.add('hidden');
    $('error').classList.add('hidden');
    $('content').classList.remove('hidden');
  }

  async function load() {
    if (!SRApi.isLoggedIn()) return SRApi.requireLogin('Masuk dulu untuk melihat pesananmu.');
    if (!orderNumber) return showError('Nomor pesanan tidak ada di alamat halaman.');
    try {
      await SRApi.me();
      const data = await SRApi.getOrder(orderNumber);
      render(data.order);
    } catch (error) {
      if (error.status === 401) return SRApi.requireLogin('Sesi berakhir. Silakan masuk lagi.');
      showError(error.status === 404 ? 'Pesanan ini tidak ada di akunmu.' : error.message);
    }
  }

  load();
})();
