# Personal Movie Tracker 🎬

Un'applicazione desktop per catalogare, organizzare e gestire i film che hai visto o che intendi vedere, con dati dettagliati e statistiche personalizzate.

![Movie Tracker](https://img.shields.io/badge/version-1.0.1-blue.svg)
![Electron](https://img.shields.io/badge/Electron-43.8.3-blue.svg)
![Node.js](https://img.shields.io/badge/Node.js-22_LTS-green.svg)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ECF8E.svg)

> **Stato architetturale:** il data layer è Supabase-first e il server Express
> locale è stato rimosso. Supabase/Postgres è l'unica fonte di verità; la cache
> locale è eliminabile e non offre una modalità offline completa. Vedi
> `ROADMAP_RIPROGETTAZIONE_SUPABASE_FIRST.txt` e
> `docs/architecture/001-supabase-first.md`.

## ✨ Caratteristiche

### 🎯 **Funzionalità Principali**
- **Ricerca Avanzata**: Cerca film per titolo, regista, attore, genere e anno
- **Liste Personalizzate**: Organizza i tuoi film in "Visti", "Da Vedere" e "Preferiti"
- **Valutazioni Personali**: Valuta i film con voti da 1 a 10 e aggiungi recensioni
- **Statistiche Dettagliate**: Analizza le tue abitudini cinematografiche
- **Trailer Integrati**: Guarda i trailer direttamente nell'app
- **Persistenza Cloud**: Liste, rating, profili e dati sociali salvati su Supabase

### 🎨 **Design e UI** — Sala editoriale e Archivio personale (2026-10)
- **Home Discovery**: Griglie responsive per film e registi
- **Card giocose**: Tilt 3D, riflesso luce che segue il mouse, azioni rapide in hover, badge di stato colorati
- **Palette**: petrolio, sabbia, avorio e ambra per i voti; Newsreader per i titoli editoriali, Nunito per i controlli
- **Full immersion**: Confetti alle azioni chiave, contatori animati, film casuale "slot machine", aurora di sfondo organica
- **Raccolte**: tabella con azioni per riga, inspector su desktop e vista griglia
- **CineClub**: programma condiviso, film in evidenza, voto diretto e directory membri
- **Accessibilità**: `prefers-reduced-motion` rispettato ovunque, focus visibili, contrasti WCAG AA

### ⚡ Prestazioni su PC meno recenti

- **Modalita Automatica, Completa e Lite** selezionabile dal profilo; le animazioni
  restano attive in modalita Completa, mentre Lite disabilita soltanto gli effetti
  decorativi piu costosi
- **Caricamento progressivo** delle collezioni lunghe e rendering sospeso per le
  card fuori dallo schermo
- **Richieste cancellabili e limitate** per ricerca, discovery e polling
- **Asset e chunk ridotti** con budget controllati automaticamente durante la build
- Decisione e soglie per un'eventuale migrazione a Tauri documentate in
  `docs/architecture/006-performance-budgets-and-runtime.md`

### 📊 **Statistiche Avanzate**
- Numero di film visti per mese/anno
- Tempo totale di visione
- Distribuzione per generi
- Valutazioni medie personali
- Piattaforme di visione preferite
- Analisi per decenni e registi

### 🔌 **Integrazioni API**
- **TMDb API**: Dati completi sui film (poster, cast, trama, trailer)
- **OMDb API**: Valutazioni da Rotten Tomatoes e Metacritic
- **YouTube API**: Trailer integrati nel dettaglio film

## 🚀 Installazione

### Prerequisiti
- **Node.js** 22 LTS ([Download](https://nodejs.org/))
- **npm** (incluso con Node.js)

### Setup
1. **Clona il repository**
   ```powershell
   git clone <repository-url>
   cd MovieTracker
   ```

2. **Installa le dipendenze**
   ```powershell
   npm ci
   Copy-Item .env.example .env
   ```

3. **Avvia l'applicazione**
   ```powershell
   # Modalità sviluppo
   npm run dev
   ```

4. **Build per produzione**
   ```powershell
   npm run pack-win
   npm run verify:package
   ```

## 🛠️ Tecnologie Utilizzate

### Frontend
- **HTML5** + **CSS3** con design system moderno
- **Vite** per sviluppo e build del renderer
- **Vue 3** per la migrazione incrementale delle feature; Statistiche, CineClub,
  film, liste personali, autenticazione, profilo e shell sono gia stati convertiti
- **Pinia** soltanto per sessione e stato condiviso tra feature
- **TypeScript** per i nuovi moduli, con compatibilità JavaScript graduale
- **JavaScript ES6+** per le feature legacy non ancora migrate
- **Font Awesome** per le icone
- **Fredoka**, **Nunito** e **Font Awesome** installati localmente, senza CDN

### Backend e dati
- **Supabase/Postgres** come fonte di verità
- **Supabase Auth** e Row Level Security per autenticazione e autorizzazione
- **Supabase Edge Functions** come destinazione di segreti e operazioni privilegiate
- **Repository TypeScript** per film, rating, profilo, amicizie, CineClub e statistiche
- **IndexedDB** come cache leggera, eliminabile e separata per utente
- **Nessun backend locale**: il renderer comunica direttamente con Supabase

### Desktop
- **Electron** per applicazione nativa
- **Concurrently** per gestione processi multipli

### APIs Esterne
- **The Movie Database (TMDb)** - Dati principali sui film
- **Open Movie Database (OMDb)** - Valutazioni aggiuntive
- **YouTube** - Trailer integrati

## 📁 Struttura Progetto

```
MovieTracker/
├── package.json                 # Configurazione npm e Electron
├── electron-main.js            # Entry point Electron
├── vite.config.mts             # Dev server e build renderer
├── tsconfig.json               # Type-check incrementale strict
├── src/                        # Frontend
│   ├── index.html              # HTML principale
│   ├── app/                    # Nuovi moduli TypeScript
│   │   ├── bootstrap.ts        # Entry point compatibile
│   │   ├── config/             # Configurazione runtime
│   │   ├── session/            # Contratti sessione
│   │   ├── data/               # Contratti data layer
│   │   ├── cache/              # Contratto cache eliminabile
│   │   ├── stores/             # Stato Pinia realmente condiviso
│   │   └── features/           # Feature Vue, incluse autenticazione, profilo e shell
│   ├── styles/                 # CSS
│   │   ├── redesign/          # ★ Design system attivo ("Streaming moderno")
│   │   │   ├── tokens.css     # Variabili: colori, raggi, ombre, motion
│   │   │   ├── base.css       # Reset, font, sfondo aurora+grana
│   │   │   ├── layout.css     # Sidebar, header, pagine
│   │   │   ├── components.css # Bottoni, input, tab, toggle, skeleton
│   │   │   ├── cards.css      # Movie card, liste, director card
│   │   │   ├── pages.css      # Home, stats, profilo, amici, CineClub
│   │   │   ├── modals.css     # Modali e overlay
│   │   │   └── motion.css     # Keyframes, reduced-motion
│   │   └── (legacy non caricati) # Vecchi temi in attesa di rimozione
│   ├── js/                    # JavaScript modulare
│   │   ├── app.js            # Coordinatore minimo e composizione applicativa
│   │   ├── features/         # Adapter legacy residui separati per dominio
│   │   ├── api.js            # Gestione API esterne
│   │   ├── database.js       # Interfaccia database
│   │   ├── components/       # Componenti legacy residui (es. directorCard)
│   │   └── utils/            # Utility
│   │       ├── effects.js    # Tilt 3D, reveal, particelle
│   │       ├── celebrations.js # ★ Confetti e tocchi giocosi (redesign)
│   │       ├── storage.js    # LocalStorage manager
│   │       └── helpers.js    # Funzioni helper
│   └── assets/                # Risorse statiche
├── supabase/                  # Migrazioni, test DB ed Edge Functions
└── renderer-dist/             # Output Vite generato, non versionato
```

## 🎮 Come Usare

### 1. **Prima Configurazione**
- L'app richiede autenticazione e connessione a Supabase
- L'interfaccia si apre in una finestra Electron

### 2. **Cercare Film**
- Usa la barra di ricerca in alto per trovare film
- I risultati mostrano poster, titolo, anno e valutazione
- Clicca su un film per vedere i dettagli completi

### 3. **Gestire Liste**
- **Da Vedere** (Blu): Film che vuoi guardare
- **Visti** (Verde): Film già visti con data opzionale
- **Preferiti** (Giallo): I tuoi film del cuore
- Usa i pulsanti colorati per aggiungere/rimuovere film

### 4. **Valutare Film**
- Nel dettaglio film, assegna un voto da 1 a 10
- Aggiungi recensioni personali
- Specifica dove hai visto il film (Netflix, Cinema, ecc.)

### 5. **Esplorare Statistiche**
- Vai alla sezione "Statistiche" per analizzare:
  - Tempo totale di visione
  - Generi preferiti
  - Film visti per mese/anno
  - Valutazioni medie
  - Piattaforme più usate

### 6. **Film Casuale**
- Clicca su "Film Casuale" nella sidebar
- L'app suggerisce un film dalla tua watchlist

## 🔧 Configurazione Avanzata

### API Keys
Il renderer usa soltanto `SUPABASE_URL` e `SUPABASE_ANON_KEY`, entrambe
configurazioni pubbliche. Le chiavi **TMDb** e **OMDb** restano nei segreti delle
Edge Functions e non entrano nella build. Usa `.env.example` per il renderer e
`supabase/functions/.env.example` per le funzioni locali.

### Database
- **Fonte di verità**: Supabase/Postgres remoto
- **Sviluppo/test**: stack Supabase locale ricreabile tramite migrazioni e seed
- **Cache desktop**: IndexedDB, eliminabile senza perdita di dati

### Personalizzazione
- **Temi e layout**: modifica token e layer in `src/styles/redesign/`
- **Componenti Vue**: modifica la feature corrispondente in `src/app/features/`
- **Lingue**: mantieni allineati i bundle in `src/js/translations/`

## 📊 Database Schema

### Tabelle Principali
- **`movies_cache`**: Cache dati film dalle API
- **`user_movies`**: Liste utente (stato film)
- **`user_movies`**: contiene anche valutazioni e recensioni personali
- **`user_profiles`**, **`friendships`**, **`user_blocks`**: profilo e social
- **`cineclub_*`**: configurazione, proposte, voti, rating e film visti
- **`activity_log`**: Log attività utente

Schema, RLS, trigger e RPC sono versionati in `supabase/migrations/`. La cache
IndexedDB puo essere cancellata senza usarla come backup: i dati si ricostruiscono
da Supabase.

## 🚀 Build e Distribuzione

### Development
```bash
npm run dev          # Dev mode completo
npm run dev:renderer # Solo Vite sulla porta 5173
npm start            # Build renderer e avvio Electron
```

### Production
```bash
npm run build:renderer # Solo build frontend Vite
npm run build        # Build completa Electron Windows
npm run pack-win     # Package Electron Windows senza installer
npm run verify:package # Ispezione ASAR e controllo segreti/dati
npm run smoke:package:win # Avvio automatico del pacchetto
```

### Distribuzione
La configurazione attuale e verificata per **Windows x64**: installer NSIS,
portable e cartella `win-unpacked`. macOS e Linux non sono ancora target
supportati o collaudati.

Il renderer può anche essere pubblicato gratuitamente come sito statico su
Cloudflare Pages con Supabase come backend. Usa `npm run build:web` e segui
[`docs/DEPLOY_CLOUDFLARE.md`](docs/DEPLOY_CLOUDFLARE.md).

## 🔒 Privacy e Sicurezza

- **Dati Applicativi**: Salvati su Supabase con accesso protetto da RLS
- **Nessun Tracking**: Zero telemetria o analytics
- **API Sicure**: Solo connessioni HTTPS alle API pubbliche
- **Cache Locale**: Migliora l'avvio ma non sostituisce Supabase e non abilita scritture offline

## 🛠️ Sviluppo e Contributi

### Setup Sviluppo
```powershell
git clone <repo>
cd MovieTracker
npm ci
Copy-Item .env.example .env
npm run dev
```

### Architettura
- **Frontend attuale**: Vite + TypeScript + Vue 3 incrementale; Statistiche,
  CineClub, film, liste personali, autenticazione, profilo e shell sono gia
  migrati; `app.js` e ridotto a coordinatore e i flussi legacy residui sono
  isolati per dominio in `src/js/features/`
- **Persistenza**: Supabase/Postgres come unica fonte di verità
- **Data layer**: gateway autenticato e repository TypeScript; i componenti non
  costruiscono richieste HTTP
- **Backend**: RLS, RPC ed Edge Functions Supabase, senza Express locale
- **Desktop**: Electron limitato a lifecycle, deep link e capacità native
- **Cache attuale**: IndexedDB read-through con TTL e versione, eliminabile,
  separata per utente e pulita al logout; nessuna scrittura offline

### Testing
```bash
npm test               # Suite completa una volta
npm run test:watch     # Modalità watch
npm run test:baseline  # Output dettagliato
npm run typecheck      # Controllo TypeScript
npm run test:phase3    # Type-check, build renderer e test
npm run test:phase4    # Verifica data layer, cache, build e test
npm run test:phase5    # Verifica completa dell'architettura senza Express
npm run test:phase6    # Verifica Vue, TypeScript, build, smoke e test
npm run test:phase7    # Hardening, dipendenze e audit
npm run check          # Controllo standard usato dalla CI
npm run test:phase2    # Migrazioni/RLS/Edge locali (richiede Docker)
npm run smoke:tooling  # Smoke test del renderer Vite senza proxy locali
```

Setup riproducibile, release e rollback sono descritti in
`docs/DEVELOPMENT.md`, `docs/RELEASE_CHECKLIST.md` e
`docs/operations/rollback.md`.

## 📝 Changelog

### Redesign Frontend (2026-07) — "Streaming moderno"
- ✨ Nuovo design system completo in `src/styles/redesign/` (8 file, token-based)
- ✨ Home trasformata in Discovery con griglie responsive
- ✨ Movie card ridisegnate: poster-first, azioni in overlay, anelli di stato, tilt 3D con riflesso luce
- ✨ Confetti e celebrazioni alle azioni chiave, statistiche con contatori animati e conversioni giocose
- ✨ Auth gate cinematografico con poster flottanti, CineClub con identità arancione
- 🔧 Nuovo layer additivo: `utils/celebrations.js`
- 🧹 Vecchi temi (classic/cinema) non più caricati; logica `app.js` invariata

### v1.0.0
- ✅ Interfaccia completa con design viola/rosso
- ✅ Integrazione TMDb e OMDb API
- ✅ Supabase/Postgres con migrazioni, RLS ed Edge Function
- ✅ Sistema di liste (Visti, Da Vedere, Preferiti)
- ✅ Valutazioni e recensioni personali
- ✅ Statistiche avanzate e grafici
- ✅ Ricerca globale con filtri
- ✅ Trailer YouTube integrati
- ✅ App Electron desktop
- ✅ Export/Import dati
- ✅ Animazioni e transizioni smooth

### Roadmap Future
- ✅ Architettura Supabase-first e server Express locale rimosso
- ✅ Profilo prestazioni, code splitting, rendering progressivo e budget di build
- 🔄 Plugin system per nuove funzionalità
- 🔄 Recommandation engine IA
- 🔄 Social features per condivisione liste
- 🔄 Mobile app companion

## 📄 Licenza

Questo progetto è rilasciato sotto licenza **MIT**. Vedi `LICENSE` per dettagli.

## 🤝 Support

Per problemi, bugs o richieste di funzionalità:
1. Controlla la documentazione
2. Verifica le issue esistenti
3. Crea una nuova issue con dettagli

---

**Developed with ❤️ for movie lovers**

*Personal Movie Tracker - La tua collezione cinematografica, organizzata e bellissima.*
