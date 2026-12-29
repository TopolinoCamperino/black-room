BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = extensions, public;
SELECT no_plan();

INSERT INTO auth.users(id, email, raw_user_meta_data) VALUES
  ('30000000-0000-4000-8000-000000000001', 'unique-nickname-alpha@example.test', '{"display_name":"Unique Metadata Original"}'),
  ('30000000-0000-4000-8000-000000000002', 'unique-nickname-beta@example.test', '{"display_name":"Unique Nick Beta"}'),
  ('30000000-0000-4000-8000-000000000003', 'unique-nickname-null-a@example.test', '{"display_name":"Unique Null Alpha"}'),
  ('30000000-0000-4000-8000-000000000004', 'unique-nickname-null-b@example.test', '{"display_name":"Unique Null Beta"}'),
  ('30000000-0000-4000-8000-000000000005', 'unique-nickname-direct@example.test', '{"display_name":"Unique Direct Original"}');
-- Profile edits are canonical even when Auth metadata still contains an old name.
UPDATE public.user_profiles SET display_name = 'Unique Ciné 映画'
  WHERE user_id = '30000000-0000-4000-8000-000000000001';
-- Exercise direct profile INSERT independently of signup-trigger insertion.
DELETE FROM public.user_profiles WHERE user_id = '30000000-0000-4000-8000-000000000005';

SELECT ok((SELECT indisunique FROM pg_index
  WHERE indexrelid = 'public.user_profiles_display_name_normalized_key'::regclass), 'nickname normalization is enforced by a unique index');
SELECT is((SELECT pg_get_expr(indexprs, indrelid) FROM pg_index
  WHERE indexrelid = 'public.user_profiles_display_name_normalized_key'::regclass),
  'lower(btrim(display_name))', 'index matches the canonical lookup normalization');
SELECT ok(has_function_privilege('anon', 'public.check_display_name_exists(text)', 'EXECUTE'), 'anonymous retains availability lookup for signup');
SELECT ok(has_function_privilege('authenticated', 'public.check_display_name_exists(text)', 'EXECUTE'), 'authenticated retains availability lookup for profile edits');
SELECT ok((SELECT p.prosecdef AND p.provolatile = 's' AND 'search_path=""' = ANY(p.proconfig)
  FROM pg_proc p WHERE p.oid = 'public.check_display_name_exists(text)'::regprocedure), 'lookup retains stable hardened definer execution');
SELECT ok(NOT has_table_privilege('anon', 'public.user_profiles', 'SELECT'), 'anonymous receives no profile directory permission');

SET LOCAL ROLE anon;
SELECT is(public.check_display_name_exists('  UNIQUE CINÉ 映画 '), true, 'anonymous lookup normalizes case, outer spaces, and Unicode');
SELECT is(public.check_display_name_exists('Unique Metadata Original'), false, 'stale Auth metadata does not reserve the old nickname');
SELECT is(public.check_display_name_exists('Unique Unknown Nickname'), false, 'unknown canonical nickname is available');
SELECT is(public.check_display_name_exists(NULL), false, 'null availability query is false');
SELECT throws_ok($$ SELECT user_id, email, display_name FROM public.user_profiles $$,
  '42501', NULL, 'anonymous lookup cannot retrieve profile identities or emails');
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000002', true);
SELECT throws_ok($$ UPDATE public.user_profiles SET display_name = 'Unique Ciné 映画' WHERE user_id = auth.uid() $$,
  '23505', NULL, 'profile edit cannot copy another nickname exactly');
SELECT throws_ok($$ UPDATE public.user_profiles SET display_name = 'UNIQUE CINÉ 映画' WHERE user_id = auth.uid() $$,
  '23505', NULL, 'profile edit cannot bypass uniqueness by changing case');
SELECT throws_ok($$ UPDATE public.user_profiles SET display_name = '  Unique Ciné 映画  ' WHERE user_id = auth.uid() $$,
  '23505', NULL, 'profile edit cannot bypass uniqueness with outer spaces');
SELECT is((SELECT display_name FROM public.user_profiles WHERE user_id = auth.uid()), 'Unique Nick Beta',
  'failed edits leave the previous nickname intact');
SELECT is((SELECT count(*) FROM public.user_profiles WHERE user_id <> auth.uid()), 0::bigint,
  'availability lookup does not widen authenticated profile visibility');
SELECT lives_ok($$ UPDATE public.user_profiles SET display_name = 'Unique Nick Gamma' WHERE user_id = auth.uid() $$,
  'a distinct nickname remains valid');
SELECT is(public.check_display_name_exists('Unique Nick Beta'), false, 'renaming releases the previous canonical nickname');
SELECT is(public.check_display_name_exists('unique nick gamma'), true, 'availability sees a profile rename without metadata synchronization');

SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
SELECT lives_ok($$ UPDATE public.user_profiles SET display_name = '  UNIQUE CINÉ 映画  ' WHERE user_id = auth.uid() $$,
  'the owner may change only the case and outer spaces of their own nickname');
SELECT is(public.check_display_name_exists('Unique Ciné 映画'), true, 'self case-only rename keeps the same canonical reservation');

SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000005', true);
SELECT throws_ok($$ INSERT INTO public.user_profiles(user_id, email, display_name)
  VALUES (auth.uid(), 'unique-nickname-direct@example.test', ' unique ciné 映画 ') $$,
  '23505', NULL, 'direct self-profile INSERT enforces nickname uniqueness atomically');
SELECT is((SELECT count(*) FROM public.user_profiles WHERE user_id = auth.uid()), 0::bigint,
  'failed direct INSERT leaves no partial profile');
SELECT lives_ok($$ INSERT INTO public.user_profiles(user_id, email, display_name)
  VALUES (auth.uid(), 'unique-nickname-direct@example.test', 'Unique Direct Nick') $$,
  'direct INSERT with a distinct nickname remains valid');
RESET ROLE;

SELECT throws_ok($$ INSERT INTO auth.users(id, email, raw_user_meta_data)
  VALUES ('30000000-0000-4000-8000-000000000099', 'unique-nickname-duplicate-signup@example.test',
    '{"display_name":" unique ciné 映画 "}') $$,
  '23505', NULL, 'signup trigger rejects duplicate normalized nicknames atomically');
SELECT is((SELECT count(*) FROM auth.users WHERE id = '30000000-0000-4000-8000-000000000099'), 0::bigint,
  'duplicate signup leaves no orphan Auth account');
SELECT is((SELECT count(*) FROM public.user_profiles WHERE user_id = '30000000-0000-4000-8000-000000000099'), 0::bigint,
  'duplicate signup leaves no orphan profile');
SELECT lives_ok($$ UPDATE public.user_profiles SET display_name = NULL
  WHERE user_id IN ('30000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000004') $$,
  'unique index preserves nullable nicknames for multiple existing profiles');
SELECT is((SELECT count(*) FROM public.user_profiles WHERE user_id IN
  ('30000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000004') AND display_name IS NULL),
  2::bigint, 'nullability remains unchanged');
SELECT is((SELECT raw_user_meta_data->>'display_name' FROM auth.users
  WHERE id = '30000000-0000-4000-8000-000000000001'), 'Unique Metadata Original', 'canonical availability is independent of stale metadata');
SELECT * FROM finish();
ROLLBACK;
