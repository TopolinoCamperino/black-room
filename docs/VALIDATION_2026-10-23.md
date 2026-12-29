# Verifica Black Room 1.0.1 — 23 ottobre 2026

Branch: `codex/ui-redesign`. Il checkpoint del 12 ottobre e `ba2d7c6`;
la versione precedente resta in `codex/ui-attuale` e
`codex/riprogettazione-supabase-first` (`103d068`).
Checkpoint finale: `checkpoint-ui-redesign-1.0.1-2026-10-23`, con commit
distinti per UI, dipendenze e documentazione.

## Correzioni completate

- Risolti il template Vue non compilabile e il caricamento film CineClub non
  correttamente tipizzato; immagini senza backdrop usano il poster o il placeholder.
- Completate tabella/inspector delle raccolte e dashboard CineClub, compresi
  voto diretto, stato di errore e accesso alla raccolta senza risultati.
- Dettaglio con trailer espandibile, suggerimenti, rimozione e voto personale;
  il voto zero e preservato, le risposte obsolete sono ignorate e il voto non
  resta visibile dopo la rimozione dalla raccolta.
- Aggiunte le traduzioni IT/EN mancanti con parita del bundle legacy.
- Isolati nel componente i CSS del vecchio carosello e rimossi selettori di
  superfici ritirate; le icone includono solo i nomi usati. Budget invariati.
- Aggiornate le dipendenze segnalate e allineato il runtime del builder a
  Electron 43.8.3. Node 22.23.4 e fissato tramite Volta. Versione app 1.0.1.

## Controlli automatici

| Controllo eseguito | Risultato |
| --- | --- |
| `npm ci` | Installazione pulita dal lockfile riuscita |
| `npm run check` | Lint, tipi, 47 file / 245 test, build, budget, smoke e audit superati |
| Test mirato finale `movie-detail-vue.test.ts` | 12 test superati, compresa rimozione del voto dalla UI |
| `supabase:db:reset:local` | Migrazioni e seed ricreati esclusivamente in locale |
| `supabase:test:db` | 2 file, 71 test database/RLS superati |
| `supabase:test:functions` | cineclub-join, movie-cache, movie-metadata e delete-account superati, senza saltare le integrazioni provider |
| `supabase:types:check` | Tipi allineati |
| `supabase:db:lint:local` | Nessun errore |
| `supabase:db:diff:check` | Nessun drift locale |
| Build Windows NSIS e portable | Versione 1.0.1, Electron 43.8.3 |
| `verify:package` | 58 voci ASAR, 32 file ispezionati; nessun file o indicatore vietato |
| `smoke:package:win` | Eseguibile attivo per i 6 secondi previsti |
| `npm run verify:release` | Controllo finale completo superato dopo la rigenerazione dei binari |

L'audit iniziale contava 15 pacchetti segnalati (3 moderate, 9 high,
3 critical); il lockfile aggiornato ne riporta zero. Il CSS compilato misura
179581 byte su un limite di 180000; il renderer circa 1,58 MB, il bundle
iniziale circa 171 kB e l'ASAR circa 1,70 MiB.

I componenti Supabase del comando `test:phase2` sono stati eseguiti in sequenza;
la suite applicativa era gia compresa in `check` ed e inclusa nella verifica
di release. Nessuna migrazione o configurazione remota e stata applicata.

## Verifica nel browser

Preview locale con componenti reali e fixture, senza account collegato:
raccolta elenco/griglia, inspector desktop, dettaglio, chiusura, CineClub
Da Vedere/Visti, immagini mancanti, ricerca senza risultati e cambio IT/EN.
Controllati viewport 1280x800 e 390x844, senza overflow orizzontale;
nessun errore o warning console rilevato nei percorsi verificati.

Il detector Impeccable segnala cinque warning su gradienti/motion di modali
legacy preesistenti, esterni ai blocchi UI completati; non sono errori dei
controlli di compilazione. Riguardano convenzioni visive; gli interventi
non sono stati estesi a tali modali.

## Ripristino dell'ambiente locale

Docker Desktop non partiva per socket AF_UNIX temporanei inaccessibili.
Con Docker fermo, le cartelle dei socket sono state conservate tramite rename
in `%LOCALAPPDATA%\Docker\run-preserved-*` e
`%LOCALAPPDATA%\docker-secrets-engine-preserved-*`; nessun disco VM, volume,
container o dato persistente e stato cancellato. Il riavvio e riuscito dopo
la conservazione simultanea dei due percorsi temporanei.

Windows riservava inoltre l'intervallo delle porte 54320-54329. I test locali
hanno usato temporaneamente 55320-55329. `supabase/config.toml` e stato
ripristinato byte per byte nel blocco `finally`; stack Supabase e Docker
sono stati arrestati al termine, come prima delle verifiche.

## Limiti della consegna

- Installer e portable sono locali e non firmati con Authenticode.
- La CI remota non e stata eseguita e non sono stati pubblicati commit o release.
- Non e stato ripetuto il collaudo autenticato completo su dati reali/remoti.
  Il report UI del 13 settembre (57 PASS, 7 FAIL, 2 BLOCKED) resta storico:
  i relativi sette casi non vengono dichiarati chiusi da questa verifica locale.
- Prima della distribuzione pubblica resta da completare la checklist manuale
  su profilo Windows pulito, deep link/email, flussi con due utenti e backend
  effettivo. La firma resta necessaria se prevista per quella distribuzione.

Artefatti in `dist/`: `Black Room Setup 1.0.1.exe`,
`Black Room 1.0.1.exe` e relativo file `SHA256SUMS.txt`.
