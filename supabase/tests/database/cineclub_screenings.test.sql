BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = extensions, public;
SELECT no_plan();

INSERT INTO auth.users(id, email, raw_user_meta_data) VALUES
  ('30000000-0000-4000-8000-000000000001', 'screenings-alice@example.test', '{"display_name":"Alice"}'),
  ('30000000-0000-4000-8000-000000000002', 'screenings-bob@example.test', '{"display_name":"Bob"}'),
  ('30000000-0000-4000-8000-000000000003', 'screenings-cara@example.test', '{"display_name":"Cara"}'),
  ('30000000-0000-4000-8000-000000000004', 'screenings-dan@example.test', '{"display_name":"Dan"}'),
  ('30000000-0000-4000-8000-000000000005', 'screenings-ella@example.test', '{"display_name":"Ella"}');
INSERT INTO public.cineclubs(id, name, created_by) VALUES
  ('30000000-0000-4000-9000-000000000001', 'Calendar Club', '30000000-0000-4000-8000-000000000002'),
  ('30000000-0000-4000-9000-000000000002', 'Other Calendar Club', '30000000-0000-4000-8000-000000000004');
INSERT INTO public.cineclub_members(club_id, user_id, role) VALUES
  ('30000000-0000-4000-9000-000000000001', '30000000-0000-4000-8000-000000000001', 'member'),
  ('30000000-0000-4000-9000-000000000001', '30000000-0000-4000-8000-000000000002', 'admin'),
  ('30000000-0000-4000-9000-000000000001', '30000000-0000-4000-8000-000000000003', 'member'),
  ('30000000-0000-4000-9000-000000000002', '30000000-0000-4000-8000-000000000004', 'admin');
INSERT INTO public.cineclub_proposals(club_id, tmdb_id, title, poster_path, proposed_by) VALUES
  ('30000000-0000-4000-9000-000000000001', 30001, 'Calendar Film', '/calendar.jpg', '30000000-0000-4000-8000-000000000001'),
  ('30000000-0000-4000-9000-000000000002', 30002, 'Other Film', NULL, '30000000-0000-4000-8000-000000000004');
SELECT set_config('test.screening_starts', (now() + interval '10 days')::text, true);

SELECT ok(NOT has_table_privilege('authenticated', 'public.cineclub_screenings', 'INSERT,UPDATE,DELETE'), 'event mutations are RPC only');
SELECT ok(NOT has_table_privilege('authenticated', 'public.cineclub_screening_participants', 'INSERT,UPDATE,DELETE'), 'participant mutations are RPC only');
SELECT ok(NOT has_table_privilege('anon', 'public.cineclub_screenings', 'SELECT'), 'anonymous cannot select events');
SELECT ok(NOT has_table_privilege('anon', 'public.cineclub_screening_participants', 'SELECT'), 'anonymous cannot select participants');
SELECT ok(NOT has_function_privilege('authenticated', 'public.emit_cineclub_screening_notification(uuid,text,uuid,uuid[],text)', 'EXECUTE'), 'notification producer is private');
SELECT ok(NOT has_function_privilege('authenticated', 'public.cineclub_screening_json(uuid)', 'EXECUTE'), 'serializer is private');
SELECT ok(NOT has_function_privilege('anon', 'private.can_access_cineclub_screening(uuid)', 'EXECUTE'), 'anonymous cannot probe visibility');
SELECT ok((SELECT bool_and(p.prosecdef AND 'search_path=""' = ANY(p.proconfig))
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname IN ('public', 'private')
    AND p.proname IN ('can_access_cineclub_screening', 'cineclub_screening_json', 'emit_cineclub_screening_notification',
      'save_cineclub_screening', 'respond_cineclub_screening', 'cancel_cineclub_screening', 'get_cineclub_screening', 'list_cineclub_screenings')),
  'calendar security definers have a fixed empty search path');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
SELECT set_config('test.screening_id', public.save_cineclub_screening(
  '30000000-0000-4000-9000-000000000001', 30001, current_setting('test.screening_starts')::timestamptz,
  'Europe/Rome', '  Cinema  ', false, ARRAY['30000000-0000-4000-8000-000000000002']::uuid[])::text, true);
