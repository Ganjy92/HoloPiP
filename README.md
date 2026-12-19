# SC Telemetry · PiP

Server Python locale + dashboard Bootstrap in stile PiP/MFD per la **Game Telemetry** di Star Citizen (Alpha 5.0, SDK 5.0.x).

```
gioco (gRPC 127.0.0.1:2942, 20 Hz)  ──►  server.py  ──SSE──►  browser http://127.0.0.1:8642
                                         ◄── POST /api/action (TriggerGameAction)
```

## Demo (senza gioco, nessuna dipendenza)
    python server.py --demo

## Live
1. `pip install -r requirements.txt`
2. Scarica lo SDK (`starcitizen-sdk-sc-5.0.x.zip`) da
   https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/download/ e copia i file `.proto` in `./proto`
   (mantenendo le sottocartelle). Vengono compilati all'avvio in `./_generated`.
3. In gioco: *Options › Comms, FOIP, VR & Head Tracking* › **Game Telemetry = Yes**
   (facoltativi: *Game Telemetry Actions* per i comandi, *Debug Info* per FPS/ping/shard).
   Copia la **Game Telemetry Passphrase**.
4. `python server.py --passphrase <PASSPHRASE>` (o variabile `SC_TELEMETRY_PASSPHRASE`)

Per un tablet in LAN: `--host 0.0.0.0` (attenzione: la pagina permette di inviare azioni al gioco).

## API
| Metodo | Path | |
|---|---|---|
| GET | `/api/stream` | Server-Sent Events: `{type:"frame"|"status", data}` |
| GET | `/api/state` | ultimo frame + stato + ultimi eventi |
| GET | `/api/actions` | `ListTriggerableActions` |
| POST | `/api/action` | `{"action_name": "v_deploy_landing_system", "hold_ms": 1500?}` |

Il JSON dei frame usa i nomi del proto (`vehicle.state.flight.instruments.speed`, …); enum come stringhe, int64 come stringhe.
In demo le azioni sono un elenco d'esempio; in live arrivano dal gioco. Le azioni sono rate-limited dal gioco: usale solo su input dell'utente.
