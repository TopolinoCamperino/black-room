# AGENTS.md — Black Room

> Il progetto si chiamava MovieTracker / WatchTracker. Questi nomi restano solo in
> identificativi tecnici come il protocollo `watchtracker://`: non rinominarli.
> Indice dei documenti: `docs/README.md`. Quanto si trova in `docs/archivio/` è
> storico e non descrive lo stato attuale.

## Cos'è questo progetto

App desktop **Electron** per catalogare film (visti / da vedere), con statistiche,
liste amici e CineClub. Architettura **Supabase-first**: Postgres, Auth, RLS,
RPC ed Edge Functions; dati film da **TMDb/OMDb/YouTube API**.

- Avvio dev: `npm run dev` (Vite :5173 + Electron, nessun server locale)
- Controllo standard: `npm run check` (lint, tipi, test, build, smoke, audit)
- Test Supabase locale: `npm run test:phase2` (richiede Docker)
- Pacchetto Windows: `npm run pack-win`, poi `npm run verify:package`

## Architettura frontend

**Vite + TypeScript + Vue 3 incrementale.** Il renderer legacy resta in
JavaScript ES Modules ed e caricato da `src/app/bootstrap.ts`; le feature vengono
migrate una alla volta come isole Vue. Statistiche, CineClub, card, dettaglio
film, liste personali, autenticazione, profilo e shell sono gia migrati.

- `src/index.html` — unica shell dell'app (pagine + modali)
- `src/app/data/` — gateway Supabase autenticato e repository per film, rating,
  profilo, amicizie, CineClub e statistiche
- `src/app/cache/` — cache IndexedDB read-through, versionata e separata per
  utente; non contiene outbox o scritture offline
- `src/app/features/statistics/` — prima feature Vue completa, con componente,
  contratto dati e mount compatibile con la shell legacy
- `src/app/features/cineclub/` — feature Vue completa per membership, dashboard,
  proposte, voti, film visti, utenti, modale valutazioni, calendario delle
  proiezioni, partecipazione (`CineClubScreeningAttendance.vue`) e statistiche
  del club (`CineClubStatisticsPage.vue`). Vedi `docs/funzioni/CINECLUB.md`
- `src/app/features/movies/` — contratti film, card griglia/lista e dettaglio Vue;
  mantiene temporaneamente i bridge delle azioni verso `app.js`
- `src/app/features/personal-lists/` — pagine Vue Da Vedere e Film Visti;
  ricerca e preferenza griglia/elenco sono locali, i dati arrivano dal
  MovieRepository Supabase-first
- `src/app/features/home/` — film in evidenza e filtri della Home
- `src/app/components/` — componenti condivisi: ricerca espandibile, ordinamento e
  pulsante del film casuale
- `src/app/features/auth/` — Auth Gate, menu, dialoghi e profilo Vue; usa il
  gestore sessione Supabase e il ProfileRepository tramite contratti tipizzati
- `src/app/features/shell/` — sidebar, navigazione, contatori, ricerca globale,
  lingua e header Vue; preserva i selettori pubblici della shell
- `src/app/features/friends/` — directory amici, invito e richieste ricevute/inviate
  in Vue; le raccolte condivise mantengono il bridge legacy con la privacy originale. `friend-covers.ts` gestisce
  le copertine del profilo, con immagini in `src/assets/friend-covers/`
- `src/app/features/notifications/` — centro notifiche nell'header, letto/non letto,
  polling e navigazione al contesto; eventi prodotti dai trigger Postgres
- `src/app/stores/` — store Pinia limitati allo stato realmente condiviso
- `src/app/` — include inoltre `config/`, `session/`, `legacy/` (bridge verso
  `app.js`) e `ui-preview/` (anteprima di sviluppo)
- `renderer-dist/` — output Vite generato e ignorato da Git
- `src/js/app.js` — coordinatore minimo (meno di 400 righe): bootstrap, autenticazione,
  composizione e dispatch pagine. **Non reinserire qui logica di dominio o UI.**
- `src/js/features/` — adapter legacy residui separati per home, amici, persone,
  azioni film/valutazioni, feedback e runtime applicativo
- `src/js/components/` — componenti con template HTML via stringhe
  (restano soltanto quelli delle feature legacy, per esempio `directorCard.js`)
- `src/js/cineclub/` — rimosso; i ponti CineClub temporanei con watchlist e
  valutazioni restano in `app.js` fino alla migrazione di quelle feature
- `src/js/utils/effects.js` — tilt 3D card, scroll reveal, particelle, ripple
- `src/js/utils/celebrations.js` — confetti, slider fill, stat giocose (redesign)

## Design system ("Black Room organico", dal redesign 2026-07)

**Fonte di verità: `src/styles/redesign/`, caricata in questo ordine da `app.css`:**