SELECT is((SELECT count(*) FROM public.cineclub_screening_participants WHERE screening_id = current_setting('test.screening_id')::uuid), 2::bigint,
  'a regular member creates an event with selected invitees and the creator');
SELECT is(public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'title', 'Calendar Film', 'title snapshots the proposal');
SELECT is(public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'poster_path', '/calendar.jpg', 'poster snapshots the proposal');
SELECT is(public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'creator_name', 'Alice', 'creator uses the public display name');
SELECT is(public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'location', 'Cinema', 'location is trimmed');
SELECT is(public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'my_response', 'accepted', 'creator is initially accepted');
SELECT ok((public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'can_manage')::boolean, 'creator can manage a future scheduled event');
SELECT ok(NOT (public.get_cineclub_screening(current_setting('test.screening_id')::uuid)::text LIKE '%@example.test%'), 'calendar JSON exposes no private emails');
SELECT is(jsonb_array_length(public.list_cineclub_screenings('30000000-0000-4000-9000-000000000001', now(), now() + interval '20 days')), 1,
  'list includes visible events in range');
SELECT is(jsonb_array_length(public.list_cineclub_screenings('30000000-0000-4000-9000-000000000001', now(), current_setting('test.screening_starts')::timestamptz)), 0,
  'list upper boundary is exclusive');
SELECT is(jsonb_array_length(public.list_cineclub_screenings('30000000-0000-4000-9000-000000000001', current_setting('test.screening_starts')::timestamptz, now() + interval '20 days')), 1,
  'list lower boundary is inclusive');
SELECT throws_ok($$ SELECT public.list_cineclub_screenings('30000000-0000-4000-9000-000000000001', now(), now()) $$,
  '22023', 'Intervallo non valido', 'empty range is rejected');
SELECT throws_ok($$ SELECT public.list_cineclub_screenings('30000000-0000-4000-9000-000000000001', now(), now() + interval '371 days') $$,
  '22023', 'Intervallo non valido', 'oversized range is rejected');
SELECT throws_ok($$ SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30002, now() + interval '1 day', 'Europe/Rome') $$,
  '22023', 'Film non proposto in questo club', 'a film from another club is rejected');
SELECT throws_ok($$ SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001, now(), 'Europe/Rome') $$,
  '22023', 'La proiezione deve essere futura', 'start must be strictly future');
SELECT throws_ok($$ SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001, 'infinity', 'Europe/Rome') $$,
  '22023', 'La proiezione deve essere futura', 'infinite start is rejected');
SELECT throws_ok($$ SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001, now() + interval '1 day', 'Invalid/Zone') $$,
  '22023', 'Fuso orario non valido', 'invalid time zone is rejected');
SELECT throws_ok($$ SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001, now() + interval '1 day', 'Europe/Rome', repeat('x', 301)) $$,
  '22023', 'Dati proiezione non validi', 'oversized location is rejected');
SELECT throws_ok($$ SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001, now() + interval '1 day', 'Europe/Rome', NULL, false,
  ARRAY['30000000-0000-4000-8000-000000000004']::uuid[]) $$, '22023', 'Partecipanti non validi per questo club', 'cross-club invite injection is rejected');
SELECT throws_ok($$ SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001, now() + interval '1 day', 'Europe/Rome', NULL, true,
  ARRAY['30000000-0000-4000-8000-000000000004']::uuid[]) $$, '22023', 'Partecipanti non validi per questo club', 'invite-all still validates explicit recipients');
SELECT throws_ok($$ SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001, now() + interval '1 day', 'Europe/Rome', NULL, false,
  ARRAY[NULL]::uuid[]) $$, '22023', 'Partecipanti non validi per questo club', 'null invitee is rejected');

SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000003', true);
SELECT is((SELECT count(*) FROM public.cineclub_screenings), 0::bigint, 'non-invitee cannot SELECT event metadata');
SELECT is((SELECT count(*) FROM public.cineclub_screening_participants), 0::bigint, 'non-invitee cannot SELECT participant statuses');
SELECT is((SELECT count(*) FROM public.notifications WHERE screening_id IS NOT NULL), 0::bigint, 'non-invitee has no calendar notifications');
SELECT is(jsonb_array_length(public.list_cineclub_screenings('30000000-0000-4000-9000-000000000001', now(), now() + interval '20 days')), 0,
  'non-invitee RPC list is empty');
SELECT throws_ok($$ SELECT public.get_cineclub_screening(current_setting('test.screening_id')::uuid) $$,
  '42501', 'Proiezione non disponibile', 'non-invitee cannot get event JSON');
SELECT throws_ok($$ SELECT public.respond_cineclub_screening(current_setting('test.screening_id')::uuid, 'accepted') $$,
  '42501', 'Proiezione non disponibile', 'non-invitee cannot RSVP');
SELECT throws_ok($$ INSERT INTO public.cineclub_screening_participants(screening_id, user_id)
  VALUES (current_setting('test.screening_id')::uuid, auth.uid()) $$, '42501', NULL, 'participant cannot invite themselves');
SELECT throws_ok($$ UPDATE public.cineclub_screenings SET title = 'Forged' $$, '42501', NULL, 'direct event edits are denied');

SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000002', true);
SELECT is(public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'my_response', 'pending', 'selected invitee initially pending');
SELECT ok(public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->'my_responded_at' = 'null'::jsonb, 'initial pending has no explicit response time');
SELECT ok(NOT (public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'can_manage')::boolean, 'club admin has no event-management privilege');
SELECT is((SELECT count(*) FROM public.notifications WHERE screening_id = current_setting('test.screening_id')::uuid AND kind = 'club_screening_invite'), 1::bigint,
  'only the selected recipient receives one invitation');
SELECT throws_ok($$ SELECT public.cancel_cineclub_screening(current_setting('test.screening_id')::uuid) $$,
  '42501', 'Proiezione non modificabile', 'club admin cannot cancel another member event');
SELECT throws_ok($$ SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001,
  current_setting('test.screening_starts')::timestamptz, 'Europe/Rome', 'Cinema', false, '{}', current_setting('test.screening_id')::uuid) $$,
  '42501', 'Proiezione non modificabile', 'club admin cannot edit another member event');
SELECT throws_ok($$ UPDATE public.cineclub_screening_participants SET response = 'accepted'
  WHERE user_id = '30000000-0000-4000-8000-000000000001' $$, '42501', NULL, 'invitee cannot change another participant RSVP');
SELECT throws_ok($$ SELECT public.respond_cineclub_screening(current_setting('test.screening_id')::uuid, 'maybe') $$,
  '22023', 'Risposta non valida', 'invalid RSVP is rejected');
SELECT public.respond_cineclub_screening(current_setting('test.screening_id')::uuid, 'pending');
SELECT ok(public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->'my_responded_at' <> 'null'::jsonb,
  'explicit pending response is timestamped');
SELECT public.respond_cineclub_screening(current_setting('test.screening_id')::uuid, 'pending');
RESET ROLE;
SELECT is((SELECT count(*) FROM public.notifications WHERE screening_id = current_setting('test.screening_id')::uuid AND kind = 'club_screening_response'), 1::bigint,
  'first explicit pending notifies once and repeat is a no-op');
SET LOCAL ROLE authenticated;
SELECT public.respond_cineclub_screening(current_setting('test.screening_id')::uuid, 'accepted');
SELECT is(public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'my_response', 'accepted', 'accepted response persists');
SELECT public.respond_cineclub_screening(current_setting('test.screening_id')::uuid, 'pending');
SELECT is(public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'my_response', 'pending', 'neutral response persists');
SELECT public.respond_cineclub_screening(current_setting('test.screening_id')::uuid, 'declined');
SELECT public.respond_cineclub_screening(current_setting('test.screening_id')::uuid, 'declined');
SELECT is(public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'my_response', 'declined', 'declined response persists');
RESET ROLE;
SELECT is((SELECT count(*) FROM public.notifications WHERE screening_id = current_setting('test.screening_id')::uuid AND kind = 'club_screening_response'), 4::bigint,
  'successive response changes each produce a distinct event');
