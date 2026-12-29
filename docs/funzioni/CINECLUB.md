# CineClub

Ogni utente autenticato può creare più club ed entrare in altri club tramite
codice. La sezione CineClub presenta l'elenco dei propri club e due form:
creazione con nome (2–80 caratteri) e ingresso con codice. Dopo la conferma
del server si apre il club. Tornando a «I tuoi club» si può cambiarlo.

Ogni club ha un codice invito permanente, generato dal database e visibile e
copiabile da tutti i membri nell'intestazione. Il creatore riceve il ruolo
`admin`; gli invitati ricevono `member`. Il badge Admin identifica il creatore
e non conferisce privilegi aggiuntivi. Il join è idempotente e ignora
maiuscole/minuscole e spazi alle estremità del codice.

## Dati e autorizzazioni

- `cineclubs` contiene nome, codice e creatore; `cineclub_members` collega
  utenti e club con ruolo e data di ingresso.
- Proposte, voti, film visti e valutazioni sono separati tramite `club_id`.
  Lo stesso film può comparire in club diversi.
- RLS controlla l'appartenenza a ciascun club. Il codice è leggibile solo dai
  membri; un utente può unirsi a un club conoscendone il codice.
- Creazione e ingresso usano RPC atomiche basate su `auth.uid()`.
  `cineclub-join` inoltra il JWT alla RPC e non usa service role.
- Scrittura diretta di club, codici, membership e ruoli non disponibile agli
  utenti. Le operazioni sui film hanno gli stessi permessi per Admin e membri;
  voti e valutazioni rimangono personali. Il `club_id` di un record è immutabile.
- `user_profiles.is_cineclub_member` è un riflesso delle membership per
  compatibilità; le autorizzazioni dipendono da `cineclub_members`.

`CineClubRepository` espone il registro (`listClubs`, `createClub`, `join`) e
crea repository immutabili con `forClub(id)`. Le chiavi di cache e le operazioni
contengono il club. Il cambio club ricrea il contenuto della sezione, azzera la
ricerca e le proposte locali e chiude le valutazioni precedenti. Le risposte
obsolete vengono scartate. Uscendo verso la libreria si conserva il club
selezionato come preferenza; tornando all'elenco si azzera la selezione.

Le proposte aprono una scelta esplicita del destinatario, disponibile anche
senza un club aperto. Un film già proposto in un club può essere proposto in
un altro. La conferma ricontrolla l'appartenenza prima di ottenere il repository
del club scelto, senza cambiare la navigazione della dashboard.

L'aggiunta personale a Da Vedere non avvia proposte o selezioni CineClub.
Le card della Home offrono un terzo pulsante rapido viola «Proponi al CineClub»
agli utenti con almeno un club. Proporre un film aggiunge il proprio like nel
club scelto e salva il film in Da Vedere se non è già nei Visti. Il pulsante
evidenzia il like attivo. Per toglierlo, seleziona il club e conferma. I like
degli altri membri e la lista personale restano disponibili.

I film con almeno un like compaiono in Da Vedere del CineClub. Quando viene
rimosso l'ultimo like, il film esce dalla lista del club e può ricomparire con
una nuova proposta. Le proiezioni già programmate restano nel calendario.

Nel modulo dei film visti, attivando «Visto con CineClub» compare il selettore
del club. Con più club e nessuno aperto la scelta è obbligatoria. In modifica
si verifica la propria valutazione nel club selezionato: togliendo la spunta
si rimuove solo quella registrazione. Scegliere un altro club conserva le
registrazioni negli altri. Il salvataggio cattura il destinatario prima delle
operazioni asincrone; cambio pagina o selezione non sposta le scritture su un
altro club, mentre logout e cambio utente invalidano il contesto.

## Programma e raccolte

La Home di ogni club mostra le prossime proiezioni, le proposte e la
classifica dei visti. Le schede Da Vedere e Visti condividono la struttura
di `CineClubMovieCollection.vue`, con ricerca e ordinamento. Il voto
`like` sulle proposte passa dal repository del club selezionato.

Il calendario e il modulo proiezione gestiscono data, fuso orario, luogo,
inviti e risposte. La migrazione
[`20261030120000_cineclub_screenings.sql`](../../supabase/migrations/20261030120000_cineclub_screenings.sql)
definisce proiezioni, partecipanti, autorizzazioni e notifiche. Chi pianifica
può modificare o annullare la proiezione. Per i casi di regressione parti
da [test database](../../supabase/tests/database/cineclub_screenings.test.sql),
[test calendario e inviti](../../tests/cineclub-schedule-vue.test.ts) e
[test raccolte](../../tests/cineclub-collections.test.ts).

Tre ore dopo l'inizio di una proiezione, un job Supabase Cron controlla
ogni cinque minuti le proiezioni da completare. Sposta il film nei Visti
del club e aggiunge la visione alle raccolte personali dei membri che hanno
confermato. Mantiene le visioni e i voti personali già registrati e invia
a ciascun partecipante una richiesta di valutazione con il modulo del club
già selezionato. Gli eventi annullati vengono ignorati.

La migrazione `20261121120000_cineclub_screening_completion.sql` attiva
`pg_cron` e registra il job `complete-cineclub-screenings`. Al primo avvio,
il job elabora anche le proiezioni già scadute ancora programmate. Distribuire
prima il renderer che riconosce la nuova notifica, poi applicare la migrazione.

## Migrazione e verifica

`20261023170000_multiple_cineclubs.sql` introduce il modello multi-club e
azzera i precedenti dati CineClub come richiesto, senza eliminare account o
liste personali. Il seed locale non crea club: i test preparano fixture proprie.
La migrazione e la funzione `cineclub-join` sono state applicate al progetto
collegato il 23 ottobre 2026, dopo backup locale dei dati CineClub in `tmp/`
(ignorato da Git). Il controllo successivo ha confermato CineClub vuoto e
conteggi personali invariati.

Verifiche ripetibili:

```powershell
npm run check
npm run test:phase2
npm run supabase:db:diff:check
```

Per verificare esplicitamente il backend remoto distribuito:

```powershell
node scripts/test-cineclub-join.mjs --remote
```

Quest'ultimo comando legge URL, chiave pubblica e service key da `.env`, crea
utenti e club temporanei per verificare creazione, ruoli, ingresso, isolamento
e codice statico, poi elimina tutte le fixture. Le credenziali restano nel
processo di test e non vengono incluse nel renderer.
