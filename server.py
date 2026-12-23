"""
HoloPiP server
--------------
Piccolo server locale che si collega al servizio Game Telemetry di Star Citizen
(gRPC, 127.0.0.1:2942, Alpha 5.0 / SDK 5.0.x) e ripubblica i frame al browser
tramite Server-Sent Events, insieme a un frontend Bootstrap in stile PiP/MFD.

Modalita':
  python server.py --demo                      # dati simulati, nessuna dipendenza
  python server.py                             # live: passphrase nel file .passphrase
  python server.py --passphrase XXXX           # live: passphrase da riga di comando
  (oppure variabile d'ambiente SC_TELEMETRY_PASSPHRASE)
  Il live richiede i .proto dell'SDK in ./proto.

Per il live:
  pip install -r requirements.txt
  dallo Star Citizen SDK sc-5.0.4 copia crates/sc-telemetry-proto/proto/sc in ./proto
  (risultato: proto/sc/game/telemetry/v1/api.proto e types.proto)
  in gioco: Options > Comms, FOIP, VR & Head Tracking > Game Telemetry = Yes
"""
from __future__ import annotations

import argparse
import importlib
import ipaddress
import json
import math
import os
import queue
import random
import re
import socket
import sys
import threading
import time
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import urllib.request
from urllib.parse import parse_qs, urlencode, urlsplit

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
# loghi dei produttori messi dall'utente (non sono nella repo): drake-interplanetary.png, aegis.svg…
BRANDS = STATIC / "brands"
BRAND_FILE = re.compile(r"^[a-z0-9-]+\.(png|jpe?g|webp|svg)$")
# modelli 3D convertiti in locale da tools/fankit_import.py (non sono nella repo)
SHIPS = STATIC / "ships"
SHIP_FILE = re.compile(r"^[a-z0-9-]+\.json$")


def list_files(folder: Path, pattern: re.Pattern) -> list[str]:
    return sorted(p.name for p in folder.glob("*") if p.is_file() and pattern.match(p.name)) if folder.is_dir() else []
PROTO_DIR = ROOT / "proto"
GEN_DIR = ROOT / "_generated"
PASSPHRASE_FILE = ROOT / ".passphrase"


def read_passphrase_file(path: Path) -> str:
    """Prima riga non vuota e non commentata (#) del file; '' se manca."""
    try:
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            line = line.strip()
            if line and not line.startswith("#"):
                return line
    except OSError:
        pass
    return ""


# --------------------------------------------------------------------------- #
# Hub: tiene l'ultimo frame e lo distribuisce ai client SSE
# --------------------------------------------------------------------------- #
class Hub:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.latest: dict | None = None
        self.status: dict = {"mode": "init", "connected": False, "error": None}
        self.subscribers: set[queue.Queue] = set()
        self.events: list[dict] = []  # ultimi eventi discreti

    def set_status(self, **kw) -> None:
        with self.lock:
            self.status.update(kw)
        self._broadcast({"type": "status", "data": self.status})

    def publish(self, frame: dict) -> None:
        evs = (frame.get("events") or {}).get("events") or []
        with self.lock:
            self.latest = frame
            for e in evs:
                self.events.append({"t": time.time(), **e})
            self.events = self.events[-50:]
        self._broadcast({"type": "frame", "data": frame})

    def _broadcast(self, msg: dict) -> None:
        payload = json.dumps(msg, separators=(",", ":"))
        with self.lock:
            subs = list(self.subscribers)
        for q in subs:
            try:
                q.put_nowait(payload)
            except queue.Full:  # client lento: scarta il frame piu' vecchio
                try:
                    q.get_nowait()
                    q.put_nowait(payload)
                except queue.Empty:
                    pass

    def subscribe(self) -> queue.Queue:
        q: queue.Queue = queue.Queue(maxsize=4)
        with self.lock:
            self.subscribers.add(q)
        return q

    def unsubscribe(self, q: queue.Queue) -> None:
        with self.lock:
            self.subscribers.discard(q)


HUB = Hub()


