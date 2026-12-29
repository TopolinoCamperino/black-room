BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = extensions, public;
SELECT no_plan();

-- All identities and relationships are isolated fixtures, rolled back below.
CREATE TEMP TABLE nickname_test_users(user_id uuid PRIMARY KEY, email text, display_name text);
INSERT INTO nickname_test_users VALUES
  ('29000000-0000-4000-8000-000000000001', 'nickname-caller@example.test', 'Nickname Caller'),
  ('29000000-0000-4000-8000-000000000002', 'nickname-email@example.test', 'Email Target'),
  ('29000000-0000-4000-8000-000000000003', 'nickname-spaces@example.test', '  Ciné Club 映画  '),
  ('29000000-0000-4000-8000-000000000004', 'nickname-at@example.test', 'Nick@Name'),
  ('29000000-0000-4000-8000-000000000005', 'nickname-literal@example.test', 'Literal%_Name'),
  ('29000000-0000-4000-8000-000000000006', 'nickname-duplicate-a@example.test', ' Same Nick '),
  ('29000000-0000-4000-8000-000000000007', 'nickname-duplicate-b@example.test', 'Distinct Nick'),
  ('29000000-0000-4000-8000-000000000008', 'nickname-collision@example.test', 'nickname-email@example.test'),
  ('29000000-0000-4000-8000-000000000009', 'nickname-blocker@example.test', 'Blocker'),
  ('29000000-0000-4000-8000-000000000010', 'nickname-blocked@example.test', 'Blocked'),
  ('29000000-0000-4000-8000-000000000011', 'nickname-reverse@example.test', 'Reverse Pending'),
  ('29000000-0000-4000-8000-000000000012', 'nickname-accepted@example.test', 'Accepted Friend'),
  ('29000000-0000-4000-8000-000000000013', 'nickname-resend@example.test', 'Resend Friend'),
  ('29000000-0000-4000-8000-000000000014', 'nickname-reverse-rejected@example.test', 'Reverse Rejected'),
  ('29000000-0000-4000-8000-000000000015', 'nickname-status-blocked@example.test', 'Blocked Status');
INSERT INTO auth.users(id, email, raw_user_meta_data)
  SELECT user_id, email, jsonb_build_object('display_name', display_name) FROM nickname_test_users;
-- Preserve whitespace in a stored email to verify normalization on both sides.
UPDATE public.user_profiles SET email = ' nickname-email@example.test '
  WHERE user_id = '29000000-0000-4000-8000-000000000002';
INSERT INTO public.user_blocks(blocker_id, blocked_id) VALUES
  ('29000000-0000-4000-8000-000000000009', '29000000-0000-4000-8000-000000000001'),
  ('29000000-0000-4000-8000-000000000001', '29000000-0000-4000-8000-000000000010');
INSERT INTO public.friendships(requester_id, addressee_id, status) VALUES
  ('29000000-0000-4000-8000-000000000011', '29000000-0000-4000-8000-000000000001', 'pending'),
  ('29000000-0000-4000-8000-000000000001', '29000000-0000-4000-8000-000000000012', 'accepted'),
  ('29000000-0000-4000-8000-000000000001', '29000000-0000-4000-8000-000000000013', 'rejected'),
  ('29000000-0000-4000-8000-000000000014', '29000000-0000-4000-8000-000000000001', 'rejected'),
  ('29000000-0000-4000-8000-000000000001', '29000000-0000-4000-8000-000000000015', 'blocked');
SELECT set_config('test.nickname_original_resend_id', (SELECT id::text FROM public.friendships
  WHERE requester_id = '29000000-0000-4000-8000-000000000001' AND addressee_id = '29000000-0000-4000-8000-000000000013'), true);
SELECT set_config('test.nickname_original_reverse_id', (SELECT id::text FROM public.friendships
  WHERE requester_id = '29000000-0000-4000-8000-000000000014' AND addressee_id = '29000000-0000-4000-8000-000000000001'), true);
SELECT set_config('test.nickname_initial_friendships', (SELECT count(*)::text FROM public.friendships
  WHERE requester_id IN (SELECT user_id FROM nickname_test_users) OR addressee_id IN (SELECT user_id FROM nickname_test_users)), true);
SELECT set_config('test.nickname_initial_notifications', (SELECT count(*)::text FROM public.notifications
  WHERE recipient_id IN (SELECT user_id FROM nickname_test_users)), true);
CREATE TEMP TABLE nickname_test_results (
  scenario text, friendship_id integer, requester_id uuid, addressee_id uuid,
  friendship_status text, request_date timestamptz
);
GRANT SELECT, INSERT ON nickname_test_results TO authenticated;

