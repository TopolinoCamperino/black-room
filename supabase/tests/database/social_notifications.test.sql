BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = extensions, public;
SELECT no_plan();

INSERT INTO auth.users(id, email, raw_user_meta_data) VALUES
  ('26000000-0000-4000-8000-000000000001', 'notifications-alice@example.test', '{"display_name":"Alice"}'),
  ('26000000-0000-4000-8000-000000000002', 'notifications-bob@example.test', '{"display_name":"Bob"}'),
  ('26000000-0000-4000-8000-000000000003', 'notifications-cara@example.test', '{"display_name":"Cara"}'),
  ('26000000-0000-4000-8000-000000000004', 'notifications-dan@example.test', '{"display_name":"Dan"}');
INSERT INTO public.cineclubs(id, name, created_by) VALUES
  ('26000000-0000-4000-9000-000000000001', 'Notification Club', '26000000-0000-4000-8000-000000000001'),
  ('26000000-0000-4000-9000-000000000002', 'Other Club', '26000000-0000-4000-8000-000000000004');
INSERT INTO public.cineclub_members(club_id, user_id, role) VALUES
  ('26000000-0000-4000-9000-000000000001', '26000000-0000-4000-8000-000000000001', 'admin');
SELECT is((SELECT count(*) FROM public.notifications WHERE club_id = '26000000-0000-4000-9000-000000000001'),
  0::bigint, 'creating a club never notifies its creator');
INSERT INTO public.cineclub_members(club_id, user_id) VALUES
  ('26000000-0000-4000-9000-000000000001', '26000000-0000-4000-8000-000000000002');
SELECT is((SELECT count(*) FROM public.notifications WHERE kind = 'club_member_joined' AND actor_id = '26000000-0000-4000-8000-000000000002'),
  1::bigint, 'new membership notifies existing members');
INSERT INTO public.cineclub_members(club_id, user_id) VALUES
  ('26000000-0000-4000-9000-000000000001', '26000000-0000-4000-8000-000000000003'),
  ('26000000-0000-4000-9000-000000000002', '26000000-0000-4000-8000-000000000004');

SELECT ok(NOT has_table_privilege('authenticated', 'public.notifications', 'INSERT'), 'clients cannot fabricate notifications');
SELECT ok(NOT has_table_privilege('authenticated', 'public.notifications', 'UPDATE'), 'clients cannot edit any payload or read state directly');
SELECT ok(NOT has_table_privilege('authenticated', 'public.notifications', 'DELETE'), 'clients cannot delete notifications');
SELECT ok(NOT has_table_privilege('anon', 'public.notifications', 'SELECT'), 'anonymous cannot read notifications');
SELECT ok(NOT has_function_privilege('authenticated', 'public.emit_club_notification(text,uuid,uuid,integer,text,text)', 'EXECUTE'), 'clients cannot execute the event producer');
SELECT ok(NOT has_function_privilege('authenticated', 'public.notify_club_event()', 'EXECUTE'), 'clients cannot execute club triggers directly');
SELECT ok(NOT has_function_privilege('authenticated', 'public.notify_friendship_event()', 'EXECUTE'), 'clients cannot execute friendship triggers directly');
SELECT ok((SELECT bool_and(p.prosecdef AND 'search_path=""' = ANY(p.proconfig))
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public'
    AND p.proname IN ('notify_friendship_event', 'notify_club_event', 'emit_club_notification', 'mark_notification_read', 'mark_all_notifications_read', 'cancel_friend_request')),
  'security definer functions use an empty search path');

INSERT INTO public.cineclub_proposals(club_id, tmdb_id, title, proposed_by) VALUES
  ('26000000-0000-4000-9000-000000000001', 26001, 'Notification Film', '26000000-0000-4000-8000-000000000001');
SELECT is((SELECT count(*) FROM public.notifications WHERE kind = 'club_proposal' AND movie_id = 26001), 2::bigint,
  'proposal fan-out reaches only the other two club members');
SELECT is((SELECT count(*) FROM public.notifications WHERE actor_id = recipient_id), 0::bigint, 'no event notifies its actor');
SELECT is((SELECT count(*) FROM public.notifications WHERE recipient_id = '26000000-0000-4000-8000-000000000004'), 0::bigint,
  'a member of another club receives no event');
INSERT INTO public.cineclub_watched_films(club_id, tmdb_id, title, added_by) VALUES
  ('26000000-0000-4000-9000-000000000001', 26001, 'Notification Film', '26000000-0000-4000-8000-000000000001');
