# Telemetry data

**English** · [Italiano](TELEMETRY.it.md)

A summary of the fields in the `TelemetryStreamResponse` frame (package `sc.game.telemetry.v1`, SDK 5.0.x) as
they arrive in JSON from `/api/stream`. The complete, up-to-date reference is the
[official API reference](https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/api/sc-game-telemetry-v1/).

## JSON rules

- Names are the proto's, in `snake_case`.
- **Enums** are strings, for example `"QUANTUM_TRAVEL_STATE_TRAVELING"`.
- **int64/uint64** values are strings: `header.sequence`, `game_time_unix_ms`, `uec_balance`, `ends_at_unix_ms`…
  Convert them with `Number()` or `int()`.
- Unset `optional` fields are **missing** from the JSON. All other fields are always present, with their
  default value when unset.
- Ratios (`*_ratio`, `level`, `hydrogen_fuel`…) go from 0.0 to 1.0.

## Differences observed in game release 5.0.4

Things seen live that the documentation doesn't mention, or describes differently:

- **Gauge scales differ.** `vitals.oxygen` goes from 0 to 1 (`max: 1.0`), while `health`, `hunger` and `thirst`
  go from 0 to 100. Always use `current / max`. `body_temperature` has `max: 100`.
- **Weapon names.** `weapons[].name` is the internal name followed by the entity ID, for example
  `ASAD_DistortionRepeater_S3_1001708676832`, not a readable name. `seat_name` is an internal name too.
- **Clock in the menu.** In the main menu, `header.game_time_unix_ms` isn't synced with the server yet: it is a
  small number, not a date.
- **`preset_name`** can be empty: use `preset_index`.
- **`*_UNSPECIFIED` values** do arrive, for example `crew_role` while on foot.
- **Commands.** `ListTriggerableActions` returns about 190 actions in 17 categories, including
  `spaceship_weapons`. Category names are strings such as `spaceship_movement`, `seat_general`,
  `player_emotes`.

## When each part is present

| Part | Present when |
|---|---|
| `header` | always |
| `game` | always, menus included |
| `actor` | a local player exists (missing in the main menu) |
| `vehicle` | you are at the controls of a vehicle |
| `weapons` | you have weapon controls |
| `turret` | you are operating a manned turret |
| `events` | something happened since the last frame |
| `force_feedback` | not sent by the game yet |

`header.sequence` goes up by 1 with every frame: if it stops while the connection is open, the stream is frozen.

## `header` and `game`

| Field | Type | Notes |
|---|---|---|
| `header.sequence` | uint64 | frame counter |
| `header.game_time_unix_ms` | int64 | game clock synced with the server, in UTC ms |
| `game.state` | enum `GAME_STATE_*` | `FRONT_END`, `LOADING`, `IN_GAME` |
| `game.menu_open` | bool | pause menu open |
| `game.game_mode` | string | e.g. `SC_Default`, `EA_Duel` |
| `game.debug` | optional | only with *Debug Info* on, refreshed about once per second |
| `game.debug.fps`, `frame_time_ms`, `main_thread_ms`, `render_thread_ms`, `gpu_ms` | float | client performance |
| `game.debug.vram.used_mb` / `budget_mb` | uint32 | MiB |
| `game.debug.network.ping_ms`, `packet_loss_percent`, `bits_per_second_in/out` | | connection to the server |
| `game.debug.server.fps`, `min/max_frame_time_ms`, `hitch_count` | | server performance |
| `game.debug.shard_id`, `shard_name` | optional string | the shard you are connected to |

## `actor`

| Field | Type | Notes |
|---|---|---|
| `vitals.health` / `oxygen` / `hunger` / `thirst` | Gauge `{current, max}` | |
| `vitals.body_temperature` | Gauge | °C |
| `vitals.heart_rate` | float | beats per minute |
| `vitals.gravity` | float | in g (1.0 = Earth gravity) |
| `vitals.pressure` | float | atmospheres |
| `vitals.intoxication_level` | int | from 0 (sober) to 3 (overdose) |
| `state.locomotion` | enum | `ON_FOOT`, `EVA`, `SEATED` |
| `state.crew_role` | enum | `PILOT`, `GUNNER`, `CREW` (only when seated) |
| `state.operator_mode` | optional enum | `FLIGHT`, `COMBAT`, `TURRET`, `MISSILE`, `SCANNING`, `MINING`, `QUANTUM_NAVIGATION`, `REFUEL`, `SALVAGE`… |
| `state.seat_name` | string | |
| `state.uec_balance` | int64 (string) | |
| `state.player_name` | string | empty until the server sends it |
| `state.crime_stat` | uint32 | 0 when clean |
| `state.location.hierarchy[]` | `{id, display_name}` | outermost first: system, planet, moon, place |
| `state.location.jurisdiction` | optional `{id, display_name}` | |
| `state.location.armistice_zone` | bool | |
| `state.tracked_contract.revision` | uint32 | changes whenever any detail changes |
| `state.tracked_contract.details` | optional | **sent only once per revision**: keep the last one you received |
| `…details.title`, `giver_name`, `current_objective.text` | string | localized text |
| `…details.objectives_completed` / `objectives_total` | uint32 | |
| `…details.ends_at_unix_ms` | optional int64 | deadline, if any |
| `environment.external_temperature` | float | °C outside the suit |
| `environment.ambient_radiation_rate` | float | |
| `environment.breathable_atmosphere` | bool | |

