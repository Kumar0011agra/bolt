/*
# Hardening: lock down trigger helpers, fix search_path

1. Security changes
- `set_updated_at()`: pinned `search_path` (was mutable).
- Trigger-only helper functions (`generate_order_no`, `apply_stock_movement`,
  `sync_review_rating`, `set_updated_at`, `handle_new_user`) are never meant to be called
  through the API: EXECUTE revoked from PUBLIC, anon and authenticated. They still fire
  normally as triggers, which do not need EXECUTE privileges for the calling role.
- Admin/staff RPCs (place_order, admin_*, staff_update_delivery, etc.) intentionally stay
  callable by authenticated: each function verifies is_admin()/is_staff()/ownership inside,
  so the linter's "signed-in users can execute" warning is by design.

2. Notes
- No data changes. Safe to re-run.
*/

ALTER FUNCTION public.set_updated_at() SET search_path = public;

DO $$
DECLARE
  f record;
BEGIN
  FOR f IN
    SELECT proname, oid::regprocedure::text AS sig
    FROM pg_proc
    WHERE pronamespace = 'public'::regnamespace
      AND proname IN ('generate_order_no','apply_stock_movement','sync_review_rating','set_updated_at','handle_new_user')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
  END LOOP;
END;
$$;