# --------------------------------------------------------------------------- #
# Sorgente LIVE: client gRPC verso il gioco
# --------------------------------------------------------------------------- #
class LiveSource:
    def __init__(self, endpoint: str, passphrase: str, passphrase_file: Path | None = None) -> None:
        self.endpoint = endpoint
        self.passphrase = passphrase
        # se la passphrase viene da file, la rileggiamo a ogni riconnessione:
        # dopo una rigenerazione in gioco basta aggiornare il file
        self.passphrase_file = passphrase_file
        self.pb2 = None
        self.stub = None
        self.channel = None

    # Compila i .proto dell'SDK e trova lo stub GameTelemetryService senza
    # dipendere dal nome del file (i numeri di campo arrivano solo dall'SDK).
    def _load_protos(self) -> None:
        try:
            import grpc  # noqa: F401
            from grpc_tools import protoc
        except ImportError:
            sys.exit("Mancano grpcio / grpcio-tools: pip install -r requirements.txt")

        protos = sorted(PROTO_DIR.rglob("*.proto"))
        if not protos:
            sys.exit(
                f"Nessun .proto in {PROTO_DIR}. Dallo Star Citizen SDK sc-5.0.4 "
                "(https://github.com/cig-oss/starcitizen-sdk/releases/download/sc-5.0.4/starcitizen-sdk-sc-5.0.4.zip) "
                "copia crates/sc-telemetry-proto/proto/sc in ./proto, oppure avvia con --demo."
            )
        GEN_DIR.mkdir(exist_ok=True)
        import grpc_tools

        wkt = Path(grpc_tools.__file__).parent / "_proto"
        args = ["protoc", f"-I{PROTO_DIR}", f"-I{wkt}", f"--python_out={GEN_DIR}",
                f"--grpc_python_out={GEN_DIR}"] + [p.relative_to(PROTO_DIR).as_posix() for p in protos]
        # as_posix: protoc vuole percorsi "virtuali" con '/', anche su Windows
        if protoc.main(args) != 0:
            sys.exit("protoc ha fallito sui file .proto")

        sys.path.insert(0, str(GEN_DIR))
        for py in GEN_DIR.rglob("*_pb2_grpc.py"):
            mod_name = ".".join(py.relative_to(GEN_DIR).with_suffix("").parts)
            # crea __init__ mancanti per pacchetti annidati (es. sc/game/telemetry/v1)
            for parent in py.relative_to(GEN_DIR).parents:
                if str(parent) != ".":
                    (GEN_DIR / parent / "__init__.py").touch(exist_ok=True)
            mod = importlib.import_module(mod_name)
            if hasattr(mod, "GameTelemetryServiceStub"):
                self.grpc_mod = mod
                self.pb2 = importlib.import_module(mod_name[: -len("_grpc")])
                return
        sys.exit("GameTelemetryServiceStub non trovato nei proto compilati")

    def _metadata(self):
        return (("authorization", f"Bearer {self.passphrase}"),)

    def _to_dict(self, msg) -> dict:
        from google.protobuf.json_format import MessageToDict

        try:
            return MessageToDict(msg, preserving_proto_field_name=True,
                                 always_print_fields_with_no_presence=True)
        except TypeError:  # protobuf < 5.26
            return MessageToDict(msg, preserving_proto_field_name=True,
                                 including_default_value_fields=True)

    def start(self) -> None:
        self._load_protos()
        threading.Thread(target=self._loop, daemon=True).start()

    def _loop(self) -> None:
        import grpc

        backoff = 1.0
        while True:
            if self.passphrase_file:
                self.passphrase = read_passphrase_file(self.passphrase_file) or self.passphrase
            try:
                self.channel = grpc.insecure_channel(self.endpoint)
                self.stub = self.grpc_mod.GameTelemetryServiceStub(self.channel)
                HUB.set_status(mode="live", connected=False, error=None,
                               endpoint=self.endpoint)
                req = self.pb2.TelemetryStreamRequest()
                for i, resp in enumerate(self.stub.TelemetryStream(req, metadata=self._metadata())):
                    if i == 0:
                        HUB.set_status(connected=True, error=None)
                        backoff = 1.0
                    HUB.publish(self._to_dict(resp))
                HUB.set_status(connected=False, error="stream closed by the game")
            except grpc.RpcError as e:  # type: ignore[attr-defined]
                code = e.code().name if hasattr(e, "code") else "?"
                hint = {
                    "UNAUTHENTICATED": "wrong passphrase, or it was regenerated in the game",
                    "UNAVAILABLE": "game not running, or Game Telemetry is off",
                    "RESOURCE_EXHAUSTED": "too many wrong passphrases, waiting",
                }.get(code, "")
                HUB.set_status(connected=False, error=f"{code}: {hint or e.details()}")
            except Exception as e:  # pragma: no cover
                HUB.set_status(connected=False, error=repr(e))
            time.sleep(backoff)
            backoff = min(backoff * 2, 10.0)

    def list_actions(self) -> list[dict]:
        resp = self.stub.ListTriggerableActions(self.pb2.ListTriggerableActionsRequest(),
                                                metadata=self._metadata(), timeout=3)
        return self._to_dict(resp).get("actions", [])

    def trigger(self, action_name: str, hold_ms: int | None) -> dict:
        req = self.pb2.TriggerGameActionRequest(action_name=action_name)
        if hold_ms:
            req.hold_ms = int(hold_ms)
        resp = self.stub.TriggerGameAction(req, metadata=self._metadata(), timeout=3)
        return self._to_dict(resp)


