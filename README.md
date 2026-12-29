# Black Room

App per catalogare i film visti e da vedere, con voti, statistiche, amici e club
di cinema condivisi. Funziona come app desktop per Windows (Electron) e come sito
su [black-room.pages.dev](https://black-room.pages.dev).

## Cosa offre

- **Ricerca e scoperta:** film e registi con schede, trailer e dati da TMDb e OMDb
- **Raccolte personali:** Da Vedere e Visti, in elenco o in griglia
- **Voti e recensioni** personali, con statistiche su generi, registi e periodi
- **Amici:** richieste, notifiche e raccolte condivise secondo la privacy scelta
- **CineClub:** proposte, preferenze, calendario delle proiezioni, valutazioni e
  statistiche del gruppo
- **Film casuale** dalla propria lista o dalle proposte del club
- **Italiano e inglese**, con una modalità Lite per i PC meno recenti

Servono un account e una connessione a Internet: i dati sono su Supabase e la cache
locale serve solo a velocizzare la lettura.

## Avvio rapido

Servono Git, Node.js 22 e npm.

```powershell
git clone https://github.com/TopolinoCamperino/black-room.git
cd black-room
npm ci
Copy-Item .env.example .env
npm run dev
```

Prima di `npm run dev`, inserisci in `.env` i valori di `SUPABASE_URL` e
`SUPABASE_ANON_KEY`. Sono pubblici; le chiavi TMDb e OMDb e la service role restano
invece nelle Edge Function e non vanno mai nel renderer.

## Comandi principali

| Comando | Cosa fa |
|---|---|
| `npm run dev` | Avvia Vite ed Electron in sviluppo |
| `npm run dev:renderer` | Avvia solo il renderer nel browser |
| `npm run check` | Lint, tipi, test, build, smoke e audit |
| `npm run test:phase2` | Test di database ed Edge Function (richiede Docker) |
| `npm run build:web` | Compila il sito in `renderer-dist/` |
| `npm run pack-win` | Crea il pacchetto Windows senza installer |
| `npm run build-win` | Crea installer e versione portable per Windows |

## Struttura

```
electron-main.js, electron-security.js, preload.js   processo desktop
src/app/        codice attuale: TypeScript, Vue 3, accesso ai dati
src/js/         codice precedente, in migrazione graduale verso src/app/
src/styles/     design system
supabase/       migrazioni, Edge Function e test del database
data/           elenco dei registi usato dalla build
scripts/        generazione, verifiche e test di supporto
tests/          test dell'app
docs/           documentazione
```

## Documentazione

L'indice completo è in [docs/README.md](docs/README.md). I documenti più usati:

- [Ambiente di sviluppo](docs/guide/DEVELOPMENT.md)
- [Deploy del sito](docs/guide/DEPLOY_CLOUDFLARE.md)
- [Checklist di release](docs/guide/RELEASE_CHECKLIST.md)
- [Regole per chi modifica il codice](AGENTS.md)

## Licenza

Il progetto è rilasciato sotto licenza MIT. Il font RRR Climax e Newsreader hanno
licenze proprie, incluse nel repository.
