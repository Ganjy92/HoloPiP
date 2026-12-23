# HoloPiP

[English](README.md) · **Italiano**

Dashboard locale per la **Game Telemetry** di Star Citizen: un piccolo server Python legge i dati che il gioco
espone in tempo reale e li mostra in una pagina web in stile PiP/MFD, da tenere su un secondo monitor, un
tablet o un pannello del simpit. Dalla stessa pagina si possono inviare al gioco i comandi non di combattimento
(carrello, luci, master mode, porte…).

![Dashboard in modalità demo](docs/img/dashboard.jpg)

> Questo progetto è non ufficiale e indipendente: non è approvato né supportato da Roberts Space Industries o
> Cloud Imperium Games. È uno strumento gratuito e non commerciale per Star Citizen, basato sul
> [Telemetry API](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/) pubblicato con
> l'Alpha 5.0 ([annuncio](https://robertsspaceindustries.com/en/comm-link/transmission/21500-Introducing-Telemetry-StarDeck)).
>
> *This project is unofficial and independent. It is neither endorsed nor supported by Roberts Space Industries
> or Cloud Imperium Games.*

## Cosa mostra

| Pannello | Dati |
|---|---|
| **Biometrics** | salute, ossigeno, fame, sete, temperatura corporea, battito (con tracciato), gravità, pressione, temperatura esterna, radiazioni, atmosfera respirabile, intossicazione |
| **Location** | gerarchia (sistema › pianeta › luogo), giurisdizione, zona di armistizio, CrimeStat, saldo aUEC, ruolo nell'equipaggio |
| **Tracked contract** | titolo, committente, obiettivo corrente, avanzamento, tempo rimasto |
| **Vehicle** | nome e costruttore (con il logo, se lo aggiungi), modellino 3D della nave, master mode, modalità operatore, scudi per faccia, scafo, idrogeno, carburante quantum, luci, porte, pannello delle 10 spie di allarme |
| **Flight instruments** | bussola, velocità (in *c* durante il quantum), G attuali e di picco, quota, radar altimetro, variometro, densità atmosferica, carrello, VTOL, boost, stato degli assist IFCS |
| **Quantum drive** | stato, destinazione, ETA, distanza, spool, calibrazione |
| **Weapons** | gruppo attivo, stato di ogni arma, flare e chaff |
| **Power** | stato dei gruppi di alimentazione |
| **Commands** | azioni attivabili, come elenco con filtro o come pagine PiP per categoria (vedi sotto) |
| **Event log** | spawn, morte, a terra, entrata e uscita dal sedile |
| **System / Network** | FPS, frame time, GPU, VRAM, ping, perdita pacchetti, banda, prestazioni del server, shard |
| **Mining** | il tuo carico di minerale, dove venderlo grezzo o raffinato e quali raffinerie rendono di più (vedi sotto) |

### Modellino della nave

Il pannello Vehicle mostra la nave in 3D olografico dentro la bolla degli scudi. Gira lentamente; trascinala per
ruotarla, doppio clic per tornare alla vista iniziale. Con la *riduzione del movimento* attiva nel sistema resta
ferma.

- **Scafo:** colorato in base alla salute totale, dal ciano (integro) all'ambra fino al rosso.
- **Scudi:** ogni faccia (fronte, retro, sinistra, destra) prende il colore del proprio livello e lampeggia quando
  viene colpita.
- **Sistemi:** motori, armi, reattore, raffreddamento, quantum e radar prendono il colore della loro spia:
  ciano OK, ambra problema minore, rosso grave, grigio spento. Un sistema in allarme ha anche un'etichetta.

La telemetria non descrive la forma della nave, e dà la salute solo dello scafo nel suo insieme, non dei
singoli componenti. Per questo di base il modellino è la stessa sagoma generica per tutte le navi, e il
produttore compare con le sue iniziali.

**Forma reale delle navi e loghi (facoltativi):** puoi importarli dal Fankit ufficiale RSI, per uso personale.
Uno script converte i modelli 3D del Fankit in wireframe olografici e copia i loghi; i file restano sul tuo PC e
non vengono mai pubblicati. Non condividere screenshot in cui si vede un modello del Fankit; per gli screenshot
apri la pagina con `?nofankit`. Vedi [Forma reale delle navi e loghi dal Fankit RSI](docs/FANKIT.it.md).

### Pannello Commands

Il pulsante ▦ nell'intestazione del pannello, o il tasto <kbd>V</kbd>, alterna due viste:

