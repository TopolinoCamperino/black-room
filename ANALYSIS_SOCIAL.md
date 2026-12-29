# Analisi del Sistema Social e Amicizie

## Panoramica
Il sistema di gestione amicizie è basato su **Supabase** (PostgreSQL) e utilizza una combinazione di tabelle relazionali e funzioni RPC (Remote Procedure Calls) per gestire le connessioni tra utenti.

## Architettura Dati

### Tabelle Coinvolte
1.  **`user_profiles`**
    *   Contiene le informazioni pubbliche degli utenti.
    *   Campi chiave: `user_id` (PK), `email` (usata per la ricerca), `display_name`, `avatar_data`.
    *   **Nota Critica**: La ricerca amici avviene tramite `email` su questa tabella. È fondamentale che ogni utente registrato abbia un corrispondente record qui.

2.  **`friendships`**
    *   Gestisce le relazioni dirette.
    *   Campi chiave:
        *   `id`: Identificativo univoco relazione.
        *   `requester_id`: Chi invia la richiesta.
        *   `addressee_id`: Chi riceve la richiesta.
        *   `status`: 'pending' (in attesa), 'accepted' (accettata), 'rejected' (rifiutata).

### Funzioni Database (RPC)
Il sistema si affida a funzioni lato database per logiche complesse che sarebbero onerose da fare via API standard:
*   `get_user_friends(user_uuid)`: Restituisce la lista degli amici confermati.
*   `get_pending_requests(user_uuid)`: Restituisce le richieste in arrivo non ancora processate.
*   `are_friends(user1_uuid, user2_uuid)`: Ritorna booleano se esiste amicizia attiva.

## Flusso Funzionale

### 1. Invio Richiesta Amicizia
*   **Trigger**: L'utente inserisce l'email di un amico nel frontend.
*   **Backend (`POST /api/friendships`)**:
    1.  Cerca l'utente destinatario nella tabella `user_profiles` tramite email.
    2.  Verifica che non sia se stesso.
    3.  Controlla se esiste già una relazione (in qualsiasi direzione).
    4.  Se tutto ok, crea record in `friendships` con status `pending`.
    *   *Nota*: Nel codice c'è una logica di "auto-fixing" che crea profili test/mancanti se non trovati. Questo è utile per sviluppo ma va monitorato in produzione.

### 2. Gestione Richieste
*   **Lista Richieste**: Il frontend chiama `getPendingRequests` (via RPC) per mostrare le notifiche.
*   **Azione (`PUT /api/friendships/:id`)**:
    *   L'utente accetta o rifiuta.
    *   Il backend aggiorna lo `status` del record esistente.

### 3. Visualizzazione Amici
*   Il frontend chiama `getFriends` (via RPC).
*   Visualizza: Avatar, Nome, Data amicizia.
*   Permette la rimozione (`DELETE /api/friendships/:id`).

## Configurazione Attuale
Il sistema è **completamente configurato** lato codice, ma dipende fortemente dalla configurazione corretta del database Supabase:
1.  Le tabelle `friendships` e `user_profiles` devono esistere.
2.  Le funzioni RPC (`get_user_friends`, ecc.) devono essere state create nel database SQL.
3.  Le policy RLS (Row Level Security) devono permettere agli utenti di leggere i profili altrui (altrimenti la ricerca per email fallisce).

## Punti di Attenzione
*   **Sincronizzazione Profili**: Se un utente si registra ma per qualche errore non viene creato il suo `user_profile`, non potrà essere trovato dagli amici.
*   **Logica di Test**: Nel file `supabase-adapter.js` sono presenti logiche che creano utenti "test@test.it" automatici.
*   **Sicurezza**: La ricerca per email espone potenzialmente l'esistenza di utenti sulla piattaforma.
