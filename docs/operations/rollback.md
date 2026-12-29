# Rollback e checkpoint

## Codice applicativo

I tag di fase sono checkpoint immutabili. Prima di un rollback conservare ogni
modifica utile in un commit o in un branch; non usare `git reset --hard` su un
working tree con lavoro non salvato.

Per ispezionare o ripartire da un checkpoint senza spostare il branch corrente:

```powershell
git switch -c codex/recupero-fase-7 checkpoint-fase-7-hardening
```

Per annullare una singola modifica gia condivisa, preferire `git revert <commit>`:
crea una contro-modifica tracciabile. Il tag iniziale dell'intera riprogettazione
resta `checkpoint-pre-riprogettazione-2026-07-31`.

## Migrazioni Supabase

- Una migrazione applicata al remoto non si cancella e non si riscrive.
- Preparare una nuova migrazione correttiva che riporti lo schema allo stato
  desiderato, provarla con reset locale, pgTAP, lint, tipi e drift.
- Eseguire il push remoto soltanto dopo dry-run e revisione del SQL.
- Non eseguire mai `db reset --linked`: distruggerebbe dati remoti.
- Per una correzione dati, usare una transazione e predisporre prima una query di
  verifica/backup adatta alla tabella coinvolta.

## Edge Function

Recuperare la versione della funzione dal checkpoint Git, provarla contro lo
stack locale e distribuire soltanto quella funzione. Segreti e service role non
si recuperano da Git: restano nella gestione secrets di Supabase.

## Cache locale

IndexedDB non e autorevole. In caso di incompatibilita puo essere eliminata: al
login successivo i repository ricostruiscono i dati da Supabase. Non tentare di
usare la cache per ripristinare scritture che il server non ha confermato.

## Verifica dopo il rollback

Eseguire `npm run check`; se sono coinvolti schema o Edge Function eseguire anche
`npm run test:phase2` e il controllo drift. Per Electron ricreare il pacchetto e
rieseguire verifica ASAR e smoke Windows.
