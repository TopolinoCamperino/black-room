# Matrice di migrazione delle route Express

> Stato: migrazione completata nella fase 5. Questo documento resta come storico
> delle route rimosse e delle rispettive destinazioni Supabase.

Questa matrice censisce il precedente contratto HTTP e documenta la destinazione
assegnata a ogni route.

## Legenda

- **Client**: Supabase SDK con chiave pubblica, JWT utente e RLS.
- **RPC**: funzione Postgres invocata con il JWT utente.
- **Edge**: Supabase Edge Function autenticata; può usare segreti server-side.
- **Cache**: IndexedDB locale, non autorevole e separato per utente.
- **Vite/Electron**: responsabilità del renderer o del processo desktop.
- **Elimina**: contratto non più necessario nell'architettura obiettivo.

## Server e shell applicativa

| Route corrente | Destinazione | Decisione e vincoli | Ondata |
|---|---|---|---|
| `GET /health` | Elimina | Il server locale scompare. Un health check Edge potrà essere aggiunto solo se necessario operativamente. | E |
| `POST /api/init` | Elimina | Schema e inizializzazione passano a Supabase CLI e migrazioni; mai inizializzare il DB dall'app. | A |
| `GET /api/config/supabase` | Vite/Electron | URL e chiave pubblica vengono forniti dalla configurazione di build; nessun segreto. | A |
| `POST /api/logs` | Elimina | Logging locale in sviluppo. Telemetria remota solo futura, esplicita e opt-in. | A |
| `GET /api/cache/:key` | Cache | Lettura IndexedDB con namespace utente, versione e TTL. | A |
| `POST /api/cache` | Cache | Scrittura di snapshot confermati dal remoto; mai una mutazione offline. | A |
| `GET /auth/confirmed` | Vite/Electron | Callback gestita dal renderer e dal protocollo `watchtracker://`. | A |
| `GET /src/reset-password.html` | Vite/Electron | Route/pagina del renderer; token gestiti dal client Supabase. | A |
| `GET /` | Vite/Electron | Entry point Vite caricato da Electron. | E |
| `GET /api/auth/status` | Client | `supabase.auth.getSession()` e, quando serve, `getUser()`. | A |
| `GET *` | Vite/Electron | Fallback del router del renderer, non di Express. | E |

## Proxy per servizi esterni

| Route corrente | Destinazione | Decisione e vincoli | Ondata |
|---|---|---|---|
| `GET /api/proxy/tmdb/*` | Edge | Edge Function `movie-metadata`; chiave TMDb nei secrets Supabase, input e path in allowlist. | B |
| `GET /api/proxy/omdb` | Edge | Stessa funzione o funzione dedicata; chiave OMDb mai distribuita nel desktop. | B |

## Film, liste, rating e profilo

| Route corrente | Destinazione | Decisione e vincoli | Ondata |
|---|---|---|---|
| `POST /api/movies/cache` | Edge/RPC | Il servizio metadata normalizza e fa upsert del film condiviso; il client non può scrivere campi arbitrari. | B |
| `GET /api/movies/cache/:movieId` | Client | Select del record film condiviso tramite repository e policy di lettura. | B |
| `POST /api/movies/status` | RPC | `set_movie_status`; deve applicare atomicamente stato, data, piattaforma e vincoli. | B |
| `DELETE /api/movies/status` | RPC | `remove_movie_status`; operazione idempotente limitata all'utente corrente. | B |
| `GET /api/movies/watchlist` | Client | Query repository filtrata per `auth.uid()` e stato `watchlist`. | B |
| `GET /api/movies/watched` | Client | Query repository filtrata per `auth.uid()` e stato `watched`. | B |
| `GET /api/movies/favorite` | Client | Query repository filtrata per `auth.uid()` e stato `favorite`. | B |
| `GET /api/movies/profile` | Client | Select del proprio profilo tramite RLS. | B |
| `PUT /api/movies/profile` | Client | Update con allowlist di campi e RLS sul proprietario. | B |
| `POST /api/movies/avatar` | Client | Upload in Supabase Storage e update del riferimento profilo; limiti MIME e dimensione. | B |
| `GET /api/movies/export` | Client | Il repository aggrega i dati dell'utente e produce il file nel renderer. | B |
| `DELETE /api/movies/account` | Edge | Edge Function `delete-account`; richiede JWT recente e usa privilegi admin solo lato server. | B |
| `GET /api/movies/:status` | Elimina | Duplicato delle route di lista esplicite; non creare un equivalente generico. | B |
| `GET /api/movies/status/:movieId` | Client | Query del proprio stato per film tramite repository. | B |
| `POST /api/movies/rating` | RPC | Upsert atomico di rating, recensione e dettagli di visione. | B |
| `GET /api/movies/rating/:movieId` | Client | Select del rating dell'utente corrente. | B |
| `GET /api/movies/:movieId/watched-details` | Client | Select/view dei dettagli di visione dell'utente corrente. | B |
| `GET /api/stats` in `movies.js` | Elimina | Duplicato: il contratto unico diventa la RPC generale delle statistiche. | C |
| `POST /api/cleanup-test-data` | Elimina | Sostituito da seed/reset nello stack Supabase locale; mai esposto nell'app. | A |

## Statistiche e raccomandazioni

