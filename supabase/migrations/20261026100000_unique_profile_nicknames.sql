-- The canonical profile nickname must remain unique across direct writes,
-- profile edits, and profile creation by the authentication signup trigger.
-- PostgreSQL's default NULL semantics preserve the column's existing nullability.
CREATE UNIQUE INDEX user_profiles_display_name_normalized_key
  ON public.user_profiles (lower(btrim(display_name)));

CREATE OR REPLACE FUNCTION public.check_display_name_exists(display_name_param text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles AS profile
    WHERE lower(btrim(profile.display_name)) = lower(btrim(display_name_param))
  );
$$;
-- CREATE OR REPLACE retains the existing anon/authenticated availability grants.