- **Elenco:** tutte le azioni raggruppate per categoria, con filtro. *Shift+clic* tiene premute per 1,5 s quelle
  "holdable".
- **PiP:** una categoria per pagina, come nei pannelli in gioco. La pagina ricorda l'ultima vista usata.

![Pannello Commands in vista PiP](docs/img/commands-pip.jpg)

| Nella vista PiP | Tastiera | Touch / mouse |
|---|---|---|
| cambiare categoria | <kbd>Q</kbd> / <kbd>E</kbd> (oppure <kbd>PagSu</kbd> / <kbd>PagGiù</kbd>, <kbd>[</kbd> / <kbd>]</kbd>) | swipe a sinistra/destra, frecce ◀ ▶ o le schede delle categorie |
| scegliere un comando | frecce, <kbd>Home</kbd> / <kbd>Fine</kbd> | — |
| eseguirlo | <kbd>Invio</kbd> o <kbd>Spazio</kbd> | tocco o clic sul riquadro |
| tenerlo premuto (solo holdable) | <kbd>Shift</kbd>+<kbd>Invio</kbd> | pressione lunga (0,5 s) |

Il riquadro lampeggia di verde quando il gioco accetta il comando e di rosso quando lo rifiuta. I tasti agiscono
solo sulla pagina della dashboard, non sul gioco, e vengono ignorati mentre scrivi nel filtro.

### Modalità pagina: un pannello per pagina

Il pulsante **▣ PiP** in alto a destra, o il tasto <kbd>P</kbd>, mostra un pannello per volta a tutto schermo,
come le pagine di un MFD: Biometrics, Location, Contract, Vehicle, Flight, Quantum, Weapons, Power, Commands,
Event log e System. Sotto la barra in alto compare l'elenco delle pagine. Premi **▦ ALL** o di nuovo <kbd>P</kbd>
per tornare a vedere tutti i pannelli. La pagina ricorda la modalità e l'ultima pagina aperta.

![Pannello Vehicle in modalità pagina](docs/img/page-mode.jpg)

| In modalità pagina | Tastiera | Touch / mouse |
|---|---|---|
| pagina successiva / precedente | <kbd>D</kbd> / <kbd>A</kbd>, anche <kbd>E</kbd> / <kbd>Q</kbd> e <kbd>→</kbd> / <kbd>←</kbd> | swipe a sinistra/destra, frecce ◀ ▶ o le schede delle pagine |
| andare a una pagina | <kbd>1</kbd>–<kbd>9</kbd> | tocca la sua scheda |
| tornare a tutti i pannelli | <kbd>P</kbd> | **▦ ALL** |

Sulla pagina Commands in vista PiP, <kbd>Q</kbd>/<kbd>E</kbd>, le frecce e lo swipe agiscono sui comandi come
descritto sopra; per cambiare pagina usa <kbd>A</kbd>/<kbd>D</kbd> o le schede. I tasti dei comandi funzionano
solo mentre la pagina Commands è sullo schermo, quindi <kbd>Invio</kbd> non invia mai un comando da un'altra pagina.

### Pagina Mining

![Pagina Mining](docs/img/mining.jpg)

La telemetria del gioco **non contiene dati sul minerale**: dice solo quando il sedile è in modalità mining.
Per questo il carico si inserisce a mano: scegli il minerale, scrivi gli SCU (va bene sia la virgola sia il
punto) e premi **+ ADD**. La pagina ricorda l'elenco in questo browser.

- **Carico:** per ogni minerale, il valore stimato al miglior prezzo recente e il terminale che lo paga. Il
  sistema stellare in cui ti trovi viene prima: lo legge dalla telemetria, dentro il tuo browser. In fondo c'è
  il totale.
- **SELL RAW / SELL REFINED:** i dieci terminali migliori per il minerale selezionato, con il valore dei tuoi
  SCU. ◆ indica i terminali del sistema in cui sei. *SELL REFINED* mostra il prezzo come se tutto il carico
  diventasse raffinato, prima di perdite e costi di raffinazione.
- **REFINERIES:** il bonus di resa di ogni raffineria per quel minerale e i metodi di raffinazione valutati per
  resa, costo e velocità.
- **AGE** indica quanto è vecchio ogni prezzo: ambra dopo 14 giorni, rosso dopo 60. I prezzi con più di 90
  giorni sono attenuati, in fondo all'elenco ed esclusi dalle stime finché ne esiste uno più recente.
