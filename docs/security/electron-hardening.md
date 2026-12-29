# Hardening Electron e renderer

Controlli applicativi rieseguiti il 23 ottobre 2026. Runtime Electron 43.8.3.

## Aggiornamento del 23 ottobre 2026

L'audit iniziale contava 15 pacchetti segnalati (3 moderate, 9 high, 3 critical).
Sono state applicate patch compatibili a dipendenze dirette e transitive:
Electron 43.8.3, DOMPurify 3.4.17, Vue 3.5.44, Vite 8.3.5,
Vitest/mocker 4.1.12 e concurrently 10.0.6. Il runtime del builder e allineato
alla dipendenza Electron; Node 22.23.4 e fissato nel progetto tramite Volta.

`npm ci`, `npm run check` e `npm audit` sono passati: zero segnalazioni nel
lockfile aggiornato. La verifica del nuovo ASAR e lo smoke dell'eseguibile
Windows sono passati. Installer e portable 1.0.1 non hanno firma Authenticode.

La classificazione del 14 settembre qui sotto e conservata come evidenza
storica delle precedenti versioni, non descrive il lockfile attuale. Non si e
dedotta l'esposizione runtime dalla sola presenza in `devDependencies`:
Electron e DOMPurify sono stati aggiornati insieme agli strumenti di build/test.
Gli advisory dei manutentori includono
[Electron](https://github.com/electron/electron/security/advisories/GHSA-gr2m-v5gq-v685)
e [DOMPurify](https://github.com/cure53/DOMPurify/security/advisories/GHSA-p98j-92pf-mc4p).

## Confini del processo desktop

- `BrowserWindow` usa `nodeIntegration: false`, `contextIsolation: true`,
  `sandbox: true` e `webSecurity: true`.
- Il preload espone soltanto configurazione pubblica Supabase, apertura URL
  esterni validati ed eventi Auth serializzabili.
- Il main process rifiuta permessi Chromium, nuove finestre e navigazioni non
  appartenenti al renderer previsto.
- I mittenti IPC devono provenire dal renderer autorizzato; argomenti, deep link
  e URL esterni vengono validati e limitati prima dell'uso.
- Gli URL esterni sono limitati a HTTPS verso host esplicitamente ammessi e a
  indirizzi `mailto` validi.

## Renderer

- Le tre pagine hanno una Content Security Policy. Gli script possono provenire
  soltanto dall'app; font, icone, EmailJS e CSS sono dipendenze locali Vite.
- `style-src` mantiene temporaneamente `unsafe-inline` per gli stili dinamici
  delle feature legacy. Rimuoverlo richiede prima l'eliminazione completa degli
  attributi/style block generati a runtime.
- I template legacy che ricevono contenuti esterni passano dal sanificatore
  DOMPurify; le feature Vue usano binding testuali.
- Token di recupero e deep link non vengono scritti nei log.

## Pacchetto e dipendenze

- Electron Builder crea `app.asar`; la build Vite non genera source map.
- La allowlist `build.files` non include `.env`, cartelle dati, log, test o
  sorgenti frontend.
- `npm run verify:package` ispeziona l'ASAR reale e fallisce se trova file o
  indicatori vietati; `npm run smoke:package:win` avvia l'eseguibile risultante.
- `npm audit --audit-level=high` e parte del controllo standard e della CI.

### Applicabilita delle segnalazioni npm — 14 settembre 2026

L'audit corrente segnala tre pacchetti, relativi a due vulnerabilita distinte.
La classificazione per il **runtime Windows verificato** e: **non applicabili**.
I pacchetti interessati appartengono agli strumenti di test e packaging;
le vulnerabilita restano presenti nelle versioni installate di questi strumenti.

| Pacchetti installati | Advisory e gravita | Esposizione nella configurazione verificata |
|---|---|---|
| `vitest@4.1.10`, `@vitest/mocker@4.1.10` | [CVE-2026-84373](https://github.com/advisories/GHSA-82fw-gwwq-j7x9), due segnalazioni moderate | Test con `jsdom`; nessun browser mode o plugin pubblico `mockerPlugin`/`interceptorPlugin` configurato. Vite ascolta su `127.0.0.1`. |
| `js-yaml@4.3.1` | [CVE-2026-84375](https://github.com/advisories/GHSA-2883-xcg3-v3hh), alta | Dipendenza di `electron-builder` tramite `app-builder-lib`, `builder-util` e `dmg-builder`. Il rischio riguarda l'elaborazione di YAML non attendibile durante il packaging. |

Evidenze: albero verificato con `npm ls`, ricerca degli utilizzi nel codice,
configurazioni `vite.config.mts` e `vitest.config.mjs`, ispezione di
`dist/win-unpacked/resources/app.asar`. L'archivio contiene zero voci
`node_modules/`; nei 26 file JavaScript esaminati non compaiono i riferimenti
ai pacchetti o agli indicatori vulnerabili cercati. La classificazione deriva
da queste verifiche congiunte, non dalla sola etichetta `devDependencies`.

Nei riepiloghi indicare queste segnalazioni come **dipendenze di test/build,
non applicabili al runtime verificato**, evitando di presentarle come tre
vulnerabilita attive dell'app distribuita. Questa annotazione non modifica
l'esito di `npm audit` o dei controlli di release e non certifica l'assenza
di altre vulnerabilita.

Le patch disponibili sono Vitest/mocker `4.1.11` e js-yaml `4.3.2`.
Rivalutare l'annotazione dopo modifiche a dipendenze, configurazione dei test,
plugin/server di sviluppo, import runtime o contenuto del pacchetto Windows.

Le impostazioni seguono la
[checklist di sicurezza ufficiale Electron](https://www.electronjs.org/docs/latest/tutorial/security).
Qualsiasi nuovo canale IPC o host esterno deve ampliare prima i test delle
allowlist, non aggirarle.

Checkpoint di rollback: `checkpoint-fase-7-hardening`.
