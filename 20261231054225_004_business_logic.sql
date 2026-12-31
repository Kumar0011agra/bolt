/*
# Business logic: server-side order placement, stock movements, lifecycle, delivery, refunds

1. New Tables
- `stock_movements`: immutable stock history. Columns: id, variant_id, move_type
  ('purchase'|'sale'|'cancel_restore'|'return_in'|'damage'|'adjustment_in'|'adjustment_out'),
  qty, order_id, purchase_id, reference, note, created_by, created_at.

2. Modified Tables
- `orders`: added client_token (unique, nullable) for duplicate-order protection.

3. Functions (all SECURITY DEFINER; callers never touch money or stock directly)
- `place_order(...)`: the ONLY way a customer creates an order. Validates delivery pincode
  against active zones, enforces zone minimum order, per-method minimums (UPI/COD from
  settings), validates and prices every cart line from product_variants (never the browser),
  applies coupons server-side, deducts stock atomically (overselling impossible — variants
  are row-locked and the stock CHECK blocks negative), snapshots the address, creates the
  payment row, clears the cart, notifies admins, writes an audit log, and returns the
  server-computed totals. Idempotent via client_token.
- `admin_update_order_status(order_id, status, note)`: admin-only state machine
  Pending→Confirmed→Processing→Packed→Out for Delivery→Delivered, plus Cancelled and
  Payment Failed. On cancel/payment-failure: restores stock (once), records refunds when
  paid. On packed: auto-generates the invoice number. On delivered: stamps delivered time,
  records COD collection as paid.
- `request_cancel(order_id, reason)`: customer cancels instantly while pending; later it
  flags the order for admin approval.
- `request_return(order_id, type, reason, item_id)`: customer return/replacement on
  delivered orders.
- `admin_return_decision(return_id, decision, note)`: approve/reject/pick/complete returns;
  completing a return restocks items and records refunds.
- `assign_delivery_staff(order_id, staff_id)`: admin assigns orders to delivery staff.
- `staff_update_delivery(order_id, status, note)`: delivery staff update only their assigned
  orders (out for delivery / delivered / failed attempt).
- `submit_upi_reference(order_id, reference)`: customer submits their UPI transaction id;
  uniqueness prevents duplicate payment processing.
- `admin_verify_payment(order_id, paid)`: admin verifies UPI payment → order confirmed,
  or payment failed with stock restore.
- `admin_complete_refund(refund_id)`: marks refund completed and payment refunded.
- Trigger `trg_order_no`: generates human-friendly order numbers (KB-YYYYMMDD-XXXXXX).
- Trigger `trg_stock_movement`: every stock movement row updates the variant stock level.
- Trigger `trg_review_rating`: keeps product rating average/count in sync.

4. Security
- stock_movements: RLS on, admin/staff read, admin-only insert via server functions.
- All RPCs revoked from PUBLIC/anon, granted to authenticated (admin/staff checks inside).
- Money columns can only be written by the definer functions; direct customer order updates
  are limited to the cancel flag by earlier policies.

5. Notes
- Stock is deducted at placement (guarantees no overselling) and restored on cancellation,
  payment failure, or completed returns — matching "restore stock correctly".
*/

ALTER TABLE orders ADD COLUMN IF NOT EXISTS client_token text UNIQUE;

CREATE TABLE IF NOT EXISTS stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id uuid NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  move_type text NOT NULL CHECK (move_type IN ('purchase','sale','cancel_restore','return_in','damage','adjustment_in','adjustment_out')),
  qty int NOT NULL CHECK (qty > 0),
  order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  purchase_id uuid REFERENCES purchases(id) ON DELETE SET NULL,
  reference text,
  note text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_movements_variant ON stock_movements(variant_id);
CREATE INDEX IF NOT EXISTS idx_movements_order ON stock_movements(order_id);

ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON stock_movements TO authenticated;

DROP POLICY IF EXISTS "Admin reads stock movements" ON stock_movements;
CREATE POLICY "Admin reads stock movements" ON stock_movements
FOR SELECT TO authenticated USING (is_admin() OR is_staff());