# --------------------------------------------------------------------------- #
# Sorgente DEMO: genera frame plausibili con la stessa forma JSON del live
# --------------------------------------------------------------------------- #
DEMO_ACTIONS = [
    {"action_name": "v_deploy_landing_system", "category": "flight", "holdable": False},
    {"action_name": "v_toggle_vtol", "category": "flight", "holdable": False},
    {"action_name": "v_lights", "category": "lights", "holdable": False},
    {"action_name": "v_master_mode_set_scm", "category": "flight", "holdable": False},
    {"action_name": "v_master_mode_set_stealth", "category": "flight", "holdable": False},
    {"action_name": "v_ifcs_toggle_vector_decoupling", "category": "flight", "holdable": False},
    {"action_name": "v_ifcs_toggle_gsafe", "category": "flight", "holdable": False},
    {"action_name": "v_ifcs_reset_gmeter_max", "category": "flight", "holdable": False},
    {"action_name": "v_invoke_ping", "category": "flight", "holdable": True},
    {"action_name": "v_toggle_all_doors", "category": "doors", "holdable": False},
    {"action_name": "v_toggle_all_doorlocks", "category": "doors", "holdable": False},
    {"action_name": "v_power_toggle", "category": "power", "holdable": False},
    {"action_name": "v_power_toggle_shields", "category": "power", "holdable": False},
    {"action_name": "v_power_toggle_weapons", "category": "power", "holdable": False},
]


