# ADR 003 - Data layer e cache locale per utente

- Stato: accettata
- Data: 31 luglio 2026
- Ambito: renderer Black Room

> **Aggiornamento del 29 dicembre 2026:** l'app Electron è stata rimossa, vedi
> [ADR 007](007-web-only.md). I riferimenti a Electron qui sotto sono storici.

## Contesto

Il renderer legacy eseguiva richieste HTTP da `app.js`, dai componenti del
profilo e dai moduli CineClub. Ogni area recuperava autonomamente il JWT e
gestiva in modo diverso errori e invalidazione. `database.js` manteneva inoltre
una cache solo in memoria, non persistente e non esplicitamente separata per
utente.

L'architettura resta Supabase-first: l'app richiede connessione e non deve
accettare scritture offline.

## Decisione

- `SupabaseDataGateway` centralizza il client Supabase, JWT, invocazioni Edge,
  errori e un solo tentativo dopo il refresh della sessione.
- I repository `Movie`, `Rating`, `Profile`, `Friendship`, `CineClub` e
  `Statistics` espongono operazioni di dominio alla UI.
- `Database` e un facade JavaScript di compatibilita; delega ai repository e
  non costituisce una seconda fonte dati.
- La cache predefinita usa IndexedDB e include sempre `userId`, namespace,
  chiave, scadenza e versione.
- I TTL sono brevi e differenziati: 15 secondi per lo stato di un film, 30 per
  liste/rating/CineClub, 60 per amicizie, 2 minuti per statistiche e 5 minuti
  per il profilo.
- Una cache in memoria viene usata soltanto quando IndexedDB non è disponibile.

## Regole di coerenza

1. Una lettura usa la cache soltanto se utente, versione e TTL coincidono.
2. Alla scadenza viene interrogato il server; un errore non usa dati scaduti.
3. Una mutazione viene inviata prima al server.
4. Solo dopo la conferma remota vengono invalidate le aree interessate.
5. Logout e cambio account cancellano la cache dell'utente precedente.
6. Non esistono outbox, retry persistenti, scritture offline o merge di
   conflitti.

La cache può quindi essere eliminata integralmente senza perdere dati: la
successiva lettura ricostruisce lo stato direttamente da Supabase tramite il
gateway autenticato.

## Verifica

- Test unitari del gateway e dei repository.
- Test IndexedDB reali tramite un'implementazione in memoria dello standard.
- Test di isolamento tra utenti, TTL, versione, logout e ordine
  server-prima/cache-dopo.
- Test contrattuale che vieta `fetch` diretti in `app.js`, componenti e moduli
  CineClub.
- Regressione locale di RLS ed Edge Function e verifica del pacchetto Windows.
