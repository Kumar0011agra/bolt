/*
# Delivery system, finance, notifications, audit logs + payments policy fix

1. New Tables
- `delivery_zones`: local delivery areas. Columns: id, name, pincodes text[] , city,
  delivery_fee numeric, min_order_value numeric, free_delivery_above numeric (nullable),
  delivery_timings text, is_active, timestamps.
- `delivery_staff_profile`: extra per-staff delivery info. Columns: id (user id), vehicle_no,
  is_available, max_orders_per_day, timestamps.
- `expenses`: shop expense entries. Columns: id, expense_date, category, description, amount,
  paid_to, created_by, timestamps.
- `invoices`: generated invoice numbers per order. Columns: id, order_id (unique), invoice_no (unique),
  issued_at, total, status ('issued'|'cancelled'), created_at.
- `notifications`: in-app notifications. Columns: id, user_id (nullable = broadcast to admins),
  audience ('user'|'admin'), title, body, type, is_read, link, created_at.
- `audit_logs`: immutable trail of sensitive actions. Columns: id, actor_id, action, entity, entity_id,
  details jsonb, created_at. Insert allowed for any authenticated (staff recording actions),
  no update/delete for anyone (except service role).

2. Fixes
- "Customer records pending payment" policy on payments correlated orders by the wrong column;
  recreated correlating orders.id = payments.order_id.

3. Security
- RLS + explicit policies on all new tables: public read of active delivery zones (checkout
  needs the pincodes), customers read their own notifications, admins manage everything,
  staff read zones and their profile row, staff append audit logs but cannot edit them.
- Grants for anon (zones only) and authenticated as per policies.

4. Notes
- pincodes as text[] supports the pincode delivery validation at checkout.
*/

CREATE TABLE IF NOT EXISTS delivery_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  pincodes text[] NOT NULL DEFAULT '{}',
  city text,
  delivery_fee numeric(12,2) NOT NULL DEFAULT 0,
  min_order_value numeric(12,2) NOT NULL DEFAULT 0,
  free_delivery_above numeric(12,2),
  delivery_timings text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS delivery_staff_profile (
  id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  vehicle_no text,
  is_available boolean NOT NULL DEFAULT true,
  max_orders_per_day int NOT NULL DEFAULT 10,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_date date NOT NULL DEFAULT current_date,
  category text NOT NULL,
  description text,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  paid_to text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  invoice_no text NOT NULL UNIQUE,
  issued_at timestamptz NOT NULL DEFAULT now(),
  total numeric(12,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'issued' CHECK (status IN ('issued','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  audience text NOT NULL DEFAULT 'user' CHECK (audience IN ('user','admin')),
  title text NOT NULL,
  body text,
  type text,
  is_read boolean NOT NULL DEFAULT false,
  link text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity text,
  entity_id text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_zones_pincodes ON delivery_zones USING GIN (pincodes);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_audience ON notifications(audience);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);

ALTER TABLE delivery_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_staff_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON delivery_zones TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON delivery_zones, expenses, invoices TO authenticated;
GRANT SELECT, INSERT, UPDATE ON notifications TO authenticated;
GRANT SELECT, INSERT ON audit_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON delivery_zones, delivery_staff_profile, expenses, invoices, notifications, audit_logs TO service_role;

DROP POLICY IF EXISTS "Public read active zones" ON delivery_zones;
CREATE POLICY "Public read active zones" ON delivery_zones
FOR SELECT TO anon, authenticated USING (is_active = true OR is_admin());

DROP POLICY IF EXISTS "Admin manages zones" ON delivery_zones;
CREATE POLICY "Admin manages zones" ON delivery_zones
FOR INSERT TO authenticated WITH CHECK (is_admin());
DROP POLICY IF EXISTS "Admin updates zones" ON delivery_zones;
CREATE POLICY "Admin updates zones" ON delivery_zones
FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());
DROP POLICY IF EXISTS "Admin deletes zones" ON delivery_zones;
CREATE POLICY "Admin deletes zones" ON delivery_zones
FOR DELETE TO authenticated USING (is_admin());

DROP POLICY IF EXISTS "Staff read own delivery profile" ON delivery_staff_profile;
CREATE POLICY "Staff read own delivery profile" ON delivery_staff_profile
FOR SELECT TO authenticated USING (auth.uid() = id OR is_admin());

DROP POLICY IF EXISTS "Staff update own delivery profile" ON delivery_staff_profile;
CREATE POLICY "Staff update own delivery profile" ON delivery_staff_profile
FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Staff insert own delivery profile" ON delivery_staff_profile;
CREATE POLICY "Staff insert own delivery profile" ON delivery_staff_profile
FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Admin manages delivery profiles" ON delivery_staff_profile;
CREATE POLICY "Admin manages delivery profiles" ON delivery_staff_profile
FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin());

DROP POLICY IF EXISTS "Admin reads expenses" ON expenses;
CREATE POLICY "Admin reads expenses" ON expenses
FOR SELECT TO authenticated USING (is_admin());
DROP POLICY IF EXISTS "Admin creates expenses" ON expenses;
CREATE POLICY "Admin creates expenses" ON expenses
FOR INSERT TO authenticated WITH CHECK (is_admin());
DROP POLICY IF EXISTS "Admin updates expenses" ON expenses;
CREATE POLICY "Admin updates expenses" ON expenses
FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (is_admin());
DROP POLICY IF EXISTS "Admin deletes expenses" ON expenses;
CREATE POLICY "Admin deletes expenses" ON expenses
FOR DELETE TO authenticated USING (is_admin());

DROP POLICY IF EXISTS "Read own invoices" ON invoices;
CREATE POLICY "Read own invoices" ON invoices
FOR SELECT TO authenticated
USING (is_admin() OR EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id AND o.user_id = auth.uid()));