class DemoSource:
    def __init__(self, hz: float = 20.0) -> None:
        self.dt = 1.0 / hz
        self.seq = 0
        self.t0 = time.time()
        self.gear_down = False
        self.lights = True
        self.mode = "VEHICLE_MASTER_MODE_NAVIGATION"
        self.events: list[dict] = []

    def start(self) -> None:
        HUB.set_status(mode="demo", connected=True, error=None, endpoint="simulator")
        threading.Thread(target=self._loop, daemon=True).start()

    def list_actions(self) -> list[dict]:
        return DEMO_ACTIONS

    def trigger(self, action_name: str, hold_ms: int | None) -> dict:
        if action_name == "v_deploy_landing_system":
            self.gear_down = not self.gear_down
        elif action_name == "v_lights":
            self.lights = not self.lights
        elif action_name == "v_master_mode_set_scm":
            self.mode = "VEHICLE_MASTER_MODE_SCM"
        elif action_name == "v_master_mode_set_stealth":
            self.mode = "VEHICLE_MASTER_MODE_STEALTH"
        if action_name not in {a["action_name"] for a in DEMO_ACTIONS}:
            return {"status": "TRIGGER_GAME_ACTION_STATUS_UNKNOWN_ACTION", "message": "demo"}
        return {"status": "TRIGGER_GAME_ACTION_STATUS_OK", "message": "demo"}

    def _loop(self) -> None:
        while True:
            HUB.publish(self._frame())
            time.sleep(self.dt)

    def _frame(self) -> dict:
        self.seq += 1
        t = time.time() - self.t0
        cyc = t % 90  # ciclo QT di 90 s
        if cyc < 8:
            qt_state, spool, cal = "QUANTUM_TRAVEL_STATE_ALIGNING", min(1, cyc / 5), min(1, cyc / 8)
        elif cyc < 38:
            qt_state, spool, cal = "QUANTUM_TRAVEL_STATE_TRAVELING", 1.0, 1.0
        elif cyc < 48:
            qt_state, spool, cal = "QUANTUM_TRAVEL_STATE_COOLDOWN", 0.0, 0.0
        else:
            qt_state, spool, cal = "QUANTUM_TRAVEL_STATE_IDLE", 0.0, 0.0
        traveling = qt_state == "QUANTUM_TRAVEL_STATE_TRAVELING"
        speed = 0.2 * 299_792_458 if traveling else 180 + 60 * math.sin(t / 4)
        hit = (int(t) % 23) < 2
        shield_faces = [max(0.0, min(1.0, 0.85 + 0.15 * math.sin(t / 3 + i) - (0.35 if hit and i == 0 else 0)))
                        for i in range(4)]
        events = []
        if self.seq % 400 == 0:
            events.append({"type": random.choice(["GAME_EVENT_TYPE_ACTOR_ENTER_SEAT",
                                                  "GAME_EVENT_TYPE_ACTOR_LEAVE_SEAT"])})

        def ann(x: str) -> str:
            return f"ANNUNCIATOR_STATE_{x}"

        quantum_qt: dict = {
            "state": qt_state, "spool_ratio": spool, "calibration_ratio": cal,
        }
        if qt_state in ("QUANTUM_TRAVEL_STATE_ALIGNING", "QUANTUM_TRAVEL_STATE_TRAVELING"):
            quantum_qt["destination"] = {"id": "ArcCorp_Area18", "display_name": "Area18"}
        if traveling:
            rem = (38 - cyc) / 30
            quantum_qt["eta_seconds"] = 38 - cyc
            quantum_qt["remaining_distance_m"] = rem * 2.1e10

        return {
            "header": {"sequence": str(self.seq), "game_time_unix_ms": str(int(time.time() * 1000))},
            "game": {
                "state": "GAME_STATE_IN_GAME", "menu_open": False, "game_mode": "SC_Default",
                "debug": {
                    "fps": 58 + 6 * math.sin(t), "frame_time_ms": 1000 / (58 + 6 * math.sin(t)),
                    "main_thread_ms": 11.2, "render_thread_ms": 9.4, "gpu_ms": 12.1,
                    "vram": {"used_mb": 7120, "budget_mb": 11800},
                    "network": {"ping_ms": 38 + 4 * math.sin(t / 2), "packet_loss_percent": 0.0,
                                "bits_per_second_in": 820_000, "bits_per_second_out": 96_000},
                    "server": {"fps": 29.5, "min_frame_time_ms": 30.1, "max_frame_time_ms": 41.0,
                               "hitch_count": 0},
                    "universe_time_unix_ms": str(int(time.time() * 1000)),
                    "shard_id": "pub_euw1b_11218823_110", "shard_name": "EUW1B-110",
                },
            },
            "actor": {
                "vitals": {
                    "health": {"current": 92.0, "max": 100.0},
                    "oxygen": {"current": 98.0, "max": 100.0},
                    "hunger": {"current": max(0, 74 - t / 60), "max": 100.0},
                    "thirst": {"current": max(0, 61 - t / 45), "max": 100.0},
                    "body_temperature": {"current": 36.8 + 0.1 * math.sin(t / 10), "max": 42.0},
                    "heart_rate": 72 + (25 if hit else 0) + 3 * math.sin(t),
                    "gravity": 0.0, "pressure": 1.0, "intoxication_level": 0,
                },
                "state": {
                    "locomotion": "ACTOR_LOCOMOTION_STATE_SEATED",
                    "crew_role": "ACTOR_CREW_ROLE_PILOT",
                    "seat_name": "Pilot Seat",
                    "uec_balance": "1284550",
                    "operator_mode": "ACTOR_OPERATOR_MODE_QUANTUM_NAVIGATION" if qt_state != "QUANTUM_TRAVEL_STATE_IDLE"
                    else "ACTOR_OPERATOR_MODE_FLIGHT",
                    "location": {
                        "hierarchy": [{"id": "Stanton", "display_name": "Stanton"},
                                      {"id": "ArcCorp", "display_name": "ArcCorp"}],
                        "jurisdiction": {"id": "UEE", "display_name": "UEE"},
                        "armistice_zone": False,
                    },
                    "tracked_contract": {
                        "revision": 3,
                        "details": {
                            "contract_id": "demo_delivery",
                            "title": "Local Delivery: Lyria Hub",
                            "giver_name": "Covalex Shipping",
                            "current_objective": {"text": "Deliver 3/5 boxes to Area18"},
                            "objectives_completed": 1, "objectives_total": 3,
                            "ends_at_unix_ms": str(int((self.t0 + 3600) * 1000)),
                        },
                    },
                    "crime_stat": 0,
                    "player_name": "DemoPilot",
                },
                "environment": {"external_temperature": -270.4, "ambient_radiation_rate": 0.02,
                                "breathable_atmosphere": False},
            },
            "vehicle": {"state": {
                "name": "Drake Cutlass Black", "class_name": "DRAK_Cutlass_Black",
                "manufacturer": "Drake Interplanetary", "type": "VEHICLE_TYPE_SPACESHIP",
                "lights_enabled": self.lights,
                "doors": {"open_state": "DOOR_OPEN_STATE_CLOSED", "lock_state": "DOOR_LOCK_STATE_LOCKED"},
                "annunciators": {
                    "pwr": ann("NOMINAL"),
                    "wpn": ann("OFF") if self.mode == "VEHICLE_MASTER_MODE_NAVIGATION" else ann("NOMINAL"),
                    "thr": ann("NOMINAL"),
                    "shld": ann("MINOR_FLASHING") if hit else ann("NOMINAL"),
                    "cool": ann("MINOR_ON") if (int(t) % 60) >= 45 else ann("NOMINAL"),
                    "qdrv": ann("NOMINAL") if qt_state != "QUANTUM_TRAVEL_STATE_COOLDOWN" else ann("MINOR_ON"),
                    "radr": ann("NOMINAL"), "prox": ann("OFF"),
                    "hit": ann("MAJOR_FLASHING") if hit else ann("OFF"), "misl": ann("OFF"),
                },
                "flight": {
                    "state": {"is_landed": False,
                              "gear": "VEHICLE_COMPONENT_DEPLOYMENT_STATE_DEPLOYED" if self.gear_down
                              else "VEHICLE_COMPONENT_DEPLOYMENT_STATE_RETRACTED",
                              "vtol": "VEHICLE_COMPONENT_DEPLOYMENT_STATE_RETRACTED"},
                    "settings": {
                        **{k: {"enabled": True, "active": v} for k, v in {
                            "ifcs_coupled": True, "ifcs_esp": True, "ifcs_gravity_compensation": True,
                            "ifcs_g_safe": True, "ifcs_cruise_mode": False, "ifcs_speed_limiter": True,
                            "ifcs_proximity_assist": True, "ifcs_proximity_assist_landing": True,
                            "ifcs_stability": True, "ifcs_core": True, "ifcs_wind_compensation": True,
                            "ifcs_command_behaviour": False}.items()},
                        "ifcs_spacebreak_enables_boost": False, "advanced_hud_enabled_scm": True,
                        "advanced_hud_enabled_nav": True, "advanced_hud_labels": True,
                        "course_prediction": False, "ifcs_g_safe_disabled_by_boost": True,
                        "flight_light_amplification": False,
                    },
                    "instruments": {
                        "speed": speed,
                        "hydrogen_fuel": 0.5 + 0.45 * math.cos(t / 40),
                        "quantum_fuel": max(0.0, 0.92 - (t % 900) / 3000),
                        "g_meter": {"current": 1.0 + 1.5 * abs(math.sin(t / 2)), "max": 4.7},
                        "boost": {"engaged": (int(t) % 15) < 3, "output": 0.8 if (int(t) % 15) < 3 else 0.0,
                                  "reserves": 0.5 + 0.5 * math.cos(t / 7), "critical": False},
                        "radar_altitude": 0.0,
                        "vertical_speed_indicator": 3 * math.sin(t / 5),
                        "atmospheric_density": 0.0,
                        "heading": (t * 6) % 360,
                    },
                },
                "power": {"powerplants": True, "engines": True, "weapons": self.mode != "VEHICLE_MASTER_MODE_NAVIGATION",
                          "coolers": True, "life_support": True, "gravity_generators": True,
                          "sensors": True, "shield_generators": True, "shield_emitters": True},
                "shields": {"level": sum(shield_faces) / 4, "faces": shield_faces},
                "health": 0.6 + 0.37 * math.cos(t / 30),   # scende e risale: mostra i colori dello scafo
                "master_mode": {"mode": self.mode, "spooled": True},
                "quantum_travel": quantum_qt,
            }},
            "weapons": {
                "settings": {"fallback_convergence_distance": True, "magnified_ui": False,
                             "precision_lines": True, "staggered_fire": False, "use_lag_pips": True,
                             "use_single_pips": False, "use_fading_pips": True, "gimbals_locked": False},
                "preset_index": 0, "preset_name": "All Weapons",
                "weapons": [
                    {"name": "CF-337 Panther Repeater", "is_powered": True, "ready_to_fire": self.mode == "VEHICLE_MASTER_MODE_SCM",
                     "contained_in_preset": True} for _ in range(2)
                ] + [
                    {"name": "M5A Laser Cannon", "is_powered": True, "ready_to_fire": self.mode == "VEHICLE_MASTER_MODE_SCM",
                     "contained_in_preset": True} for _ in range(2)
                ],
                "countermeasures": [{"type": "COUNTERMEASURE_TYPE_DECOY", "amount": 24},
                                    {"type": "COUNTERMEASURE_TYPE_NOISE", "amount": 12}],
            },
            "events": {"events": events},
        }


