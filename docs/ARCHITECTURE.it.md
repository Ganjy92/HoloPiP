# Architettura

[English](ARCHITECTURE.md) · **Italiano**

```
┌──────────────┐  gRPC, 20 Hz       ┌───────────────────────── server.py ─────────────────────────┐
│ Star Citizen │ ─TelemetryStream─► │ LiveSource ──► Hub (ultimo frame, eventi, iscritti SSE)     │
│  client      │ ◄─TriggerGameAction│ DemoSource ─┘        │                                       │
│ 127.0.0.1:   │                    │                      ▼                                       │
│   2942       │                    │ ThreadingHTTPServer: static/, /api/stream, /api/action, …    │
└──────────────┘                    └───────────────────────────┬──────────────────────────────────┘
                                                                │ HTTP + Server-Sent Events
                                                                ▼
                                                   browser: static/index.html + app.js
```

Il progetto usa solo la libreria standard di Python, più `grpcio` e `protobuf` per la modalità live.
Non ci sono framework web né build del frontend.

## File

| File | Ruolo |
|---|---|
| `server.py` | sorgenti dati (live e demo), hub, server HTTP, tramite verso i prezzi di UEX Corp (`Market`) |
| `static/index.html` | struttura dei pannelli (Bootstrap 5.3 da CDN) |
| `static/style.css` | tema PiP/MFD: colori, pannelli ad angoli tagliati, barre, spie, bussola |
| `static/app.js` | connessione SSE, rendering dei pannelli, pannello comandi, modalità pagina, pagina Mining, loghi dei produttori |
| `static/ship3d.js` | modellino 3D della nave su canvas, disegnato a mano senza librerie |
| `static/brands/` | loghi dei produttori aggiunti dall'utente (esclusi da git) |
| `static/ships/` | wireframe delle navi convertiti dal Fankit RSI (esclusi da git) |
| `tools/fankit_import.py` | legge i modelli OpenCTM del Fankit e scrive `static/ships/`, copia i loghi ([FANKIT.it.md](FANKIT.it.md)) |
| `proto/` | `.proto` dello SDK, da copiare a mano (esclusi da git) |
| `_generated/` | codice Python generato da `protoc` all'avvio (escluso da git) |
| `.passphrase` | passphrase del gioco (esclusa da git) |

## Server

### Sorgenti dati

Le due sorgenti hanno la stessa interfaccia: `start()`, `list_actions()` e `trigger(action_name, hold_ms)`.

**`LiveSource`**
1. Compila con `grpc_tools.protoc` tutti i `.proto` trovati in `proto/`, cartelle incluse, dentro `_generated/`.
2. Cerca tra i moduli `*_pb2_grpc` quello che contiene `GameTelemetryServiceStub`, quindi non dipende dal nome
   dei file dello SDK.
3. Apre `TelemetryStream` con l'header `authorization: Bearer <passphrase>` e converte ogni frame in un dict
   con `MessageToDict(preserving_proto_field_name=True)`.
4. Se il flusso cade si ricollega con un'attesa crescente fino a 10 secondi, e traduce i codici gRPC più comuni
   in messaggi leggibili.
5. Se la passphrase viene da file, rilegge il file prima di ogni riconnessione: dopo una rigenerazione in gioco
   basta aggiornarlo.

**`DemoSource`** genera 20 frame al secondo con la stessa forma JSON del live:
- un ciclo di quantum di 90 secondi (aligning, traveling, cooldown, idle);
- un colpo sugli scudi frontali ogni 23 secondi, che accende le spie SHLD e HIT;
- salute dello scafo che scende e risale lentamente, un allarme di raffreddamento ogni minuto, armi spente in NAV;
- fame e sete che calano nel tempo;
- alcuni comandi che cambiano davvero lo stato: carrello, luci e master mode.

### Hub

