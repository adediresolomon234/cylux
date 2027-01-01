CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  price INTEGER NOT NULL,
  old_price INTEGER,
  description TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  stock INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  customer_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  total INTEGER NOT NULL,
  payment_method TEXT NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'pending',
  order_status TEXT NOT NULL DEFAULT 'awaiting_payment',
  provider_reference TEXT,
  inventory_committed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS order_items (
  order_id TEXT NOT NULL REFERENCES orders(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  quantity INTEGER NOT NULL,
  unit_price INTEGER NOT NULL,
  PRIMARY KEY (order_id, product_id)
);

CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders(created_at DESC);

INSERT OR IGNORE INTO products (id, name, category, price, old_price, description, image, stock) VALUES
  ('silk-press', 'Silk Press Bundles', 'Bundles', 78500, 92000, 'Soft, full-bodied virgin hair with a natural lustre.', 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=900&q=85', 12),
  ('soft-life', 'Soft Life Closure Wig', 'Wigs', 148000, NULL, 'Ready-to-wear body wave, made for your everyday.', 'https://images.unsplash.com/photo-1580618672591-eb180b1a973f?auto=format&fit=crop&w=900&q=85', 7),
  ('curl-cream', 'Cloud Nine Curl Cream', 'Care', 18500, NULL, 'A creamy, nourishing definition for curls and coils.', 'https://images.unsplash.com/photo-1608248543803-ba4f8c70ae0b?auto=format&fit=crop&w=900&q=85', 24),
  ('everyday-clip', 'Everyday Clip-In Set', 'Extensions', 49000, NULL, 'Five easy pieces for a little extra length and volume.', 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=900&q=85', 9),
  ('scalp-serum', 'Root Ritual Scalp Serum', 'Care', 22000, NULL, 'A lightweight botanical oil to nourish your scalp.', 'https://images.unsplash.com/photo-1608571423902-eed4a5ad8108?auto=format&fit=crop&w=900&q=85', 18),
  ('deep-wave', 'Deep Wave Bundle', 'Bundles', 67500, NULL, 'Defined, touchable waves with beautiful movement.', 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=900&q=85', 0);