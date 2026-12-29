# ADR 006 - Budget prestazionali e scelta del runtime

Data: 1 settembre 2026
Stato: accettata

> **Aggiornamento del 29 dicembre 2026:** l'app Electron è stata rimossa, vedi
> [ADR 007](007-web-only.md). I riferimenti a Electron qui sotto sono storici.

## Contesto

Black Room deve restare utilizzabile su PC meno recenti senza perdere l'identita
visiva. La profilazione ha separato tre costi diversi: lavoro del renderer,
richieste remote e costo fisso del runtime Electron. Una riscrittura di framework
non ridurrebbe da sola il terzo costo e introdurrebbe una regressione funzionale
difficile da giustificare.

## Decisione

Il runtime resta Electron e la UI prosegue con Vue 3 incrementale. Non viene
avviata una migrazione verso React o Svelte: il renderer e gia suddiviso per
feature e il codice iniziale e sotto budget. Anche Tauri resta una possibile
alternativa, ma solo come proof of concept misurabile se i limiti del pacchetto o
della memoria verranno superati stabilmente.

Le ottimizzazioni adottate sono:

- modalita Automatica, Completa e Lite; Lite elimina soltanto effetti decorativi,
  filtri e transizioni costose;
- effetti e celebrazioni caricati dopo l'avvio, in chunk separati;
- collezioni personali renderizzate a blocchi di 60 elementi con caricamento
  progressivo e `content-visibility` per le card fuori viewport;
- immagini TMDb richieste alla dimensione effettivamente utile e asset di brand
  ricampionati con margine 2x per schermi ad alta densita;
- richieste obsolete della ricerca annullate, massimo due richieste per ricerca;
- discovery e batch remoti limitati a due richieste contemporanee;
- indice registi pubblico generato senza biografie e dati non usati;
- CSS delle icone generato dal codice sorgente con il solo font solid necessario;
- cache e deduplicazione delle richieste in-flight nei percorsi piu frequenti.

Le animazioni non vengono rimosse dalla modalita Completa. In Automatica sono
ridotte soltanto sull'hardware classificato come limitato; `prefers-reduced-motion`
continua ad avere precedenza.

## Budget verificati dalla build

| Risorsa | Limite |
| --- | ---: |
| Renderer completo | 2.200.000 byte |
| Bundle iniziale `app-*` | 260.000 byte |
| Singolo foglio CSS | 180.000 byte |
| Indice pubblico registi | 100.000 byte |

La build deve inoltre conservare `effects` e `celebrations` come chunk differiti,
non includere font Font Awesome regular/brands/compatibility e non emettere il
fallback WOFF legacy.

## Risultato renderer

La build del 1 settembre 2026 misura 1.487.841 byte complessivi, 241.932 byte per
il bundle iniziale e 163.140 byte per il CSS. L'indice registi e passato da
1.476.862 a 44.915 byte; i due PNG di brand da 663.026 a 122.405 byte. Il
confronto browser non mostra differenze percettibili nei brand e non rileva
icone mancanti o errori console.

## Risultato pacchetto e runtime

Il pacchetto Windows finale contiene un ASAR da 1,61 MiB (3,76 MiB nel rilievo
iniziale), un installer NSIS da 88,00 MiB e un portable da 87,73 MiB. Lo smoke
test avvia l'eseguibile reale e lo mantiene attivo senza errori.

Su tre avvii isolati con user-data temporaneo, dopo otto secondi di assestamento
e cinque secondi di campionamento, la mediana e 358,2 MiB di working set, 274,5
MiB di memoria privata e 0% CPU inattiva sui 16 processori logici della macchina
di test. Rispetto al rilievo iniziale di 439,8 MiB, 704,6 MiB e 2,19% CPU, il
working set cala del 18,6% e la memoria privata del 61,0%. Le misure sono utili
come confronto sulla stessa macchina, non come requisito assoluto per hardware
diverso.

## Criterio per rivalutare Tauri

Un proof of concept Tauri diventa necessario se, per due release consecutive,
si verifica almeno una di queste condizioni dopo aver escluso regressioni
applicative:

- mediana della memoria privata inattiva superiore a 320 MiB;
- installer Windows superiore a 95 MiB;
- impossibilita di rispettare i budget renderer/ASAR senza rimuovere funzioni.

Il proof of concept deve mantenere deep link, autenticazione Supabase, CSP,
installer e test smoke. La migrazione e accettabile solo se riduce almeno del 35%
la memoria privata inattiva sullo stesso PC e non peggiora tempi di avvio o
compatibilita. Fino ad allora una seconda riscrittura del renderer avrebbe costo
e rischio superiori al beneficio dimostrato.