DROP POLICY IF EXISTS "System creates invoices" ON invoices;
CREATE POLICY "System creates invoices" ON invoices
FOR INSERT TO authenticated WITH CHECK (is_staff());

DROP POLICY IF EXISTS "Admin updates invoices" ON invoices;
CREATE POLICY "Admin updates invoices" ON invoices
FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (true);

DROP POLICY IF EXISTS "Read own notifications" ON notifications;
CREATE POLICY "Read own notifications" ON notifications
FOR SELECT TO authenticated USING ((user_id = auth.uid()) OR (audience = 'admin' AND is_admin()));

DROP POLICY IF EXISTS "Update own notifications" ON notifications;
CREATE POLICY "Update own notifications" ON notifications
FOR UPDATE TO authenticated
USING (user_id = auth.uid() OR (audience = 'admin' AND is_admin()))
WITH CHECK (user_id = auth.uid() OR (audience = 'admin' AND is_admin()));

DROP POLICY IF EXISTS "Staff creates notifications" ON notifications;
CREATE POLICY "Staff creates notifications" ON notifications
FOR INSERT TO authenticated WITH CHECK (is_staff());

DROP POLICY IF EXISTS "Staff appends audit logs" ON audit_logs;
CREATE POLICY "Staff appends audit logs" ON audit_logs
FOR INSERT TO authenticated WITH CHECK (is_staff());

DROP POLICY IF EXISTS "Admin reads audit logs" ON audit_logs;
CREATE POLICY "Admin reads audit logs" ON audit_logs
FOR SELECT TO authenticated USING (is_admin());

-- Fix: the payments insert policy must correlate orders.id = payments.order_id
DROP POLICY IF EXISTS "Customer records pending payment" ON payments;
CREATE POLICY "Customer records pending payment" ON payments
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM orders o WHERE o.id = payments.order_id AND o.user_id = auth.uid())
  AND status = 'pending'
  AND amount = (SELECT o.total FROM orders o WHERE o.id = payments.order_id)
  AND method = (SELECT o.payment_method FROM orders o WHERE o.id = payments.order_id)
);

-- Reviews must be readable anonymously
GRANT SELECT ON reviews TO anon;
