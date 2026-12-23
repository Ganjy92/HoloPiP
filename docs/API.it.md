# API HTTP

[English](API.md) · **Italiano**

Base URL: `http://127.0.0.1:8642`. Puoi cambiarla con `--host` e `--port`.
Le risposte sono in JSON e non c'è autenticazione: la pagina ascolta solo in locale, salvo `--host 0.0.0.0`.

Ogni richiesta deve usare come host un indirizzo IP, `localhost`, un nome `.local` o il nome del PC. Con
qualsiasi altro header `Host` la risposta è `403`: così si blocca il DNS rebinding dai siti aperti nel browser.

| Metodo | Path | Descrizione |
|---|---|---|
| GET | `/` | dashboard |
| GET | `/api/stream` | flusso in tempo reale (Server-Sent Events) |
| GET | `/api/state` | istantanea: stato, ultimo frame, ultimi eventi |
| GET | `/api/actions` | azioni che si possono inviare al gioco |
| GET | `/api/brands` | loghi dei produttori trovati in `static/brands/` |
| GET | `/api/ships` | wireframe delle navi trovati in `static/ships/` |
| POST | `/api/action` | invia un'azione al gioco |

## `GET /api/stream`

`Content-Type: text/event-stream`. Ogni messaggio è una riga `data:` con un oggetto JSON:

```json
{"type": "status", "data": {"mode": "live", "connected": true, "error": null, "endpoint": "127.0.0.1:2942"}}
{"type": "frame",  "data": { "header": {…}, "game": {…}, "actor": {…}, "vehicle": {…}, "weapons": {…}, "events": {…} }}
```

- `status` arriva subito alla connessione e poi a ogni cambio di stato: connesso, errore, riconnessione.
  `mode` vale `demo` o `live`.
- `frame` è il `TelemetryStreamResponse` del gioco convertito in JSON, a circa 20 Hz. La struttura è descritta in
  [TELEMETRY.it.md](TELEMETRY.it.md).

Esempio in JavaScript:

```js
const es = new EventSource("http://127.0.0.1:8642/api/stream");
es.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.type === "frame") console.log(msg.data.vehicle?.state?.shields?.level);
};
```

Esempio in Python, solo con la libreria standard:

```python
import json, urllib.request
with urllib.request.urlopen("http://127.0.0.1:8642/api/stream") as r:
    for line in r:
        if line.startswith(b"data: "):
            msg = json.loads(line[6:])
            if msg["type"] == "frame":
                v = msg["data"].get("vehicle", {}).get("state", {})
                print(v.get("name"), v.get("flight", {}).get("instruments", {}).get("speed"))
```

## `GET /api/state`

```json
{
  "status": {"mode": "live", "connected": true, "error": null, "endpoint": "127.0.0.1:2942"},
  "frame":  { … ultimo frame, null se non ne è ancora arrivato nessuno … },
  "events": [ {"t": 1797700000.12, "type": "GAME_EVENT_TYPE_ACTOR_ENTER_SEAT"}, … ]
}
```

`events` contiene gli ultimi 50 eventi; `t` è il timestamp Unix in secondi del server.

```powershell
(Invoke-RestMethod http://127.0.0.1:8642/api/state).frame.actor.vitals.heart_rate
```

## `GET /api/actions`

```json
{"actions": [
  {"action_name": "v_deploy_landing_system", "category": "…", "holdable": false},
  {"action_name": "v_invoke_ping", "category": "…", "holdable": true}
]}
```

In live, l'elenco arriva da `ListTriggerableActions` del gioco. Se il gioco non risponde, la risposta è
`502` con `{"error": "…", "actions": []}`.

## `GET /api/brands`

```json
{"files": ["aegis.svg", "drake-interplanetary.png"]}
```

I file immagine di `static/brands/` con nome in lettere minuscole, cifre e trattini ed estensione `.png`, `.jpg`,
`.jpeg`, `.webp` o `.svg`. La pagina li carica da `/brands/<file>`.

## `GET /api/ships`

