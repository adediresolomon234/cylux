-- Replace the starter photos that did not match their products. Products whose image has changed are left alone.
UPDATE products SET image = 'https://images.pexels.com/photos/36200018/pexels-photo-36200018.jpeg?auto=compress&cs=tinysrgb&w=900' WHERE id = 'silk-press' AND image LIKE '%photo-1522335789203-aabd1fc54bc9%';
UPDATE products SET image = 'https://images.pexels.com/photos/27411737/pexels-photo-27411737.jpeg?auto=compress&cs=tinysrgb&w=900' WHERE id = 'soft-life' AND image LIKE '%photo-1580618672591-eb180b1a973f%';
UPDATE products SET image = 'https://images.pexels.com/photos/30345423/pexels-photo-30345423.jpeg?auto=compress&cs=tinysrgb&w=900' WHERE id = 'curl-cream' AND image LIKE '%photo-1608248543803-ba4f8c70ae0b%';
UPDATE products SET image = 'https://images.pexels.com/photos/18642707/pexels-photo-18642707.jpeg?auto=compress&cs=tinysrgb&w=900' WHERE id = 'everyday-clip' AND image LIKE '%photo-1524504388940-b1c1722653e1%';
UPDATE products SET image = 'https://images.unsplash.com/photo-1582328555849-f56e78425d1d?auto=format&fit=crop&w=900&q=85' WHERE id = 'deep-wave' AND image LIKE '%photo-1534528741775-53994a69daeb%';
