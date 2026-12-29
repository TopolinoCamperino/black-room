# Documentazione di Black Room

Per una presentazione dell'app e l'avvio rapido vedi il [README principale](../README.md).
Le regole per chi modifica il codice sono in [AGENTS.md](../AGENTS.md).

## Guide

- [Ambiente di sviluppo](guide/DEVELOPMENT.md): installazione, controlli, Supabase locale, pacchetto Windows
- [Deploy del sito](guide/DEPLOY_CLOUDFLARE.md): Cloudflare Pages e callback di Supabase Auth
- [Checklist di release](guide/RELEASE_CHECKLIST.md)
- [Rollback](guide/ROLLBACK.md)
- [Fondazione Supabase](../supabase/README.md): migrazioni, tipi e regole per il database remoto

## Funzioni

- [CineClub](funzioni/CINECLUB.md)
- [Notifiche e amicizie](funzioni/NOTIFICATIONS.md)

## Interfaccia

- [Design](DESIGN.md): palette, composizione delle pagine e comportamento dei componenti

## Decisioni architetturali

1. [Architettura Supabase-first](architecture/001-supabase-first.md)
2. [Transizione a Vite e TypeScript](architecture/002-vite-typescript-transition.md)
3. [Data layer e cache per utente](architecture/003-data-layer-and-user-cache.md)
4. [Renderer diretto su Supabase, senza Express](architecture/004-no-express-direct-supabase.md)
5. [Migrazione incrementale a Vue](architecture/005-incremental-vue-features.md)
6. [Budget prestazionali e runtime](architecture/006-performance-budgets-and-runtime.md)

## Sicurezza

- [Hardening di Electron e del renderer](security/electron-hardening.md)

## Archivio

I documenti in [archivio/](archivio/README.md) sono storici e non descrivono lo
stato attuale.

## Dove mettere un nuovo documento

- Istruzioni da seguire: `guide/`
- Funzionamento di una parte dell'app: `funzioni/`
- Scelta tecnica con le sue motivazioni: `architecture/`, con il numero successivo
- Resoconto datato o piano concluso: `archivio/`