```json
{"files": ["aegis-sabre.json", "drake-cutlass-black.json"]}
```

I file `.json` di `static/ships/`, scritti da `tools/fankit_import.py` (vedi [FANKIT.it.md](FANKIT.it.md)).
Vuoto se non hai importato nulla. Ogni file ha `v` (coordinate dei vertici, x y z di seguito, muso verso +z) ed
`e` (coppie di indici dei vertici, una per linea).

## `GET /api/market/ores`, `/api/market/sell`, `/api/market/refine`

Dati della pagina Mining, presi dalla [API di UEX Corp](https://uexcorp.space/api/documentation/). Il server
tiene in cache le risposte di UEX (prezzi 30 minuti, elenco dei minerali 1 ora, raffinerie 1 giorno) e, se UEX
non risponde, usa l'ultima copia valida. Con `--no-market` tutti e tre rispondono `404`.

- `GET /api/market/ores`: minerali estraibili, ciascuno con il prodotto raffinato corrispondente, se esiste.

  ```json
  {"ores": [{"id": 59, "name": "Quantainium (Raw)", "code": "…", "refined_id": 58, "refined_name": "Quantainium"}]}
  ```

- `GET /api/market/sell?id=59`: terminali che comprano il minerale grezzo e, se si può raffinare, il prodotto
  raffinato. Le righe sono ordinate dal prezzo più alto. `price` è in aUEC per SCU e `updated` è un timestamp Unix.

  ```json
  {"ore": {…}, "raw": [{"terminal": "…", "system": "Stanton", "place": "Stanton · MicroTech · …",
   "price": 55000, "avg_week": 0, "updated": 1795986981}], "refined": [ … ]}
  ```

- `GET /api/market/refine?id=59`: bonus di resa di ogni raffineria per il minerale (`bonus` in %) e i metodi di
  raffinazione, con `yield`, `cost` e `speed` valutati da 1 a 3.

Errori: `400` se `id` non è un numero, `404` per un minerale sconosciuto, `502` se UEX non risponde e non c'è
niente in cache.

## `POST /api/action`

Body:

```json
{"action_name": "v_deploy_landing_system"}
{"action_name": "v_invoke_ping", "hold_ms": 1500}
```

`hold_ms` è facoltativo e vale solo per le azioni `holdable`; è limitato a 10 secondi.

Regole della richiesta, che proteggono dal CSRF degli altri siti:

| Requisito | Altrimenti |
|---|---|
| `Content-Type: application/json` | `415` |
| `Origin`, se presente, uguale all'`Host` (la richiesta arriva dalla dashboard stessa) | `403` |
| body di al massimo 4 KB | `400` |

Gli script che non inviano `Origin`, come `curl` o PowerShell, funzionano purché usino `application/json`.

Risposta:

```json
{"status": "TRIGGER_GAME_ACTION_STATUS_OK", "message": ""}
```

| `status` | Significato |
|---|---|
| `…_OK` | azione eseguita |
| `…_UNKNOWN_ACTION` | nome inesistente |
| `…_MAP_INACTIVE` | azione non disponibile nella situazione attuale, per esempio un comando della nave mentre sei a piedi |
| `…_RATE_LIMITED` | inviata troppo di recente, oppure un "hold" è ancora in corso |
| `…_HOLD_NOT_ALLOWED` | `hold_ms` usato su un'azione che non si può tenere premuta |
| `…_FILTERED` | il gioco la blocca in questo momento: menu, cutscene, pilota a terra |
| `…_FAILED` | errore generico |

Se il server non raggiunge il gioco, la risposta è `502` con `{"status": "ERROR", "message": "…"}`.

```powershell
Invoke-RestMethod -Method Post http://127.0.0.1:8642/api/action -ContentType application/json -Body '{"action_name":"v_deploy_landing_system"}'
```

> Il gioco limita molto la frequenza delle azioni. Inviale solo in risposta a un'azione dell'utente, per
> esempio la pressione di un tasto, mai in ciclo.
