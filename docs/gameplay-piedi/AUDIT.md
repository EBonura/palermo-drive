# Gameplay a piedi e veicoli: audit

## Comandi

| Comando | Azione |
| --- | --- |
| E da fermo | **Scinni**, se c'è spazio per uscire |
| Q vicino al mezzo appena lasciato | **Acchiana** |
| E a piedi con il riquadro visibile | **Futti a machina** per un mezzo disponibile, **Acchiana** per uno usato in precedenza |
| C alla guida (Y su controller) | Esterna → interna → cofano o frontale → distante → interna con tablet → interna con specchietti → dall'alto su auto e bus. Sugli altri mezzi, esterna → distante → cofano → dall'alto |
| C a piedi (Y su controller) | Ricentra la telecamera verso la direzione in cui guarda il personaggio |
| Trascina la scena, Z / X, levetta destra | Guarda attorno a piedi con mouse, dito, tastiera o controller |
| N / M | Accendi o spegni la radio / passa al brano successivo |
| WASD o frecce, Shift, Spazio, F | Muoviti, corri, salta, **Futti a lignati** |
| X in moto, levetta destra verso il basso, **Impenna** su touch | Tieni il comando mentre acceleri a bassa velocità per alzare la ruota anteriore |

Il riquadro è interattivo anche con clic o tocco e compare solo vicino a un mezzo accessibile. Mostra il modello e l'azione, senza un selettore del colore. Prima di eseguire il comando, il gioco verifica nuovamente che sia ancora disponibile lo stesso mezzo mostrato. Il passaggio dal traffico al giocatore conserva l'aspetto originale. L'abitacolo mostra strada, volante e cruscotto. `?footdebug` rende visibili i collider e il bersaglio dell'interazione.

Il tablet mostra titolo, artista, stazione e stato della radio di gioco. Si aggiorna agli eventi della radio e della lingua. Gli specchietti riprendono tre porzioni di una vista posteriore ribaltata, con una texture condivisa da 384 × 128 e fino a 15 aggiornamenti al secondo. Il passaggio extra gira soltanto nella visuale specchietti e riusa le ombre della vista principale.

Lo smartphone è montato sul cruscotto nella visuale interna. Le visuali tablet e specchietti mostrano entrambi i dispositivi. Gli specchi laterali sono più in alto per lasciare liberi gli schermi. La mappa verticale usa le stesse tessere, icone di missione e tracciati della minimappa. La freccia del giocatore è più in basso per mostrare più strada davanti. Con un percorso attivo, la scheda indica la prossima curva o la destinazione e la distanza ricavata dal tracciato. In guida libera mostra la via, quando disponibile. Lo schermo viene aggiornato soltanto quando cambia la mappa o il testo, fino a 12 volte al secondo.

L'autobus e il bus della squadra condividono un abitacolo dedicato. Il posto di guida è a 2,26 m dal piano stradale, vicino al parabrezza. Il cruscotto mostra la velocità nell'unità scelta e la direzione di marcia. Gli specchietti verticali condividono la texture della vista posteriore, ripresa da dietro la coda del bus. La visuale frontale è posizionata davanti alla carrozzeria.

L'impennata usa il sollevamento già previsto nella fisica delle moto. Il comando aumenta l'inclinazione a bassa velocità e rilasciandolo la ruota torna a terra. La frenata e il fondo bagnato riducono il sollevamento. Le moto del traffico trasferite al giocatore ruotano intorno al contatto della ruota posteriore, conservando il modello preso.

In Chrome, `node tools/build/vehicle-lifecycle-smoke.mjs --bus-bike` ha verificato l'ingresso e il rientro nel bus, la visuale frontale oltre il muso e il funzionamento di specchietti, tablet e mappa. La Vespa del traffico ha sollevato la ruota fino a circa 14° con la tastiera. La variante `--touch` ha usato due tocchi contemporanei. Un controller emulato ha verificato l'impennata dello Scooterone, la direzione dello sterzo durante la manovra e il rilascio dei comandi allo scollegamento.

