/*
# Core catalog: categories, products, variants, images, suppliers, purchases, settings, coupons

1. New Tables
- `categories`: product categories with self-referencing parent for subcategories.
  Columns: id, name, slug (unique), parent_id, icon, image_url, sort_order, is_active, timestamps.
- `suppliers`: product suppliers for purchase management.
  Columns: id, name, phone, address, notes, is_active, timestamps.
- `products`: catalog products.
  Columns: id, name, slug (unique), description, category_id, brand, hsn_code, is_active,
  rating_avg, rating_count, timestamps.
- `product_images`: multiple images per product. Columns: id, product_id, url, alt, sort_order, created_at.
- `product_variants`: purchasable variants (SKU). Columns: id, product_id, sku (unique), name,
  mrp, price, cost_price, stock_qty, low_stock_threshold, weight_grams, is_active, timestamps.
- `purchases`: incoming purchase orders from suppliers. Columns: id, supplier_id, invoice_no,
  purchase_date, subtotal, tax_amount, other_charges, total, status ('draft'|'received'|'cancelled'),
  notes, created_by, timestamps.
- `purchase_items`: line items of purchases. Columns: id, purchase_id, variant_id, qty, rate, amount, created_at.
- `settings`: key-value website settings. Columns: key (primary key), value jsonb, updated_at.
- `coupons`: discount coupons. Columns: id, code (unique), type ('percent'|'flat'), value,
  min_order_value, max_discount, starts_at, ends_at, usage_limit, used_count, is_active, timestamps.

2. Security
- RLS enabled on all tables.
- Public read on active categories, products, variants, images, coupons, settings.
- All writes restricted to is_admin() users via policies (helpers already exist).
- Explicit GRANTs for anon + authenticated SELECT on public-read tables; full CRUD grants for
  authenticated on admin-managed tables, narrowed by is_admin() policies.

3. Notes
- cost_price on variants feeds the profit reports.
- variant stock_qty is only mutated by stock-movement trigger functions (later migration),
  so customers can never write to it directly.
*/

CREATE TABLE IF NOT EXISTS categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  parent_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  icon text,
  image_url text,
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text,
  address text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  brand text,
  hsn_code text,
  is_active boolean NOT NULL DEFAULT true,
  rating_avg numeric(3,2) NOT NULL DEFAULT 0,
  rating_count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  url text NOT NULL,
  alt text,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku text NOT NULL UNIQUE,
  name text NOT NULL,
  mrp numeric(12,2) NOT NULL CHECK (mrp >= 0),
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  cost_price numeric(12,2) NOT NULL DEFAULT 0,
  stock_qty int NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  low_stock_threshold int NOT NULL DEFAULT 5,
  weight_grams int,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid REFERENCES suppliers(id) ON DELETE SET NULL,
  invoice_no text,
  purchase_date date NOT NULL DEFAULT current_date,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  tax_amount numeric(12,2) NOT NULL DEFAULT 0,
  other_charges numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('draft','received','cancelled')),
  notes text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS purchase_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id uuid NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  qty int NOT NULL CHECK (qty > 0),
  rate numeric(12,2) NOT NULL,
  amount numeric(12,2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  type text NOT NULL CHECK (type IN ('percent','flat')),
  value numeric(12,2) NOT NULL CHECK (value > 0),
  min_order_value numeric(12,2) NOT NULL DEFAULT 0,
  max_discount numeric(12,2),
  starts_at timestamptz,
  ends_at timestamptz,
  usage_limit int,
  used_count int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_active ON products(is_active);
CREATE INDEX IF NOT EXISTS idx_variants_product ON product_variants(product_id);
CREATE INDEX IF NOT EXISTS idx_images_product ON product_images(product_id);
CREATE INDEX IF NOT EXISTS idx_categories_parent ON categories(parent_id);

ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON categories, products, product_images, product_variants, settings, coupons TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON suppliers, purchases, purchase_items TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON categories, products, product_images, product_variants, settings, coupons TO authenticated;

DROP POLICY IF EXISTS "Public read active categories" ON categories;
CREATE POLICY "Public read active categories" ON categories
FOR SELECT TO anon, authenticated USING (is_active = true OR is_admin());

DROP POLICY IF EXISTS "Public read active products" ON products;
CREATE POLICY "Public read active products" ON products
FOR SELECT TO anon, authenticated USING (is_active = true OR is_admin());

DROP POLICY IF EXISTS "Public read product images" ON product_images;
CREATE POLICY "Public read product images" ON product_images
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read active variants" ON product_variants;
CREATE POLICY "Public read active variants" ON product_variants
FOR SELECT TO anon, authenticated USING (is_active = true OR is_admin());

DROP POLICY IF EXISTS "Public read settings" ON settings;
CREATE POLICY "Public read settings" ON settings
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public read active coupons" ON coupons;
CREATE POLICY "Public read active coupons" ON coupons
FOR SELECT TO anon, authenticated USING (is_active = true OR is_admin());

DROP POLICY IF EXISTS "Admin full suppliers" ON suppliers;
CREATE POLICY "Admin full suppliers" ON suppliers
FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "Admin full purchases" ON purchases;
CREATE POLICY "Admin full purchases" ON purchases
FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "Admin full purchase items" ON purchase_items;
CREATE POLICY "Admin full purchase items" ON purchase_items
FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "Admin write categories" ON categories;
CREATE POLICY "Admin write categories" ON categories
FOR INSERT TO authenticated WITH CHECK (is_admin());
DROP POLICY IF EXISTS "Admin update categories" ON categories;
CREATE POLICY "Admin update categories" ON categories
FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());
DROP POLICY IF EXISTS "Admin delete categories" ON categories;
CREATE POLICY "Admin delete categories" ON categories
FOR DELETE TO authenticated USING (is_admin());