# --------------------------------------------------------------------------- #
# HTTP
# --------------------------------------------------------------------------- #
# --------------------------------------------------------------------------- #
# Mercato: prezzi dei minerali da UEX Corp (dati della community)
# --------------------------------------------------------------------------- #
# Al servizio esterno non va nessun dato della telemetria: scarichiamo le tabelle
# per materiale e filtriamo qui. UEX vede solo l'indirizzo IP del PC.
UEX_API = "https://api.uexcorp.uk/2.0/"
UEX_TTL = {  # secondi, come indicato nella documentazione UEX
    "commodities": 3600, "commodities_raw_prices": 1800, "commodities_prices": 1800,
    "refineries_yields": 86400, "refineries_methods": 86400,
}
USER_AGENT = "HoloPiP/1.0 (+https://github.com/Ganjy92/HoloPiP)"


class MarketError(Exception):
    pass


class Market:
    def __init__(self) -> None:
        self.cache: dict[str, tuple[float, list]] = {}
        self.lock = threading.Lock()

    def _get(self, resource: str, **params) -> list[dict]:
        key = resource + "?" + urlencode(sorted(params.items()))
        with self.lock:
            hit = self.cache.get(key)
        if hit and time.time() - hit[0] < UEX_TTL[resource]:
            return hit[1]
        url = UEX_API + resource + "/" + ("?" + urlencode(params) if params else "")
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                body = json.loads(r.read(8 * 1024 * 1024))
            if body.get("status") != "ok":
                raise MarketError(f"UEX: {body.get('status')}")
            data = body.get("data") or []
        except Exception as e:
            if hit:                      # meglio un prezzo vecchio che niente
                return hit[1]
            raise MarketError(f"UEX unreachable: {e}") from e
        with self.lock:
            self.cache[key] = (time.time(), data)
        return data

    @staticmethod
    def _place(r: dict) -> str:
        parts = [r.get("star_system_name"), r.get("planet_name"), r.get("moon_name") or r.get("orbit_name")]
        return " · ".join(dict.fromkeys(x for x in parts if x))

    def _commodities(self) -> dict[int, dict]:
        return {int(r["id"]): r for r in self._get("commodities")}

    def ores(self) -> list[dict]:
        """Materiali minabili (grezzi) con il corrispondente raffinato, se esiste."""
        com = self._commodities()
        refined = {r["name"].lower(): r for r in com.values() if r.get("is_refined")}
        out = []
        for r in com.values():
            # minerali da estrarre (nave, veicolo o a mano); niente rottami, semi o sacche organiche
            if not r.get("is_raw") or not (r.get("kind") == "Mineral" or r.get("is_extractable")):
                continue
            base = r["name"].replace(" (Ore)", "").replace(" (Raw)", "")
            ref = refined.get(base.lower()) if base != r["name"] else None
            out.append({
                "id": int(r["id"]), "name": r["name"], "code": r.get("code"),
                "refined_id": int(ref["id"]) if ref else None, "refined_name": ref["name"] if ref else None,
            })
        return sorted(out, key=lambda x: x["name"].lower())

    def _rows(self, rows: list[dict]) -> list[dict]:
        out = [{
            "terminal": r.get("terminal_name"), "system": r.get("star_system_name"), "place": self._place(r),
            "price": r.get("price_sell") or 0, "avg_week": r.get("price_sell_avg_week") or 0,
            "updated": r.get("date_modified") or 0,
        } for r in rows if (r.get("price_sell") or 0) > 0]
        return sorted(out, key=lambda x: -x["price"])

    def sell(self, ore_id: int) -> dict:
        ore = next((o for o in self.ores() if o["id"] == ore_id), None)
        if not ore:
            raise LookupError("unknown ore id")
        raw = self._rows(self._get("commodities_raw_prices", id_commodity=ore_id))
        if not raw:   # gemme come Hadanite o Aphorite: UEX le elenca tra le merci normali
            raw = self._rows(self._get("commodities_prices", id_commodity=ore_id))
        res = {"ore": ore, "raw": raw, "refined": []}
        if ore["refined_id"]:
            res["refined"] = self._rows(self._get("commodities_prices", id_commodity=ore["refined_id"]))
        return res

    def refine(self, ore_id: int) -> dict:
        yields = [{
            "terminal": r.get("terminal_name"), "system": r.get("star_system_name"), "place": self._place(r),
            "bonus": r.get("value") or 0, "updated": r.get("date_modified") or 0,
        } for r in self._get("refineries_yields") if int(r.get("id_commodity") or 0) == ore_id]
        methods = [{"name": r["name"], "yield": r.get("rating_yield"), "cost": r.get("rating_cost"),
                    "speed": r.get("rating_speed")} for r in self._get("refineries_methods")]
        return {"yields": sorted(yields, key=lambda x: -x["bonus"]),
                "methods": sorted(methods, key=lambda m: (-(m["yield"] or 0), m["cost"] or 0))}


