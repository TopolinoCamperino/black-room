# Feature modules

Le feature vengono migrate qui una alla volta mantenendo `src/js/app.js` come
ponte compatibile durante la transizione. Ogni feature contiene componenti,
contratti e test propri e usa soltanto i repository del data layer.

`statistics/` è la prima feature Vue completata. Il suo stato di caricamento e
contenuto resta locale al componente; Pinia viene usato soltanto per la sessione
condivisa.

`cineclub/` contiene membership, navigazione, dashboard, proposte, voti, film
visti, utenti e modale valutazioni. Anche qui Pinia espone soltanto la sessione;
lo stato della feature resta nei componenti.

`movies/` contiene i modelli condivisi, la card nelle viste griglia/elenco e il
dettaglio film. Il rendering è Vue; durante la transizione le azioni vengono
ancora coordinate da `app.js` tramite selettori e CustomEvent compatibili.

`personal-lists/` contiene le pagine Da Vedere e Film Visti. Entrambe usano lo
stesso componente parametrico e mantengono localmente ricerca, vista e stato di
caricamento; leggono dal MovieRepository Supabase-first e inoltrano tramite un
bridge tipizzato soltanto le azioni legacy non ancora migrate.

`auth/` contiene Auth Gate, menu utente, dialoghi e pagina Profilo. Le operazioni
di sessione passano dal gestore Supabase, mentre profilo, avatar, privacy ed
export usano il ProfileRepository. Nessun componente conserva dati autorevoli
nel browser.
