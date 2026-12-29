# Checklist di release

Questa checklist serve prima di distribuire Black Room. Durante lo sviluppo
locale i test manuali finali possono essere rimandati, ma i controlli automatici
devono restare verdi.

## Qualita e sicurezza automatiche

- [ ] Working tree Git pulito e checkpoint creato.
- [ ] `npm ci` riesce su una nuova installazione.
- [ ] `npm run check` e verde.
- [ ] `npm audit --audit-level=high` riporta zero vulnerabilita.
- [ ] Le segnalazioni distinguono l'esposizione del sito da quella degli strumenti
  di test/build.
- [ ] Docker/Supabase locale parte da zero.
- [ ] `npm run test:phase2` e verde.
- [ ] `npm run supabase:db:diff:check` non rileva drift.
- [ ] I due job della CI (`quality`, `supabase`) sono verdi.

## Controlli manuali prima della prima distribuzione

- [ ] Registrazione, conferma email, login, logout e recupero password.
- [ ] Ricerca film e apertura di dettaglio/trailer esterno.
- [ ] Aggiunta/rimozione in Da Vedere e Visti.
- [ ] Rating/recensione, profilo, privacy e statistiche.
- [ ] Amicizie e flussi CineClub con almeno due utenti di test.
- [ ] Cancellazione cache locale senza perdita dei dati Supabase.

## Confini da non superare

- Nessun push di migrazioni remote senza dry-run e revisione.
- Nessuna service role o chiave TMDb/OMDb nel renderer o in Git.
- Nessun rilascio se audit, RLS, drift o verifica della build falliscono.
- Per ogni rollback seguire [ROLLBACK.md](ROLLBACK.md).
