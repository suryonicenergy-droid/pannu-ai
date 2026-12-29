-- Harden the admin helper without bypassing RLS.
-- admin_users has a self-row SELECT policy, so invoker execution can safely
-- determine whether the current authenticated user is on the admin allowlist.
CREATE OR REPLACE FUNCTION public.is_pannu_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_users
    WHERE user_id = (SELECT auth.uid())
  );
$function$;

GRANT EXECUTE ON FUNCTION public.is_pannu_admin() TO authenticated;
