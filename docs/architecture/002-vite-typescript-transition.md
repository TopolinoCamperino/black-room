# ADR 002 - Transizione incrementale a Vite e TypeScript

> Nota: la dipendenza temporanea da Express descritta qui e stata rimossa con
> [ADR 004](./004-no-express-direct-supabase.md).

Data: 31 luglio 2026
Stato: accettata

> **Aggiornamento del 29 dicembre 2026:** l'app Electron è stata rimossa, vedi
> [ADR 007](007-web-only.md). I riferimenti a Electron qui sotto sono storici.

## Contesto

Il renderer era composto da moduli ES serviti direttamente da Express, senza
build step. Una conversione completa avrebbe mescolato tooling, riscrittura UI
e migrazione del data layer, rendendo difficile isolare eventuali regressioni.

## Decisione

- Vite e il server del renderer in sviluppo sulla porta `5173`.
- Express resta temporaneamente sulla porta `3000`; Vite inoltra `/api`,
  `/auth`, `/data` e `/health` allo stesso backend.
- La build Vite multi-pagina genera `renderer-dist/` per pagina principale,
  conferma email e reset password.
- Electron carica Vite in sviluppo e il renderer compilato tramite Express in
  produzione.
- `src/app/bootstrap.ts` importa in ordine i moduli legacy e conserva
  `src/js/app.js` senza riscriverne DOM, selettori o comportamento.
- Tutti i nuovi moduli sono TypeScript strict; i file JavaScript esistenti
  restano ammessi senza `checkJs` durante la transizione.
- Configurazione pubblica, chiavi di sessione e contratti iniziali di dati e
  cache vivono in `src/app/`.
- Gli URL API non sono piu duplicati nei servizi: passano da `apiUrl()`, usando
  same-origin o `VITE_API_ORIGIN` quando configurato esplicitamente.

## Struttura iniziale

```text
src/app/
  bootstrap.ts
  config/
  session/
  data/
  cache/
  components/
  features/
  shared/
```

Le cartelle `src/js/components` e `src/js/app.js` restano compatibili finche le
feature non vengono migrate una alla volta.

## Comandi

- `npm run dev`: API, Vite ed Electron coordinati.
- `npm run dev:renderer`: solo renderer Vite.
- `npm run typecheck`: TypeScript senza emissione file.
- `npm run build:renderer`: build più verifica di pagine, asset e file vietati;
  le source map di produzione sono disattivate.
- `npm run smoke:tooling`: prova API, renderer compilato, Vite e proxy su porte
  temporanee.
- `npm run test:phase3`: type-check, build renderer e test automatici.

## Conseguenze

- La UI e i contratti DOM restano invariati.
- La cartella `renderer-dist/` e generata, ignorata da Git e ricreata prima del
  packaging.
- Il pacchetto Electron non include piu l'intero sorgente renderer, salvo le
  icone usate direttamente dal processo principale.
- Vue non viene introdotto in questa fase; la migrazione dei componenti resta
  separata.
