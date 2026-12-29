BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET search_path = extensions, public;

SELECT plan(71);

INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'member-a@example.test',
    '{"display_name":"Member A"}'::jsonb
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'member-b@example.test',
    '{"display_name":"Member B"}'::jsonb
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'nonmember-c@example.test',
    '{"display_name":"Nonmember C"}'::jsonb
  ),
  (
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    'user-d@example.test',
    '{"display_name":"User D"}'::jsonb
  ),
  (
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    'user-e@example.test',
    '{"display_name":"User E"}'::jsonb
  );

INSERT INTO public.cineclubs (id, name, invite_code, created_by)
VALUES
  ('11000000-0000-4000-8000-000000000001', 'Club A', 'TEST-INVITE-A', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  ('22000000-0000-4000-8000-000000000002', 'Club B', 'TEST-INVITE-B', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

INSERT INTO public.cineclub_members (club_id, user_id, role)
VALUES
  ('11000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'admin'),
  ('11000000-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'member'),
  ('22000000-0000-4000-8000-000000000002', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'admin');

INSERT INTO public.movies_cache (tmdb_id, title)
VALUES (10, 'Film cache di test');

INSERT INTO public.user_movies (user_id, movie_id, status)
VALUES (
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  10,
  'watchlist'
);

INSERT INTO public.cineclub_proposals (
  club_id,
  id,
  tmdb_id,
  title,
  proposed_by
)
VALUES (
  '11000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  10,
  'Proposta di test',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
);

INSERT INTO public.cineclub_watched_films (
  club_id,
  id,
  tmdb_id,
  title,
  watch_date,
  added_by
)
VALUES (
  '11000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  30,
  'Film condiviso',
  '2026-07-01',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
);

INSERT INTO public.cineclub_proposals (club_id, id, tmdb_id, title, proposed_by)
VALUES (
  '22000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000002',
  11,
  'Proposta nel club B',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
);

INSERT INTO public.friendships (requester_id, addressee_id, status)
VALUES
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'accepted'
  ),
  (
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'pending'
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'accepted'
  );

-- 1: tutte le tabelle esposte hanno RLS attiva.
SELECT is(
  (
    SELECT count(*)
    FROM pg_class AS relation
    JOIN pg_namespace AS namespace
      ON namespace.oid = relation.relnamespace
    WHERE namespace.nspname = 'public'
      AND relation.relname = ANY (ARRAY[
        'activity_log',
        'cineclub_config',
        'cineclubs',
        'cineclub_members',
        'cineclub_film_ratings',
        'cineclub_proposals',
        'cineclub_votes',
        'cineclub_watched_films',
        'friendships',
        'movies_cache',
        'user_blocks',
        'user_movies',
        'user_profiles'
      ])
      AND relation.relrowsecurity
  ),
  13::bigint,
  'RLS attiva su tutte le tabelle pubbliche applicative'
);

-- 2-14: privilegi minimi per ruoli e funzioni.
SELECT ok(
  NOT has_table_privilege('anon', 'public.movies_cache', 'SELECT'),
  'anon non legge la cache film'
);
SELECT ok(
  NOT has_table_privilege('anon', 'public.user_profiles', 'SELECT'),
  'anon non legge i profili'
);
SELECT ok(
  NOT has_table_privilege('anon', 'public.cineclub_config', 'SELECT'),
  'anon non legge il codice invito'
);
SELECT ok(
  has_table_privilege('authenticated', 'public.movies_cache', 'SELECT'),
  'authenticated legge la cache film'
);
SELECT ok(
  NOT has_table_privilege('authenticated', 'public.movies_cache', 'INSERT'),
  'authenticated non scrive la cache condivisa'
);
SELECT ok(
  NOT has_table_privilege('authenticated', 'public.cineclub_config', 'SELECT'),
  'authenticated non legge il codice invito'
);
SELECT ok(
  NOT has_column_privilege(
    'authenticated',
    'public.user_profiles',
    'is_cineclub_member',
    'UPDATE'
  ),
  'un utente non puo promuoversi a membro CineClub'
);
SELECT ok(
  has_column_privilege(
    'authenticated',
    'public.friendships',
    'status',
    'UPDATE'
  ),
  'authenticated puo aggiornare lo stato di una richiesta autorizzata'
);
SELECT ok(
  NOT has_column_privilege(
    'authenticated',
    'public.friendships',
    'requester_id',
    'UPDATE'
  ),
  'i partecipanti di una richiesta sono immutabili dal client'
);
SELECT ok(
  has_function_privilege(
    'anon',
    'public.check_display_name_exists(text)',
    'EXECUTE'
  ),
  'anon puo controllare la disponibilita del display name'
);
SELECT ok(
  NOT has_function_privilege(
    'anon',
    'public.are_friends(uuid,uuid)',
    'EXECUTE'
  ),
  'anon non puo interrogare relazioni di amicizia'
);
SELECT ok(
  has_function_privilege(
    'authenticated',
    'public.are_friends(uuid,uuid)',
    'EXECUTE'
  ),
  'authenticated puo interrogare una propria relazione'
);
SELECT ok(
  NOT has_function_privilege(
    'anon',
    'public.send_friend_request(text)',
    'EXECUTE'
  ),
  'anon non puo creare richieste di amicizia'
);
SELECT ok(
  has_function_privilege(
    'authenticated',
    'public.send_friend_request(text)',
    'EXECUTE'
  ),
  'authenticated puo invocare la RPC di richiesta amicizia'
);
SELECT ok(
  NOT has_function_privilege(
    'anon',
    'public.get_friend_movies(uuid)',
    'EXECUTE'
  ),
  'anon non puo leggere liste di amici'
);
SELECT ok(
  has_function_privilege(
    'authenticated',
    'public.get_friend_movies(uuid)',
    'EXECUTE'
  ),
  'authenticated puo invocare la RPC liste amici'
);
SELECT ok(
  NOT has_function_privilege(
    'anon',
    'public.get_cineclub_members(uuid)',
    'EXECUTE'
  ),
  'anon non puo leggere la directory CineClub'
);
SELECT ok(
  has_function_privilege(
    'authenticated',
    'public.get_cineclub_members(uuid)',
    'EXECUTE'
  ),
  'authenticated puo invocare la directory protetta'
);
SELECT ok(
  NOT has_function_privilege(
    'authenticated',
    'public.handle_new_user()',
    'EXECUTE'
  ),
  'le funzioni trigger non sono invocabili dal client'
);

SET LOCAL ROLE anon;
SELECT is(
  public.check_display_name_exists('Member A'),
  true,
  'il controllo display name anonimo restituisce solo un booleano'
);
RESET ROLE;

-- 15-18: profilo e dati CineClub di un membro.
SET LOCAL ROLE authenticated;
SELECT set_config(
  'request.jwt.claim.sub',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  true
);

SELECT is(
  (SELECT count(*) FROM public.user_profiles),
  1::bigint,
  'un utente vede il proprio profilo'
);
SELECT is(
  (
    SELECT count(*)
    FROM public.user_profiles
    WHERE user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  ),
  0::bigint,
  'un utente non legge direttamente il profilo altrui'
);
SELECT is(
  public.is_cineclub_member(),
  true,
  'la membership e calcolata dall identita JWT'
);
SELECT is(
  (SELECT count(*) FROM public.cineclub_proposals),
  1::bigint,
  'un membro vede le proposte CineClub'
);
SELECT is(
  (SELECT count(*) FROM public.get_cineclub_members('11000000-0000-4000-8000-000000000001')),
  2::bigint,
  'un membro vede la directory CineClub con campi consentiti'
);

-- 19-20: un autenticato non membro non accede ai dati del club.
SELECT set_config(
  'request.jwt.claim.sub',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  true
);
SELECT is(
  public.is_cineclub_member(),
  false,
  'un profilo ordinario non e membro CineClub'
);
SELECT is(
  (SELECT count(*) FROM public.cineclub_proposals),
  0::bigint,
  'un non membro non vede le proposte CineClub'
);
SELECT throws_ok(
  $$ SELECT * FROM public.get_cineclub_members('11000000-0000-4000-8000-000000000001') $$,
  '42501',
  'Accesso riservato ai membri CineClub',
  'un non membro non legge la directory CineClub'
);

-- 21-25: RPC amicizie vincolate al chiamante.
SELECT set_config(
  'request.jwt.claim.sub',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  true
);
SELECT is(
  public.are_friends(
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  ),
  true,
  'un partecipante verifica una propria amicizia'
);
SELECT is(
  public.are_friends(
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  ),
  false,
  'una relazione tra terzi non viene esposta'
);
SELECT results_eq(
  $$
    SELECT friend_id
    FROM public.get_user_friends(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    )
  $$,
  ARRAY['bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid],
  'la RPC amici restituisce soltanto gli amici del chiamante'
);
SELECT is(
  (
    SELECT watchlist_count
    FROM public.get_user_friends(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    )
    WHERE friend_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  ),
  1::bigint,
  'la RPC amici aggrega la watchlist per le card senza query aggiuntive'
);
SELECT ok(
  (
    SELECT friendship_id > 0
    FROM public.get_user_friends(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    )
    WHERE friend_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  ),
  'la RPC amici espone l identificativo della relazione per la rimozione'
);
SELECT results_eq(
  $$
    SELECT requester_id
    FROM public.get_pending_requests(
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    )
  $$,
  ARRAY['cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid],
  'la RPC pending restituisce le richieste del chiamante'
);
SELECT throws_ok(
  $$
    SELECT *
    FROM public.get_user_friends(
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    )
  $$,
  '42501',
  'Accesso agli amici di un altro utente non consentito',
  'la RPC amici rifiuta UUID di terzi'
);

SELECT lives_ok(
  $$
    SELECT *
    FROM public.send_friend_request('user-d@example.test')
  $$,
  'la RPC crea una richiesta usando l identita JWT'
);
SELECT is(
  (
    SELECT count(*)
    FROM public.friendships
    WHERE requester_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      AND addressee_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
      AND status = 'pending'
  ),
  1::bigint,
  'la richiesta RPC e attribuita al chiamante'
);
SELECT throws_ok(
  $$
    SELECT *
    FROM public.send_friend_request('member-a@example.test')
  $$,
  '22023',
  'Non puoi inviare una richiesta a te stesso',
  'la RPC rifiuta richieste verso se stessi'
);
SELECT is(
  (
    SELECT count(*)
    FROM public.get_friend_movies(
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
    )
    WHERE movie_id = 10
      AND list_status = 'watchlist'
  ),
  1::bigint,
  'un amico legge le liste rese visibili'
);
SELECT throws_ok(
  $$
    SELECT *
    FROM public.get_friend_movies(
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
    )
  $$,
  '42501',
  'Devi essere amico per vedere le liste',
  'un utente non legge le liste di un non amico'
);

-- 26-30: creazione e risposta alle richieste.
SELECT lives_ok(
  $$
    INSERT INTO public.friendships (requester_id, addressee_id, status)
    VALUES (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      'pending'
    )
  $$,
  'il mittente crea una richiesta pending per se stesso'
);
SELECT throws_ok(
  $$
    INSERT INTO public.friendships (requester_id, addressee_id, status)
    VALUES (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'pending'
    )
  $$,
  '42501',
  'new row violates row-level security policy for table "friendships"',
  'le richieste verso se stessi sono rifiutate'
);
SELECT throws_ok(
  $$
    INSERT INTO public.friendships (requester_id, addressee_id, status)
    VALUES (
      'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      'pending'
    )
  $$,
  '42501',
  'new row violates row-level security policy for table "friendships"',
  'un utente non puo impersonare il mittente'
);
SELECT lives_ok(
  $$
    UPDATE public.friendships
    SET status = 'accepted'
    WHERE requester_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
      AND addressee_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  $$,
  'il destinatario puo accettare una richiesta pending'
);

SELECT set_config(
  'request.jwt.claim.sub',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  true
);
SELECT results_eq(
  $$
    UPDATE public.friendships
    SET status = 'accepted'
      WHERE requester_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
      AND addressee_id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
    RETURNING 1
  $$,
  ARRAY[]::integer[],
  'un terzo non aggiorna una richiesta altrui'
);

-- 31-33: rating CineClub limitati ai membri e al proprio user_id.
SELECT set_config(
  'request.jwt.claim.sub',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  true
);
SELECT lives_ok(
  $$
    INSERT INTO public.cineclub_film_ratings (
      club_id,
      tmdb_id,
      title,
      user_id,
      rating
    )
    VALUES (
      '11000000-0000-4000-8000-000000000001',
      20,
      'Rating proprio',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      8.5
    )
  $$,
  'un membro inserisce il proprio rating'
);
SELECT throws_ok(
  $$
    INSERT INTO public.cineclub_film_ratings (
      club_id,
      tmdb_id,
      title,
      user_id,
      rating
    )
    VALUES (
      '11000000-0000-4000-8000-000000000001',
      21,
      'Rating impersonato',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      7
    )
  $$,
  '42501',
  'new row violates row-level security policy for table "cineclub_film_ratings"',
  'un membro non inserisce rating per altri'
);

SELECT set_config(
  'request.jwt.claim.sub',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  true
);
SELECT throws_ok(
  $$
    INSERT INTO public.cineclub_film_ratings (
      club_id,
      tmdb_id,
      title,
      user_id,
      rating
    )
    VALUES (
      '11000000-0000-4000-8000-000000000001',
      22,
      'Rating non membro',
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      6
    )
  $$,
  '42501',
  'new row violates row-level security policy for table "cineclub_film_ratings"',
  'un non membro non inserisce rating CineClub'
);

-- 34-37: le risorse collettive possono essere curate da ogni membro.
SELECT set_config(
  'request.jwt.claim.sub',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  true
);
SELECT lives_ok(
  $$
    UPDATE public.cineclub_proposals
    SET title = 'Proposta aggiornata dal club'
    WHERE id = '10000000-0000-4000-8000-000000000001'
  $$,
  'un membro aggiorna una proposta collettiva creata da un altro membro'
);
SELECT lives_ok(
  $$
    DELETE FROM public.cineclub_proposals
    WHERE id = '10000000-0000-4000-8000-000000000001'
  $$,
  'un membro rimuove una proposta collettiva creata da un altro membro'
);
SELECT lives_ok(
  $$
    UPDATE public.cineclub_watched_films
    SET watch_date = '2026-07-02'
    WHERE id = '20000000-0000-4000-8000-000000000001'
  $$,
  'un membro aggiorna la data di un film condiviso inserito da un altro membro'
);
SELECT lives_ok(
  $$
    DELETE FROM public.cineclub_watched_films
    WHERE id = '20000000-0000-4000-8000-000000000001'
  $$,
  'un membro rimuove un film condiviso inserito da un altro membro'
);

-- 38-39: liste film personali.
SELECT set_config(
  'request.jwt.claim.sub',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  true
);
SELECT lives_ok(
  $$
    INSERT INTO public.user_movies (user_id, movie_id, status)
    VALUES (
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      10,
      'watchlist'
    )
  $$,
  'un utente inserisce un film nella propria lista'
);
SELECT throws_ok(
  $$
    INSERT INTO public.user_movies (user_id, movie_id, status)
    VALUES (
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      10,
      'watchlist'
    )
  $$,
  '42501',
  'new row violates row-level security policy for table "user_movies"',
  'un utente non scrive nelle liste altrui'
);

-- 40-55: registry, isolamento per club e invarianti multi-club.
SELECT is(
  (SELECT role FROM public.get_my_cineclubs() WHERE id = '11000000-0000-4000-8000-000000000001'),
  'admin',
  'il creatore vede il ruolo admin nel registry del proprio club'
);
SELECT is(
  (SELECT invite_code FROM public.cineclubs WHERE id = '11000000-0000-4000-8000-000000000001'),
  'TEST-INVITE-A',
  'i membri vedono il codice invito stabile del proprio club'
);
SELECT is(
  (SELECT count(*) FROM public.cineclubs WHERE id = '22000000-0000-4000-8000-000000000002'),
  0::bigint,
  'l admin del club A non vede il club B'
);
SELECT is(
  (SELECT count(*) FROM public.cineclub_proposals WHERE club_id = '22000000-0000-4000-8000-000000000002'),
  0::bigint,
  'l admin del club A non vede le proposte del club B'
);

SELECT set_config(
  'request.jwt.claim.sub',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  true
);
SELECT is(
  (SELECT role FROM public.get_my_cineclubs() WHERE id = '11000000-0000-4000-8000-000000000001'),
  'member',
  'un invitato resta member nel club del creatore'
);
SELECT is(
  (SELECT count(*) FROM public.get_my_cineclubs()),
  2::bigint,
  'un utente puo appartenere a piu club'
);
SELECT is(
  (SELECT invite_code FROM public.cineclubs WHERE id = '11000000-0000-4000-8000-000000000001'),
  'TEST-INVITE-A',
  'anche i member leggono il codice invito del club'
);
SELECT is(
  (SELECT role FROM public.get_cineclub_members('11000000-0000-4000-8000-000000000001') WHERE user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  'member',
  'la directory autorizzata espone il ruolo del member'
);
SELECT is(
  public.join_cineclub('TEST-INVITE-A')->>'role',
  'member',
  'un join ripetuto non promuove il member ad admin'
);
SELECT is(
  (SELECT count(*) FROM public.cineclub_members WHERE club_id = '11000000-0000-4000-8000-000000000001' AND user_id = auth.uid()),
  1::bigint,
  'un join ripetuto non crea membership duplicate'
);
SELECT lives_ok(
  $$
    INSERT INTO public.cineclub_proposals (id, club_id, tmdb_id, title, proposed_by)
    VALUES ('10000000-0000-4000-8000-000000000003', '11000000-0000-4000-8000-000000000001', 12, 'Proposta member', auth.uid())
  $$,
  'un member puo creare risorse collettive come l admin'
);
SELECT throws_ok(
  $$
    UPDATE public.cineclub_proposals SET club_id = '22000000-0000-4000-8000-000000000002'
    WHERE id = '10000000-0000-4000-8000-000000000003'
  $$,
  '42501',
  'Non e possibile spostare dati tra club',
  'il trigger impedisce al member di spostare dati tra club'
);
SELECT throws_ok(
  $$
    INSERT INTO public.cineclub_votes (club_id, proposal_id, user_id, vote_type)
    VALUES ('22000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', auth.uid(), 'like')
  $$,
  '23503',
  NULL,
  'la FK composita impedisce voti su proposte di un altro club'
);

SELECT set_config(
  'request.jwt.claim.sub',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  true
);
SELECT throws_ok(
  $$
    UPDATE public.cineclub_proposals SET club_id = '22000000-0000-4000-8000-000000000002'
    WHERE id = '10000000-0000-4000-8000-000000000003'
  $$,
  '42501',
  'Non e possibile spostare dati tra club',
  'anche l admin non puo spostare dati tra club'
);
SELECT is(
  (SELECT count(*) FROM public.cineclub_proposals WHERE club_id = '22000000-0000-4000-8000-000000000002'),
  0::bigint,
  'admin e member non possono leggere le proposte di un club non proprio'
);

RESET ROLE;

-- 56: la vecchia configurazione singleton resta vuota.
SELECT is(
  (SELECT count(*) FROM public.cineclub_config),
  0::bigint,
  'la configurazione CineClub singleton e stata svuotata'
);

SELECT * FROM finish();
ROLLBACK;