Tiene l'ultimo frame e gli ultimi 50 eventi, e inoltra ogni messaggio a tutti i client SSE.
Ogni client ha una coda di 4 messaggi: se un browser è lento, il frame più vecchio viene scartato e il server
non resta mai bloccato.

### HTTP

`ThreadingHTTPServer` serve i file di `static/` e gli endpoint descritti in [API.it.md](API.it.md).
I file statici sono inviati con `Cache-Control: no-cache`, così un normale ricaricamento mostra gli aggiornamenti.
Ogni connessione SSE occupa un thread; se non arrivano frame, il server manda un commento `: ping` ogni 5 secondi
per tenere aperta la connessione.

## Frontend

- `EventSource('/api/stream')` riceve i messaggi `status` e `frame`.
- I frame sono salvati in `latest`; un timer di 50 ms ridisegna la pagina solo se è arrivato un frame nuovo.
  Si usa un timer invece di `requestAnimationFrame`, che si ferma quando la pagina non è visibile.
- Ogni pannello ha la sua funzione `renderX(parte_del_frame)`. Le parti che mancano dal frame (per esempio
  `vehicle` quando si è a piedi) azzerano il pannello.
- Il contratto tracciato arriva completo una sola volta per revisione, quindi `app.js` tiene in cache l'ultimo
  `details` ricevuto.
- Il pannello comandi raggruppa le azioni per `category`, come elenco o come pagine PiP (una categoria per
  pagina, con navigazione da tastiera e swipe). La vista scelta resta salvata in `localStorage` come `holopip.actView`.
- La modalità pagina mostra una sola `section.pip` per volta: righe e colonne della griglia diventano
  `display: contents` e il pannello attivo viene ingrandito con `zoom`. Modalità e pagina sono salvate come
  `holopip.pageMode` e `holopip.page`. I tasti dei comandi agiscono solo se il pannello Commands è visibile.
- Se non arrivano frame da più di 2 secondi, o la connessione è persa, compare il banner **NO SIGNAL**.

### Tema

Le variabili CSS sono in `:root` di `style.css`: `--holo` (ciano), `--amber`, `--red`, `--green`, `--cut`
(dimensione del taglio degli angoli). Per cambiare palette basta modificare queste.

## Come estenderlo

**Aggiungere un dato a un pannello esistente**
1. Trova il campo in [TELEMETRY.it.md](TELEMETRY.it.md) o nell'[API reference](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/api/sc-game-telemetry-v1/).
2. Aggiungi l'elemento in `index.html`, per esempio
   `<div class="cell"><div class="lbl">NOME</div><div id="x-campo" class="val">—</div></div>`.
3. Aggiornalo nella funzione `renderX` corrispondente in `app.js`, con `setText('x-campo', …)`.
4. Se vuoi vederlo anche in demo, aggiungi il campo in `DemoSource._frame()`.

**Aggiungere un pannello:** copia un blocco `<section class="pip" data-title="…">`, scrivi una funzione
`renderX` e chiamala da `render()`.

**Usare i dati da un altro programma**, per esempio Arduino, OBS o uno script: leggi `/api/stream` o
`/api/state` (vedi [API.it.md](API.it.md)), senza dover gestire gRPC.

## Limiti noti

- Modalità live provata con il gioco 5.0.4: menu principale, a piedi e ai comandi di una nave atterrata.
  Dashboard aperta anche da iPad in rete locale.
  Non sono ancora stati visti dal vivo il quantum in corso, il volo in atmosfera, i contratti, le torrette e
  l'invio di un comando al gioco.
- La dashboard non ha autenticazione: con `--host 0.0.0.0` è aperta a tutta la rete locale.
- Non c'è un layout dedicato ai tablet: su iPad in verticale si scorre la pagina.
- I messaggi del server e alcune etichette della pagina sono in italiano.
- `force_feedback` e `turret` non sono mostrati: il primo il gioco non lo invia ancora, il secondo contiene un
  solo flag.
- In demo i comandi sono un elenco d'esempio; in live l'elenco arriva da `ListTriggerableActions`.