DROP POLICY IF EXISTS "Admin write products" ON products;
CREATE POLICY "Admin write products" ON products
FOR INSERT TO authenticated WITH CHECK (is_admin());
DROP POLICY IF EXISTS "Admin update products" ON products;
CREATE POLICY "Admin update products" ON products
FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());
DROP POLICY IF EXISTS "Admin delete products" ON products;
CREATE POLICY "Admin delete products" ON products
FOR DELETE TO authenticated USING (is_admin());

DROP POLICY IF EXISTS "Admin write product images" ON product_images;
CREATE POLICY "Admin write product images" ON product_images
FOR INSERT TO authenticated WITH CHECK (is_admin());
DROP POLICY IF EXISTS "Admin update product images" ON product_images;
CREATE POLICY "Admin update product images" ON product_images
FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());
DROP POLICY IF EXISTS "Admin delete product images" ON product_images;
CREATE POLICY "Admin delete product images" ON product_images
FOR DELETE TO authenticated USING (is_admin());

DROP POLICY IF EXISTS "Admin write variants" ON product_variants;
CREATE POLICY "Admin write variants" ON product_variants
FOR INSERT TO authenticated WITH CHECK (is_admin());
DROP POLICY IF EXISTS "Admin update variants" ON product_variants;
CREATE POLICY "Admin update variants" ON product_variants
FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());
DROP POLICY IF EXISTS "Admin delete variants" ON product_variants;
CREATE POLICY "Admin delete variants" ON product_variants
FOR DELETE TO authenticated USING (is_admin());

DROP POLICY IF EXISTS "Admin write settings" ON settings;
CREATE POLICY "Admin write settings" ON settings
FOR INSERT TO authenticated WITH CHECK (is_admin());
DROP POLICY IF EXISTS "Admin update settings" ON settings;
CREATE POLICY "Admin update settings" ON settings
FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "Admin write coupons" ON coupons;
CREATE POLICY "Admin write coupons" ON coupons
FOR INSERT TO authenticated WITH CHECK (is_admin());
DROP POLICY IF EXISTS "Admin update coupons" ON coupons;
CREATE POLICY "Admin update coupons" ON coupons
FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());
DROP POLICY IF EXISTS "Admin delete coupons" ON coupons;
CREATE POLICY "Admin delete coupons" ON coupons
FOR DELETE TO authenticated USING (is_admin());
