# Notifiche e amicizie

Il centro notifiche nell'header raccoglie richieste di amicizia, accettazioni e
attività dei propri CineClub: nuovi membri, proposte, film visti e valutazioni.
Gli eventi sono generati dai trigger Postgres e non notificano il loro autore.
Le notifiche iniziano dall'applicazione della migrazione; non viene ricostruito
lo storico delle attività precedenti.

Il feed offre tutte/non lette, paginazione a cursore, lettura singola e lettura
completa. Il badge conta tutte le notifiche visibili non lette. Il polling ogni
25 secondi si sospende senza sessione, offline e quando la finestra è nascosta;
focus e ritorno online aggiornano il feed. Nessuna copia persistente del feed
è conservata nel browser. Lettura e mutazioni UI seguono la conferma del server.

Gli avvisi aprono la scheda Richieste o Amici; quelli CineClub aprono il club e
la sezione interessata, ricontrollando l'appartenenza. Il cambio account scarta
le risposte pendenti. Le richieste risolte e le notifiche di club di cui non si
è più membri vengono escluse anche dal conteggio. Gli aggiornamenti significativi
di una valutazione riportano in cima un unico evento, con nuovo ID e data;
salvataggi invariati o modifiche ai soli spazi non generano avvisi.

La pagina Amici separa directory, richieste ricevute e inviate. Include invito
via nickname o email, ricerca, accetta/rifiuta, annullamento delle richieste inviate e
conferma inline per rimuovere un amico. L'apertura delle liste condivise conserva
le impostazioni di privacy originali. Le mutazioni sono serializzate e le
letture del feed non interrompono un'azione in corso.

L'invito accetta il Nome Utente del profilo con corrispondenza esatta, ignorando
maiuscole/minuscole e spazi esterni. L'email conserva la precedenza se l'identificativo
corrisponde anche a un nickname. Un indice univoco su `lower(btrim(display_name))`
impedisce al database di salvare nickname equivalenti per account diversi, anche
in caso di registrazioni concorrenti o scritture dirette. La verifica di disponibilità
legge il profilo canonico. Non viene esposta una directory
pubblica degli account e restano valide le regole su blocchi e richieste esistenti.

## Dati e permessi

- `public.notifications`: SELECT riservata al destinatario con RLS; nessuna
  scrittura diretta da client. Le sole mutazioni esposte sono le RPC per la lettura.
- `list_notifications`, `mark_notification_read`, `mark_all_notifications_read`:
  identità autenticata obbligatoria e visibilità coerente con l'accesso al club.
- `get_pending_requests` include l'ID dell'amicizia; `get_sent_friend_requests`
  e `cancel_friend_request` operano solo sulle proprie richieste.
- `notifications-repository.ts` e il componente del centro sono caricati su
  richiesta. La pagina Amici è un'isola Vue caricata tramite il feature loader.

## Distribuzione e verifiche

La migrazione additiva `20261026010000_social_notifications.sql` è applicata al
progetto collegato il 26 ottobre 2026. Prima dell'applicazione sono passate 64
asserzioni pgTAP in una transazione poi annullata. Il controllo successivo ha
confermato RLS attiva, storico migrazioni allineato e conteggi invariati di utenti,
CineClub e film personali. I tipi TypeScript sono generati dal database collegato.
Nessuna richiesta è stata inviata ad account reali durante il collaudo.

Verifica finale: 371 test applicativi e 64 asserzioni SQL superati, lint e tipi
validi, build entro i budget, smoke tooling superato e audit senza vulnerabilità.
Su Windows i worker fork di Vitest non rispondevano all'avvio; la suite completa
è passata con `npx vitest run --pool=threads --maxWorkers=4`.

La successiva migrazione `20261026090000_friend_requests_by_nickname.sql` è
applicata al progetto collegato il 26 ottobre 2026, conservando firma e ritorno
della RPC `send_friend_request(addressee_email text)`. Per questa estensione sono
passati 29 test mirati UI/repository e 40 asserzioni SQL con fixture annullate,
oltre a lint, typecheck e build con controllo dei budget.

La migrazione `20261026100000_unique_profile_nicknames.sql`, applicata al progetto
collegato il 26 ottobre 2026, aggiunge l'unicità senza rinominare i 5 profili presenti:
il controllo preliminare non ha trovato duplicati. Registrazione e modifica del
profilo mostrano «Questo nickname è già in uso» quando il vincolo rifiuta un nome.
L'indice conserva la nullabilità preesistente della colonna; l'app continua a
richiedere un nickname non vuoto. Le suite SQL di unicità e amicizie verificano
70 casi con fixture annullate.

Verifiche ripetibili:

```powershell
npm run check
npm run supabase:test:db
npm run supabase:db:lint
```

Il secondo comando richiede lo stack Supabase locale. In questa sessione Docker
non rispondeva: la verifica SQL è avvenuta sul progetto collegato con fixture
interamente annullate. La preview `ui-preview.html` usa esclusivamente dati locali
per esercitare amici, richieste e tutti i tipi di notifica.