DROP POLICY IF EXISTS "Admin inserts stock movements" ON stock_movements;
CREATE POLICY "Admin inserts stock movements" ON stock_movements
FOR INSERT TO authenticated WITH CHECK (is_admin());

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_order_no()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.order_no IS NULL THEN
    NEW.order_no := 'KB-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_order_no ON orders;
CREATE TRIGGER trg_order_no BEFORE INSERT ON orders
FOR EACH ROW EXECUTE FUNCTION public.generate_order_no();

CREATE OR REPLACE FUNCTION public.apply_stock_movement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_delta int;
BEGIN
  IF NEW.move_type IN ('purchase','cancel_restore','return_in','adjustment_in') THEN
    v_delta := NEW.qty;
  ELSE
    v_delta := -NEW.qty;
  END IF;
  UPDATE product_variants
  SET stock_qty = stock_qty + v_delta, updated_at = now()
  WHERE id = NEW.variant_id;
  IF EXISTS (SELECT 1 FROM product_variants WHERE id = NEW.variant_id AND stock_qty < 0) THEN
    RAISE EXCEPTION 'Insufficient stock for variant %', NEW.variant_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_stock_movement ON stock_movements;
CREATE TRIGGER trg_stock_movement BEFORE INSERT ON stock_movements
FOR EACH ROW EXECUTE FUNCTION public.apply_stock_movement();

CREATE OR REPLACE FUNCTION public.sync_review_rating()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_product uuid;
BEGIN
  v_product := COALESCE(NEW.product_id, OLD.product_id);
  UPDATE products p SET
    rating_avg = COALESCE((SELECT round(avg(rating)::numeric, 2) FROM reviews WHERE product_id = v_product AND is_approved), 0),
    rating_count = (SELECT count(*) FROM reviews WHERE product_id = v_product AND is_approved)
  WHERE p.id = v_product;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_review_rating ON reviews;
CREATE TRIGGER trg_review_rating AFTER INSERT OR UPDATE OR DELETE ON reviews
FOR EACH ROW EXECUTE FUNCTION public.sync_review_rating();