## Stato iniziale dell'intervento

Il branch locale parte dal commit `f29de8e` e contiene modifiche non committate già presenti al momento dell'audit, comprese le precedenti implementazioni del personaggio e il lavoro sulle prestazioni. I risultati storici in `docs/performance/BASELINE.md` descrivono il commit di riferimento, non costituiscono una misurazione comparabile di questa copia modificata.

Il ciclo principale in `src/main.js` usa passi di fisica fissi a 120 Hz; la posizione del giocatore a piedi riutilizzava `car.x/z`. La fisica dei veicoli e quella dei pedoni venivano quindi commutate nello stesso oggetto. Muri e geometrie urbane sono indicizzati nelle strutture spaziali già usate dal mondo; `src/props.js` mantiene una griglia di collider semplificati e una griglia dedicata ai veicoli parcheggiati. `src/traffic.js` mantiene i veicoli NPC e le relative geometrie istanziate.

Il furto rimuoveva il veicolo dal traffico o dalla griglia dei parcheggiati e trasferiva la sua geometria e il suo colore a una rappresentazione gestita dal giocatore. L'uscita nascondeva tale rappresentazione e spostava la posizione condivisa verso il personaggio: di conseguenza il mezzo lasciato non possedeva un ciclo di vita indipendente. Le notifiche del Garage includono variazioni di denaro, oltre alle modifiche del veicolo; trattarle tutte come cambi di modello causava il ripristino dell'aspetto precedente.

La telecamera esistente offre inseguimento, inseguimento distante, cofano e visuale dall'alto; il comando `C` cambia modalità. Il Garage usa `V` per cambiare veicolo, perciò il comando di cambio visuale resta `C`. La gestione degli input vive in `main.js`, `mobile.js` e `gamepad.js`; l'interfaccia dei comandi è in `ui.js`.

## Moduli del gameplay

| File | Responsabilità |
| --- | --- |
| `src/main.js` | Passi di movimento, quota, bersaglio contestuale, accesso ai mezzi, persistenza e rilascio dei mezzi lasciati |
| `src/props.js`, `src/traffic.js` | Query spaziali, sagome e trasferimento dei mezzi parcheggiati e NPC |
| `src/foot-collisions.js`, `src/vehicles/vehicle-contact.js` | Contatto del pedone con sagome orientate, frenata del traffico e risoluzione dei contatti tra veicoli |
| `src/vehicles/driver.js`, `src/vehicles/driver-compose.js`, `src/gamepad.js`, `src/mobile.js` | Sprite del personaggio personalizzato e gestione degli input |
| `src/vehicles/vehicle-prompt.js`, `src/ui.css`, `src/ui.js` | Riquadro contestuale, HUD e indicazioni dei comandi |
| `src/vehicles/vehicle.js`, `src/cockpit-display.js`, `src/minimap.js` | Telecamere, abitacolo, radio, navigazione e specchietti |
| `src/foot-debug.js` | Visualizzazione delle sagome, della portata delle azioni e del bersaglio selezionato |

## Verifiche e misure

Le misurazioni e le prove successive all'integrazione devono indicare esplicitamente condizioni, scenari e limitazioni. Le misure storiche non vanno presentate come un confronto prima/dopo di questo worktree.

## Prove svolte durante l'integrazione

