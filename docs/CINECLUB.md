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
agli utenti con almeno un club. Il comando apre direttamente la scelta del club
e non modifica la lista personale; resta disponibile anche per proporre lo
stesso film a un altro club.

Nel modulo dei film visti, attivando «Visto con CineClub» compare il selettore
del club. Con più club e nessuno aperto la scelta è obbligatoria. In modifica
si verifica la propria valutazione nel club selezionato: togliendo la spunta
si rimuove solo quella registrazione. Scegliere un altro club conserva le
registrazioni negli altri. Il salvataggio cattura il destinatario prima delle
operazioni asincrone; cambio pagina o selezione non sposta le scritture su un
altro club, mentre logout e cambio utente invalidano il contesto.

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
