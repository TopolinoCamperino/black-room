# ADR 007 - Solo webapp, senza Electron

Data: 29 dicembre 2026
Stato: accettata e implementata

## Decisione

Black Room si usa soltanto come sito, pubblicato su Cloudflare Pages. L'app
Windows basata su Electron è stata rimossa insieme a pacchetto, script, controlli
della CI e deep link `watchtracker://`.

Questa scelta sostituisce le parti delle ADR 001, 004 e 006 che mantenevano
Electron come runtime.

## Conseguenze

- La configurazione pubblica di Supabase arriva soltanto dalla build Vite.
- Conferma email, cambio email e recupero password usano le pagine del sito.
- Restano validi i budget del renderer definiti nella ADR 006.
- I pacchetti Windows già installati non ricevono più aggiornamenti.