MARKET: Market | None = None
SOURCE: LiveSource | DemoSource


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(STATIC), **kw)

    def end_headers(self):
        # niente cache: dopo un aggiornamento basta ricaricare la pagina
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, fmt, *args):  # meno rumore in console
        # str(): per gli errori (404…) il primo argomento è un numero, non la riga della richiesta
        if "/api/stream" not in (str(args[0]) if args else ""):
            super().log_message(fmt, *args)

    # ---- protezioni per chi apre la pagina da un browser -------------------
    def _host_allowed(self) -> bool:
        """Contro il DNS rebinding: accetta solo Host che sono IP, localhost o nomi locali.

        Un sito malevolo può far risolvere il proprio dominio a 127.0.0.1, ma il browser
        continua a mandare il suo dominio nell'header Host: qui lo rifiutiamo.
        """
        host = (self.headers.get("Host") or "").strip().lower()
        if host.startswith("["):                      # [::1]:8642
            name = host[1:host.find("]")] if "]" in host else ""
        else:
            name = host.rsplit(":", 1)[0] if host.count(":") == 1 else host
        if not name:
            return False
        if name == "localhost" or name.endswith((".localhost", ".local")):
            return True
        if name in (socket.gethostname().lower(), socket.gethostname().lower().split(".")[0]):
            return True
        try:
            ipaddress.ip_address(name)
            return True
        except ValueError:
            return False

    def _same_origin(self) -> bool:
        """Contro il CSRF: un POST con Origin deve arrivare dalla pagina stessa."""
        origin = self.headers.get("Origin")
        if origin is None:                            # curl, script locali: nessun Origin
            return True
        return urlsplit(origin).netloc.lower() == (self.headers.get("Host") or "").lower()

    def _forbidden(self, why: str):
        return self._json({"error": why}, HTTPStatus.FORBIDDEN)

    def _json(self, obj, code=HTTPStatus.OK):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if not self._host_allowed():
            return self._forbidden("host not allowed")
        if self.path == "/api/stream":
            return self._sse()
        if self.path == "/api/state":
            with HUB.lock:  # copia sotto lock, scrittura fuori: un client lento non blocca l'hub
                snap = {"status": dict(HUB.status), "frame": HUB.latest, "events": list(HUB.events)}
            return self._json(snap)
        if self.path.startswith("/api/market/"):
            return self._market()
        if self.path == "/api/brands":
            return self._json({"files": list_files(BRANDS, BRAND_FILE)})
        if self.path == "/api/ships":
            return self._json({"files": list_files(SHIPS, SHIP_FILE)})
        if self.path == "/api/actions":
            try:
                return self._json({"actions": SOURCE.list_actions()})
            except Exception as e:
                return self._json({"error": str(e), "actions": []}, HTTPStatus.BAD_GATEWAY)
        return super().do_GET()

    def _market(self):
        if MARKET is None:
            return self._json({"error": "market disabled (--no-market)"}, HTTPStatus.NOT_FOUND)
        u = urlsplit(self.path)
        q = parse_qs(u.query)
        try:
            if u.path == "/api/market/ores":
                return self._json({"ores": MARKET.ores()})
            if u.path in ("/api/market/sell", "/api/market/refine"):
                ore_id = int((q.get("id") or ["x"])[0])
                return self._json(MARKET.sell(ore_id) if u.path.endswith("sell") else MARKET.refine(ore_id))
        except ValueError:
            return self._json({"error": "id must be a number"}, HTTPStatus.BAD_REQUEST)
        except LookupError as e:
            return self._json({"error": str(e)}, HTTPStatus.NOT_FOUND)
        except MarketError as e:
            return self._json({"error": str(e)}, HTTPStatus.BAD_GATEWAY)
        return self._json({"error": "not found"}, HTTPStatus.NOT_FOUND)

    def do_POST(self):
        if not self._host_allowed():
            return self._forbidden("host not allowed")
        if self.path != "/api/action":
            return self._json({"error": "not found"}, HTTPStatus.NOT_FOUND)
        # application/json obbligatorio: da un altro sito il browser deve fare un preflight
        # CORS, che questo server non autorizza. Insieme al controllo di Origin blocca il CSRF.
        ctype = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if ctype != "application/json":
            return self._json({"error": "Content-Type must be application/json"},
                              HTTPStatus.UNSUPPORTED_MEDIA_TYPE)
        if not self._same_origin():
            return self._forbidden("cross-origin request")
        try:
            length = int(self.headers.get("Content-Length", 0))
        except ValueError:
            length = -1
        if not 0 <= length <= 4096:
            return self._json({"error": "bad Content-Length"}, HTTPStatus.BAD_REQUEST)
        try:
            body = json.loads(self.rfile.read(length) or b"{}")
            name = str(body["action_name"])[:128]
            hold = body.get("hold_ms")
            hold = max(0, min(int(hold), 10_000)) if hold else None
            res = SOURCE.trigger(name, hold)
            return self._json(res)
        except Exception as e:
            return self._json({"status": "ERROR", "message": str(e)}, HTTPStatus.BAD_GATEWAY)

    def _sse(self):
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.end_headers()
        q = HUB.subscribe()
        try:
            with HUB.lock:
                init = json.dumps({"type": "status", "data": HUB.status})
            self.wfile.write(f"data: {init}\n\n".encode())
            self.wfile.flush()
            while True:
                try:
                    payload = q.get(timeout=5)
                    self.wfile.write(f"data: {payload}\n\n".encode())
                except queue.Empty:
                    self.wfile.write(b": ping\n\n")
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass
        finally:
            HUB.unsubscribe(q)