## `vehicle.state`

| Field | Type | Notes |
|---|---|---|
| `name`, `class_name`, `manufacturer` | string | e.g. "Drake Cutlass Black" / `DRAK_Cutlass_Black` |
| `type` | enum | `SPACESHIP`, `GROUND`, `GRAVLEV`, `BOAT` |
| `health` | optional float | 0..1 (1 = undamaged) |
| `lights_enabled` | bool | |
| `doors.open_state` / `lock_state` | optional enum | `OPENED`/`CLOSED`, `LOCKED`/`UNLOCKED` |
| `master_mode.mode` | optional enum | `NAVIGATION`, `SCM`, `STEALTH` |
| `master_mode.spooled` | bool | false while switching modes |
| `shields.level` | float | 0..1, overall level |
| `shields.faces[]` | float[] | order Front, Back, Left, Right; 1, 2 or 4 values depending on the ship |
| `power.*` | bool | `powerplants`, `engines`, `weapons`, `coolers`, `life_support`, `gravity_generators`, `sensors`, `shield_generators`, `shield_emitters` |
| `annunciators.*` | enum `ANNUNCIATOR_STATE_*` | lights `pwr`, `wpn`, `thr`, `shld`, `cool`, `qdrv`, `radr`, `prox`, `hit`, `misl`; states `NOMINAL`, `OFF`, `MINOR_FLASHING`, `MINOR_ON`, `MAJOR_FLASHING`, `MAJOR_ON` |

### `vehicle.state.flight`

| Field | Type | Notes |
|---|---|---|
| `state.is_landed` | bool | |
| `state.gear` / `vtol` / `transformation` | optional enum | `RETRACTED`, `DEPLOYING`, `DEPLOYED`, `RETRACTING` |
| `instruments.speed` | float | m/s |
| `instruments.hydrogen_fuel` | float | 0..1 |
| `instruments.quantum_fuel` | optional float | 0..1 |
| `instruments.g_meter` | optional Gauge | `current` = current G, `max` = peak (reset with `v_ifcs_reset_gmeter_max`) |
| `instruments.boost` | `{engaged, output, reserves, critical}` | afterburner |
| `instruments.altitude` | optional float | m above sea level, only near a planet |
| `instruments.radar_altitude` | float | m above the ground |
| `instruments.vertical_speed_indicator` | float | m/s |
| `instruments.atmospheric_density` | float | kg/m³ |
| `instruments.heading` | float | degrees, from 0 to 360 |
| `settings.ifcs_*` | `{enabled, active}` | `core`, `coupled`, `g_safe`, `esp`, `gravity_compensation`, `speed_limiter`, `cruise_mode`, `proximity_assist`, `proximity_assist_landing`, `stability`, `wind_compensation`, `command_behaviour` |
| `settings.*` (bool) | | `advanced_hud_*`, `course_prediction`, `flight_light_amplification`, `ifcs_spacebreak_enables_boost`, `ifcs_g_safe_disabled_by_boost` |

### `vehicle.state.quantum_travel`

| Field | Type | Notes |
|---|---|---|
| `state` | enum | `OFF`, `IDLE`, `ALIGNING`, `TRAVELING`, `COOLDOWN` |
| `spool_ratio`, `calibration_ratio` | float | 0..1 |
| `destination` | optional `{id, display_name}` | only while aligning or traveling |
| `eta_seconds` | optional float | only while traveling |
| `remaining_distance_m` | optional double | only while traveling |

## `weapons`

| Field | Type | Notes |
|---|---|---|
| `preset_index`, `preset_name` | | active weapon group |
| `weapons[]` | `{name, is_powered, ready_to_fire, contained_in_preset}` | |
| `countermeasures[]` | `{type, amount}` | `type`: `COUNTERMEASURE_TYPE_DECOY` (flares) or `_NOISE` (chaff) |
| `settings.*` | bool | `gimbals_locked`, `staggered_fire`, `use_lag_pips`, `use_single_pips`, `use_fading_pips`, `precision_lines`, `magnified_ui`, `fallback_convergence_distance` |

## `events.events[]`

`{type}` with `GAME_EVENT_TYPE_*`: `ACTOR_SPAWN`, `ACTOR_DEAD`, `ACTOR_ENTER_SEAT`, `ACTOR_LEAVE_SEAT`,
`ACTOR_RESPAWN`, `ACTOR_DOWNED`.

## Not used by the dashboard

- `turret.light_amplification`: the turret's night vision.
- `force_feedback`: resistance and damping per axis, recoil, stick shaker. The game doesn't send it yet.
