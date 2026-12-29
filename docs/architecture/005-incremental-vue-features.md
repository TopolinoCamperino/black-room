# ADR 005 - Migrazione incrementale a Vue per feature

Data: 7 agosto 2026
Stato: accettata, implementazione in corso

## Decisione

Black Room adotta Vue 3 e TypeScript in modo incrementale. Ogni feature viene
montata in un contenitore dedicato della shell esistente, usa i repository del
data layer Supabase-first e possiede componente, contratto e test propri.

La pagina Statistiche è il primo caso pilota. CineClub è la seconda feature
migrata e comprende membership, navigazione interna, dashboard, proposte, voti,
film visti, utenti e valutazioni. Card e dettaglio film costituiscono il terzo
passaggio: template e stato visuale sono Vue, mentre `app.js` conserva per ora il
coordinamento con form di valutazione e filmografia. Da Vedere e Film Visti sono
il quarto passaggio: caricamento, ricerca, conteggi, cambio vista e rendering
appartengono a Vue, mentre le azioni condividono temporaneamente i flussi legacy
tramite un contratto tipizzato. Questi ponti saranno rimossi con le relative
feature. Autenticazione e Profilo costituiscono il quinto passaggio: la UI e lo
stato dei form sono Vue, il gestore della sessione resta un servizio separato e
il ProfileRepository rimane l'unico accesso ai dati del profilo.

Pinia contiene solo sessione e stato davvero condiviso. Dati del dashboard,
loading ed errori restano locali al componente. I moduli i18n legacy ignorano i
sottoalberi con `data-v-app`, salvo il ponte temporaneo che aggiorna etichette e
tooltip di card e dettaglio fino alla migrazione completa del cambio lingua.

## Conseguenze

- Supabase/Postgres resta l'unica fonte di verità e IndexedDB resta cache
  read-through eliminabile; Vue non introduce stato dati autorevole locale.
- La migrazione può procedere una feature alla volta mantenendo l'app avviabile.
- I selettori CSS e gli identificatori necessari alla shell vengono conservati
  finché i relativi consumatori legacy non sono stati migrati.
- Il bundle cresce durante la convivenza tra Vue e codice legacy; il code
  splitting verrà affrontato con la migrazione della navigazione e della shell.

## Verifica

Ogni feature Vue richiede type-check, build Vite, test del repository, test del
componente e controllo runtime locale. La fase 6 terminerà soltanto quando
`app.js` sarà eliminato o ridotto a un bootstrap minimo.

## Esito della fase 6

La fase si e conclusa il 7 agosto 2026. `app.js` e ora un coordinatore di circa
344 righe; i flussi di compatibilita non ancora convertiti in componenti Vue
sono isolati in moduli per dominio sotto `src/js/features/`. Un test contrattuale
impedisce di reintrodurre rendering di feature o accessi dati diretti nel
coordinatore.
