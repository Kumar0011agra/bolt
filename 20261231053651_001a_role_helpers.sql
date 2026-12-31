/*
# Role helpers: profiles table, is_admin(), is_staff(), my_profile()

1. New Tables
- `profiles`: one row per auth user, synced from auth.users on signup by trigger.
  Columns: id (= auth user id), full_name, phone, role ('customer'|'staff'|'admin'),
  is_active, created_at, updated_at.

2. Functions (created before the policies that use them)
- `handle_new_user()`: trigger function inserting a profiles row whenever a new auth user
  is created (role 'customer' by default; first ever profile becomes 'admin').
- `is_admin()`: SECURITY DEFINER, reads the caller's role from profiles using auth.uid().
  Used by RLS policies on every table.
- `is_staff()`: true when caller is 'admin' or 'staff' (delivery personnel).
- `my_profile()`: returns the caller's profiles row for the app UI.

3. Security
- RLS on profiles: users read/update their own row; admins read all and update;
  staff can read staff/admin profiles.
- Functions revoked from PUBLIC/anon, granted to authenticated/service_role.
  is_admin/is_staff/my_profile are SECURITY DEFINER to avoid RLS recursion.
- No grants to anon (no anonymous profile access).

4. Notes
- The very first person to sign up becomes 'admin' automatically so the shop owner can
  bootstrap the panel; the owner can then promote/demote others from the dashboard.
*/

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  phone text,
  role text NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','staff','admin')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count int;
BEGIN
  SELECT count(*) INTO v_count FROM public.profiles;
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    CASE WHEN v_count = 0 THEN 'admin' ELSE 'customer' END
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin' AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin','staff') AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.my_profile()
RETURNS public.profiles
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT * FROM public.profiles WHERE id = auth.uid();
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_staff() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.my_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_profile() TO authenticated;

GRANT SELECT, UPDATE (full_name, phone) ON profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON profiles TO service_role;

DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
CREATE POLICY "Users can view own profile" ON profiles
FOR SELECT TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own basic fields" ON profiles;
CREATE POLICY "Users can update own basic fields" ON profiles
FOR UPDATE TO authenticated
USING (auth.uid() = id)
WITH CHECK (
  auth.uid() = id
  AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  AND is_active = (SELECT p.is_active FROM public.profiles p WHERE p.id = auth.uid())
);

DROP POLICY IF EXISTS "Admins view all profiles" ON profiles;
CREATE POLICY "Admins view all profiles" ON profiles
FOR SELECT TO authenticated USING (is_admin());

DROP POLICY IF EXISTS "Admins update all profiles" ON profiles;
CREATE POLICY "Admins update all profiles" ON profiles
FOR UPDATE TO authenticated USING (is_admin()) WITH CHECK (true);

DROP POLICY IF EXISTS "Admins create profiles" ON profiles;
CREATE POLICY "Admins create profiles" ON profiles
FOR INSERT TO authenticated WITH CHECK (is_admin());

DROP POLICY IF EXISTS "Staff view staff and admins" ON profiles;
CREATE POLICY "Staff view staff and admins" ON profiles
FOR SELECT TO authenticated USING (is_staff() AND role IN ('staff','admin'));