SELECT is((SELECT count(DISTINCT event_key) FROM public.notifications WHERE screening_id = current_setting('test.screening_id')::uuid AND kind = 'club_screening_response'), 4::bigint,
  'reply history has unique per-change keys');
SELECT is((SELECT count(*) FROM public.notifications WHERE screening_id = current_setting('test.screening_id')::uuid AND screening_response = 'pending'), 2::bigint,
  'response notifications include neutral response metadata');
SELECT is((SELECT count(*) FROM public.notifications WHERE screening_id IS NOT NULL AND actor_id = recipient_id), 0::bigint, 'calendar notifications never target the actor');
SELECT set_config('test.notification_count', (SELECT count(*)::text FROM public.notifications WHERE screening_id = current_setting('test.screening_id')::uuid), true);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001,
  current_setting('test.screening_starts')::timestamptz, 'Europe/Rome', ' Cinema ', false,
  ARRAY['30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002']::uuid[], current_setting('test.screening_id')::uuid);
SELECT is((public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'revision')::integer, 1, 'normalized unchanged save does not increment revision');
RESET ROLE;
SELECT is((SELECT count(*) FROM public.notifications WHERE screening_id = current_setting('test.screening_id')::uuid), current_setting('test.notification_count')::bigint,
  'unchanged save emits no notifications');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001,
  current_setting('test.screening_starts')::timestamptz, 'Europe/Rome', 'Cinema', false,
  ARRAY['30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003']::uuid[], current_setting('test.screening_id')::uuid);
SELECT is((SELECT response FROM public.cineclub_screening_participants WHERE screening_id = current_setting('test.screening_id')::uuid AND user_id = '30000000-0000-4000-8000-000000000002'),
  'declined', 'participant-only change preserves existing RSVP');
SELECT is((SELECT response FROM public.cineclub_screening_participants WHERE screening_id = current_setting('test.screening_id')::uuid AND user_id = '30000000-0000-4000-8000-000000000003'),
  'pending', 'new participant starts pending');
RESET ROLE;
SELECT is((SELECT count(*) FROM public.notifications WHERE screening_id = current_setting('test.screening_id')::uuid AND kind = 'club_screening_invite'), 2::bigint,
  'new invitee receives invitation without reinviting existing participant');
SELECT is((SELECT count(*) FROM public.notifications WHERE screening_id = current_setting('test.screening_id')::uuid AND kind = 'club_screening_updated'), 1::bigint,
  'existing participant receives update on recipient change');
SELECT set_config('test.removed_invite_id', (SELECT id::text FROM public.notifications WHERE screening_id = current_setting('test.screening_id')::uuid
  AND recipient_id = '30000000-0000-4000-8000-000000000002' AND kind = 'club_screening_invite'), true);
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000002', true);
SELECT public.respond_cineclub_screening(current_setting('test.screening_id')::uuid, 'accepted');
RESET ROLE;
SELECT is((SELECT count(*) FROM public.notifications WHERE screening_id = current_setting('test.screening_id')::uuid
  AND kind = 'club_screening_response' AND screening_response = 'accepted' AND recipient_id = '30000000-0000-4000-8000-000000000003'),
  1::bigint, 'RSVP changes notify other invited participants as well as the organizer');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001,
  current_setting('test.screening_starts')::timestamptz + interval '1 hour', 'Europe/Rome', 'Cinema', false,
  ARRAY['30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003']::uuid[], current_setting('test.screening_id')::uuid);
SELECT is((SELECT response FROM public.cineclub_screening_participants WHERE screening_id = current_setting('test.screening_id')::uuid AND user_id = '30000000-0000-4000-8000-000000000002'),
  'pending', 'date change resets accepted RSVP');
SELECT ok((SELECT responded_at IS NULL FROM public.cineclub_screening_participants WHERE screening_id = current_setting('test.screening_id')::uuid AND user_id = '30000000-0000-4000-8000-000000000002'),
  'date change clears explicit confirmation time');
