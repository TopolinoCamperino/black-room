# Tipi generati

`database.generated.ts` e generato dallo schema Supabase locale ricreato dalle
migrazioni versionate. Non modificarlo manualmente: deve rimanere una
proiezione riproducibile dello schema versionato.

Comando, dopo il reset dello stack locale:

```powershell
npm run supabase:types:local
```

Per controllare che il file versionato sia aggiornato senza riscriverlo:

```powershell
npm run supabase:types:check
```

`npm run supabase:types:linked` resta disponibile esclusivamente per confronti
controllati con il progetto remoto.