SELECT is((SELECT count(*) FROM public.notifications WHERE kind = 'club_watched' AND movie_id = 26001), 2::bigint,
  'watched film fan-out excludes its actor');
INSERT INTO public.cineclub_film_ratings(club_id, tmdb_id, title, user_id, rating, review) VALUES
  ('26000000-0000-4000-9000-000000000001', 26001, 'Notification Film', '26000000-0000-4000-8000-000000000002', 8, 'Great');
SELECT is((SELECT count(*) FROM public.notifications WHERE kind = 'club_review' AND movie_id = 26001), 2::bigint,
  'a review reaches other members');
SELECT set_config('test.original_review_id', (SELECT id::text FROM public.notifications
  WHERE kind = 'club_review' AND movie_id = 26001 AND recipient_id = '26000000-0000-4000-8000-000000000001'), true);
SELECT set_config('test.original_review_date', (SELECT created_at::text FROM public.notifications
  WHERE id = current_setting('test.original_review_id')::bigint), true);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '26000000-0000-4000-8000-000000000001', true);
SELECT is((SELECT count(*) FROM public.notifications WHERE recipient_id <> auth.uid()), 0::bigint, 'RLS never exposes another recipient');
SELECT lives_ok($$ SELECT public.mark_notification_read(id) FROM public.notifications WHERE kind = 'club_review' AND movie_id = 26001 $$,
  'recipient can mark their own review notification read');
SELECT is((SELECT count(*) FROM public.notifications WHERE kind = 'club_review' AND movie_id = 26001 AND read_at IS NOT NULL), 1::bigint,
  'own read state persists');
SELECT throws_ok($$ UPDATE public.notifications SET actor_name = 'Forged' $$, '42501', NULL,
  'direct payload UPDATE is denied');
SELECT throws_ok($$ UPDATE public.notifications SET read_at = now() $$, '42501', NULL,
  'direct read mutation is denied');
SELECT throws_ok($$ DELETE FROM public.notifications $$, '42501', NULL, 'direct DELETE is denied');
SELECT throws_ok($$ INSERT INTO public.notifications(recipient_id, kind, actor_name, event_key) VALUES (auth.uid(), 'friend_request', 'Forged', 'forged') $$,
  '42501', NULL, 'direct INSERT is denied');

RESET ROLE;
UPDATE public.cineclub_film_ratings SET rated_at = now(), review = ' Great '
  WHERE club_id = '26000000-0000-4000-9000-000000000001' AND tmdb_id = 26001;
SELECT is((SELECT count(*) FROM public.notifications WHERE kind = 'club_review' AND recipient_id = '26000000-0000-4000-8000-000000000001' AND read_at IS NOT NULL),
  1::bigint, 'timestamp and whitespace-only writes do not re-notify');
SELECT is((SELECT id FROM public.notifications WHERE kind = 'club_review' AND recipient_id = '26000000-0000-4000-8000-000000000001'),
  current_setting('test.original_review_id')::bigint, 'unchanged writes preserve the event cursor');
-- Put a later event in the recipient inbox before editing the earlier review.
INSERT INTO public.cineclub_proposals(club_id, tmdb_id, title, proposed_by) VALUES
  ('26000000-0000-4000-9000-000000000001', 26002, 'Later Film', '26000000-0000-4000-8000-000000000003');
SELECT set_config('test.before_review_edit_cursor', (SELECT max(id)::text FROM public.notifications), true);
UPDATE public.cineclub_film_ratings SET rating = 9 WHERE club_id = '26000000-0000-4000-9000-000000000001' AND tmdb_id = 26001;
SELECT is((SELECT count(*) FROM public.notifications WHERE kind = 'club_review' AND movie_id = 26001), 2::bigint,
  'meaningful review updates reuse one event per actor, film, and recipient');
SELECT is((SELECT count(*) FROM public.notifications WHERE kind = 'club_review' AND recipient_id = '26000000-0000-4000-8000-000000000001' AND read_at IS NULL),
  1::bigint, 'meaningful review changes make the existing event unread');
SELECT ok((SELECT id > current_setting('test.before_review_edit_cursor')::bigint
  AND created_at > current_setting('test.original_review_date')::timestamptz FROM public.notifications
  WHERE kind = 'club_review' AND movie_id = 26001 AND recipient_id = '26000000-0000-4000-8000-000000000001'),
  'meaningful review edit refreshes the cursor and event timestamp');
SELECT is((SELECT count(*) FROM public.notifications WHERE id = current_setting('test.original_review_id')::bigint),
  0::bigint, 'the earlier review identity is replaced rather than duplicated');

