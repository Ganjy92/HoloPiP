# HTTP API

**English** · [Italiano](API.it.md)

Base URL: `http://127.0.0.1:8642`. You can change it with `--host` and `--port`.
Responses are JSON and there is no authentication: the page only listens locally, unless you use `--host 0.0.0.0`.

Every request must use an IP address, `localhost`, a `.local` name or the PC's name as its host. Any other
`Host` header gets `403`: this blocks DNS rebinding from websites open in your browser.

| Method | Path | Description |
|---|---|---|
| GET | `/` | dashboard |
| GET | `/api/stream` | real-time stream (Server-Sent Events) |
| GET | `/api/state` | snapshot: status, latest frame, latest events |
| GET | `/api/actions` | actions you can send to the game |
| GET | `/api/brands` | manufacturer logos found in `static/brands/` |
| GET | `/api/ships` | ship wireframes found in `static/ships/` |
| POST | `/api/action` | send an action to the game |

## `GET /api/stream`

`Content-Type: text/event-stream`. Each message is a `data:` line holding a JSON object:

```json
{"type": "status", "data": {"mode": "live", "connected": true, "error": null, "endpoint": "127.0.0.1:2942"}}
{"type": "frame",  "data": { "header": {…}, "game": {…}, "actor": {…}, "vehicle": {…}, "weapons": {…}, "events": {…} }}
```

- `status` arrives as soon as you connect, then on every status change: connected, error, reconnecting.
  `mode` is `demo` or `live`.
- `frame` is the game's `TelemetryStreamResponse` converted to JSON, at about 20 Hz. Its structure is described
  in [TELEMETRY.md](TELEMETRY.md).

JavaScript example:

```js
const es = new EventSource("http://127.0.0.1:8642/api/stream");
es.onmessage = (e) => {
  const msg = JSON.parse(e.data);
  if (msg.type === "frame") console.log(msg.data.vehicle?.state?.shields?.level);
};
```

Python example, standard library only:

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
  "frame":  { … latest frame, null if none has arrived yet … },
  "events": [ {"t": 1797700000.12, "type": "GAME_EVENT_TYPE_ACTOR_ENTER_SEAT"}, … ]
}
```

`events` holds the last 50 events; `t` is the server's Unix timestamp in seconds.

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

In live mode the list comes from the game's `ListTriggerableActions`. If the game doesn't respond, the response
is `502` with `{"error": "…", "actions": []}`.

## `GET /api/brands`

```json
{"files": ["aegis.svg", "drake-interplanetary.png"]}
```

The image files in `static/brands/` whose names are lower case letters, digits and dashes, with a `.png`, `.jpg`,
`.jpeg`, `.webp` or `.svg` extension. The page loads them from `/brands/<file>`.

## `GET /api/ships`

```json
{"files": ["aegis-sabre.json", "drake-cutlass-black.json"]}
```

The `.json` files in `static/ships/`, written by `tools/fankit_import.py` (see [FANKIT.md](FANKIT.md)). Empty
when you haven't imported anything. Each file has `v` (vertex coordinates, x y z in a row, nose towards +z) and
`e` (pairs of vertex indices, one per line).

## `GET /api/market/ores`, `/api/market/sell`, `/api/market/refine`

Data for the Mining page, from the [UEX Corp API](https://uexcorp.space/api/documentation/). The server caches
UEX responses (prices 30 minutes, ore list 1 hour, refineries 1 day) and serves the last good copy if UEX is
unreachable. With `--no-market` all three return `404`.

- `GET /api/market/ores`: mineable ores, each with its refined counterpart if there is one.

  ```json
  {"ores": [{"id": 59, "name": "Quantainium (Raw)", "code": "…", "refined_id": 58, "refined_name": "Quantainium"}]}
  ```

- `GET /api/market/sell?id=59`: terminals that buy the ore raw and, if it can be refined, the refined product.
  Rows are sorted by price, highest first. `price` is in aUEC per SCU and `updated` is a Unix timestamp.

  ```json
  {"ore": {…}, "raw": [{"terminal": "…", "system": "Stanton", "place": "Stanton · MicroTech · …",
   "price": 55000, "avg_week": 0, "updated": 1795986981}], "refined": [ … ]}
  ```

- `GET /api/market/refine?id=59`: yield bonus per refinery for the ore (`bonus` in %) and the refining methods,
  with `yield`, `cost` and `speed` rated from 1 to 3.

Errors: `400` if `id` is not a number, `404` for an unknown ore, `502` if UEX is unreachable and nothing is cached.

## `POST /api/action`

Body:

```json
{"action_name": "v_deploy_landing_system"}
{"action_name": "v_invoke_ping", "hold_ms": 1500}
```

`hold_ms` is optional and only applies to `holdable` actions; it is capped at 10 seconds.

Request rules, which protect against CSRF from other websites:

| Requirement | Otherwise |
|---|---|
| `Content-Type: application/json` | `415` |
| `Origin`, if present, matches the `Host` (the request comes from the dashboard itself) | `403` |
| body of 4 KB at most | `400` |

Scripts that send no `Origin`, such as `curl` or PowerShell, work as long as they send `application/json`.

Response:

```json
{"status": "TRIGGER_GAME_ACTION_STATUS_OK", "message": ""}
```

| `status` | Meaning |
|---|---|
| `…_OK` | action performed |
| `…_UNKNOWN_ACTION` | no action with that name |
| `…_MAP_INACTIVE` | not available in the current situation, for example a ship command while on foot |
| `…_RATE_LIMITED` | sent too recently, or a hold is still in progress |
| `…_HOLD_NOT_ALLOWED` | `hold_ms` used on an action that can't be held |
| `…_FILTERED` | the game is blocking it right now: menu, cutscene, pilot downed |
| `…_FAILED` | generic error |

If the server can't reach the game, the response is `502` with `{"status": "ERROR", "message": "…"}`.

```powershell
Invoke-RestMethod -Method Post http://127.0.0.1:8642/api/action -ContentType application/json -Body '{"action_name":"v_deploy_landing_system"}'
```

> The game strictly rate-limits actions. Send them only in response to something the user does, such as
> pressing a button, never in a loop.