SELECT is(public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'my_response', 'accepted', 'details change preserves creator RSVP');
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000002', true);
SELECT public.respond_cineclub_screening(current_setting('test.screening_id')::uuid, 'accepted');
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001,
  current_setting('test.screening_starts')::timestamptz + interval '1 hour', 'Europe/Rome', 'Another Cinema', false,
  ARRAY['30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003']::uuid[], current_setting('test.screening_id')::uuid);
SELECT is((SELECT response FROM public.cineclub_screening_participants WHERE screening_id = current_setting('test.screening_id')::uuid AND user_id = '30000000-0000-4000-8000-000000000002'),
  'pending', 'location change resets confirmation');
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000002', true);
SELECT public.respond_cineclub_screening(current_setting('test.screening_id')::uuid, 'accepted');
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001,
  current_setting('test.screening_starts')::timestamptz + interval '1 hour', 'Europe/Paris', 'Another Cinema', false,
  ARRAY['30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003']::uuid[], current_setting('test.screening_id')::uuid);
SELECT is((SELECT response FROM public.cineclub_screening_participants WHERE screening_id = current_setting('test.screening_id')::uuid AND user_id = '30000000-0000-4000-8000-000000000002'),
  'pending', 'time-zone change resets confirmation even for the same instant');
SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001,
  current_setting('test.screening_starts')::timestamptz + interval '1 hour', 'Europe/Paris', 'Another Cinema', false,
  ARRAY['30000000-0000-4000-8000-000000000003']::uuid[], current_setting('test.screening_id')::uuid);
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000002', true);
SELECT is((SELECT count(*) FROM public.cineclub_screenings), 0::bigint, 'removed invitee loses table access');
SELECT is((SELECT count(*) FROM public.cineclub_screening_participants), 0::bigint, 'removed invitee loses participant access');
SELECT is((SELECT count(*) FROM public.notifications WHERE screening_id = current_setting('test.screening_id')::uuid), 0::bigint,
  'removed invitee loses old notification access');
SELECT is((SELECT count(*) FROM jsonb_array_elements(public.list_notifications()->'items') n WHERE n->>'screening_id' = current_setting('test.screening_id')), 0::bigint,
  'removed invitee cannot list old notification payloads');
SELECT throws_ok($$ SELECT public.mark_notification_read(current_setting('test.removed_invite_id')::bigint) $$,
  '42501', 'Notifica non disponibile', 'removed invitee cannot mark a hidden notification');
SELECT public.mark_all_notifications_read();
RESET ROLE;
SELECT ok((SELECT read_at IS NULL FROM public.notifications WHERE id = current_setting('test.removed_invite_id')::bigint),
  'mark all does not touch hidden screening notifications');

-- The proposal can disappear or change without affecting the stored film snapshot.
DELETE FROM public.cineclub_proposals WHERE club_id = '30000000-0000-4000-9000-000000000001' AND tmdb_id = 30001;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
SELECT lives_ok($$ SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001,
  current_setting('test.screening_starts')::timestamptz + interval '1 hour', 'Europe/Paris', 'Another Cinema', false,
  ARRAY['30000000-0000-4000-8000-000000000003']::uuid[], current_setting('test.screening_id')::uuid) $$,
  'existing event remains editable after proposal removal');
SELECT is(public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'title', 'Calendar Film', 'deleted proposal does not remove the snapshot');
SELECT throws_ok($$ SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30002,
  current_setting('test.screening_starts')::timestamptz, 'Europe/Paris', NULL, false, '{}', current_setting('test.screening_id')::uuid) $$,
  '22023', 'Non e possibile cambiare film', 'editing cannot replace the snapshotted film');
SELECT public.respond_cineclub_screening(current_setting('test.screening_id')::uuid, 'declined');
SELECT is(public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'my_response', 'declined', 'organizer can change own RSVP');
RESET ROLE;
SELECT set_config('test.former_notification_id', (SELECT min(id)::text FROM public.notifications WHERE screening_id = current_setting('test.screening_id')::uuid
  AND recipient_id = '30000000-0000-4000-8000-000000000003'), true);