-- Put a foreign notification ID into a setting without making its payload visible.
SELECT set_config('test.foreign_notification_id', (SELECT id::text FROM public.notifications
  WHERE kind = 'club_review' AND recipient_id = '26000000-0000-4000-8000-000000000003' AND movie_id = 26001), true);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '26000000-0000-4000-8000-000000000001', true);
SELECT is(public.list_notifications(NULL, false, 1)->'items'->0->>'kind', 'club_review',
  'edited earlier review becomes the newest inbox event');
SELECT is(jsonb_array_length(public.list_notifications(current_setting('test.before_review_edit_cursor')::bigint)->'items'),
  3, 'an older cursor does not return the renewed review again');
SELECT throws_ok($$ SELECT public.mark_notification_read(current_setting('test.foreign_notification_id')::bigint) $$,
  '42501', 'Notifica non disponibile', 'recipient cannot mark another user notification read');
SELECT is((public.list_notifications(NULL, false, 1)->>'unread_count')::bigint,
  (SELECT count(*) FROM public.notifications WHERE read_at IS NULL), 'unread total covers the whole inbox rather than the page');
SELECT is(jsonb_array_length(public.list_notifications(NULL, false, 1)->'items'), 1, 'server applies page limit');
SELECT ok((public.list_notifications(NULL, false, 1)->>'next_before_id') IS NOT NULL, 'server returns a cursor only when another page exists');
SELECT is(jsonb_array_length(public.list_notifications((public.list_notifications(NULL, false, 1)->>'next_before_id')::bigint, false, 1)->'items'),
  1, 'cursor returns an older event');
SELECT lives_ok($$ SELECT public.mark_all_notifications_read() $$, 'mark all reads own visible inbox');
SELECT is((public.list_notifications()->>'unread_count')::integer, 0, 'mark all clears own unread count');
SELECT is(jsonb_array_length(public.list_notifications(NULL, true)->'items'), 0, 'unread filter is applied server-side');
RESET ROLE;
SELECT is((SELECT count(*) FROM public.notifications WHERE recipient_id = '26000000-0000-4000-8000-000000000003' AND read_at IS NULL), 3::bigint,
  'mark all did not change another user inbox');

-- Revocation must hide persisted club payloads from both list and direct SELECT.
SELECT set_config('test.revoked_notification_id', (SELECT id::text FROM public.notifications
  WHERE kind = 'club_proposal' AND recipient_id = '26000000-0000-4000-8000-000000000002' AND movie_id = 26001), true);
DELETE FROM public.cineclub_members WHERE club_id = '26000000-0000-4000-9000-000000000001' AND user_id = '26000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '26000000-0000-4000-8000-000000000002', true);
SELECT is((SELECT count(*) FROM public.notifications), 0::bigint, 'revoked member cannot SELECT old club payloads');
SELECT is((public.list_notifications()->>'unread_count')::integer, 0, 'revoked club events do not contribute to unread count');
SELECT is(jsonb_array_length(public.list_notifications()->'items'), 0, 'revoked club events do not appear in the RPC');
SELECT throws_ok($$ SELECT public.mark_notification_read(current_setting('test.revoked_notification_id')::bigint) $$,
  '42501', 'Notifica non disponibile', 'revoked member cannot mutate hidden events');
RESET ROLE;

INSERT INTO public.friendships(id, requester_id, addressee_id) VALUES
  (926001, '26000000-0000-4000-8000-000000000001', '26000000-0000-4000-8000-000000000002');
SELECT is((SELECT count(*) FROM public.notifications WHERE friendship_id = 926001 AND kind = 'friend_request'), 1::bigint,
  'pending request creates exactly one recipient notification');
UPDATE public.friendships SET status = 'pending' WHERE id = 926001;
SELECT is((SELECT count(*) FROM public.notifications WHERE friendship_id = 926001), 1::bigint, 'unchanged pending writes do not duplicate');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '26000000-0000-4000-8000-000000000002', true);
SELECT is((SELECT friendship_id FROM public.get_pending_requests(auth.uid()) WHERE requester_id = '26000000-0000-4000-8000-000000000001'),
  926001, 'received requests expose the friendship identifier');
SELECT throws_ok($$ SELECT * FROM public.get_pending_requests('26000000-0000-4000-8000-000000000001') $$,
  '42501', 'Accesso alle richieste di un altro utente non consentito', 'received request RPC rejects another user identity');
