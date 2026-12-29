# ADR 001 — Architettura Supabase-first

- Stato: accettata
- Data: 2026-07-31
- Ambito: Black Room / MovieTracker

> **Aggiornamento del 29 dicembre 2026:** l'app Electron è stata rimossa, vedi
> [ADR 007](007-web-only.md). I riferimenti a Electron qui sotto sono storici.

## Contesto

Black Room è un'applicazione Electron che richiede autenticazione e include dati
personali, amicizie e funzionalità CineClub. L'implementazione corrente usa un
server Express locale che può delegare la persistenza a Supabase, SQLite o JSON.
La build di produzione forza già Supabase, ma mantiene il costo e l'ambiguità dei
tre backend.

L'app non deve offrire un utilizzo completo senza login o senza connessione. Non è
quindi giustificato costruire un motore local-first con sincronizzazione,
risoluzione dei conflitti e code di scrittura offline.

## Decisione

Supabase/Postgres diventa l'unica fonte di verità per:

- profili e sessioni;
- liste personali e stato dei film;
- rating e recensioni;
- amicizie e impostazioni di privacy;
- proposte, voti, film e valutazioni CineClub;
- dati necessari alle statistiche personali e sociali.

Il renderer utilizza il client Supabase con chiave pubblica e JWT dell'utente.
Ogni accesso diretto deve essere protetto da Row Level Security.

Le operazioni che richiedono una service key, un segreto esterno o privilegi
amministrativi vengono eseguite esclusivamente in Supabase Edge Functions.

## Confini di responsabilità

### Renderer

- UI, navigazione e stato della sessione.
- Chiamate ai repository applicativi.
- Client Supabase con credenziali pubbliche.
- Cache locale di sola lettura.

Il renderer non deve contenere service key, eseguire query amministrative o
conoscere dettagli di tabelle fuori dal data layer.

### Supabase

- Auth e sessioni.
- Postgres come persistenza autorevole.
- RLS come confine di autorizzazione.
- View e RPC per aggregazioni e operazioni atomiche.
- Edge Functions per segreti, API di terze parti e amministrazione.

### Electron main e preload

- Lifecycle dell'app e della finestra.
- Deep link.
- Dialog e integrazioni native strettamente necessarie.
- API IPC piccole, validate e tipizzate.

Non ospitano un database applicativo e, a regime, non avviano Express.

## Contratto della cache

La cache locale:

- è implementata in IndexedDB;
- è separata per utente;
- contiene soltanto snapshot e dati di lettura;
- usa TTL e una versione esplicita dello schema;
- viene invalidata dopo mutazioni rilevanti;
- viene cancellata al logout o al cambio account;
- può essere eliminata in qualsiasi momento senza perdita di dati.

Una mutazione è completata solo dopo la conferma di Supabase. Non verranno
implementate code offline, outbox o risoluzione dei conflitti.

## Flusso dati obiettivo

```text
Renderer
  |-- Supabase SDK + JWT --> Postgres / RLS / RPC
  |-- HTTPS -------------> Edge Functions --> segreti e servizi esterni
  `-- IndexedDB ----------> cache eliminabile di sola lettura

Electron main/preload ----> soltanto capacità desktop
```

## Conseguenze positive

- Un solo modello dati autorevole.
- Comportamento coerente tra dispositivi.
- Amicizie e CineClub sempre basati su dati centrali.
- Eliminazione del server localhost, delle porte e del CORS interno.
- Riduzione del numero di adapter e schemi da mantenere.

## Costi e vincoli accettati

- Login e rete sono necessari per il normale utilizzo.
- Un'interruzione di Supabase limita l'app alle informazioni già in cache.
- RLS e migrazioni diventano componenti critici da testare.
- Esiste una dipendenza operativa dalla piattaforma Supabase.

## Alternative non adottate

### Local-first con SQLite autorevole

Scartato perché richiederebbe sincronizzazione, outbox, tombstone e gestione dei
conflitti senza che l'uso offline sia un requisito.

### Mantenere Express locale come gateway permanente

Scartato perché replica autenticazione e routing, introduce una porta locale e
non protegge i segreti inclusi nella build desktop.

### Applicazione web/PWA al posto di Electron

Non esclusa in futuro, ma fuori dall'ambito della riprogettazione corrente.
Electron viene mantenuto per installer, deep link e integrazione desktop.

## Strategia di migrazione

1. Documentare e testare i comportamenti correnti.
2. Rendere schema, migrazioni e RLS Supabase riproducibili.
3. Introdurre data layer e cache con API compatibili con il frontend attuale.
4. Migrare ogni gruppo di route Express verso Supabase, RPC o Edge Functions.
5. Rimuovere Express e gli adapter locali soltanto quando non hanno più utenti.
6. Migrare progressivamente l'interfaccia a TypeScript e Vue.

## Invarianti di verifica

- Nessuna service key è presente nel repository o nel pacchetto Electron.
- Tutte le query utente sono protette da RLS o passano da una Edge Function.
- La cancellazione della cache non modifica dati applicativi.
- L'app non dipende da `localhost:3000` al termine della migrazione.
- Ogni fase conserva test verdi e un checkpoint Git recuperabile.