DELETE FROM public.cineclub_members WHERE club_id = '30000000-0000-4000-9000-000000000001' AND user_id = '30000000-0000-4000-8000-000000000003';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000003', true);
SELECT is((SELECT count(*) FROM public.cineclub_screenings), 0::bigint, 'former club member loses event access');
SELECT is((SELECT count(*) FROM public.cineclub_screening_participants), 0::bigint, 'former club member loses participant access');
SELECT is((SELECT count(*) FROM public.notifications WHERE screening_id IS NOT NULL), 0::bigint, 'former member loses old calendar notifications');
SELECT throws_ok($$ SELECT public.get_cineclub_screening(current_setting('test.screening_id')::uuid) $$,
  '42501', 'Proiezione non disponibile', 'former member cannot get retained event');
SELECT throws_ok($$ SELECT public.list_cineclub_screenings('30000000-0000-4000-9000-000000000001', now(), now() + interval '20 days') $$,
  '42501', 'Accesso riservato ai membri CineClub', 'former member cannot list club events');
SELECT throws_ok($$ SELECT public.respond_cineclub_screening(current_setting('test.screening_id')::uuid, 'accepted') $$,
  '42501', 'Proiezione non disponibile', 'former member cannot RSVP');
SELECT throws_ok($$ SELECT public.mark_notification_read(current_setting('test.former_notification_id')::bigint) $$,
  '42501', 'Notifica non disponibile', 'former member cannot mark hidden event');
SELECT public.mark_all_notifications_read();
RESET ROLE;
SELECT ok((SELECT read_at IS NULL FROM public.notifications WHERE id = current_setting('test.former_notification_id')::bigint),
  'former member mark-all leaves hidden notifications untouched');

-- invite_all captures membership at each save rather than dynamically granting access.
INSERT INTO public.cineclub_proposals(club_id, tmdb_id, title, proposed_by) VALUES
  ('30000000-0000-4000-9000-000000000001', 30003, 'All Members Film', '30000000-0000-4000-8000-000000000001');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
SELECT set_config('test.all_screening_id', public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30003,
  current_setting('test.screening_starts')::timestamptz, 'Europe/Rome')::text, true);
SELECT is((SELECT count(*) FROM public.cineclub_screening_participants WHERE screening_id = current_setting('test.all_screening_id')::uuid), 2::bigint,
  'invite-all includes every current club member');
RESET ROLE;
INSERT INTO public.cineclub_members(club_id, user_id) VALUES
  ('30000000-0000-4000-9000-000000000001', '30000000-0000-4000-8000-000000000005');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000005', true);
SELECT throws_ok($$ SELECT public.get_cineclub_screening(current_setting('test.all_screening_id')::uuid) $$,
  '42501', 'Proiezione non disponibile', 'later joiner has no access to existing invite-all event');
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30003,
  current_setting('test.screening_starts')::timestamptz, 'Europe/Rome', NULL, true, '{}', current_setting('test.all_screening_id')::uuid);
SELECT is((SELECT count(*) FROM public.cineclub_screening_participants WHERE screening_id = current_setting('test.all_screening_id')::uuid), 3::bigint,
  'saving invite-all synchronizes the current membership snapshot');
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000005', true);
SELECT lives_ok($$ SELECT public.get_cineclub_screening(current_setting('test.all_screening_id')::uuid) $$, 'later joiner becomes invited after an organizer save');
SELECT is((SELECT count(*) FROM public.notifications WHERE screening_id = current_setting('test.all_screening_id')::uuid AND kind = 'club_screening_invite'), 1::bigint,
  'newly included member receives an invitation');
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000002', true);
SELECT public.respond_cineclub_screening(current_setting('test.all_screening_id')::uuid, 'accepted');
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
SELECT public.cancel_cineclub_screening(current_setting('test.all_screening_id')::uuid);
SELECT public.cancel_cineclub_screening(current_setting('test.all_screening_id')::uuid);
SELECT is(public.get_cineclub_screening(current_setting('test.all_screening_id')::uuid)->>'status', 'cancelled', 'cancellation preserves event with cancelled status');
SELECT ok(NOT (public.get_cineclub_screening(current_setting('test.all_screening_id')::uuid)->>'can_manage')::boolean, 'cancelled event cannot be managed');
SELECT is((SELECT response FROM public.cineclub_screening_participants WHERE screening_id = current_setting('test.all_screening_id')::uuid AND user_id = '30000000-0000-4000-8000-000000000002'),
  'accepted', 'cancellation preserves RSVP');
