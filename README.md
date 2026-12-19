# StarCitizen-PyDeck

Dashboard locale per la **Game Telemetry** di Star Citizen: un piccolo server Python legge i dati che il gioco
espone in tempo reale e li mostra in una pagina web in stile PiP/MFD, da tenere su un secondo monitor, un
tablet o un pannello del simpit. Dalla stessa pagina si possono inviare al gioco i comandi non di combattimento
(carrello, luci, master mode, porte…).

![Dashboard in modalità demo](docs/img/dashboard.jpg)

> Progetto amatoriale e non ufficiale, non affiliato a Cloud Imperium Games.
> Si basa sul [Telemetry API](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/)
> pubblicato con l'Alpha 5.0 ([annuncio](https://robertsspaceindustries.com/en/comm-link/transmission/21500-Introducing-Telemetry-StarDeck)).

## Cosa mostra

| Pannello | Dati |
|---|---|
| **Biometrics** | salute, ossigeno, fame, sete, temperatura corporea, battito (con tracciato), gravità, pressione, temperatura esterna, radiazioni, atmosfera respirabile, intossicazione |
| **Location** | gerarchia (sistema › pianeta › luogo), giurisdizione, zona di armistizio, CrimeStat, saldo aUEC, ruolo nell'equipaggio |
| **Tracked contract** | titolo, committente, obiettivo corrente, avanzamento, tempo rimasto |
| **Vehicle** | nome e costruttore, master mode, modalità operatore, scudi per faccia, scafo, idrogeno, carburante quantum, luci, porte, pannello delle 10 spie di allarme |
| **Flight instruments** | bussola, velocità (in *c* durante il quantum), G attuali e di picco, quota, radar altimetro, variometro, densità atmosferica, carrello, VTOL, boost, stato degli assist IFCS |
| **Quantum drive** | stato, destinazione, ETA, distanza, spool, calibrazione |
| **Weapons** | gruppo attivo, stato di ogni arma, flare e chaff |
| **Power** | stato dei gruppi di alimentazione |
| **Commands** | elenco delle azioni attivabili, con filtro; *Shift+clic* tiene premute quelle "holdable" |
| **Event log** | spawn, morte, a terra, entrata e uscita dal sedile |
| **System / Network** | FPS, frame time, GPU, VRAM, ping, perdita pacchetti, banda, prestazioni del server, shard |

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

2. **File `.proto`.** Scarica lo Star Citizen SDK della tua versione del gioco da
   <https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/download/> e copia i file `.proto` nella cartella
   [`proto/`](proto/), mantenendo le sottocartelle. Il server li compila all'avvio in `_generated/`.
   Non sono inclusi nel repository: sono di CIG e cambiano a ogni release del gioco.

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
> alla radice, per esempio `C:\dev\StarCitizen-PyDeck`.

### Opzioni

| Opzione | Default | |
|---|---|---|
| `--demo` | off | dati simulati, nessun gioco né dipendenze |
| `--passphrase-file` | `.passphrase` | file con la passphrase nella prima riga |
| `--passphrase` | `$SC_TELEMETRY_PASSPHRASE` | passphrase da riga di comando; ha la precedenza sul file |
| `--endpoint` | `127.0.0.1:2942` | indirizzo del servizio di telemetria |
| `--host` | `127.0.0.1` | interfaccia della pagina web; `0.0.0.0` per aprirla da un tablet in LAN |
| `--port` | `8642` | porta della pagina web |

## Problemi comuni

| Messaggio | Causa e soluzione |
|---|---|
| `UNAVAILABLE: gioco non avviato o Game Telemetry = No` | Il gioco è chiuso, la telemetria è spenta oppure un firewall blocca la porta 2942 in locale. |
| `UNAUTHENTICATED: passphrase errata o rigenerata` | Copia di nuovo la passphrase nel file `.passphrase`: se la rigeneri in gioco, quella vecchia smette di funzionare. Il server si ricollega da solo. |
| `RESOURCE_EXHAUSTED` | Troppi tentativi con una passphrase sbagliata: il gioco blocca le chiamate per circa un secondo. |
| `Nessun .proto in …/proto` | Mancano i file dello SDK (passo 2). |
| Banner **NO SIGNAL** con il gioco collegato | Il flusso è fermo da più di 2 secondi, per esempio durante un caricamento. |
| Pannello **Commands** vuoto | *Game Telemetry Actions* è spenta. |
| Pannello **System / Network** vuoto | *Game Telemetry Debug Info* è spenta. |

## Documentazione

- [Architettura](docs/ARCHITECTURE.md): come funzionano server, flusso dati e frontend, e come estenderli.
- [API HTTP](docs/API.md): endpoint, formato degli eventi SSE, esempi `curl` e PowerShell.
- [Dati di telemetria](docs/TELEMETRY.md): campi del frame usati dalla dashboard, con unità e valori.

## Sicurezza e uso consentito

- Il servizio di telemetria del gioco **non è cifrato**. Con `--host 0.0.0.0` chiunque sulla stessa rete può
  leggere i dati **e inviare comandi al gioco** dalla dashboard: fallo solo su reti fidate.
- I comandi sono limitati dal gioco: inviali solo su azione dell'utente, mai in ciclo o a tempo.
- CIG consente la telemetria per integrazioni hardware e app di supporto. Non va usata per automatizzare il
  gameplay o ottenere vantaggi sleali.
- L'API può cambiare a ogni release del gioco, senza garanzia di compatibilità: aggiorna i `.proto` dello SDK
  quando esce una nuova versione.
