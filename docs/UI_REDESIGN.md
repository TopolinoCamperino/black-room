# Sviluppo e ritorno alla UI precedente

Lo stato precedente è stato salvato il 12 ottobre 2026 nel commit 103d068, raggiungibile dal branch codex/ui-attuale e dal branch originale codex/riprogettazione-supabase-first.

La nuova UI viene sviluppata su codex/ui-redesign. Per tornare alla precedente, con il working tree pulito:

```powershell
git switch codex/ui-attuale
npm run dev
```

Per riprendere la nuova versione:

```powershell
git switch codex/ui-redesign
npm run dev
```

Se hai ulteriori modifiche non salvate, committale sul branch del redesign oppure conserva uno stash prima del cambio. Non usare reset --hard o checkout forzati. Cambiare branch modifica i sorgenti: l'app installata resta sulla versione con cui è stata compilata, mentre npm run dev usa il checkout corrente.

## Riprogettazione completata

Navigazione superiore, home con un film reale in evidenza, toolbar delle raccolte con ordinamento e preferenza griglia/elenco, selezione con inspector, apertura dei film da tastiera e ricerca vuota con recupero. Nelle finestre fino a 1180 px le righe aprono il dettaglio completo. Palette, logo e accesso dati restano coerenti con il progetto; i titoli editoriali usano Newsreader locale e i controlli Nunito.

Il dettaglio completo usa ora titolo editoriale, sinossi e scheda tecnica in una superficie scorrevole; conserva trailer, recensione personale e azioni esistenti. La chiusura resta accessibile nelle finestre basse. Il completamento asincrono del trailer non riattiva un dialogo già chiuso. I membri possono proporre un film direttamente dal dettaglio dei risultati di ricerca.

Il CineClub comprende dashboard con poster, proposte e film visti in griglia/elenco, voti accessibili da tastiera, recensioni del gruppo, directory membri espandibile e dialogo invito con focus e chiusura Escape. Tutti i controlli delle superfici aggiornate sono tradotti in IT/EN. Il comando Proponi un film esplicita il percorso dalla ricerca globale alla scheda del film.

Statistiche, profilo e amici condividono i raggi e le superfici della nuova UI. Gli stili obsoleti del dettaglio e i duplicati CineClub sono stati sostituiti, mantenendo il limite CSS a 180000 byte.

## Anteprima locale

Avvia npm run dev:renderer e apri http://127.0.0.1:5173/ui-preview.html. L'entry è disponibile soltanto in sviluppo; mostra componenti reali con dati campione, senza account e senza scritture sul backend. La preview non è inclusa nelle entry della build Vite.

L'anteprima comprende anche il CineClub completo e le statistiche. I voti dimostrativi sono locali alla pagina e si azzerano ricaricandola. La pagina normale http://127.0.0.1:5173 mantiene l'accesso autenticato. Per verificare liste e dati reali usa il login dell'app, senza trasferire fixture nella sessione reale.

Per aprire l'app desktop con i sorgenti del branch attivo:

```powershell
cd "F:\VS Code\KimiEXP\movietracker"
npm start
```

## Verifiche finali del 12 ottobre 2026

Suite Vitest: 47 file, 238 test passati. Lint, TypeScript, build renderer, verifica dei budget e smoke tooling passati. CSS compilato circa 173,5 kB. Anteprima controllata su desktop e a 390 px: dettaglio, voto, griglia/elenco, directory membri, recensioni, cambio lingua e statistiche. Non è stato creato un nuovo installer Windows.

La sessione desktop autenticata è stata verificata anche con i dati reali: avvio e ricaricamento, Home, Da Vedere in griglia/elenco con inspector, dettaglio completo con metadati e trailer, ritorno tramite Escape e dashboard CineClub con membership e raccolte effettive. Le operazioni di salvataggio e voto restano coperte dai test e dalla preview locale.

La verifica desktop ha individuato e risolto una sincronizzazione incompleta della lingua: il caricamento iniziale delle traduzioni ora notifica le isole Vue; ricerca globale, date e azioni delle card si aggiornano al cambio lingua. L'inglese salvato viene ripristinato coerentemente anche al riavvio. I contatori CineClub usano etichette compatibili anche con un solo membro.

`npm run check` termina con errore soltanto nella fase `npm audit --audit-level=high`: 22 segnalazioni (1 low, 11 moderate, 8 high, 2 critical). package.json e package-lock.json non cambiano in questo completamento; queste dipendenze erano già presenti. La precedente valutazione di tre pacchetti in docs/security/electron-hardening.md non classifica automaticamente queste nuove segnalazioni: occorre una nuova analisi delle dipendenze per certificare la release. La modifica UI non costituisce una certificazione di sicurezza del pacchetto Windows.

## Stabilizzazione del 23 ottobre 2026 — versione 1.0.1

Completate le modifiche successive al checkpoint del 12 ottobre: raccolte con
elenco predefinito e azioni per riga, dettaglio con voto personale, trailer
espandibile, rimozione e suggerimenti, dashboard CineClub con film in evidenza
e voto diretto. Corrette compilazione del template Vue, tipi del caricamento
CineClub e immagini senza backdrop; l'accesso alle raccolte resta disponibile
anche senza risultati. Dizionari IT/EN e bundle legacy sono allineati.

Il CSS del carosello non piu usato dalla dashboard appartiene al componente
che lo utilizza. Rimossi selettori di vecchie superfici senza riferimenti;
il generatore di icone emette solo i nomi effettivamente usati. Il budget CSS
resta 180000 byte; la build misura 179581 byte. I target CSS sono Chromium/Edge
128, Firefox 128 e Safari 18; Electron usa una versione Chromium successiva.

`npm ci` e `npm run check` superati: 47 file, 245 test, lint, tipi, build,
budget, smoke tooling e audit a zero. Verificati i componenti reali nella
preview locale a 1280x800 e 390x844: raccolte, dettaglio, tab CineClub, ricerca
senza risultati, cambio vista e lingua. Nessun overflow orizzontale rilevato.
I dati della preview sono dimostrativi; questa verifica non sostituisce un
collaudo autenticato sul backend remoto.

Creati installer e portable Windows 1.0.1 con Electron 43.8.3; controllo ASAR
e avvio dell'eseguibile superati. I binari non sono firmati digitalmente.
Per i risultati Supabase e i limiti di rilascio, consultare
[il rapporto di verifica](VALIDATION_2026-10-23.md).