SELECT is(jsonb_array_length(public.list_cineclub_screenings('30000000-0000-4000-9000-000000000001', now(), now() + interval '20 days')), 2,
  'calendar list retains cancelled event');
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000002', true);
SELECT throws_ok($$ SELECT public.respond_cineclub_screening(current_setting('test.all_screening_id')::uuid, 'declined') $$,
  '22023', 'Risposta non consentita', 'cancelled event rejects RSVP');
SELECT is((SELECT count(*) FROM public.notifications WHERE screening_id = current_setting('test.all_screening_id')::uuid AND kind = 'club_screening_cancelled'), 1::bigint,
  'repeated cancellation does not duplicate notifications');
SELECT ok(EXISTS (SELECT 1 FROM jsonb_array_elements(public.list_notifications(NULL, false, 50)->'items') n
  WHERE n->>'screening_id' = current_setting('test.all_screening_id') AND n ? 'screening_response'),
  'notification JSON includes screening metadata');
RESET ROLE;
UPDATE public.cineclub_screenings SET starts_at = now() - interval '1 day' WHERE id = current_setting('test.screening_id')::uuid;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '30000000-0000-4000-8000-000000000001', true);
SELECT throws_ok($$ SELECT public.respond_cineclub_screening(current_setting('test.screening_id')::uuid, 'accepted') $$,
  '22023', 'Risposta non consentita', 'past event rejects RSVP');
SELECT throws_ok($$ SELECT public.cancel_cineclub_screening(current_setting('test.screening_id')::uuid) $$,
  '22023', 'Proiezione non modificabile', 'past event cannot be cancelled');
SELECT throws_ok($$ SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30001,
  now() + interval '1 day', 'Europe/Rome', NULL, false, '{}', current_setting('test.screening_id')::uuid) $$,
  '22023', 'Proiezione non modificabile', 'past event cannot be rescheduled');
SELECT ok(NOT (public.get_cineclub_screening(current_setting('test.screening_id')::uuid)->>'can_manage')::boolean, 'past event cannot be managed');
SELECT set_config('request.jwt.claim.sub', '', true);
SELECT throws_ok($$ SELECT public.get_cineclub_screening(current_setting('test.screening_id')::uuid) $$, '42501', 'Autenticazione richiesta', 'get requires authenticated identity');
SELECT throws_ok($$ SELECT public.list_cineclub_screenings('30000000-0000-4000-9000-000000000001', now(), now() + interval '1 day') $$,
  '42501', 'Autenticazione richiesta', 'list requires authenticated identity');
SELECT throws_ok($$ SELECT public.save_cineclub_screening('30000000-0000-4000-9000-000000000001', 30003, now() + interval '1 day', 'Europe/Rome') $$,
  '42501', 'Autenticazione richiesta', 'save requires authenticated identity');
SELECT throws_ok($$ SELECT public.respond_cineclub_screening(current_setting('test.screening_id')::uuid, 'accepted') $$,
  '42501', 'Autenticazione richiesta', 'RSVP requires authenticated identity');
SELECT throws_ok($$ SELECT public.cancel_cineclub_screening(current_setting('test.screening_id')::uuid) $$,
  '42501', 'Autenticazione richiesta', 'cancel requires authenticated identity');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT throws_ok($$ SELECT * FROM public.cineclub_screenings $$, '42501', NULL, 'anonymous table read is denied');
SELECT throws_ok($$ SELECT public.get_cineclub_screening(current_setting('test.screening_id')::uuid) $$, '42501', NULL, 'anonymous RPC execution is denied');
RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