SELECT ok(NOT has_function_privilege('anon', 'public.send_friend_request(text)', 'EXECUTE'), 'anonymous cannot send requests');
SELECT ok(has_function_privilege('authenticated', 'public.send_friend_request(text)', 'EXECUTE'), 'authenticated retains the existing RPC');
SELECT ok((SELECT p.prosecdef AND 'search_path=""' = ANY(p.proconfig) FROM pg_proc p
  WHERE p.oid = 'public.send_friend_request(text)'::regprocedure), 'RPC retains hardened definer execution');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT throws_ok($$ SELECT * FROM public.send_friend_request('Email Target') $$,
  '42501', 'Autenticazione richiesta', 'nickname sending requires authentication');
SELECT set_config('request.jwt.claim.sub', '29000000-0000-4000-8000-000000000001', true);
SELECT throws_ok($$ SELECT * FROM public.send_friend_request(NULL) $$,
  '22023', 'Nickname o email richiesti', 'null input keeps its existing validation error');
SELECT throws_ok($$ SELECT * FROM public.send_friend_request('   ') $$,
  '22023', 'Nickname o email richiesti', 'blank input cannot target a blank nickname');
SELECT throws_ok($$ SELECT * FROM public.send_friend_request('No such nickname') $$,
  'P0002', 'Utente non trovato', 'missing exact nickname has the existing missing-user error');
SELECT throws_ok($$ SELECT * FROM public.send_friend_request('Literal%') $$,
  'P0002', 'Utente non trovato', 'percent does not perform prefix matching');
SELECT throws_ok($$ SELECT * FROM public.send_friend_request('Literal__Name') $$,
  'P0002', 'Utente non trovato', 'underscore does not act as a wildcard');
SELECT throws_ok($$ SELECT * FROM public.send_friend_request('nickname-caller@example.test') $$,
  '22023', 'Non puoi inviare una richiesta a te stesso', 'self request by email is rejected');
SELECT throws_ok($$ SELECT * FROM public.send_friend_request(' nickname caller ') $$,
  '22023', 'Non puoi inviare una richiesta a te stesso', 'self request by nickname is rejected');
SELECT throws_ok($$ SELECT * FROM public.send_friend_request('Blocker') $$,
  '42501', 'Richiesta non consentita', 'a block from the target still rejects nickname sending');
SELECT throws_ok($$ SELECT * FROM public.send_friend_request('Blocked') $$,
  '42501', 'Richiesta non consentita', 'a block by the caller still rejects nickname sending');
SELECT set_config('request.jwt.claim.sub', '29000000-0000-4000-8000-000000000007', true);
SELECT throws_ok($$ UPDATE public.user_profiles SET display_name = ' SAME NICK ' WHERE user_id = auth.uid() $$,
  '23505', NULL, 'database rejects case and trim nickname collisions before they become ambiguous');
SELECT set_config('request.jwt.claim.sub', '29000000-0000-4000-8000-000000000001', true);
RESET ROLE;
SELECT is((SELECT count(*) FROM public.friendships WHERE requester_id IN (SELECT user_id FROM nickname_test_users)
  OR addressee_id IN (SELECT user_id FROM nickname_test_users)), current_setting('test.nickname_initial_friendships')::bigint,
  'invalid, self, and blocked lookups create no friendship writes');
SELECT is((SELECT count(*) FROM public.notifications WHERE recipient_id IN (SELECT user_id FROM nickname_test_users)),
  current_setting('test.nickname_initial_notifications')::bigint, 'failed lookups emit no notifications');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '29000000-0000-4000-8000-000000000001', true);
INSERT INTO nickname_test_results SELECT 'email', r.* FROM public.send_friend_request('  NICKNAME-EMAIL@EXAMPLE.TEST  ') r;
SELECT is((SELECT addressee_id FROM nickname_test_results WHERE scenario = 'email'), '29000000-0000-4000-8000-000000000002'::uuid,
  'case-insensitive trimmed email wins over another profile nickname');
SELECT is((SELECT requester_id FROM nickname_test_results WHERE scenario = 'email'), auth.uid(), 'return contract identifies the JWT requester');
SELECT is((SELECT friendship_status FROM nickname_test_results WHERE scenario = 'email'), 'pending', 'return contract retains pending status');
SELECT ok((SELECT friendship_id IS NOT NULL AND request_date IS NOT NULL FROM nickname_test_results WHERE scenario = 'email'),
  'return contract retains friendship id and request date');
INSERT INTO nickname_test_results SELECT 'unicode', r.* FROM public.send_friend_request(' ciné CLUB 映画 ') r;
SELECT is((SELECT addressee_id FROM nickname_test_results WHERE scenario = 'unicode'), '29000000-0000-4000-8000-000000000003'::uuid,
  'nickname normalization retains internal spaces and Unicode');
INSERT INTO nickname_test_results SELECT 'at', r.* FROM public.send_friend_request(' nick@NAME ') r;
SELECT is((SELECT addressee_id FROM nickname_test_results WHERE scenario = 'at'), '29000000-0000-4000-8000-000000000004'::uuid,
  'a nickname containing @ works when no email matches');