- `node tools/tests/foot-collisions.mjs`: superato. Controlla la geometria dei collider, la rotazione, le interrogazioni senza mutazioni e la frenata richiesta al traffico. Non sostituisce le prove con la città caricata.
- `node tools/build/pedestrian-smoke.mjs`: nella prima prova completa Chrome headless ha mostrato il personaggio a piedi e uno spostamento di 2,77 m in 1,8 s; un'auto del traffico è stata presa, lasciata e ripresa con Q. Il mezzo precedente risultava nella lista dei veicoli abbandonati. Nessun errore JavaScript nella prova. Il test iniziale aveva trovato un errore di inizializzazione di `game`, corretto prima di questa prova.
- L'ispezione del primo screenshot interno ha evidenziato un volante eccessivamente grande. Dopo la correzione, `node tools/build/camera-audit.mjs` ha verificato le quattro modalità, l'uscita e il rientro dalla visuale interna, il cambio in curva, la retromarcia e il ripristino del mezzo dopo l'anteprima del sulky.

Queste prove non coprono ancora tutti gli scenari richiesti (in particolare angoli, più mezzi ravvicinati, FPS ridotti, streaming e profili completi). La lista non costituisce un'attestazione di completamento.

## Verifica dopo l'aggiornamento ad a8fcacc

L'aggiornamento del branch aveva mantenuto il collegamento a `propsApi.collideFoot` e `debugFootNear` senza le implementazioni nella griglia. Il test browser scadeva in attesa del debug e il percorso di furto dei mezzi parcheggiati era inattivo. Il ripristino da stash ha reintegrato i collider, l'estrazione del mezzo e la registrazione dello slot già preso, preservando il caricamento aggiornato di upstream.

`node tools/tests/runtime-foot.mjs` ha misurato 0,28 m dal muro e 0,30 m dalla sagoma dell'Ape Taxi dopo input reale di camminata. Ha poi attivato il furto con E e verificato il modello e il colore bianco dell'Ape Taxi. Le query hanno confermato il collider solido del paletto e del veicolo NPC e l'esclusione a quote simulate diverse. Per il paletto, il percorso con W non ha raggiunto il collider in quella esecuzione.

`node tools/tests/runtime-bridge.mjs` ha verificato il ponte Baby Luna sull'Oreto in Chrome. Il personaggio è sceso a circa 13,7 m sopra il terreno sottostante e ha camminato per 0,70 m seguendo il piano stradale. Il test ha collocato il personaggio direttamente sotto l'automobile tramite debug e Q ha rifiutato l'ingresso dal livello inferiore. Riportato sull'impalcato, il personaggio è rientrato con Q alla posizione e alla quota originali del mezzo. Alla guida, W ha attraversato il confine tra due tile a x = −1500 m mantenendo la quota dell'impalcato. Nessun errore JavaScript.

Il controller interroga la griglia dei prop e scarta i veicoli lontani prima della verifica della quota e delle sagome ruotate. Le query di ingresso e uscita non modificano i collider. Il rilascio delle visuali usa `dispose()` sulle istanze e sulle geometrie possedute. I mezzi lontani oltre 180 m si rimuovono quando sono fuori inquadratura e hanno superato tre minuti di abbandono, oppure la soglia di 12 veicoli conservati.

`node tools/build/vehicle-lifecycle-smoke.mjs --cleanup` ha invecchiato una sola Punto abbandonata, lasciando in tempo reale i loop di simulazione e rendering. Il mezzo è rimasto a 25 m anche fuori vista e a 220 m mentre la telecamera lo inquadrava. Dopo aver girato la telecamera, il gioco ha rimosso la radice dalla scena e ha emesso l'evento di rilascio per l'istanza grafica. Rimane da misurare la memoria durante una sessione lunga.

Lo smoke a piedi ha registrato spostamenti di circa 0,9 m all'indietro, a destra e a sinistra con i tasti S, D e A premuti per 600 ms. La telecamera conserva l'orientamento fino a quando il giocatore la sposta o la ricentra. In Chrome, trascinando con il mouse la camera ha orbitato di oltre 0,6 m senza spostare il personaggio e C l'ha ricentrata. Una barriera temporanea inserita nella griglia ha nascosto il riquadro di furto e impedito l'azione con E. Dopo averla rimossa, il riquadro è ricomparso e la Punto selezionata è stata recuperata con lo stesso identificativo e colore.

