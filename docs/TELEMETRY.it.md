# Dati di telemetria

[English](TELEMETRY.md) · **Italiano**

Riassunto dei campi del frame `TelemetryStreamResponse` (pacchetto `sc.game.telemetry.v1`, SDK 5.0.x) come
arrivano in JSON da `/api/stream`. Il riferimento completo e aggiornato è
l'[API reference ufficiale](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/api/sc-game-telemetry-v1/).

## Regole del JSON

- I nomi sono quelli del proto, in `snake_case`.
- Gli **enum** sono stringhe, per esempio `"QUANTUM_TRAVEL_STATE_TRAVELING"`.
- Gli **int64/uint64** sono stringhe: `header.sequence`, `game_time_unix_ms`, `uec_balance`, `ends_at_unix_ms`…
  Convertili con `Number()` o `int()`.
- I campi `optional` non impostati **mancano** dal JSON. Gli altri sono sempre presenti, con il valore di
  default se non impostati.
- I rapporti (`*_ratio`, `level`, `hydrogen_fuel`…) vanno da 0.0 a 1.0.

## Differenze osservate nel gioco 5.0.4

Cose viste dal vivo che la documentazione non dice, o dice in modo diverso:

- **Scale dei Gauge diverse.** `vitals.oxygen` va da 0 a 1 (`max: 1.0`), mentre `health`, `hunger` e `thirst`
  vanno da 0 a 100. Usa sempre `current / max`. `body_temperature` ha `max: 100`.
- **Nomi delle armi.** `weapons[].name` è il nome interno seguito dall'ID dell'entità, per esempio
  `ASAD_DistortionRepeater_S3_1001708676832`, non un nome leggibile. Anche `seat_name` è un nome interno.
- **Orologio nel menu.** Nel menu principale `header.game_time_unix_ms` non è ancora sincronizzato col server:
  è un numero piccolo, non una data.
- **`preset_name`** può essere vuoto: usa `preset_index`.
- **I campi `*_UNSPECIFIED`** arrivano, per esempio `crew_role` quando sei a piedi.
- **Comandi.** `ListTriggerableActions` restituisce circa 190 azioni in 17 categorie, tra cui
  `spaceship_weapons`. I nomi delle categorie sono stringhe come `spaceship_movement`, `seat_general`,
  `player_emotes`.

## Quando una parte è presente

| Parte | Presente quando |
|---|---|
| `header` | sempre |
| `game` | sempre, anche nei menu |
| `actor` | esiste un giocatore locale (manca nel menu principale) |
| `vehicle` | sei ai comandi di un veicolo |
| `weapons` | hai il controllo delle armi |
| `turret` | stai usando una torretta con equipaggio |
| `events` | è successo qualcosa dall'ultimo frame |
| `force_feedback` | non ancora inviato dal gioco |

Il valore `header.sequence` cresce di 1 a ogni frame: se resta fermo con la connessione aperta, il flusso è
bloccato.

## `header` e `game`

| Campo | Tipo | Note |
|---|---|---|
| `header.sequence` | uint64 | contatore dei frame |
| `header.game_time_unix_ms` | int64 | orologio del gioco sincronizzato col server, in ms UTC |
| `game.state` | enum `GAME_STATE_*` | `FRONT_END`, `LOADING`, `IN_GAME` |
| `game.menu_open` | bool | menu di pausa aperto |
| `game.game_mode` | string | es. `SC_Default`, `EA_Duel` |
| `game.debug` | optional | solo con *Debug Info* attivo, aggiornato circa ogni secondo |
| `game.debug.fps`, `frame_time_ms`, `main_thread_ms`, `render_thread_ms`, `gpu_ms` | float | prestazioni del client |
| `game.debug.vram.used_mb` / `budget_mb` | uint32 | MiB |
| `game.debug.network.ping_ms`, `packet_loss_percent`, `bits_per_second_in/out` | | connessione al server |
| `game.debug.server.fps`, `min/max_frame_time_ms`, `hitch_count` | | prestazioni del server |
| `game.debug.shard_id`, `shard_name` | optional string | shard a cui sei collegato |

## `actor`

| Campo | Tipo | Note |
|---|---|---|
| `vitals.health` / `oxygen` / `hunger` / `thirst` | Gauge `{current, max}` | |
| `vitals.body_temperature` | Gauge | °C |
| `vitals.heart_rate` | float | battiti al minuto |
| `vitals.gravity` | float | in g (1.0 = gravità terrestre) |
| `vitals.pressure` | float | atmosfere |
| `vitals.intoxication_level` | int | da 0 (sobrio) a 3 (overdose) |
| `state.locomotion` | enum | `ON_FOOT`, `EVA`, `SEATED` |
| `state.crew_role` | enum | `PILOT`, `GUNNER`, `CREW` (solo da seduto) |
| `state.operator_mode` | optional enum | `FLIGHT`, `COMBAT`, `TURRET`, `MISSILE`, `SCANNING`, `MINING`, `QUANTUM_NAVIGATION`, `REFUEL`, `SALVAGE`… |
| `state.seat_name` | string | |
| `state.uec_balance` | int64 (stringa) | |
| `state.player_name` | string | vuoto finché il server non lo invia |
| `state.crime_stat` | uint32 | 0 se pulito |
| `state.location.hierarchy[]` | `{id, display_name}` | dal più esterno: sistema, pianeta, luna, luogo |
| `state.location.jurisdiction` | optional `{id, display_name}` | |
| `state.location.armistice_zone` | bool | |
| `state.tracked_contract.revision` | uint32 | cambia quando cambia qualsiasi dettaglio |
| `state.tracked_contract.details` | optional | **inviato una sola volta per revisione**: conserva l'ultimo ricevuto |
| `…details.title`, `giver_name`, `current_objective.text` | string | testi localizzati |
| `…details.objectives_completed` / `objectives_total` | uint32 | |
| `…details.ends_at_unix_ms` | optional int64 | scadenza, se c'è |
| `environment.external_temperature` | float | °C fuori dalla tuta |
| `environment.ambient_radiation_rate` | float | |
| `environment.breathable_atmosphere` | bool | |

