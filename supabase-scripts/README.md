# Script Supabase legacy - non eseguire

Questa cartella conserva soltanto la cronologia degli script manuali usati
prima dell'introduzione della Supabase CLI.

Dal 31 luglio 2026 l'unica fonte di verita dello schema e `supabase/migrations`:

- `20260731104422_remote_schema_baseline.sql` fotografa lo stato remoto
  effettivo risultante dagli script storici;
- `20260731105119_harden_rls_and_privileges.sql` corregge privilegi, funzioni e
  RLS in modo testato e incrementale;
- `20260731112554_cineclub_directory_and_edge_boundaries.sql` espone la
  directory membri con allowlist e definisce le policy delle risorse
  collettive CineClub.

Non eseguire direttamente nessun file in questa cartella. In particolare gli
script che disabilitano RLS sono incompatibili con l'architettura
Supabase-first. Ogni nuova modifica deve essere creata con
`supabase migration new <nome>` e verificata tramite `npm run test:phase2`.

Anche `supabase-schema.sql` nella radice e uno snapshot storico, non una fonte
da applicare al database.