INSERT INTO nickname_test_results SELECT 'literal', r.* FROM public.send_friend_request('Literal%_Name') r;
SELECT is((SELECT addressee_id FROM nickname_test_results WHERE scenario = 'literal'), '29000000-0000-4000-8000-000000000005'::uuid,
  'percent and underscore are matched literally');
INSERT INTO nickname_test_results SELECT 'backward-compatible-email', r.* FROM public.send_friend_request('nickname-duplicate-a@example.test') r;
SELECT is((SELECT addressee_id FROM nickname_test_results WHERE scenario = 'backward-compatible-email'), '29000000-0000-4000-8000-000000000006'::uuid,
  'existing email sending continues to resolve the same canonical profile');
SELECT throws_ok($$ SELECT * FROM public.send_friend_request('nickname-email@example.test') $$,
  '23505', 'Esiste gia una relazione con questo utente', 'existing outgoing pending request cannot be duplicated by email');
SELECT throws_ok($$ SELECT * FROM public.send_friend_request('Ciné Club 映画') $$,
  '23505', 'Esiste gia una relazione con questo utente', 'existing outgoing pending request cannot be duplicated by nickname');
SELECT throws_ok($$ SELECT * FROM public.send_friend_request('Reverse Pending') $$,
  '23505', 'Esiste gia una relazione con questo utente', 'reverse pending relationship is preserved');
SELECT throws_ok($$ SELECT * FROM public.send_friend_request('Accepted Friend') $$,
  '23505', 'Esiste gia una relazione con questo utente', 'accepted friendship cannot be requested again');
INSERT INTO nickname_test_results SELECT 'resend', r.* FROM public.send_friend_request('Resend Friend') r;
SELECT is((SELECT friendship_id FROM nickname_test_results WHERE scenario = 'resend'),
  current_setting('test.nickname_original_resend_id')::integer, 'rejected request reuses the original friendship id');
SELECT is((SELECT friendship_status FROM nickname_test_results WHERE scenario = 'resend'), 'pending', 'rejected request becomes pending again');
INSERT INTO nickname_test_results SELECT 'reverse-rejected', r.* FROM public.send_friend_request('Reverse Rejected') r;
SELECT is((SELECT friendship_id FROM nickname_test_results WHERE scenario = 'reverse-rejected'),
  current_setting('test.nickname_original_reverse_id')::integer, 'reverse rejected request reuses its friendship id');
SELECT is((SELECT requester_id FROM nickname_test_results WHERE scenario = 'reverse-rejected'), auth.uid(),
  'reverse rejected relationship changes the requester to the current caller');
SELECT is((SELECT addressee_id FROM nickname_test_results WHERE scenario = 'reverse-rejected'), '29000000-0000-4000-8000-000000000014'::uuid,
  'reverse rejected relationship targets the resolved nickname');
INSERT INTO nickname_test_results SELECT 'blocked-status', r.* FROM public.send_friend_request('Blocked Status') r;
SELECT is((SELECT friendship_status FROM nickname_test_results WHERE scenario = 'blocked-status'), 'pending',
  'existing blocked status retains legacy resend behavior when neither user has a block');
SELECT is((SELECT count(*) FROM public.user_profiles WHERE user_id <> auth.uid()), 0::bigint,
  'nickname resolution does not expose the profile directory');
RESET ROLE;

SELECT is((SELECT count(*) FROM public.notifications n JOIN nickname_test_results r ON r.friendship_id = n.friendship_id
  WHERE n.kind = 'friend_request' AND n.recipient_id = r.addressee_id AND n.actor_id = r.requester_id),
  (SELECT count(*) FROM nickname_test_results), 'each successful lookup notifies exactly its resolved recipient');
SELECT is((SELECT count(*) FROM public.notifications n JOIN nickname_test_results r ON r.friendship_id = n.friendship_id
  WHERE n.kind = 'friend_request' AND n.recipient_id <> r.addressee_id), 0::bigint,
  'requests never notify a wrong recipient or the requester');
SELECT is((SELECT count(*) FROM public.friendships WHERE requester_id = '29000000-0000-4000-8000-000000000001'
  AND addressee_id = '29000000-0000-4000-8000-000000000008'), 0::bigint, 'email precedence creates no relationship to the colliding nickname');
SELECT is((SELECT count(*) FROM public.friendships WHERE requester_id = '29000000-0000-4000-8000-000000000001'
  AND addressee_id = '29000000-0000-4000-8000-000000000007'), 0::bigint, 'a failed duplicate rename never changes the resolved recipient');
SELECT is((SELECT count(*) FROM public.notifications n JOIN nickname_test_results r ON r.friendship_id = n.friendship_id),
  (SELECT count(*) FROM nickname_test_results), 'failed duplicate sends never add notifications');
SELECT * FROM finish();
ROLLBACK;
