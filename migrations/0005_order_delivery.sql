-- delivery_fee is NULL while the fee still has to be agreed with the customer. orders.total includes the fee once it is set.
ALTER TABLE orders ADD COLUMN delivery_method TEXT NOT NULL DEFAULT 'delivery';
ALTER TABLE orders ADD COLUMN delivery_fee INTEGER;
ALTER TABLE orders ADD COLUMN notes TEXT NOT NULL DEFAULT '';