| Route corrente | Destinazione | Decisione e vincoli | Ondata |
|---|---|---|---|
| `GET /api/stats` | RPC | `get_user_stats`, unico contratto per i conteggi generali. | C |
| `GET /api/stats/watching` | RPC/View | Aggregazione durata, conteggi e andamento per l'utente corrente. | C |
| `GET /api/stats/genres` | RPC/View | Distribuzione generi calcolata in Postgres. | C |
| `GET /api/stats/years` | RPC/View | Distribuzione per anno/decennio. | C |
| `GET /api/stats/platforms` | RPC/View | Distribuzione delle piattaforme dell'utente. | C |
| `GET /api/stats/ratings` | RPC/View | Distribuzione e media dei rating personali. | C |
| `GET /api/stats/activity` | RPC/View | Serie temporale dell'attività personale. | C |
| `GET /api/recommendations` | Edge | Edge Function che usa dati autorizzati e TMDb; nessuna service key nel client. | C |
| `GET /api/stats/watchtime` | RPC/View | Tempo totale e aggregazioni temporali. | C |
| `GET /api/stats/comparison` | RPC/View | Confronti consentiti dalle impostazioni privacy. | C |
| `GET /api/stats/directors` | RPC/View | Aggregazione registi sui film dell'utente. | C |
| `GET /api/stats/top-year` | RPC/View | Classifica personale dell'anno corrente. | C |
| `GET /api/stats/top-all` | RPC/View | Classifica personale complessiva. | C |

## Amicizie e privacy

Prefisso corrente: `/api/friendships`.

| Route corrente | Destinazione | Decisione e vincoli | Ondata |
|---|---|---|---|
| `GET /` | RPC | `get_user_friends`; restituisce soltanto profili e campi consentiti. | D1 |
| `GET /pending` | RPC | `get_pending_requests`; richieste visibili al destinatario o mittente previsto. | D1 |
| `POST /` | RPC | `send_friend_request`; valida destinatario, blocchi, duplicati e self-request. | D1 |
| `PUT /:id` | RPC | `respond_to_friend_request`; solo il destinatario può accettare/rifiutare. | D1 |
| `DELETE /:id` | RPC | `remove_friend`; idempotente e limitata ai partecipanti. | D1 |
| `GET /check/:userId` | RPC | `are_friends`; non deve esporre relazioni di terzi. | D1 |
| `GET /lists/:friendId` | RPC | `get_friend_movies`; applica amicizia e privacy interamente nel database. | D1 |

## CineClub

Prefisso corrente: `/api/cineclub`.

| Route corrente | Destinazione | Decisione e vincoli | Ondata |
|---|---|---|---|
| `GET /membership` | Client | Select del flag di membership del proprio profilo. | D2 |
| `POST /join` | Edge | Verifica del codice invito e adesione atomica; il codice non viene distribuito al client. | D2 |
| `GET /dashboard` | RPC/View | Snapshot aggregato riservato ai membri. | D2 |
| `GET /proposals` | RPC/View | Proposte con conteggi e voto dell'utente corrente. | D2 |
| `POST /proposals` | RPC | `create_cineclub_proposal`; membership, duplicati e limiti verificati lato DB. | D2 |
| `GET /my-proposals` | RPC/View | Proposte e voti riferiti all'utente corrente. | D2 |
| `POST /votes` | RPC | Upsert del voto con membership e tipo ammesso. | D2 |
| `DELETE /votes/:proposalId` | RPC | Rimozione idempotente del proprio voto. | D2 |
| `POST /film-ratings` | RPC | Upsert atomico del proprio rating CineClub. | D2 |
| `GET /my-film-rating/:tmdbId` | Client/RPC | Lettura del proprio rating; RPC se è necessario validare membership. | D2 |
| `DELETE /film-ratings/:tmdbId` | RPC | Rimuove soltanto il rating dell'utente corrente. | D2 |
| `DELETE /user-film/:tmdbId` | RPC | Operazione atomica su rating e associazioni dell'utente. | D2 |
| `GET /watched-films` | RPC/View | Film visti dal club con aggregati autorizzati. | D2 |
| `GET /watched-films/:tmdbId/ratings` | RPC/View | Rating membri con controlli di membership e privacy. | D2 |
| `GET /utenti` | RPC/View | Directory membri con allowlist dei campi profilo. | D2 |
| `POST /watched-films` | RPC | Inserimento/promozione atomica del film visto dal club. | D2 |
| `DELETE /proposals/:id` | RPC | Elimina se proprietario o ruolo autorizzato; eventuale override admin passa da Edge. | D2 |
| `PATCH /watched-films/:tmdbId` | RPC | Aggiornamento atomico della data con membership e ruolo verificati. | D2 |

## Ordine delle ondate

1. **A — Contratti locali eliminabili:** configurazione, auth status, cache,
   logging, init e cleanup test.
2. **B — Dati personali:** proxy metadata, film, liste, rating e profilo.
3. **C — Statistiche:** view/RPC e raccomandazioni.
4. **D1 — Amicizie:** funzioni sociali e privacy.
5. **D2 — CineClub:** membership, proposte, voti e rating.
6. **E — Rimozione server:** static hosting, catch-all, porta 3000 e dipendenze.

## Regole di accettazione per ogni migrazione

- Il nuovo contratto ha test automatici prima della rimozione della route.
- Le query dirette hanno una policy RLS verificata.
- Le RPC derivano l'utente da `auth.uid()` e non accettano un `user_id` arbitrario.
- Le Edge Functions validano JWT, input e autorizzazione.
- Il frontend usa un adapter compatibile finché tutti i consumer non sono migrati.
- Dopo il passaggio non restano chiamate nascoste alla route precedente.
