# Inventario parziale dello schema Supabase remoto

Data rilevazione: 31 luglio 2026
Progetto: `gzudeuyrcfjbuuzydfyj`

Questo documento fotografa cio che PostgREST espone tramite la specifica
OpenAPI del progetto. La lettura e stata non distruttiva e non ha modificato il
database remoto.

> Stato: inventario storico iniziale. La baseline DDL completa e ora in
> `supabase/migrations/20260731104422_remote_schema_baseline.sql`; le modifiche
> successive sono versionate nelle migrazioni timestampate e allineate al
> progetto remoto.

## Limiti dell'inventario

Questa non e una baseline DDL. L'API non espone in modo completo policy RLS,
trigger, indici, vincoli, grant, ruoli, implementazione delle funzioni SQL,
schema `auth` o configurazione Auth. Questi elementi dovranno essere acquisiti
con `supabase db pull` dopo il collegamento autenticato della CLI.

## Tabelle esposte

### `activity_log`

- `id integer` (obbligatorio)
- `user_id uuid` (obbligatorio)
- `action text` (obbligatorio)
- `movie_id integer`
- `details jsonb`
- `created_at timestamptz`

### `cineclub_config`

- `id integer` (obbligatorio)
- `invite_code text` (obbligatorio)
- `created_at timestamptz`
- `updated_at timestamptz`

### `cineclub_film_ratings`

- `id uuid` (obbligatorio)
- `tmdb_id integer` (obbligatorio)
- `title text` (obbligatorio)
- `poster_path text`
- `user_id uuid` (obbligatorio)
- `rating real` (obbligatorio)
- `rated_at timestamptz`
- `review text`

### `cineclub_proposals`

- `id uuid` (obbligatorio)
- `tmdb_id integer` (obbligatorio)
- `title text` (obbligatorio)
- `poster_path text`
- `proposed_by uuid`
- `proposed_at timestamptz`

### `cineclub_votes`

- `id uuid` (obbligatorio)
- `proposal_id uuid` (obbligatorio)
- `user_id uuid` (obbligatorio)
- `vote_type text` (obbligatorio)
- `voted_at timestamptz`

### `cineclub_watched_films`

- `id uuid` (obbligatorio)
- `tmdb_id integer` (obbligatorio)
- `title text` (obbligatorio)
- `poster_path text`
- `watch_date date` (obbligatorio)
- `added_by uuid`
- `created_at timestamptz` (obbligatorio)

### `friendships`

- `id integer` (obbligatorio)
- `requester_id uuid`
- `addressee_id uuid`
- `status text` (obbligatorio)
- `created_at timestamptz`
- `updated_at timestamptz`

### `movies_cache`

- `id integer` (obbligatorio)
- `tmdb_id integer` (obbligatorio)
- `title text` (obbligatorio)
- `original_title text`
- `overview text`
- `release_date text`
- `runtime integer`
- `rating real`
- `vote_count integer`
- `popularity real`
- `poster_path text`
- `backdrop_path text`
- `genres jsonb`
- `director text`
- `movie_cast jsonb`
- `trailer_key text`
- `imdb_id text`
- `created_at timestamptz`
- `updated_at timestamptz`

### `user_blocks`

- `id integer` (obbligatorio)
- `blocker_id uuid`
- `blocked_id uuid`
- `created_at timestamptz`

### `user_movies`

- `id integer` (obbligatorio)
- `user_id uuid` (obbligatorio)
- `movie_id integer` (obbligatorio)
- `status text` (obbligatorio)
- `date_added timestamptz`
- `watch_date timestamptz`
- `platform text`
- `notes text`
- `rating real`
- `review text`

### `user_profiles`

- `id uuid` (obbligatorio)
- `user_id uuid` (obbligatorio)
- `display_name text`
- `email text`
- `avatar_url text`
- `avatar_data text`
- `avatar_type text`
- `privacy_settings jsonb`
- `created_at timestamptz`
- `updated_at timestamptz`
- `is_cineclub_member boolean` (obbligatorio)

## RPC esposte

- `are_friends(user1_uuid, user2_uuid)`
- `check_display_name_exists(display_name_param)`
- `get_pending_requests(user_uuid)`
- `get_user_friends(user_uuid)`

Firme di ritorno, linguaggio, privilegi e corpo delle funzioni non sono
deducibili in modo affidabile dalla sola specifica OpenAPI.

## Prossima verifica

La verifica successiva e stata completata tramite `supabase db pull`, test RLS,
lint e confronto dei tipi. Per ogni nuova modifica continuare a controllare:

- chiavi primarie, esterne, unique e check;
- indici e trigger;
- policy RLS per `anon` e `authenticated`;
- funzioni con `security invoker` o `security definer`;
- accesso a Storage e configurazione Auth;
- eventuali oggetti remoti non esposti da PostgREST.