Il test runtime ha verificato la corsa contro un muro a circa 25 FPS, con arresto a 0,28 m dalla parete. Un veicolo NPC in movimento si è avvicinato al personaggio senza sovrapporsi. La verifica geometrica include anche uno spostamento che scavalcherebbe l'intero personaggio in un singolo passo e controlla che venga bloccato.

Il veicolo in guida e il traffico NPC usano le sagome orientate dei mezzi lasciati. Il contatto rimuove la velocità diretta verso l'ostacolo e conserva la componente laterale, senza spostare il mezzo lasciato. `node tools/tests/vehicle-contact.mjs` copre urto frontale e laterale, movimento lungo la fiancata e separazione per quota. In Chrome, `node tools/build/vehicle-lifecycle-smoke.mjs --contact` ha fatto accelerare l'auto contro il Calessino abbandonato. Il veicolo in guida ha percorso 0,749 m e si è fermato a 1 mm dalla sagoma. Una Punto NPC posizionata con 22 cm di sovrapposizione è stata corretta dal normale aggiornamento del traffico, con uno spostamento di circa 22,1 cm. Nessun errore JavaScript.

## Verifica del ciclo di vita dei veicoli

Eseguito `node tools/build/vehicle-lifecycle-smoke.mjs` sul worktree locale integrato, con Chrome headless, risoluzione 1280×720 DPR 1 e server locale. Il test usa il posizionamento tramite `?debug` per collocare il personaggio accanto ai bersagli; le azioni di uscita, furto e rientro passano attraverso eventi tastiera E e Q. Non dimostra quindi che il percorso a piedi tra quei punti sia praticabile.

La prova ha rubato due auto di modelli diversi, Panda e Punto, assegnando rispettivamente gli identificativi 2 e 3. Dopo dieci secondi di attesa la Punto manteneva identificativo, modello e colore. È stato quindi lasciato il secondo mezzo, recuperata la Panda e poi recuperata la Punto: entrambe mantenevano identificativo, modello e colore originali. Una VespaB è stata rubata, lasciata e ripresa con Q mantenendo identificativo, modello e colore. Nessun errore JavaScript è stato rilevato nella pagina.

La prima esecuzione non aveva trovato un autobus accessibile. La prova aggiornata carica la zona della Stazione Centrale, verifica la comparsa del riquadro per il mezzo selezionato e usa E, E e Q per prenderlo, scendere e rientrare. L'autobus giallo ha mantenuto modello, colore e identificativo. Anche Punto, Smart e Vespa hanno superato le verifiche di persistenza e rientro. Nessun errore JavaScript. L'attesa di dieci secondi non copre il rilascio a distanza, i confini dei tile o la memoria su una sessione lunga.

## Misura intermedia della guida

La build intermedia `app.849cbef423.js` è stata misurata con `node tools/build/measure.mjs --root dist --profile desktop --net none --cpu 1 --label pedestrian-current --out docs/gameplay-piedi/measure-current.json`. Un singolo avvio Chrome headless, 1280×720 DPR 1, RTX 3060, ha registrato rimozione della schermata di caricamento a 14,14 s; nei quattro punti campionati la mediana dell'intervallo tra frame era 16,7 ms e il p95 16,8 ms, con 221–329 draw call. Nessun errore di pagina registrato. È una misura intermedia della guida, non include le successive modifiche né la modalità a piedi o l'abitacolo. Non basta per stabilire una regressione rispetto alla baseline storica, ottenuta su cinque avvii di un altro stato del codice. P99 e tempi delle sole collisioni/interazioni non sono forniti da questo strumento.

## Confronto sulla stessa base

Prima coppia acquisita con Chrome headless a 1280×720, DPR 1, VSync attivo e stesso script, senza simulazione di rete o CPU. La baseline è la build pulita di `a8fcacc` in un worktree separato. La build gameplay `app.f7526d34d0.js` include il ripristino dei collider e precede gli ultimi ritocchi all'interfaccia e all'uscita.