def main() -> None:
    global SOURCE
    ap = argparse.ArgumentParser(description="HoloPiP: local telemetry dashboard for Star Citizen (unofficial)")
    ap.add_argument("--demo", action="store_true", help="usa dati simulati")
    ap.add_argument("--endpoint", default="127.0.0.1:2942", help="host:porta del gioco")
    ap.add_argument("--passphrase", default=os.environ.get("SC_TELEMETRY_PASSPHRASE", ""),
                    help="passphrase del gioco (sconsigliato: resta nella cronologia della shell)")
    ap.add_argument("--passphrase-file", default=str(PASSPHRASE_FILE),
                    help="file con la passphrase nella prima riga (default: .passphrase)")
    ap.add_argument("--host", default="127.0.0.1", help="interfaccia HTTP (0.0.0.0 per tablet in LAN)")
    ap.add_argument("--port", type=int, default=8642)
    ap.add_argument("--no-market", action="store_true",
                    help="disattiva la pagina Mining e ogni richiesta ai prezzi di UEX Corp")
    args = ap.parse_args()

    global MARKET
    MARKET = None if args.no_market else Market()

    if args.demo:
        SOURCE = DemoSource()
    else:
        # priorita': --passphrase / SC_TELEMETRY_PASSPHRASE, poi il file
        pfile = None if args.passphrase else Path(args.passphrase_file)
        passphrase = args.passphrase or read_passphrase_file(pfile)
        if not passphrase:
            sys.exit(f"Serve la passphrase: scrivila in {pfile} (prima riga), "
                     "oppure usa --passphrase / SC_TELEMETRY_PASSPHRASE, oppure --demo")
        SOURCE = LiveSource(args.endpoint, passphrase, pfile)
    SOURCE.start()

    srv = ThreadingHTTPServer((args.host, args.port), Handler)
    srv.daemon_threads = True
    print(f"PiP telemetry su http://{args.host}:{args.port}  ({'DEMO' if args.demo else 'LIVE ' + args.endpoint})")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