SELECT throws_ok($$ SELECT * FROM public.get_sent_friend_requests('26000000-0000-4000-8000-000000000001') $$,
  '42501', 'Accesso alle richieste di un altro utente non consentito', 'sent request RPC rejects another user identity');
SELECT throws_ok($$ SELECT public.cancel_friend_request(926001) $$, '42501', 'Richiesta non trovata o non annullabile',
  'the addressee cannot use requester cancellation');
UPDATE public.friendships SET status = 'accepted' WHERE id = 926001;
SELECT is((SELECT count(*) FROM public.notifications WHERE friendship_id = 926001 AND kind = 'friend_request'), 0::bigint,
  'accepted pending notification disappears from the recipient inbox');
RESET ROLE;
SELECT is((SELECT count(*) FROM public.notifications WHERE friendship_id = 926001 AND kind = 'friend_accepted' AND recipient_id = '26000000-0000-4000-8000-000000000001'),
  1::bigint, 'acceptance notifies the original requester');
UPDATE public.friendships SET status = 'accepted' WHERE id = 926001;
SELECT is((SELECT count(*) FROM public.notifications WHERE friendship_id = 926001 AND kind = 'friend_accepted'), 1::bigint,
  'unchanged accepted writes do not duplicate');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '26000000-0000-4000-8000-000000000001', true);
SELECT throws_ok($$ SELECT public.cancel_friend_request(926001) $$, '42501', 'Richiesta non trovata o non annullabile',
  'request cancellation cannot delete an accepted friendship');
RESET ROLE;
INSERT INTO public.friendships(id, requester_id, addressee_id) VALUES
  (926002, '26000000-0000-4000-8000-000000000001', '26000000-0000-4000-8000-000000000003'),
  (926003, '26000000-0000-4000-8000-000000000002', '26000000-0000-4000-8000-000000000004');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '26000000-0000-4000-8000-000000000001', true);
SELECT is((SELECT friendship_id FROM public.get_sent_friend_requests(auth.uid()) WHERE addressee_id = '26000000-0000-4000-8000-000000000003'),
  926002, 'sent requests expose the target and identifier');
SELECT throws_ok($$ SELECT public.cancel_friend_request(926003) $$, '42501', 'Richiesta non trovata o non annullabile',
  'requester cannot cancel a foreign pending request');
SELECT lives_ok($$ SELECT public.cancel_friend_request(926002) $$, 'requester can cancel own pending request');
RESET ROLE;
SELECT is((SELECT count(*) FROM public.friendships WHERE id = 926002), 0::bigint, 'cancellation removes only its request');
SELECT is((SELECT count(*) FROM public.notifications WHERE friendship_id = 926002), 0::bigint, 'cancellation removes obsolete request notification');
SELECT set_config('test.original_request_id', (SELECT id::text FROM public.notifications WHERE friendship_id = 926003 AND kind = 'friend_request'), true);
SELECT set_config('test.original_request_date', (SELECT created_at::text FROM public.notifications WHERE id = current_setting('test.original_request_id')::bigint), true);
UPDATE public.friendships SET status = 'rejected' WHERE id = 926003;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '26000000-0000-4000-8000-000000000004', true);
SELECT is((SELECT count(*) FROM public.notifications WHERE friendship_id = 926003), 0::bigint, 'rejected request notifications disappear');
RESET ROLE;
SELECT set_config('test.before_request_resend_cursor', (SELECT max(id)::text FROM public.notifications), true);
UPDATE public.friendships SET status = 'pending' WHERE id = 926003;
SELECT is((SELECT count(*) FROM public.notifications WHERE friendship_id = 926003 AND kind = 'friend_request'), 1::bigint,
  're-sending a request reuses one deduplicated event');
SELECT ok((SELECT id > current_setting('test.before_request_resend_cursor')::bigint
  AND created_at > current_setting('test.original_request_date')::timestamptz AND read_at IS NULL
  FROM public.notifications WHERE friendship_id = 926003 AND kind = 'friend_request'),
  're-sending a request creates a fresh cursor and timestamp');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '26000000-0000-4000-8000-000000000004', true);
SELECT is((public.list_notifications(NULL, false, 1)->'items'->0->>'friendship_id')::integer, 926003,
  'renewed request is the most recent event for its recipient');
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT throws_ok($$ SELECT public.list_notifications() $$, '42501', 'Autenticazione richiesta', 'list requires a current identity');
SELECT throws_ok($$ SELECT public.mark_all_notifications_read() $$, '42501', 'Autenticazione richiesta', 'mark all requires a current identity');
SELECT * FROM finish();
ROLLBACK;
