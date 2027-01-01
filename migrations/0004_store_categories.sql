-- Move products into the seven store categories.
UPDATE products SET category = 'Hair Styling Tools' WHERE id = 'round-brush';
UPDATE products SET category = 'Wig Installation Essentials' WHERE id = 'wig-comb-set';
UPDATE products SET category = 'Colour Essentials' WHERE id = 'tint-brush-set';
UPDATE products SET category = 'Hair Styling Products' WHERE id = 'curl-cream';
UPDATE products SET category = 'Hair Care & Treatment' WHERE id = 'scalp-serum';
UPDATE products SET category = 'Hair Care & Treatment' WHERE category = 'Hair products';
UPDATE products SET category = 'Wig Installation Essentials' WHERE category = 'Wig tools';
-- Sample products: replace with real stock and prices before launch.
INSERT OR IGNORE INTO products (id, name, category, price, old_price, description, image, stock) VALUES
  ('ionic-dryer', 'Ionic Hair Dryer', 'Hair Styling Tools', 35000, NULL, 'A lightweight dryer for fast, smooth blow-dries.', 'https://images.pexels.com/photos/973406/pexels-photo-973406.jpeg?auto=compress&cs=tinysrgb&w=900', 10),
  ('paddle-wig-brush', 'Paddle Wig Brush', 'Wig Installation Essentials', 6500, NULL, 'Cushioned bristles that detangle wigs gently.', 'https://images.pexels.com/photos/6923351/pexels-photo-6923351.jpeg?auto=compress&cs=tinysrgb&w=900', 25),
  ('moisture-conditioner', 'Moisture Conditioner', 'Hair Care & Treatment', 14000, NULL, 'Softens and detangles dry, thirsty hair.', 'https://images.pexels.com/photos/7428103/pexels-photo-7428103.jpeg?auto=compress&cs=tinysrgb&w=900', 20),
  ('heat-protect-spray', 'Heat Protect Spray', 'Hair Styling Products', 9000, NULL, 'A light mist to use before dryers and hot tools.', 'https://images.pexels.com/photos/8166611/pexels-photo-8166611.jpeg?auto=compress&cs=tinysrgb&w=900', 22),
  ('colour-bowl-brush', 'Colour Bowl & Brush', 'Colour Essentials', 4500, NULL, 'A mixing bowl and tint brush for even colour.', 'https://images.pexels.com/photos/8468156/pexels-photo-8468156.jpeg?auto=compress&cs=tinysrgb&w=900', 30),
  ('weaving-thread-set', 'Weaving Thread Set', 'Wig Making Essentials', 5000, NULL, 'Strong thread in assorted shades for sewing wefts.', 'https://images.pexels.com/photos/6461528/pexels-photo-6461528.jpeg?auto=compress&cs=tinysrgb&w=900', 40),
  ('wig-making-scissors', 'Wig Making Scissors', 'Wig Making Essentials', 6000, NULL, 'Sharp scissors for trimming wefts, thread and lace.', 'https://images.pexels.com/photos/6461495/pexels-photo-6461495.jpeg?auto=compress&cs=tinysrgb&w=900', 16),
  ('satin-scrunchies', 'Satin Scrunchie Set', 'Hair Accessories', 4000, NULL, 'Soft scrunchies that go easy on your hair.', 'https://images.pexels.com/photos/37195179/pexels-photo-37195179.jpeg?auto=compress&cs=tinysrgb&w=900', 35),
  ('claw-clip-set', 'Claw Clip Set', 'Hair Accessories', 5500, NULL, 'Six claw clips for quick, easy updos.', 'https://images.pexels.com/photos/33343184/pexels-photo-33343184.jpeg?auto=compress&cs=tinysrgb&w=900', 28);
