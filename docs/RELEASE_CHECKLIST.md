# Checklist di release

Questa checklist serve prima di distribuire Black Room. Durante lo sviluppo
locale i test manuali finali possono essere rimandati, ma i controlli automatici
devono restare verdi.

## Qualita e sicurezza automatiche

- [ ] Working tree Git pulito e checkpoint creato.
- [ ] `npm ci` riesce su una nuova installazione.
- [ ] `npm run check` e verde.
- [ ] `npm audit --audit-level=high` riporta zero vulnerabilita.
- [ ] Le segnalazioni distinguono l'esposizione dell'app da quella degli strumenti
  di test/build, usando la [valutazione di applicabilita](security/electron-hardening.md#applicabilita-delle-segnalazioni-npm--14-settembre-2026).
- [ ] Docker/Supabase locale parte da zero.
- [ ] `npm run test:phase2` e verde.
- [ ] `npm run supabase:db:diff:check` non rileva drift.
- [ ] `npm run pack-win` termina correttamente.
- [ ] `npm run verify:package` non trova segreti, dati o sorgenti vietati.
- [ ] `npm run smoke:package:win` mantiene vivo l'eseguibile impacchettato.
- [ ] I tre job della CI (`quality`, `supabase`, `package-windows`) sono verdi.

## Controlli manuali prima della prima distribuzione

- [ ] Avvio e chiusura dell'eseguibile su un profilo Windows pulito.
- [ ] Registrazione, conferma email, login, logout e recupero password.
- [ ] Deep link `watchtracker://` ricevuto dall'istanza gia aperta.
- [ ] Ricerca film e apertura di dettaglio/trailer esterno.
- [ ] Aggiunta/rimozione in Da vedere, Visti e Preferiti.
- [ ] Rating/recensione, profilo, privacy e statistiche.
- [ ] Amicizie e flussi CineClub con almeno due utenti di test.
- [ ] Cancellazione cache locale senza perdita dei dati Supabase.
- [ ] Firma del binario e comportamento di SmartScreen verificati, se previsti.

## Confini da non superare

- Nessun push di migrazioni remote senza dry-run e revisione.
- Nessuna service role o chiave TMDb/OMDb nel renderer, in Git o nell'ASAR.
- Nessun rilascio se audit, RLS, drift o verifica pacchetto falliscono.
- Per ogni rollback seguire `docs/operations/rollback.md`.
