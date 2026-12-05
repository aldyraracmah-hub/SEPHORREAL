CREATE SEQUENCE IF NOT EXISTS order_number_seq START 1;

CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  order_number VARCHAR(20) NOT NULL UNIQUE
    DEFAULT ('SPR-' || LPAD(nextval('order_number_seq')::text, 6, '0')),
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status VARCHAR(10) NOT NULL DEFAULT 'berhasil'
    CHECK (status IN ('berhasil', 'diproses', 'selesai')),
  subtotal NUMERIC(14,2) NOT NULL CHECK (subtotal >= 0),
  total NUMERIC(14,2) NOT NULL CHECK (total >= 0),
  recipient_name VARCHAR(100) NOT NULL,
  recipient_phone VARCHAR(16),
  recipient_address VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS order_items (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES produk(id) ON DELETE SET NULL,
  kode_produk VARCHAR(50) NOT NULL,
  nama VARCHAR(200) NOT NULL,
  kategori VARCHAR(100),
  harga NUMERIC(14,2) NOT NULL CHECK (harga >= 0),
  qty INTEGER NOT NULL CHECK (qty > 0)
);

CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
