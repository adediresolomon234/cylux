CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Sign-ins and password links. Only a hash of each token is kept. expires_at is in milliseconds.
CREATE TABLE IF NOT EXISTS customer_tokens (
  token_hash TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES customers(id),
  kind TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS customer_tokens_customer_idx ON customer_tokens(customer_id);
ALTER TABLE orders ADD COLUMN customer_id TEXT;
ALTER TABLE orders ADD COLUMN shipped_at TEXT;
ALTER TABLE orders ADD COLUMN delivered_at TEXT;
ALTER TABLE orders ADD COLUMN cancelled_at TEXT;
ALTER TABLE orders ADD COLUMN refunded_at TEXT;
-- For paid orders: '', 'requested' by the customer, or 'declined' by the store.
ALTER TABLE orders ADD COLUMN cancel_request TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS orders_customer_idx ON orders(customer_id);
