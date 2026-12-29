# Ambiente di sviluppo

Black Room e un'app Windows Electron con renderer Vite/Vue e backend
Supabase-first. Supabase/Postgres e l'unica fonte di verita; IndexedDB e una
cache di lettura eliminabile e non abilita il lavoro offline.

## Prerequisiti

- Git.
- Node.js 22 LTS e npm.
- Windows per avviare e impacchettare l'app Electron.
- Docker Desktop soltanto per ricreare e testare Supabase in locale.

## Prima installazione

```powershell
git clone https://github.com/TopolinoCamperino/black-room.git
cd black-room
npm ci
Copy-Item .env.example .env
```

Compilare `.env` con `SUPABASE_URL` e `SUPABASE_ANON_KEY`. Sono valori pubblici:
nel renderer non devono mai comparire service role, password Postgres o segreti
dei provider. Per testare localmente le Edge Function, copiare anche
`supabase/functions/.env.example` come `supabase/functions/.env` e inserire le
chiavi TMDb/OMDb. Entrambi i file reali sono ignorati da Git.

Avvio ordinario:

```powershell
npm run dev
```

Vite ascolta soltanto su `127.0.0.1:5173`; Electron apre il renderer con sandbox
e context isolation. Impostare temporaneamente `OPEN_DEVTOOLS=true` solo quando
servono i DevTools.

## Anteprima dei componenti

Con `npm run dev:renderer` attivo, aprire
http://127.0.0.1:5173/ui-preview.html. Mostra i componenti reali con dati di
esempio, senza account e senza scritture sul backend. Esiste solo in sviluppo e
non entra nella build.

## Controlli rapidi

```powershell
npm run lint
npm run typecheck
npm test
npm run build:renderer
npm run check
```

`npm run check` e il controllo locale predefinito: lint, tipi, test, build,
smoke del tooling e audit npm. Non richiede Docker e non modifica Supabase.

## Supabase locale

Avviare Docker Desktop, quindi:

```powershell
npm run supabase:start
npm run test:phase2
npm run supabase:db:diff:check
npm run supabase:stop
```

`test:phase2` ricrea esclusivamente il database locale, esegue test pgTAP RLS,
Edge Function, tipi, lint e test applicativi. `supabase:db:diff:check` fallisce se
lo schema locale non e rappresentato dalle migrazioni versionate.

La CI usa `test:phase2:ci`: esegue le quattro funzioni ma, con chiavi provider
fittizie, limita movie-cache e movie-metadata ai confini di autenticazione,
payload e allowlist. `test:phase2` resta il collaudo completo che contatta TMDb
quando e configurata la chiave locale.

Regole per lo schema:

1. Creare una nuova migrazione timestampata; non modificare una migrazione gia
   applicata al progetto remoto.
2. Ricreare lo stack locale e rieseguire test e controllo drift.
3. Rigenerare i tipi con `npm run supabase:types:local`.
4. Per il remoto usare prima dry-run e revisione. Non eseguire mai un reset
   collegato al progetto remoto.

## CineClub

Per il modello multi-club, le autorizzazioni e il test remoto CineClub vedere
[CINECLUB.md](../funzioni/CINECLUB.md).

Per eventi sociali, centro notifiche, permessi e distribuzione vedere
[NOTIFICATIONS.md](../funzioni/NOTIFICATIONS.md).

## Script di supporto

- `scripts/run-director-search.js` rigenera `data/directors-database.json` da TMDb.
  Richiede la variabile d'ambiente `TMDB_API_KEY` e sovrascrive il file.
- `scripts/windows/start.bat` avvia l'app dalla cartella del progetto.
- `scripts/windows/register-protocol.bat` registra `watchtracker://` sul PC per
  provare i deep link in sviluppo.

## Pacchetto Windows

```powershell
npm run pack-win
npm run verify:package
npm run smoke:package:win
```

Il risultato non installabile e in `dist/win-unpacked`. Il verificatore apre
l'ASAR e blocca `.env`, database, log, sorgenti renderer, source map, riferimenti
service-role e vecchio server locale. Lo smoke usa una cartella utente
temporanea e arresta l'eseguibile dopo sei secondi.

Per la procedura completa vedere [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md); per
tornare a una versione precedente vedere [ROLLBACK.md](ROLLBACK.md).