| Scenario | FPS medi base / gameplay | p95 base / gameplay | p99 base / gameplay | Draw call WebGL base / gameplay |
| --- | ---: | ---: | ---: | ---: |
| Quattro Canti | 60 / 60 | 16,8 / 16,8 ms | 16,8 / 16,8 ms | 264 / 262 |
| Teatro Massimo | 60 / 60 | 16,8 / 16,8 ms | 16,8 / 16,8 ms | 288 / 294 |
| La Cala | 52,5 / 53,2 | 16,9 / 16,8 ms | 66,6 / 50,0 ms | 375 / 373 |
| Stazione | 60 / 59,3 | 16,8 / 16,8 ms | 16,8 / 33,2 ms | 288 / 222 |

Avvio a 14,25 s sulla baseline e 15,49 s con il gameplay. Heap all'ultimo campione pari a 113,7 MB e 89,8 MB. Una coppia non basta per attribuire la differenza di avvio, misurare la memoria persistente o valutare le code della distribuzione. File grezzi in `measure-baseline-1.json` e `measure-gameplay-1.json`. Restano da misurare CPU delle collisioni e interazioni e prestazioni a piedi e in abitacolo.

La seconda coppia (`measure-baseline-2.json`, `measure-gameplay-2.json`) ha invertito il risultato di avvio, 18,60 s contro 17,22 s. A La Cala il p95 era 33,4 ms contro 33,3 ms e in Stazione 50,0 ms contro 33,3 ms. I risultati variano tra esecuzioni e le prove browser avviate durante la seconda coppia possono avere influito sul carico della macchina.

Il campione aggiuntivo `measure-modes.json` sulla build `app.b31f494c7d.js` misura tre secondi per scenario ai Quattro Canti. Camminata a 56,9 FPS medi, p95 16,8 ms e p99 16,9 ms, con 279 draw call WebGL e 14 mezzi NPC a fine campione. Abitacolo a 60 FPS medi, p95 e p99 di 16,8 ms, con 192 draw call e 12 NPC. A piedi, le verifiche di collisione e il controllo del terreno prima della risoluzione della quota hanno occupato 28,8 ms complessivi su 354 passi. La ricerca di azioni disponibili ha occupato 1,3 ms su 44 aggiornamenti. Nessun errore di pagina o risorsa mancante nel campione. Lo script abilita i contatori solo con `--gameplay-modes`, tramite il parametro `footperf`.

Lo smoke browser avviato scendendo dal mezzo in visuale cofano ha verificato la visibilità dello sprite, 2,74–2,76 m di camminata in avanti, il movimento all'indietro e laterale, la corsa sopra 3 m/s e il salto con atterraggio. Prima della correzione, il cofano continuava a imporre l'orientamento del mezzo anche a piedi. In Chrome, il trascinamento ha ruotato la telecamera di circa 60° a personaggio fermo. W e Z hanno fatto girare il personaggio mentre camminava, poi C ha ricentrato la visuale. Punto e Panda hanno mantenuto modello, colore e identificativo dopo uscita, ritorno con Q e scambio con il mezzo precedente nelle due esecuzioni. Nessun errore JavaScript.

`node tools/build/camera-audit.mjs` ha verificato il ciclo delle sette visuali con C, la visuale dall'alto a 130 m, tablet e mappa attivi nella visuale specchietti, il recupero della visuale interna dopo E e Q e la retromarcia. Il test immette un percorso di esempio per verificare la mappa dello smartphone. In posizione di guida, Panda e Punto hanno mostrato lo stesso abitacolo leggero con ancoraggi distinti rispetto al centro del veicolo (rispettivamente −0,33 m e −0,22 m in longitudinale). Nessun errore JavaScript. La build locale `app.f93835e55c.js` precede la modifica degli ancoraggi.