| File | Contenuto |
|---|---|
| `fonts.css`, `icons.css` | Font locali e icone Font Awesome usate (`icons.css` è generato) |
| `tokens.css` | Tutte le variabili: colori, raggi, ombre, motion, z-index + alias legacy |
| `base.css` | Reset, `@font-face` RRR Climax, sfondo aurora+grana, scrollbar, spinner, toast, empty state |
| `layout.css` | Sidebar, header/search, navigazione pagine (`.page`/`.active`) |
| `components.css` | Bottoni, input, select, toggle, tab, view-toggle, skeleton, chip |
| `cards.css` | `.movie-card`, `.movie-list-item`, director card, top-movie, friend item |
| `pages.css` | Home, statistiche, profilo, amici, auth gate, **CineClub** |
| `modals.css` | Tutte le modali + overlay random |
| `motion.css` | Keyframes, aurora/breath (effects.js), ripple, `prefers-reduced-motion` |
| `black-room.css` | Layer del brand: shell organica, portale, responsive e override |
| `cineclub.css` | Layer condiviso del CineClub |
| `editorial.css` | Navigazione superiore e composizione editoriale |
| `collections.css` | Raccolte: tabella, griglia e inspector |
| `collection-controls.css` | Toolbar e controlli condivisi dalle raccolte |

Fuori da `app.css`: `random-movie.css` ed `expandable-search.css`, importati
direttamente dai moduli che li usano.

**Palette**: bg petrolio `#020A0D` family · accento Sabbia `#C5AE89` e neutri
avorio `#F4EEE4` · ambra rating `#F4BE62`. Shell, azioni play/successo e CineClub
condividono i token `--sand-*` in `tokens.css`; non reintrodurre varianti lilla o menta.

**Font**: `Fredoka` (display), `Nunito` (body) e Font Awesome sono dipendenze
locali incluse da Vite; `RRR Climax` (in `src/assets/fonts/rrr-climax/`) e usato per logo,
hero e titoli principali. Non aggiungere CDN al renderer.

Newsreader (locale, OFL) serve i titoli editoriali; Nunito i controlli.
Composizione delle pagine e comportamento dei componenti: `docs/DESIGN.md`.

## Regole d'oro per NON rompere l'app

1. **Contratto dei selettori**: `app.js` e i componenti agganciano il DOM via
   `id`, classi e `data-*`. Mai rimuovere/rinominare:
   - `id` esistenti (es. `movie-modal`, `watchlist-movies`, `hero-spotlight`…)
   - `data-action` = `watched|watchlist|remove|view-rating|proponi-club|move-to-watched`
   - `data-page`, `data-tab`, `data-movie-id`, `data-i18n`
   - Classi di stato: `.active`, `.show`, `.selected`, `.loading`, `.card-hidden/.card-visible`, `.card-tilting`
2. **Stili legacy**: `directorCard.js` inietta ancora `<style>` a runtime; e il
   motivo per cui la CSP conserva temporaneamente `style-src 'unsafe-inline'`.
   Card, dettaglio e shell usano invece i layer in `src/styles/redesign/`.
3. **Modifiche di look** → tocca i CSS redesign o i template dei componenti.
   Per feature Vue modifica il relativo `.vue`; per feature legacy evita di
   aggiungere nuova logica monolitica ad `app.js`.
4. **i18n**: `i18n.t()` ritorna la chiave stessa se mancante. Ogni stringa nuova
   va aggiunta a `src/js/translations/{it,en}.js` (e per parità a
   `src/js/utils/i18n-bundle.js`).
5. **Accesso dati**: componenti Vue e codice legacy usano i repository di
   `src/app/data/`; non aggiungere `fetch` diretti nella UI. Le scritture devono
   essere confermate da Supabase prima di invalidare o aggiornare la cache.
6. **Vue e Pinia**: lo stato della singola pagina resta nel componente; Pinia e
   riservato a sessione e stato condiviso tra piu feature. I vecchi helper i18n
   non devono modificare elementi dentro `[data-v-app]`.
7. **Animazioni**: solo `transform`/`opacity`. Rispettare sempre
   `prefers-reduced-motion` (già gestito in `motion.css` e nei guard JS).
8. **Z-index**: usa la scala in `tokens.css` (`--z-*`).
9. **Electron/IPC**: non ampliare preload, host esterni o navigazioni senza
   aggiornare `electron-security.js`, i test di sicurezza e la verifica ASAR.
10. **Segreti**: renderer e pacchetto contengono soltanto URL e chiave pubblica
    Supabase. Service role e provider key restano nelle Edge Function.

## File legacy rimossi (redesign 2026-07)

I vecchi temi (classic/cinema) sono stati **eliminati dal disco**: `styles/` contiene
solo `redesign/`. Rimossi anche `index-classic.html`, `switch-theme.bat` e
`scripts/optimize-css.js`. Non reintrodurli.

## Convenzioni

- Lingua UI: italiano (i18n it/en). Commenti codice: italiano/inglese misti esistenti.
- Commit: nessuna convenzione rigida; non committare senza richiesta esplicita.
- Supabase locale: `npm run supabase:start`; reset solo locale con
  `npm run supabase:db:reset:local`.
- Setup e rollback: `docs/guide/DEVELOPMENT.md` e `docs/guide/ROLLBACK.md`.
- Segnalazioni npm: consultare la valutazione in `docs/security/electron-hardening.md`;
  nei riepiloghi distinguere sempre l'esposizione del runtime da quella degli
  strumenti di test/build, rispettando versioni e configurazione verificate.
