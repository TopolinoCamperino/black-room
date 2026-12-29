# Deploy web gratuito: Cloudflare Pages + Supabase

Il renderer Vite funziona come sito statico. Electron continua a funzionare con
i deep link `watchtracker://`; nel browser i link Auth usano callback HTTPS.

## 1. Produzione

Il progetto Cloudflare Pages `black-room` pubblica il branch `codex/ui-redesign`
di [TopolinoCamperino/black-room](https://github.com/TopolinoCamperino/black-room)
su https://black-room.pages.dev. Le anteprime automatiche sono disattivate.
Il backend Supabase è condiviso con MovieTracker. Mantieni gli URL di
reindirizzamento di entrambi i siti.

## 2. Creare il progetto Cloudflare Pages

In **Workers & Pages > Create > Pages > Connect to Git**, seleziona il repository
e usa:

- Root directory: `/` se il repository contiene direttamente questo progetto;
  `movietracker` se viene pubblicata l'intera cartella `KimiEXP`.
- Build command: `npm run build:web`
- Build output directory: `renderer-dist`
- Node.js: variabile `NODE_VERSION` con valore `22`
- `VITE_SUPABASE_URL`: URL pubblico del progetto Supabase
- `VITE_SUPABASE_ANON_KEY`: chiave pubblica anon/publishable di Supabase

Le due variabili Supabase devono essere disponibili sia in **Production** sia
in **Preview**. Non inserire mai la `service_role` key.

### Protezione temporanea con password

La middleware in `functions/_middleware.js` blocca tutte le pagine e gli asset
prima che vengano serviti. Configura in Cloudflare Pages, senza inserirle nel
repository, queste variabili per Production e Preview:

- `BASIC_AUTH_USERNAME`
- `BASIC_AUTH_PASSWORD`

Se una delle due manca, il sito risponde intenzionalmente con `503` e resta
chiuso. Le credenziali viaggiano solo su HTTPS. Per uscire, chiudi tutte le
finestre del browser oppure cancella i dati del sito.

## 3. Autorizzare l'URL in Supabase

Dopo il primo deploy, copia l'URL stabile, per esempio
`https://black-room.pages.dev`, e apri **Supabase > Authentication > URL
Configuration**:

- Site URL per un progetto dedicato: `https://black-room.pages.dev`
- Redirect URLs:
  - `https://black-room.pages.dev/index.html`
  - `https://black-room.pages.dev/reset-password.html`

Per un dominio personale, aggiungi gli stessi due percorsi con quel dominio.
Per le preview temporanee si può aggiungere `https://*.black-room.pages.dev/**`,
ma in produzione sono preferibili gli URL esatti.

## 4. Verifica

Esegui in locale:

```powershell
npm ci
npm run build:web
npm run preview:web
```

Poi verifica dal sito pubblicato: registrazione, conferma email, login, reset
password, ricerca film e scrittura nelle liste. Ogni push futuro genera un nuovo
deploy automatico; il PC può rimanere spento.
