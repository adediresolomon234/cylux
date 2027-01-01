-- The store sells hair products and wig tools only. Old items are archived, not deleted, so past orders still resolve.
UPDATE products SET status = 'archived' WHERE category IN ('Wigs', 'Bundles', 'Extensions');
UPDATE products SET category = 'Hair products' WHERE category = 'Care';
-- Sample wig tools: replace with real stock and prices before launch.
INSERT OR IGNORE INTO products (id, name, category, price, old_price, description, image, stock) VALUES
  ('wig-comb-set', 'Wig Styling Comb & Brush Set', 'Wig tools', 12000, NULL, 'Combs, clips and a round brush to detangle and style your wigs.', 'https://images.pexels.com/photos/8468143/pexels-photo-8468143.jpeg?auto=compress&cs=tinysrgb&w=900', 15),
  ('tint-brush-set', 'Tint Brush & Clip Set', 'Wig tools', 9500, NULL, 'Brushes, a mixing bowl and sectioning clips for colouring and customising wigs.', 'https://images.pexels.com/photos/8468139/pexels-photo-8468139.jpeg?auto=compress&cs=tinysrgb&w=900', 20),
  ('round-brush', 'Round Styling Brush', 'Wig tools', 7500, NULL, 'A vented round brush for smooth blowouts, curls and volume.', 'https://images.pexels.com/photos/8468177/pexels-photo-8468177.jpeg?auto=compress&cs=tinysrgb&w=900', 18);