## `vehicle.state`

| Campo | Tipo | Note |
|---|---|---|
| `name`, `class_name`, `manufacturer` | string | es. "Drake Cutlass Black" / `DRAK_Cutlass_Black` |
| `type` | enum | `SPACESHIP`, `GROUND`, `GRAVLEV`, `BOAT` |
| `health` | optional float | 0..1 (1 = integro) |
| `lights_enabled` | bool | |
| `doors.open_state` / `lock_state` | optional enum | `OPENED`/`CLOSED`, `LOCKED`/`UNLOCKED` |
| `master_mode.mode` | optional enum | `NAVIGATION`, `SCM`, `STEALTH` |
| `master_mode.spooled` | bool | false mentre sta cambiando modalità |
| `shields.level` | float | 0..1, livello complessivo |
| `shields.faces[]` | float[] | ordine Front, Back, Left, Right; ne arrivano 1, 2 o 4 a seconda della nave |
| `power.*` | bool | `powerplants`, `engines`, `weapons`, `coolers`, `life_support`, `gravity_generators`, `sensors`, `shield_generators`, `shield_emitters` |
| `annunciators.*` | enum `ANNUNCIATOR_STATE_*` | spie `pwr`, `wpn`, `thr`, `shld`, `cool`, `qdrv`, `radr`, `prox`, `hit`, `misl`; stati `NOMINAL`, `OFF`, `MINOR_FLASHING`, `MINOR_ON`, `MAJOR_FLASHING`, `MAJOR_ON` |

### `vehicle.state.flight`

| Campo | Tipo | Note |
|---|---|---|
| `state.is_landed` | bool | |
| `state.gear` / `vtol` / `transformation` | optional enum | `RETRACTED`, `DEPLOYING`, `DEPLOYED`, `RETRACTING` |
| `instruments.speed` | float | m/s |
| `instruments.hydrogen_fuel` | float | 0..1 |
| `instruments.quantum_fuel` | optional float | 0..1 |
| `instruments.g_meter` | optional Gauge | `current` = G attuali, `max` = picco (si azzera con `v_ifcs_reset_gmeter_max`) |
| `instruments.boost` | `{engaged, output, reserves, critical}` | afterburner |
| `instruments.altitude` | optional float | m sul livello del mare, solo vicino a un pianeta |
| `instruments.radar_altitude` | float | m sopra il terreno |
| `instruments.vertical_speed_indicator` | float | m/s |
| `instruments.atmospheric_density` | float | kg/m³ |
| `instruments.heading` | float | gradi, da 0 a 360 |
| `settings.ifcs_*` | `{enabled, active}` | `core`, `coupled`, `g_safe`, `esp`, `gravity_compensation`, `speed_limiter`, `cruise_mode`, `proximity_assist`, `proximity_assist_landing`, `stability`, `wind_compensation`, `command_behaviour` |
| `settings.*` (bool) | | `advanced_hud_*`, `course_prediction`, `flight_light_amplification`, `ifcs_spacebreak_enables_boost`, `ifcs_g_safe_disabled_by_boost` |

### `vehicle.state.quantum_travel`

| Campo | Tipo | Note |
|---|---|---|
| `state` | enum | `OFF`, `IDLE`, `ALIGNING`, `TRAVELING`, `COOLDOWN` |
| `spool_ratio`, `calibration_ratio` | float | 0..1 |
| `destination` | optional `{id, display_name}` | solo durante l'allineamento o il viaggio |
| `eta_seconds` | optional float | solo in viaggio |
| `remaining_distance_m` | optional double | solo in viaggio |

## `weapons`

| Campo | Tipo | Note |
|---|---|---|
| `preset_index`, `preset_name` | | gruppo di armi attivo |
| `weapons[]` | `{name, is_powered, ready_to_fire, contained_in_preset}` | |
| `countermeasures[]` | `{type, amount}` | `type`: `COUNTERMEASURE_TYPE_DECOY` (flare) o `_NOISE` (chaff) |
| `settings.*` | bool | `gimbals_locked`, `staggered_fire`, `use_lag_pips`, `use_single_pips`, `use_fading_pips`, `precision_lines`, `magnified_ui`, `fallback_convergence_distance` |

## `events.events[]`

`{type}` con `GAME_EVENT_TYPE_*`: `ACTOR_SPAWN`, `ACTOR_DEAD`, `ACTOR_ENTER_SEAT`, `ACTOR_LEAVE_SEAT`,
`ACTOR_RESPAWN`, `ACTOR_DOWNED`.

## Non usati dalla dashboard

- `turret.light_amplification`: visione notturna della torretta.
- `force_feedback`: resistenza e smorzamento per asse, rinculo, stick shaker. Il gioco non lo invia ancora.
