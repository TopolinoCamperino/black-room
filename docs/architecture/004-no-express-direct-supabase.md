# ADR 004 - Renderer diretto su Supabase, senza Express locale

Data: 31 luglio 2026
Stato: accettata e implementata

> **Aggiornamento del 29 dicembre 2026:** l'app Electron è stata rimossa, vedi
> [ADR 007](007-web-only.md). I riferimenti a Electron qui sotto sono storici.

## Decisione

Black Room non avvia piu un backend Express sul PC. Il renderer Electron usa un
gateway centralizzato verso Supabase con la chiave anon pubblica e il JWT della
sessione. Postgres e la fonte di verita; IndexedDB e soltanto una cache
read-through eliminabile.

Le operazioni ordinarie usano Data API e RPC protette da RLS e `auth.uid()`.
Le chiavi TMDb/OMDb, l'invio degli inviti CineClub e la cancellazione account
restano in Edge Functions autenticate. Electron main/preload gestiscono solo
lifecycle desktop, deep link, display e consegna della configurazione pubblica.

## Conseguenze

- Non esistono piu la porta 3000, proxy Vite o adapter SQLite/JSON locali.
- Lo sviluppo richiede Vite; l'app compilata apre direttamente `renderer-dist`.
- Una scrittura fallita non viene simulata nella cache e viene mostrata come
  errore: non c'e modalita offline completa.
- Le modifiche al contratto dati richiedono migrazioni Supabase, tipi rigenerati,
  test RLS/RPC ed eventuale deploy delle Edge Functions.
- Il rollback applicativo e disponibile tramite il checkpoint Git
  `checkpoint-fase-5-no-express`; lo schema remoto richiede una migrazione inversa
  esplicita e non viene annullato con un checkout Git.

## Verifica

La fase si considera valida con type-check, build renderer, smoke Vite, test
Vitest, pgTAP locale, integrazione delle Edge Functions locali e smoke remoto dei
confini RPC/Edge. Il pacchetto non deve contenere `.env`, database, log, sorgenti
frontend o riferimenti service-role.
