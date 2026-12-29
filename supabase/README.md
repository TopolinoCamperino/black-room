# Fondazione Supabase

Questa cartella e la fonte versionata per configurazione locale, migrazioni,
seed ed Edge Functions del progetto Supabase-first.

## Stato attuale

- Supabase CLI installata come dipendenza di sviluppo.
- Progetto remoto di riferimento: `gzudeuyrcfjbuuzydfyj`.
- Configurazione locale inizializzata.
- Redirect Auth locali allineati ai callback HTTP e `watchtracker://` gia usati
  dall'app.
- Baseline DDL remota acquisita in una migrazione versionata.
- Docker Desktop installato e stack Supabase locale operativo.
- Versione PostgreSQL remota e locale confermata: `17.4`.
- Migrazioni baseline, hardening RLS e confini CineClub applicate e allineate
  tra locale e remoto.
- Edge Function `cineclub-join`, `movie-cache`, `movie-metadata` e
  `delete-account` distribuite e testate. I segreti restano nei Supabase secrets
  o nell'`.env` locale ignorato.
- 66 test pgTAP, lint locale/remoto, controllo tipi, drift e smoke test disponibili.

L'inventario ricavato dall'API REST e disponibile in
`docs/archivio/migration/remote-schema-inventory.md`. Non sostituisce una migrazione:
non contiene policy RLS, trigger, indici, vincoli completi, ruoli o funzioni SQL.

## Flusso sicuro per acquisire la baseline

1. Eseguire `npx supabase login` e completare l'autenticazione.
2. Eseguire `npm run supabase:link` e inserire la password Postgres nel prompt
   locale. Non salvarla nel repository e non incollarla in documentazione.
3. Eseguire `npm run supabase:db:pull`. Il comando legge lo schema remoto e crea
   una migrazione locale. Se il progetto non ha una cronologia, la CLI puo
   registrare la baseline nella tabella tecnica delle migrazioni remote, come e
   avvenuto in questa acquisizione; non cambia tabelle o dati applicativi.
4. Controllare il file SQL generato prima di versionarlo.
5. Eseguire `npm run supabase:db:lint` per rilevare errori SQL nello schema
   collegato.
6. Dopo il reset locale, generare i tipi dalla fonte versionata con:

   ```powershell
   npm run supabase:types:local
   ```

   Lo script sostituisce il file soltanto se la CLI termina correttamente. Il
   comando `npm run supabase:types:check` verifica eventuale drift rispetto al
   database locale senza modificare file. Usare `supabase:types:linked` soltanto
   per confronti espliciti con il progetto remoto.

7. Dopo aver installato e avviato Docker Desktop, eseguire
   `npm run supabase:start` e quindi `npm run supabase:db:reset:local` per
   verificare che migrazioni e seed ricreino il database locale da zero.

8. Eseguire `npm run test:phase2` per reset, test RLS, Edge Function, tipi, lint
   e suite JavaScript in un unico controllo. Eseguire poi
   `npm run supabase:db:diff:check` per bloccare drift non migrato. Lo smoke test remoto esplicito e
   disponibile con `npm run supabase:test:remote:functions` e crea soltanto
   fixture temporanee con cleanup automatico.

## Guardrail

- Non eseguire `db reset --linked`.
- Prima di ogni `db push`, eseguire sempre il dry-run e revisionare l'unica
  nuova migrazione prevista.
- Non usare la service key nel renderer o nell'app distribuita.
- I seed devono contenere soltanto dati fittizi e riproducibili.
- Le nuove modifiche allo schema devono essere migrazioni timestampate.