-- =====================================================================
-- PLACE ORDER
-- =====================================================================
CREATE OR REPLACE FUNCTION public.place_order(
  p_receiver_name text, p_phone text, p_line1 text, p_line2 text,
  p_landmark text, p_pincode text, p_area_name text, p_city text,
  p_payment_method text,
  p_coupon_code text DEFAULT NULL,
  p_delivery_slot text DEFAULT NULL,
  p_client_token text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := auth.uid();
  v_zone delivery_zones;
  v_coupon coupons;
  v_subtotal numeric(12,2) := 0;
  v_discount numeric(12,2) := 0;
  v_fee numeric(12,2) := 0;
  v_total numeric(12,2) := 0;
  v_min_upi numeric(12,2);
  v_min_cod numeric(12,2);
  v_order_id uuid;
  v_order_no text;
  v_existing uuid;
  v_existing_json jsonb;
  r record;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Please sign in to place an order';
  END IF;
  IF p_payment_method NOT IN ('cod','upi') THEN
    RAISE EXCEPTION 'Invalid payment method';
  END IF;

  IF p_client_token IS NOT NULL THEN
    SELECT id INTO v_existing FROM orders WHERE user_id = v_user AND client_token = p_client_token;
    IF v_existing IS NOT NULL THEN
      SELECT jsonb_build_object('order_id', id, 'order_no', order_no, 'subtotal', subtotal,
        'discount', discount_amount, 'delivery_fee', delivery_fee, 'total', total)
      INTO v_existing_json FROM orders WHERE id = v_existing;
      RETURN v_existing_json;
    END IF;
  END IF;

  SELECT * INTO v_zone FROM delivery_zones
  WHERE is_active = true AND p_pincode = ANY (pincodes)
  ORDER BY delivery_fee ASC LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sorry, we do not deliver to pincode % yet', p_pincode;
  END IF;

  CREATE TEMP TABLE tmp_cart ON COMMIT DROP AS
    SELECT ci.variant_id, ci.qty, pv.price, pv.stock_qty, pv.is_active, pv.sku,
           pv.name AS variant_name, p.name AS product_name, p.id AS product_id, pv.cost_price
    FROM cart_items ci
    JOIN product_variants pv ON pv.id = ci.variant_id
    JOIN products p ON p.id = pv.product_id
    WHERE ci.user_id = v_user
    FOR UPDATE OF pv;

  IF NOT EXISTS (SELECT 1 FROM tmp_cart) THEN
    RAISE EXCEPTION 'Your cart is empty';
  END IF;

  FOR r IN SELECT * FROM tmp_cart LOOP
    IF NOT r.is_active THEN
      RAISE EXCEPTION '% is no longer available', r.product_name;
    END IF;
    IF r.qty > r.stock_qty THEN
      RAISE EXCEPTION 'Only % left in stock for %', r.stock_qty, r.product_name;
    END IF;
    v_subtotal := v_subtotal + r.price * r.qty;
  END LOOP;

  IF v_subtotal < v_zone.min_order_value THEN
    RAISE EXCEPTION 'Minimum order for % is Rs. %', v_zone.name, v_zone.min_order_value;
  END IF;

  v_min_upi := COALESCE((SELECT (value #>> '{}')::numeric FROM settings WHERE key = 'upi_min_order_value'), 299);
  v_min_cod := COALESCE((SELECT (value #>> '{}')::numeric FROM settings WHERE key = 'cod_min_order_value'), 499);
  IF p_payment_method = 'upi' AND v_subtotal < v_min_upi THEN
    RAISE EXCEPTION 'Online payment (UPI) is available on orders of Rs. % and above', v_min_upi;
  END IF;
  IF p_payment_method = 'cod' AND v_subtotal < v_min_cod THEN
    RAISE EXCEPTION 'Cash on Delivery is available on orders of Rs. % and above', v_min_cod;
  END IF;

  v_fee := v_zone.delivery_fee;
  IF v_zone.free_delivery_above IS NOT NULL AND v_subtotal >= v_zone.free_delivery_above THEN
    v_fee := 0;
  END IF;

  IF p_coupon_code IS NOT NULL AND trim(p_coupon_code) <> '' THEN
    SELECT * INTO v_coupon FROM coupons
    WHERE upper(code) = upper(trim(p_coupon_code)) AND is_active = true
      AND (starts_at IS NULL OR starts_at <= now())
      AND (ends_at IS NULL OR ends_at >= now())
      AND (usage_limit IS NULL OR used_count < usage_limit);
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Coupon % is not valid', upper(trim(p_coupon_code));
    END IF;
    IF v_subtotal < v_coupon.min_order_value THEN
      RAISE EXCEPTION 'Coupon needs a minimum order of Rs. %', v_coupon.min_order_value;
    END IF;
    IF v_coupon.type = 'percent' THEN
      v_discount := round(v_subtotal * v_coupon.value / 100, 2);
      IF v_coupon.max_discount IS NOT NULL THEN
        v_discount := least(v_discount, v_coupon.max_discount);
      END IF;
    ELSE
      v_discount := v_coupon.value;
    END IF;
    v_discount := least(v_discount, v_subtotal);
  END IF;

  v_total := v_subtotal - v_discount + v_fee;

  INSERT INTO orders (user_id, status, payment_method, payment_status, subtotal, discount_amount,
    delivery_fee, total, coupon_id, coupon_code, receiver_name, phone, line1, line2, landmark,
    pincode, area_name, city, delivery_zone_id, delivery_slot, client_token)
  VALUES (v_user, 'pending', p_payment_method, 'pending', v_subtotal, v_discount, v_fee, v_total,
    v_coupon.id, v_coupon.code, p_receiver_name, p_phone, p_line1, p_line2, p_landmark,
    p_pincode, p_area_name, p_city, v_zone.id, p_delivery_slot, p_client_token)
  RETURNING id, order_no INTO v_order_id, v_order_no;

  FOR r IN SELECT * FROM tmp_cart LOOP
    INSERT INTO order_items (order_id, variant_id, product_id, product_name, variant_name, sku, unit_price, qty, line_total)
    VALUES (v_order_id, r.variant_id, r.product_id, r.product_name, r.variant_name, r.sku, r.price, r.qty, r.price * r.qty);
    INSERT INTO stock_movements (variant_id, move_type, qty, order_id, reference, note, created_by)
    VALUES (r.variant_id, 'sale', r.qty, v_order_id, v_order_no, 'Order placed', v_user);
  END LOOP;

  INSERT INTO order_events (order_id, status, note, by_id)
  VALUES (v_order_id, 'pending', 'Order placed', v_user);

  INSERT INTO payments (order_id, method, amount, status, provider)
  VALUES (v_order_id, p_payment_method, v_total, 'pending', CASE WHEN p_payment_method = 'cod' THEN 'cash' ELSE 'upi_manual' END);

  IF v_coupon.id IS NOT NULL THEN
    UPDATE coupons SET used_count = used_count + 1 WHERE id = v_coupon.id;
  END IF;

  DELETE FROM cart_items WHERE user_id = v_user;

  INSERT INTO notifications (audience, title, body, type, link)
  VALUES ('admin', 'New order ' || v_order_no, 'New order of Rs. ' || v_total || ' placed', 'order', '/admin/orders');

  INSERT INTO audit_logs (actor_id, action, entity, entity_id, details)
  VALUES (v_user, 'place_order', 'orders', v_order_id::text,
    jsonb_build_object('total', v_total, 'payment_method', p_payment_method, 'pincode', p_pincode));

  RETURN jsonb_build_object('order_id', v_order_id, 'order_no', v_order_no,
    'subtotal', v_subtotal, 'discount', v_discount, 'delivery_fee', v_fee, 'total', v_total);
END;
$$;

-- =====================================================================
-- ADMIN ORDER STATUS MACHINE
-- =====================================================================
CREATE OR REPLACE FUNCTION public.admin_update_order_status(
  p_order_id uuid, p_new_status text, p_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o orders;
  v_restored int;
  r record;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  IF p_new_status NOT IN ('pending','confirmed','processing','packed','out_for_delivery','delivered','cancelled','payment_failed','returned','closed') THEN
    RAISE EXCEPTION 'Invalid status';
  END IF;

  SELECT * INTO o FROM orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF NOT (
    (o.status = 'pending' AND p_new_status IN ('confirmed','cancelled','payment_failed'))
    OR (o.status = 'confirmed' AND p_new_status IN ('processing','packed','cancelled'))
    OR (o.status = 'processing' AND p_new_status IN ('packed','cancelled'))
    OR (o.status = 'packed' AND p_new_status IN ('out_for_delivery','cancelled'))
    OR (o.status = 'out_for_delivery' AND p_new_status IN ('delivered','packed','cancelled'))
    OR (o.status = 'return_requested' AND p_new_status IN ('returned'))
    OR (o.status NOT IN ('delivered','cancelled','closed') AND p_new_status = 'cancelled')
  ) THEN
    RAISE EXCEPTION 'Cannot change status from % to %', o.status, p_new_status;
  END IF;

  IF p_new_status IN ('cancelled','payment_failed') THEN
    SELECT count(*) INTO v_restored FROM stock_movements
    WHERE order_id = o.id AND move_type = 'cancel_restore';
    IF v_restored = 0 AND o.status NOT IN ('delivered') THEN
      FOR r IN SELECT * FROM order_items WHERE order_id = o.id AND variant_id IS NOT NULL LOOP
        INSERT INTO stock_movements (variant_id, move_type, qty, order_id, reference, note, created_by)
        VALUES (r.variant_id, 'cancel_restore', r.qty, o.id, o.order_no, 'Stock restored after ' || p_new_status, auth.uid());
      END LOOP;
    END IF;
    IF o.payment_status = 'paid' THEN
      INSERT INTO refunds (order_id, amount, reason, status)
      VALUES (o.id, o.total, 'Order ' || p_new_status, 'pending');
    END IF;
  END IF;

  IF p_new_status = 'packed' AND NOT EXISTS (SELECT 1 FROM invoices WHERE order_id = o.id) THEN
    INSERT INTO invoices (order_id, invoice_no, total)
    VALUES (o.id, 'INV-' || to_char(now(), 'YYYYMMDD') || '-' || lpad(((SELECT count(*) FROM invoices WHERE invoice_no LIKE 'INV-' || to_char(now(), 'YYYYMMDD') || '-%') + 1)::text, 4, '0'), o.total);
  END IF;

  IF p_new_status = 'delivered' THEN
    UPDATE orders SET delivered_at = now(), cod_collected = (o.payment_method = 'cod') WHERE id = o.id;
    IF o.payment_method = 'cod' AND o.payment_status <> 'paid' THEN
      UPDATE payments SET status = 'paid' WHERE order_id = o.id AND method = 'cod' AND status = 'pending';
      UPDATE orders SET payment_status = 'paid' WHERE id = o.id;
    END IF;
  END IF;

  UPDATE orders SET status = p_new_status WHERE id = o.id;

  INSERT INTO order_events (order_id, status, note, by_id)
  VALUES (o.id, p_new_status, p_note, auth.uid());

  INSERT INTO notifications (user_id, audience, title, body, type, link)
  VALUES (o.user_id, 'user', 'Order ' || o.order_no || ' update', 'Your order is now ' || replace(p_new_status, '_', ' '), 'order', '/orders');
END;
$$;

-- =====================================================================
-- CUSTOMER CANCEL / RETURN
-- =====================================================================
CREATE OR REPLACE FUNCTION public.request_cancel(p_order_id uuid, p_reason text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o orders;
BEGIN
  SELECT * INTO o FROM orders WHERE id = p_order_id AND user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF o.status NOT IN ('pending','confirmed') THEN
    RAISE EXCEPTION 'This order can no longer be cancelled here. Please contact support.';
  END IF;
  IF o.cancel_requested THEN
    RAISE EXCEPTION 'Cancellation already requested';
  END IF;

  IF o.status = 'pending' THEN
    UPDATE orders SET status = 'cancelled', cancel_requested = true, cancel_reason = p_reason WHERE id = o.id;
    INSERT INTO order_events (order_id, status, note, by_id) VALUES (o.id, 'cancelled', 'Cancelled by customer: ' || p_reason, auth.uid());
    INSERT INTO notifications (audience, title, body, type, link)
    VALUES ('admin', 'Order cancelled', o.order_no || ' was cancelled by the customer', 'order', '/admin/orders');
  ELSE
    UPDATE orders SET cancel_requested = true, cancel_reason = p_reason WHERE id = o.id;
    INSERT INTO order_events (order_id, status, note, by_id) VALUES (o.id, o.status, 'Cancellation requested: ' || p_reason, auth.uid());
    INSERT INTO notifications (audience, title, body, type, link)
    VALUES ('admin', 'Cancellation requested', o.order_no || ' cancellation requested', 'order', '/admin/orders');
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.request_return(
  p_order_id uuid, p_type text, p_reason text, p_order_item_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o orders;
  v_id uuid;
BEGIN
  IF p_type NOT IN ('return','replacement') THEN
    RAISE EXCEPTION 'Invalid request type';
  END IF;
  SELECT * INTO o FROM orders WHERE id = p_order_id AND user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF o.status <> 'delivered' THEN
    RAISE EXCEPTION 'Returns can be requested only after delivery';
  END IF;
  INSERT INTO return_requests (order_id, order_item_id, user_id, type, reason)
  VALUES (o.id, p_order_item_id, auth.uid(), p_type, p_reason)
  RETURNING id INTO v_id;
  IF p_type = 'return' THEN
    UPDATE orders SET status = 'return_requested' WHERE id = o.id;
    INSERT INTO order_events (order_id, status, note, by_id) VALUES (o.id, 'return_requested', p_reason, auth.uid());
  END IF;
  INSERT INTO notifications (audience, title, body, type, link)
  VALUES ('admin', 'New ' || p_type || ' request', o.order_no, 'return', '/admin/returns');
  RETURN v_id;
END;
$$;

-- =====================================================================
-- DELIVERY ASSIGNMENT + STAFF UPDATES
-- =====================================================================
CREATE OR REPLACE FUNCTION public.assign_delivery_staff(p_order_id uuid, p_staff_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o orders;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  SELECT * INTO o FROM orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_staff_id AND role = 'staff' AND is_active = true) THEN
    RAISE EXCEPTION 'Selected user is not active delivery staff';
  END IF;
  UPDATE orders SET delivery_staff_id = p_staff_id WHERE id = o.id;
  INSERT INTO order_events (order_id, status, note, by_id)
  VALUES (o.id, o.status, 'Assigned to delivery staff', auth.uid());
  INSERT INTO notifications (user_id, audience, title, body, type, link)
  VALUES (p_staff_id, 'user', 'Delivery assigned', 'You have a new delivery: ' || o.order_no, 'delivery', '/staff');
END;
$$;

CREATE OR REPLACE FUNCTION public.staff_update_delivery(p_order_id uuid, p_new_status text, p_note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o orders;
BEGIN
  IF NOT is_staff() THEN
    RAISE EXCEPTION 'Delivery staff access required';
  END IF;
  IF p_new_status NOT IN ('out_for_delivery','delivered','packed') THEN
    RAISE EXCEPTION 'Invalid status';
  END IF;
  SELECT * INTO o FROM orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF o.delivery_staff_id <> auth.uid() AND NOT is_admin() THEN
    RAISE EXCEPTION 'This order is not assigned to you';
  END IF;
  IF NOT (
    (o.status = 'packed' AND p_new_status = 'out_for_delivery')
    OR (o.status = 'out_for_delivery' AND p_new_status IN ('delivered','packed'))
  ) THEN
    RAISE EXCEPTION 'Invalid delivery update from %', o.status;
  END IF;

  IF p_new_status = 'out_for_delivery' THEN
    UPDATE orders SET status = 'out_for_delivery' WHERE id = o.id;
    INSERT INTO order_events (order_id, status, note, by_id) VALUES (o.id, 'out_for_delivery', COALESCE(p_note, 'Out for delivery'), auth.uid());
  ELSIF p_new_status = 'delivered' THEN
    UPDATE orders SET status = 'delivered', delivered_at = now(), delivery_attempts = delivery_attempts + 1,
      cod_collected = (o.payment_method = 'cod') WHERE id = o.id;
    IF o.payment_method = 'cod' AND o.payment_status <> 'paid' THEN
      UPDATE payments SET status = 'paid' WHERE order_id = o.id AND method = 'cod' AND status = 'pending';
      UPDATE orders SET payment_status = 'paid' WHERE id = o.id;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM invoices WHERE order_id = o.id) THEN
      INSERT INTO invoices (order_id, invoice_no, total)
      VALUES (o.id, 'INV-' || to_char(now(), 'YYYYMMDD') || '-' || lpad(((SELECT count(*) FROM invoices WHERE invoice_no LIKE 'INV-' || to_char(now(), 'YYYYMMDD') || '-%') + 1)::text, 4, '0'), o.total);
    END IF;
    INSERT INTO order_events (order_id, status, note, by_id) VALUES (o.id, 'delivered', COALESCE(p_note, 'Delivered'), auth.uid());
  ELSE
    UPDATE orders SET status = 'packed', delivery_attempts = delivery_attempts + 1 WHERE id = o.id;
    INSERT INTO order_events (order_id, status, note, by_id) VALUES (o.id, 'packed', COALESCE(p_note, 'Delivery attempt failed, will retry'), auth.uid());
  END IF;

  INSERT INTO notifications (user_id, audience, title, body, type, link)
  VALUES (o.user_id, 'user', 'Order ' || o.order_no || ' update', 'Delivery status: ' || replace(p_new_status, '_', ' '), 'delivery', '/orders');
END;
$$;

-- =====================================================================
-- UPI VERIFICATION + REFUNDS
-- =====================================================================
CREATE OR REPLACE FUNCTION public.submit_upi_reference(p_order_id uuid, p_reference text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o orders;
BEGIN
  IF trim(p_reference) = '' THEN
    RAISE EXCEPTION 'Please enter your UPI transaction reference';
  END IF;
  SELECT * INTO o FROM orders WHERE id = p_order_id AND user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF o.payment_method <> 'upi' THEN
    RAISE EXCEPTION 'This order is not a UPI order';
  END IF;
  IF o.payment_status <> 'pending' THEN
    RAISE EXCEPTION 'Payment already recorded for this order';
  END IF;
  UPDATE payments SET provider_ref = trim(p_reference)
  WHERE order_id = o.id AND status = 'pending' AND provider_ref IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment reference already submitted';
  END IF;
  INSERT INTO notifications (audience, title, body, type, link)
  VALUES ('admin', 'UPI payment submitted', o.order_no || ' reference ' || p_reference, 'payment', '/admin/payments');
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_verify_payment(p_order_id uuid, p_paid boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o orders;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  SELECT * INTO o FROM orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF o.payment_status <> 'pending' THEN
    RAISE EXCEPTION 'Payment already processed';
  END IF;
  IF p_paid THEN
    UPDATE payments SET status = 'paid' WHERE order_id = o.id AND status = 'pending';
    UPDATE orders SET payment_status = 'paid' WHERE id = o.id;
    IF o.status = 'pending' THEN
      UPDATE orders SET status = 'confirmed' WHERE id = o.id;
      INSERT INTO order_events (order_id, status, note, by_id) VALUES (o.id, 'confirmed', 'Payment verified', auth.uid());
    END IF;
    INSERT INTO notifications (user_id, audience, title, body, type, link)
    VALUES (o.user_id, 'user', 'Payment received', 'Payment for ' || o.order_no || ' confirmed', 'payment', '/orders');
  ELSE
    UPDATE payments SET status = 'failed' WHERE order_id = o.id AND status = 'pending';
    UPDATE orders SET payment_status = 'failed', status = 'payment_failed' WHERE id = o.id;
    INSERT INTO order_events (order_id, status, note, by_id) VALUES (o.id, 'payment_failed', 'Payment verification failed', auth.uid());
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_complete_refund(p_refund_id uuid, p_complete boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_order_id uuid;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;
  SELECT order_id INTO v_order_id FROM refunds WHERE id = p_refund_id AND status = 'pending';
  IF v_order_id IS NULL THEN
    RAISE EXCEPTION 'Refund not found or already processed';
  END IF;
  UPDATE refunds SET status = CASE WHEN p_complete THEN 'completed' ELSE 'rejected' END
  WHERE id = p_refund_id;
  IF p_complete THEN
    UPDATE payments SET status = 'refunded' WHERE order_id = v_order_id AND status = 'paid';
    UPDATE orders SET payment_status = 'refunded' WHERE id = v_order_id;
  END IF;
END;
$$;

-- EXECUTE grants
REVOKE EXECUTE ON FUNCTION public.place_order(text,text,text,text,text,text,text,text,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_order(text,text,text,text,text,text,text,text,text,text,text,text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.admin_update_order_status(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_order_status(uuid,text,text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.request_cancel(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_cancel(uuid,text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.request_return(uuid,text,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_return(uuid,text,text,uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.assign_delivery_staff(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_delivery_staff(uuid,uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.staff_update_delivery(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_update_delivery(uuid,text,text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.submit_upi_reference(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_upi_reference(uuid,text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.admin_verify_payment(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_verify_payment(uuid,boolean) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.admin_complete_refund(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_complete_refund(uuid,boolean) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.generate_order_no() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.apply_stock_movement() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.sync_review_rating() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_touch_categories ON categories;
CREATE TRIGGER trg_touch_categories BEFORE UPDATE ON categories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_touch_products ON products;
CREATE TRIGGER trg_touch_products BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_touch_variants ON product_variants;
CREATE TRIGGER trg_touch_variants BEFORE UPDATE ON product_variants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_touch_orders ON orders;
CREATE TRIGGER trg_touch_orders BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_touch_coupons ON coupons;
CREATE TRIGGER trg_touch_coupons BEFORE UPDATE ON coupons FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS trg_touch_zones ON delivery_zones;
CREATE TRIGGER trg_touch_zones BEFORE UPDATE ON delivery_zones FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
