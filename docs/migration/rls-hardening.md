# Hardening RLS della baseline Supabase

Data verifica: 31 luglio 2026

## Stato

La migrazione `20260731105119_harden_rls_and_privileges.sql` e applicata e
verificata sia nello stack locale sia nel progetto Supabase remoto. La
migrazione successiva `20260731112554_cineclub_directory_and_edge_boundaries.sql`
aggiunge la directory membri con allowlist e completa le policy per le risorse
collettive CineClub.

## Problemi trovati nella baseline remota

- RLS non attiva su `friendships` e su tutte le tabelle CineClub.
- `anon` e `authenticated` avevano grant estesi di lettura e scrittura.
- Il codice invito in `cineclub_config` era leggibile tramite Data API.
- La cache film condivisa era scrivibile e aggiornabile senza vincoli di
  proprieta.
- Ogni profilo, inclusi email e impostazioni privacy, era leggibile da tutti.
- Un utente poteva aggiornare il proprio campo `is_cineclub_member`.
- Le RPC `SECURITY DEFINER` accettavano UUID arbitrari ed erano eseguibili anche
  da `anon`.
- Le funzioni privilegiate non fissavano un `search_path` sicuro.
- I privilegi predefiniti rendevano automaticamente accessibili i nuovi
  oggetti dello schema `public`.

## Correzioni applicate

- RLS attiva su tutte le 11 tabelle applicative esposte.
- Nessun accesso tabellare per `anon`; resta soltanto la verifica booleana del
  display name necessaria alla registrazione.
- Grant `authenticated` ridotti per tabella e, dove serve, per colonna.
- Membership CineClub calcolata dal JWT tramite `is_cineclub_member()`.
- Policy CineClub vincolate alla membership. Voti e recensioni sono personali;
  proposte e film visti sono risorse collettive modificabili dai membri.
- Amicizie vincolate ai partecipanti; solo il destinatario aggiorna lo stato e
  gli identificativi non sono aggiornabili dal client.
- Profilo direttamente leggibile soltanto dal proprietario; dati sociali
  destinati a RPC con allowlist.
- Cache film leggibile dagli autenticati ma scrivibile soltanto dalla Edge
  Function `movie-cache`, che acquisisce dati canonici da TMDb.
- RPC amicizie legate a `auth.uid()` e non utilizzabili per interrogare terzi.
- Funzioni trigger non invocabili direttamente dal client.
- `search_path` vuoto sulle funzioni privilegiate.
- Privilegi predefiniti revocati per i nuovi oggetti.

## Verifiche automatiche

- 66 test pgTAP su privilegi e comportamento RLS.
- Reset completo dello stack locale tramite migrazioni e seed.
- Diff dello schema `public` vuoto dopo la ricostruzione.
- Lint dedicato allo schema `public`.
- Edge Function `cineclub-join`, `movie-cache` e `delete-account` verificate
  localmente con utenti e fixture temporanei rimossi a fine test.
- Lint dello schema locale e remoto senza errori.
- Tipi generati locali e remoti allineati.
- Smoke test remoto dei confini RPC/Edge completato senza conservare account o
  dati di test.

## Esito del push remoto

I flussi legacy incompatibili sono stati sostituiti:

- `movies_cache` viene aggiornata tramite `movie-cache`;
- amicizie e profili sociali passano da RPC legate a `auth.uid()`;
- il profilo aggiorna soltanto colonne esplicitamente concesse;
- le route CineClub usano chiave pubblica, JWT, RLS e `cineclub-join`.

Le quattro migrazioni risultano allineate tra locale e remoto e il dry-run non
rileva modifiche pendenti. La baseline importata resta immutabile; ogni
correzione successiva deve essere una nuova migrazione.