- In modalità pagina, la dashboard passa da sola alla pagina Mining quando il sedile entra in modalità mining.

I prezzi sono segnalazioni della community raccolte da [UEX Corp](https://uexcorp.space), senza garanzia. Il
server scarica le tabelle dei prezzi per minerale e non invia mai a UEX dati della telemetria (vedi
[I tuoi dati](#i-tuoi-dati)). Avvia con `--no-market` per disattivare i prezzi della pagina.

## Avvio rapido (demo)

Serve solo Python 3.10 o successivo, senza altre dipendenze. I dati sono simulati, così si può provare la UI senza il gioco.

```powershell
python server.py --demo
```

Apri <http://127.0.0.1:8642>. In alto a sinistra compare **DEMO · LINKED**.

## Collegamento al gioco

1. **Dipendenze**

   ```powershell
   pip install -r requirements.txt
   ```

2. **File `.proto`.** Non sono inclusi nel repository: sono di CIG e si trovano nello Star Citizen SDK.

   - **Versione di riferimento:** il progetto è sviluppato e provato con lo **SDK `sc-5.0.4`**, che corrisponde
     alla versione del gioco **Alpha 5.0.4**. Lo scarichi qui: [`starcitizen-sdk-sc-5.0.4.zip`](https://github.com/cig-oss/starcitizen-sdk/releases/download/sc-5.0.4/starcitizen-sdk-sc-5.0.4.zip).
   - **Altre versioni del gioco:** usa la release dello SDK con lo stesso numero del tuo gioco, dalla
     [pagina delle release dello SDK](https://github.com/cig-oss/starcitizen-sdk/releases) (vedi anche la
     [pagina di download ufficiale](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/download/)).
     Campi e azioni possono cambiare da una release all'altra.

   Nello SDK estratto i file si trovano qui:

   ```text
   starcitizen-sdk-sc-5.0.4\
   └── crates\sc-telemetry-proto\proto\
       └── sc\game\telemetry\v1\
           ├── api.proto
           └── types.proto
   ```

   Copia l'intera cartella `sc` nella cartella [`proto/`](proto/) di questo progetto, mantenendo le sottocartelle:

   ```powershell
   Copy-Item -Recurse "<cartella dello SDK>\crates\sc-telemetry-proto\proto\sc" .\proto\
   ```

   Alla fine devi avere `proto\sc\game\telemetry\v1\api.proto` e `types.proto`. Il server li compila
   all'avvio in `_generated/`.

3. **Attiva la telemetria in gioco.** Vai in *Options › Comms, FOIP, VR & Head Tracking* e imposta:
   - **Game Telemetry**: `Yes` (obbligatoria);
   - **Game Telemetry Actions**: `Yes` per usare il pannello Commands;
   - **Game Telemetry Debug Info**: `Yes` per il pannello System / Network.

   Poi copia la **Game Telemetry Passphrase**.

   In alternativa, aggiungi queste righe a `StarCitizen\LIVE\user.cfg`:

   ```ini
   server.game.telemetry.enabled = 1
   server.game.telemetry.passphrase = LaTuaPassphrase
   server.game.telemetry.trigger.actions.enabled = 1
   server.game.telemetry.debug.displayinfo = 1
   ```

4. **Salva la passphrase** nel file `.passphrase` accanto a `server.py`, sulla prima riga.
   Le righe che iniziano con `#` sono ignorate. Il file è escluso da git.

   Il server rilegge il file a ogni riconnessione: se rigeneri la passphrase in gioco, aggiorna il file e
   salvalo, senza riavviare nulla.

5. **Avvia il server**

   ```powershell
   python server.py
   ```

   Ora in alto compare **LIVE · LINKED**.

   In alternativa puoi passare la passphrase con `--passphrase` o con la variabile d'ambiente
   `SC_TELEMETRY_PASSPHRASE`, che hanno la precedenza sul file. Il file però è più sicuro: la passphrase non
   finisce nella cronologia della shell.

> **Windows e percorsi lunghi.** Se `import grpc` fallisce con *"Nome del file o estensione troppo lunga"*,
> il progetto o il suo ambiente Python stanno in un percorso troppo lungo. Spostali in una cartella più vicina
> alla radice, per esempio `C:\dev\HoloPiP`.

### Opzioni

| Opzione | Default | |
|---|---|---|
| `--demo` | off | dati simulati, nessun gioco né dipendenze |
| `--passphrase-file` | `.passphrase` | file con la passphrase nella prima riga |
| `--passphrase` | `$SC_TELEMETRY_PASSPHRASE` | passphrase da riga di comando; ha la precedenza sul file |
| `--endpoint` | `127.0.0.1:2942` | indirizzo del servizio di telemetria |
| `--host` | `127.0.0.1` | interfaccia della pagina web; `0.0.0.0` per aprirla da un tablet in LAN |
| `--port` | `8642` | porta della pagina web |
| `--no-market` | spento | disattiva i prezzi della pagina Mining: nessuna richiesta a UEX Corp |

## Usarla da iPad o tablet

La dashboard è una pagina web: qualsiasi tablet o telefono sulla stessa rete di casa può aprirla. Provato su iPad
con il gioco 5.0.4.

1. **Avvia il server in ascolto sulla rete locale**

   ```powershell
   python server.py --host 0.0.0.0
   ```

2. **Trova l'indirizzo del PC**

   ```powershell
   Get-NetIPAddress -AddressFamily IPv4 | Where-Object PrefixOrigin -eq Dhcp
   ```

   Di solito è del tipo `192.168.1.x`.

3. **Apri la dashboard dal tablet:** `http://<IP-del-PC>:8642`.
   Spesso funziona anche il nome del PC: `http://<nome-del-PC>.local:8642`.

Il server legge sempre il gioco in locale su `127.0.0.1:2942`: verso la rete esce solo la pagina web.
Il servizio di telemetria del gioco può restare su *Local Only*.

### Se il tablet non si collega

- **Tipo di rete.** Su una rete *Pubblica*, Windows blocca le connessioni in entrata. Impostala come *Privata*
  da *Impostazioni › Rete e Internet › Ethernet (o Wi-Fi) › Tipo di profilo di rete*.
- **Firewall.** Al primo avvio con `--host 0.0.0.0` Windows chiede se consentire Python: accetta per le reti
  private. Se hai chiuso la finestra, aggiungi una regola in entrata per la porta TCP 8642, profilo Privato.
- **VPN.** Alcune VPN bloccano i dispositivi della rete di casa. Su NordVPN, per esempio, è l'opzione
  *Invisibilità sulla LAN*.
- **Stessa rete.** Il tablet deve essere sulla stessa rete del PC, non su una rete ospiti né sui dati mobili.

### Per usarlo come pannello fisso

- **Indirizzo stabile.** Fai una *prenotazione DHCP* per il PC sul router, così l'IP non cambia ai riavvii.
  Non serve un DNS.
- **Icona sulla schermata Home.** In Safari: *Condividi › Aggiungi alla schermata Home*.
- **Schermo sempre acceso.** Su iPad: *Impostazioni › Schermo e luminosità › Blocco automatico › Mai*.
  In alternativa usa *Accesso Guidato*, che blocca l'iPad sulla dashboard.
- **Layout.** Su un iPad in verticale i pannelli sono disposti su due colonne e si scorre la pagina.

> **Attenzione:** la dashboard non ha autenticazione. Con `--host 0.0.0.0` chiunque sulla stessa rete può
> aprirla **e inviare comandi al gioco**, come luci, carrello e porte. Usala così solo sulla rete di casa.
> Per tornare solo locale, riavvia senza `--host`.

## Problemi comuni

| Messaggio | Causa e soluzione |
|---|---|
| `UNAVAILABLE: …` | Il gioco è chiuso, la telemetria è spenta oppure un firewall blocca la porta 2942 in locale. |
| `UNAUTHENTICATED: …` | Copia di nuovo la passphrase nel file `.passphrase`: se la rigeneri in gioco, quella vecchia smette di funzionare. Il server si ricollega da solo. |
| `RESOURCE_EXHAUSTED: …` | Troppi tentativi con una passphrase sbagliata: il gioco blocca le chiamate per circa un secondo. |
| `Nessun .proto in …/proto` | Mancano i file dello SDK (passo 2). |
| Banner **NO SIGNAL** con il gioco collegato | Il flusso è fermo da più di 2 secondi, per esempio durante un caricamento. |
| Pannello **Commands** vuoto | *Game Telemetry Actions* è spenta. |
| Pannello **System / Network** vuoto | *Game Telemetry Debug Info* è spenta. |

## Documentazione

- [Architettura](docs/ARCHITECTURE.it.md): come funzionano server, flusso dati e frontend, e come estenderli.
- [API HTTP](docs/API.it.md): endpoint, formato degli eventi SSE, esempi in JavaScript, Python e PowerShell.
- [Dati di telemetria](docs/TELEMETRY.it.md): campi del frame usati dalla dashboard, con unità e valori.
- [Fankit RSI](docs/FANKIT.it.md): forma reale delle navi e loghi dei produttori, facoltativi e per uso personale.

## I tuoi dati

- **Cosa legge:** la telemetria che il gioco invia sul tuo PC: parametri vitali, posizione, nave, armi, saldo,
  handle del giocatore e, se le attivi, statistiche di debug.
- **Dove va:** solo alla pagina della dashboard, sul tuo PC o su un dispositivo della rete locale se avvii con
  `--host 0.0.0.0`. Nessun dato della telemetria viene inviato su internet, raccolto o condiviso.
- **Cosa conserva:** l'ultimo frame e gli ultimi 50 eventi, solo in memoria. Su disco non scrive nulla, a parte
  il tuo file `.passphrase`. Quando fermi il server sparisce tutto.
- **Richieste esterne:** la pagina scarica Bootstrap da `cdn.jsdelivr.net` e i font da Google Fonts, quindi
  questi servizi vedono il tuo indirizzo IP. A loro non arriva nessun dato di telemetria.
- **Prezzi dei minerali:** per la pagina Mining il server scarica le tabelle pubbliche dei prezzi dall'API di
  UEX Corp (`api.uexcorp.uk`), le tiene in memoria fino a 30 minuti e le filtra sul tuo PC. UEX vede il tuo
  indirizzo IP e quale minerale consulti, mai posizione, handle, carico o altri dati della telemetria. L'elenco
  del carico resta nel browser. `--no-market` disattiva queste richieste.
- **Comandi:** la dashboard invia un comando al gioco solo quando clicchi il suo pulsante. Gli aggiornamenti
  della telemetria non fanno mai partire un comando da soli.

## Supporto

Per segnalare un problema o fare una domanda apri una
[issue su GitHub](https://github.com/Ganjy92/HoloPiP/issues). Non incollare la passphrase né
screenshot che la mostrano.

## Sicurezza e uso consentito

- Il servizio di telemetria del gioco **non è cifrato**: lascialo su *Local Only*. Il nostro server lo legge
  comunque in locale.
- La dashboard **non ha autenticazione**. Con `--host 0.0.0.0` chiunque sulla stessa rete può leggere i dati
  **e inviare comandi al gioco**: fallo solo su reti fidate.
- Il server blocca gli altri siti aperti nel tuo browser: rifiuta le richieste con un header `Host` che non sia
  un indirizzo IP, `localhost` o un nome locale (contro il DNS rebinding), e i comandi che non arrivano dalla
  pagina stessa (contro il CSRF).
- La passphrase sta nel file `.passphrase`, escluso da git. Non pubblicarla e non incollarla in issue o screenshot.
- I comandi sono limitati dal gioco: inviali solo su azione dell'utente, mai in ciclo o a tempo.
- CIG consente la telemetria per integrazioni hardware e app di supporto. Non va usata per automatizzare il
  gameplay o ottenere vantaggi sleali.
- Se modifichi o ridistribuisci questo strumento, valgono anche per te gli
  [Star Citizen Developer Terms](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/download/)
  inclusi nello SDK: solo uso gratuito e non commerciale, nome e grafica tuoi, e l'avviso "non ufficiale e
  indipendente" riportato sopra.
- L'API può cambiare a ogni release del gioco, senza garanzia di compatibilità: aggiorna i `.proto` dello SDK
  quando esce una nuova versione.

## Licenza

Il codice di questo repository è rilasciato con [licenza MIT](LICENSE): chiunque può usarlo, modificarlo e
condividerlo.

La licenza copre solo il codice scritto per questo progetto. Star Citizen, la sua API di telemetria, i file
`.proto` dello SDK e tutti i nomi e loghi collegati appartengono a Cloud Imperium Games e non sono inclusi né
concessi qui. Se usi questo strumento con il gioco, o ne pubblichi una versione modificata, devi rispettare anche
gli [Star Citizen Developer Terms](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/download/). In breve:

- deve restare gratuito: niente costi, pubblicità, sponsorizzazioni o paywall;
- usa nome e grafica tuoi, senza nomi o loghi di CIG;
- indica che è non ufficiale e indipendente, né approvato né supportato da RSI o CIG;
- invia comandi al gioco solo quando il giocatore li attiva volontariamente, mai per automatizzare il gameplay.
