/*
# Seed: settings, Anpara delivery zone, store categories + product-images storage bucket

1. Data (real configuration, not mock products)
- `settings`: shop name/tagline, UPI minimum (Rs 299), COD minimum (Rs 499), free delivery
  threshold, UPI payee details (shop VPA + name), support phone (placeholder to be edited
  by the owner in the admin settings screen), socials.
- `delivery_zones`: "Anpara" zone, pincode 231225, Rs 30 delivery fee, Rs 0 minimum order,
  free delivery above Rs 999, timing note.
- `categories`: the shop's real catalog headings — Induction, Mixer, Cooker, Appliances,
  Thali, Glass, Spoon, Steel & Brass (with parent "Utensils" grouping for thali/glass/spoon/
  steel if desired; kept flat with sort orders).

2. Storage
- Public storage bucket `product-images` for product photos.
- Storage policies: public read of product-images objects; only admins can upload/update/
  delete (checked via profiles.role through is_admin()).

3. Security
- settings readable publicly (contains no secrets), writable only by admin (policies from 001).
*/

INSERT INTO settings (key, value) VALUES
  ('shop_name', '"Kumar Bartan"'),
  ('shop_tagline', '"Kitchen appliances & utensils — Anpara"'),
  ('upi_min_order_value', '299'),
  ('cod_min_order_value', '499'),
  ('free_delivery_above', '999'),
  ('upi_id', '"kumarbartan@upi"'),
  ('upi_payee_name', '"Kumar Bartan"'),
  ('support_phone', '""'),
  ('support_whatsapp', '""'),
  ('shop_address', '"Anpara, Sonebhadra, Uttar Pradesh"'),
  ('shop_timings', '"10:00 AM – 8:30 PM"')
ON CONFLICT (key) DO NOTHING;

INSERT INTO delivery_zones (name, pincodes, city, delivery_fee, min_order_value, free_delivery_above, delivery_timings)
SELECT 'Anpara', ARRAY['231225']::text[], 'Sonebhadra', 30, 0, 999, 'Daily 10 AM – 8 PM'
WHERE NOT EXISTS (SELECT 1 FROM delivery_zones WHERE name = 'Anpara');

INSERT INTO categories (name, slug, icon, sort_order)
SELECT v.name, v.slug, v.icon, v.ord
FROM (VALUES
  ('Induction', 'induction', 'induction', 1),
  ('Mixer', 'mixer', 'mixer', 2),
  ('Cooker', 'cooker', 'cooker', 3),
  ('Appliances', 'appliances', 'appliances', 4),
  ('Thali', 'thali', 'thali', 5),
  ('Glass', 'glass', 'glass', 6),
  ('Spoon', 'spoon', 'spoon', 7),
  ('Steel & Brass', 'steel-brass', 'steel', 8)
) AS v(name, slug, icon, ord)
WHERE NOT EXISTS (SELECT 1 FROM categories WHERE slug = v.slug);

INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read product images objects" ON storage.objects;
CREATE POLICY "Public read product images objects" ON storage.objects
FOR SELECT TO anon, authenticated USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Admin uploads product images" ON storage.objects;
CREATE POLICY "Admin uploads product images" ON storage.objects
FOR INSERT TO authenticated WITH CHECK (bucket_id = 'product-images' AND is_admin());

DROP POLICY IF EXISTS "Admin updates product images" ON storage.objects;
CREATE POLICY "Admin updates product images" ON storage.objects
FOR UPDATE TO authenticated USING (bucket_id = 'product-images' AND is_admin());

DROP POLICY IF EXISTS "Admin deletes product images" ON storage.objects;
CREATE POLICY "Admin deletes product images" ON storage.objects
FOR DELETE TO authenticated USING (bucket_id = 'product-images' AND is_admin());
