# Sicurezza del renderer

- Le tre pagine hanno una Content Security Policy. Gli script possono provenire
  soltanto dall'app; font, icone, EmailJS e CSS sono dipendenze locali Vite.
- `style-src` mantiene temporaneamente `unsafe-inline` per gli stili dinamici
  delle feature legacy. Rimuoverlo richiede prima l'eliminazione completa degli
  attributi/style block generati a runtime.
- I template legacy che ricevono contenuti esterni passano dal sanificatore
  DOMPurify; le feature Vue usano binding testuali.
- I token di recupero non vengono scritti nei log.
- La build Vite non genera source map e `npm run verify:renderer` blocca file e
  riferimenti vietati.
- `npm audit --audit-level=high` è parte del controllo standard e della CI. Nei
  riepiloghi va distinta l'esposizione del sito da quella degli strumenti di
  test e build.
- Un nuovo host esterno richiede prima l'aggiornamento della CSP e dei test in
  `tests/renderer-hardening.test.js`.
