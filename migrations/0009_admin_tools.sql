ALTER TABLE orders ADD COLUMN paid_at TEXT;
-- Only the admin sees this note.
ALTER TABLE orders ADD COLUMN admin_note TEXT NOT NULL DEFAULT '';
-- One row each time a customer opens Paystack, so the admin can ask Paystack about every attempt.
CREATE TABLE IF NOT EXISTS payment_attempts (
  reference TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS payment_attempts_order_idx ON payment_attempts(order_id);
-- Product photos uploaded in the admin, already shrunk to a small JPEG by the browser.
CREATE TABLE IF NOT EXISTS images (
  id TEXT PRIMARY KEY,
  data BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
