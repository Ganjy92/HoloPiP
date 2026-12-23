// Frontend PiP: riceve i frame via SSE da /api/stream e aggiorna i pannelli.
// I nomi dei campi sono quelli del proto sc.game.telemetry.v1 (snake_case),
// gli enum arrivano come stringhe (es. "QUANTUM_TRAVEL_STATE_TRAVELING"),
// gli int64 come stringhe (MessageToDict).
"use strict";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pct = (x) => `${Math.round((x ?? 0) * 100)}%`;
const clamp01 = (x) => Math.max(0, Math.min(1, x ?? 0));
const enumShort = (v, prefix) => (v && !String(v).endsWith("_UNSPECIFIED") ? String(v).replace(prefix, "").replace(/_/g, " ") : "—");
const fmt = (n, d = 0) => (n === undefined || n === null || Number.isNaN(+n) ? "—" : (+n).toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d }));
const setText = (id, v) => { const el = $(id); if (el && el.textContent !== String(v)) el.textContent = v; };
const setTag = (id, text, cls = "") => { const el = $(id); el.textContent = text; el.className = `tag ${cls}`; };
const fillBar = (el, ratio, invert = false) => {
  const r = clamp01(ratio);
  el.style.width = `${r * 100}%`;
  const bad = invert ? r > 0.85 : r < 0.2, warn = invert ? r > 0.6 : r < 0.4;
  el.className = `bar-fill${bad ? " bad" : warn ? " warn" : ""}`;
};

// In 5.0.4 i nomi delle armi arrivano come nome interno + id entità
// (es. "ASAD_DistortionRepeater_S3_1001708676832"): togliamo l'id e gli underscore.
function weaponName(n) {
  return String(n || "—").replace(/_\d{6,}$/, "").replace(/_/g, " ");
}

function fmtSpeed(ms) {
  if (ms === undefined) return "—";
  if (ms > 1e6) return `${fmt(ms / 299792458, 3)} c`;
  return `${fmt(ms)} m/s`;
}
function fmtDist(m) {
  if (m === undefined) return "—";
  if (m > 1e9) return `${fmt(m / 1e9, 2)} Gm`;
  if (m > 1e6) return `${fmt(m / 1e6, 1)} Mm`;
  if (m > 1e3) return `${fmt(m / 1e3, 1)} km`;
  return `${fmt(m)} m`;
}
function fmtDur(s) {
  if (s === undefined || s === null) return "—";
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  return (h ? `${h}:` : "") + `${String(m).padStart(h ? 2 : 1, "0")}:${String(ss).padStart(2, "0")}`;
}

// ---------------------------------------------------------------- statics
(function buildCompass() {
  const g = $("compass-rose");
  let html = "";
  for (let a = 0; a < 360; a += 10) {
    const major = a % 30 === 0;
    const r1 = 88, r2 = major ? 74 : 80;
    const rad = (a - 90) * Math.PI / 180;
    html += `<line class="tick${major ? " major" : ""}" x1="${100 + r1 * Math.cos(rad)}" y1="${100 + r1 * Math.sin(rad)}" x2="${100 + r2 * Math.cos(rad)}" y2="${100 + r2 * Math.sin(rad)}"/>`;
    if (major) {
      const lbl = { 0: "N", 90: "E", 180: "S", 270: "W" }[a] ?? String(a / 10);
      const r3 = 62;
      html += `<text class="card" text-anchor="middle" dominant-baseline="middle" x="${100 + r3 * Math.cos(rad)}" y="${100 + r3 * Math.sin(rad)}" transform="rotate(${a} ${100 + r3 * Math.cos(rad)} ${100 + r3 * Math.sin(rad)})">${lbl}</text>`;
    }
  }
  g.innerHTML = html;
})();

const ECG = { pts: Array(100).fill(15), phase: 0 };
function tickEcg(bpm) {
  // finto tracciato sincronizzato al battito reale
  const beatsPerTick = (bpm || 60) / 60 / 20;
  ECG.phase += beatsPerTick;
  let y = 15;
  const p = ECG.phase % 1;
  if (p < 0.04) y = 15 - p * 300; else if (p < 0.08) y = 3 + (p - 0.04) * 600; else if (p < 0.11) y = 27 - (p - 0.08) * 400;
  ECG.pts.push(y); ECG.pts.shift();
  $("ecg").querySelector("polyline").setAttribute("points", ECG.pts.map((v, i) => `${i * 2},${v}`).join(" "));
}

// ---------------------------------------------------------------- renderers
function renderGame(f) {
  const g = f.game || {};
  setText("g-state", enumShort(g.state, "GAME_STATE_"));
  setText("g-mode", g.game_mode || "—");
  setText("g-shard", g.debug?.shard_name || g.debug?.shard_id || "—");
  setText("g-seq", f.header?.sequence ?? "—");
  const t = +f.header?.game_time_unix_ms;
  // nel menu l'orologio non è ancora sincronizzato col server (valori piccoli, non una data)
  setText("g-time", t > 1e12 ? new Date(t).toISOString().slice(11, 19) : "—");
  renderDebug(g.debug);
}

function renderActor(a) {
  if (!a) { setText("a-name", "NO PLAYER"); setTag("a-loco", "MENU"); return; }
  const v = a.vitals || {}, s = a.state || {}, e = a.environment || {};
  setText("a-name", s.player_name || "—");
  setTag("a-loco", enumShort(s.locomotion, "ACTOR_LOCOMOTION_STATE_"));
  setText("a-hr", fmt(v.heart_rate));
  tickEcg(v.heart_rate);

  const rows = [
    ["HEALTH", v.health, false],
    ["OXYGEN", v.oxygen, false],
    ["HUNGER", v.hunger, false],
    ["THIRST", v.thirst, false],
  ];
  let html = rows.map(([n, g, inv]) => {
    const r = g && g.max ? g.current / g.max : 0;
    const cls = r < 0.2 ? "bad" : r < 0.4 ? "warn" : "";
    return `<div class="gauge-row"><span class="lbl">${n}</span><div class="bar seg"><div class="bar-fill ${cls}" style="width:${clamp01(r) * 100}%"></div></div><span class="v">${g && g.max ? pct(r) : "—"}</span></div>`;
    // in percentuale: nel gioco reale l'ossigeno va da 0 a 1, gli altri da 0 a 100
  }).join("");
  const bt = v.body_temperature?.current;
  const btCls = bt > 38.5 || bt < 35 ? "bad" : "";
  html += `<div class="gauge-row"><span class="lbl">BODY TEMP</span><div class="bar seg"><div class="bar-fill ${btCls}" style="width:${clamp01((bt - 30) / 14) * 100}%"></div></div><span class="v">${fmt(bt, 1)}°</span></div>`;
  $("vitals").innerHTML = html;

  setText("a-grav", `${fmt(v.gravity, 2)} g`);
  setText("a-press", `${fmt(v.pressure, 2)} atm`);
  setText("a-ext", fmt(e.external_temperature, 1));
  setText("a-rad", fmt(e.ambient_radiation_rate, 2));
  setText("a-atmo", e.breathable_atmosphere ? "OK" : "NO O₂");
  setText("a-intox", ["SOBER", "MILD", "HIGH", "OD"][v.intoxication_level ?? 0] ?? "—");

  const loc = s.location || {};
  $("a-hier").innerHTML = (loc.hierarchy || []).map((l) => `<span>${esc(l.display_name)}</span>`).join("") || "—";
  setText("a-juris", loc.jurisdiction?.display_name || "—");
  setTag("a-armistice", loc.armistice_zone ? "ARMISTICE" : "OPEN SPACE", loc.armistice_zone ? "good" : "warn");
  const cs = s.crime_stat ?? 0;
  setText("a-crime", cs ? "★".repeat(cs) : "CLEAN");
  $("a-crime").style.color = cs ? "var(--red)" : "";
  setText("a-uec", `${fmt(s.uec_balance)} aUEC`);
  setText("a-role", enumShort(s.crew_role, "ACTOR_CREW_ROLE_"));
  setTag("v-opmode", enumShort(s.operator_mode, "ACTOR_OPERATOR_MODE_"));

  renderContract(s.tracked_contract);
}

// il contratto arriva completo una volta per revisione: lo teniamo in cache
let contractCache = { revision: null, details: null };
function renderContract(c) {
  if (!c) { contractCache = { revision: null, details: null }; }
  else if (c.details) contractCache = { revision: c.revision, details: c.details };
  const d = contractCache.details;
  if (!d) {
    setText("c-title", "No tracked contract"); setText("c-giver", ""); setText("c-obj", ""); setText("c-count", "");
    $("c-prog").style.width = "0"; setTag("c-timer", "—"); return;
  }
  setText("c-title", d.title || "—");
  setText("c-giver", d.giver_name || "");
  setText("c-obj", d.current_objective?.text || "");
  const tot = d.objectives_total || 0, done = d.objectives_completed || 0;
  $("c-prog").style.width = tot ? `${(done / tot) * 100}%` : "0";
  setText("c-count", tot ? `${done}/${tot} OBJ` : "");
  if (d.ends_at_unix_ms) {
    const left = (+d.ends_at_unix_ms - Date.now()) / 1000;
    setTag("c-timer", fmtDur(left), left < 300 ? "bad" : "");
  } else setTag("c-timer", "NO LIMIT");
}

// ---------------------------------------------------------------- loghi produttori
// Le immagini non sono nella repo (sono asset CIG): ognuno le mette in static/brands/.
// Il server elenca i file in /api/brands; se manca l'immagine si vede una sigla.
let brandFiles = null;
fetch("/api/brands").then((r) => r.json()).then((d) => { brandFiles = d.files || []; lastBrand = null; }).catch(() => { brandFiles = []; });
let lastBrand = null;
const slug = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
function brandFile(manu) {
  if (!brandFiles?.length || !manu) return null;
  const full = slug(manu), first = full.split("-")[0];
  for (const want of [full, first]) {
    const f = brandFiles.find((n) => n.replace(/\.[a-z]+$/, "") === want);
    if (f) return `brands/${encodeURIComponent(f)}`;
  }
  return null;
}
function brandCode(manu) {
  const w = String(manu || "").toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  if (!w.length) return "";
  return w.length > 1 ? w.slice(0, 3).map((x) => x[0]).join("") : w[0].slice(0, 4);
}
function renderBrand(manu) {
  const key = `${manu}|${brandFiles ? brandFiles.length : "?"}`;
  if (key === lastBrand) return;
  lastBrand = key;
  const plate = $("v-brand"), wall = $("v-wall"), src = brandFile(manu);
  if (!manu) { plate.hidden = true; wall.hidden = true; window.holoAsset?.("logo", false); return; }
  plate.hidden = false;
  plate.classList.toggle("img", !!src);
  plate.innerHTML = src ? `<img src="${src}" alt="${esc(manu)}">` : `<span>${esc(brandCode(manu))}</span>`;
  plate.title = manu;
  if (src) { wall.src = src; wall.hidden = false; } else { wall.hidden = true; wall.removeAttribute("src"); }
  window.holoAsset?.("logo", !!src);
}

function renderVehicle(veh) {
  const v = veh?.state;
  if (!v) {
    setText("v-name", "NO VEHICLE"); setText("v-manu", ""); setTag("v-mm", "—");
    setText("shield-lvl", "SHD —"); renderBrand(""); window.Ship3D?.update(null);
    return false;
  }
  setText("v-name", v.name || v.class_name);
  setText("v-manu", v.manufacturer || "");
  renderBrand(v.manufacturer || "");
  const mm = v.master_mode;
  setTag("v-mm", mm ? enumShort(mm.mode, "VEHICLE_MASTER_MODE_") + (mm.spooled ? "" : " …") : "—",
    mm?.mode === "VEHICLE_MASTER_MODE_SCM" ? "warn" : mm?.mode === "VEHICLE_MASTER_MODE_STEALTH" ? "good" : "");

  // modellino 3D: scafo, sistemi e scudi
  window.Ship3D?.update(v);
  setText("shield-lvl", v.shields ? `SHD ${pct(v.shields.level)}` + (v.health !== undefined ? ` · HULL ${pct(v.health)}` : "") : "NO SHIELDS");

  // gauges
  const inst = v.flight?.instruments || {};
  const gauges = [
    ["HULL", v.health],
    ["HYDROGEN", inst.hydrogen_fuel],
    ["QUANTUM", inst.quantum_fuel],
  ].filter(([, x]) => x !== undefined);
  $("v-gauges").innerHTML = gauges.map(([n, r]) => {
    const cls = r < 0.2 ? "bad" : r < 0.4 ? "warn" : "";
    return `<div class="gauge-row"><span class="lbl">${n}</span><div class="bar seg"><div class="bar-fill ${cls}" style="width:${clamp01(r) * 100}%"></div></div><span class="v">${pct(r)}</span></div>`;
  }).join("");

  const doors = v.doors;
  const flags = [
    ["LIGHTS", v.lights_enabled],
    ["DOORS " + (doors ? enumShort(doors.open_state, "DOOR_OPEN_STATE_") : "—"), doors?.open_state === "DOOR_OPEN_STATE_OPENED"],
    [doors ? enumShort(doors.lock_state, "DOOR_LOCK_STATE_") : "NO LOCK", doors?.lock_state === "DOOR_LOCK_STATE_LOCKED"],
    [enumShort(v.type, "VEHICLE_TYPE_"), true],
  ];
  $("v-flags").innerHTML = flags.map(([n, on]) => `<span class="chip ${on ? "on" : ""}">${esc(n)}</span>`).join("");

  // annunciator
  const ann = v.annunciators || {};
  const keys = ["pwr", "wpn", "thr", "shld", "cool", "qdrv", "radr", "prox", "hit", "misl"];
  $("annun").innerHTML = keys.map((k) => {
    const st = ann[k] || "";
    let cls = "";
    if (st.endsWith("NOMINAL")) cls = "nominal";
    else if (st.includes("MINOR")) cls = "minor";
    else if (st.includes("MAJOR")) cls = "major";
    if (st.includes("FLASHING")) cls += " flash";
    return `<div class="ann ${cls}" title="${esc(st)}">${k.toUpperCase()}</div>`;
  }).join("");

  // power
  const pw = v.power || {};
  const pnames = { powerplants: "REACTOR", engines: "ENGINES", weapons: "WEAPONS", coolers: "COOLERS", life_support: "LIFE SUP", gravity_generators: "GRAV GEN", sensors: "SENSORS", shield_generators: "SHD GEN", shield_emitters: "SHD EMIT" };
  $("power").innerHTML = Object.entries(pnames).map(([k, n]) => `<span class="chip ${pw[k] ? "on" : ""}">${n}</span>`).join("");

  renderFlight(v.flight);
  renderQuantum(v.quantum_travel);
  return true;
}

function renderFlight(fl) {
  const st = fl?.state || {}, i = fl?.instruments || {}, s = fl?.settings || {};
  setTag("f-landed", fl ? (st.is_landed ? "LANDED" : "AIRBORNE") : "—", st.is_landed ? "good" : "");
  setText("f-speed", fmtSpeed(i.speed));
  setText("f-g", i.g_meter ? `${fmt(i.g_meter.current, 1)}g` : "—");
  setText("f-gmax", i.g_meter ? `PEAK ${fmt(i.g_meter.max, 1)}g` : "");
  setText("f-alt", !fl ? "—" : i.altitude !== undefined ? fmtDist(i.altitude) : "SPACE");
  setText("f-ralt", fmtDist(i.radar_altitude));
  const vsi = i.vertical_speed_indicator;
  setText("f-vsi", vsi === undefined ? "—" : `${vsi >= 0 ? "▲" : "▼"} ${fmt(Math.abs(vsi), 1)}`);
  setText("f-rho", fmt(i.atmospheric_density, 3));
  setText("f-gear", enumShort(st.gear, "VEHICLE_COMPONENT_DEPLOYMENT_STATE_"));
  setText("f-vtol", enumShort(st.vtol, "VEHICLE_COMPONENT_DEPLOYMENT_STATE_"));
  const hd = i.heading ?? 0;
  $("compass-rose").style.transform = `rotate(${-hd}deg)`;
  setText("f-heading", `${String(Math.round(hd) % 360).padStart(3, "0")}°`);

  const b = i.boost;
  fillBar($("f-boost"), b?.reserves);
  setText("f-boost-txt", b ? `${b.engaged ? "ENGAGED " : ""}${b.critical ? "CRITICAL " : ""}${pct(b.reserves)}` : "");

  const ifcs = {
    ifcs_core: "CORE", ifcs_coupled: "COUPLED", ifcs_g_safe: "G-SAFE", ifcs_esp: "ESP",
    ifcs_gravity_compensation: "GRAV COMP", ifcs_speed_limiter: "SPD LIM", ifcs_cruise_mode: "CRUISE",
    ifcs_proximity_assist: "PROX", ifcs_proximity_assist_landing: "PROX LDG", ifcs_stability: "STABILITY",
    ifcs_wind_compensation: "WIND COMP", ifcs_command_behaviour: "CMD BEHAV",
  };
  $("ifcs").innerHTML = fl ? Object.entries(ifcs).map(([k, n]) => {
    const a = s[k];
    if (!a || !a.enabled) return `<span class="chip" style="opacity:.35">${n}</span>`;
    return `<span class="chip ${a.active ? "on" : "off-avail"}">${n}</span>`;
  }).join("") : "";
}

function renderQuantum(q) {
  if (!q) { setTag("q-state", "N/A"); setText("q-dest", "—"); setText("q-eta", "—"); setText("q-dist", "—"); fillBar($("q-spool"), 0); fillBar($("q-cal"), 0); return; }
  const st = q.state || "";
  setTag("q-state", enumShort(st, "QUANTUM_TRAVEL_STATE_"),
    st.endsWith("TRAVELING") ? "good" : st.endsWith("ALIGNING") ? "warn" : st.endsWith("COOLDOWN") ? "bad" : "");
  setText("q-dest", q.destination?.display_name || "—");
  setText("q-eta", fmtDur(q.eta_seconds));
  setText("q-dist", fmtDist(q.remaining_distance_m));
  $("q-spool").style.width = pct(q.spool_ratio); $("q-spool").className = "bar-fill";
  $("q-cal").style.width = pct(q.calibration_ratio); $("q-cal").className = "bar-fill";
}

function renderWeapons(w) {
  if (!w) { setTag("w-preset", "—"); $("w-list").innerHTML = '<li class="dim">no weapon control</li>'; $("w-cm").innerHTML = ""; return; }
  setTag("w-preset", w.preset_name || `GROUP ${w.preset_index ?? 0}`);
  $("w-list").innerHTML = (w.weapons || []).map((x) => {
    const st = !x.is_powered ? ["OFF", "var(--holo-mute)"] : x.ready_to_fire ? ["READY", "var(--green)"] : ["SAFE", "var(--amber)"];
    return `<li style="opacity:${x.contained_in_preset ? 1 : .45}"><span title="${esc(x.name)}">${esc(weaponName(x.name))}</span><span class="st" style="color:${st[1]}">${st[0]}</span></li>`;
  }).join("") || '<li class="dim">—</li>';
  $("w-cm").innerHTML = (w.countermeasures || []).map((c) =>
    `<div class="cell"><div class="lbl">${c.type?.includes("DECOY") ? "DECOY" : "NOISE"}</div><div class="val">${esc(c.amount ?? 0)}</div></div>`).join("");
}

function renderDebug(d) {
  if (!d) return;
  const cells = [
    ["FPS", fmt(d.fps)], ["FRAME", `${fmt(d.frame_time_ms, 1)} ms`], ["MAIN", `${fmt(d.main_thread_ms, 1)} ms`], ["GPU", d.gpu_ms !== undefined ? `${fmt(d.gpu_ms, 1)} ms` : "—"],
    ["PING", d.network ? `${fmt(d.network.ping_ms)} ms` : "—"], ["LOSS", d.network ? `${fmt(d.network.packet_loss_percent, 1)}%` : "—"],
    ["IN", d.network ? `${fmt(d.network.bits_per_second_in / 1000)} kb/s` : "—"], ["OUT", d.network ? `${fmt(d.network.bits_per_second_out / 1000)} kb/s` : "—"],
    ["SRV FPS", d.server ? fmt(d.server.fps, 1) : "—"], ["SRV MAX", d.server ? `${fmt(d.server.max_frame_time_ms)} ms` : "—"],
    ["VRAM", d.vram ? `${fmt(d.vram.used_mb / 1024, 1)}/${fmt(d.vram.budget_mb / 1024, 1)} GB` : "—"], ["HITCH", d.server ? fmt(d.server.hitch_count) : "—"],
  ];
  $("debug").innerHTML = cells.map(([n, v]) => `<div class="cell"><div class="lbl">${n}</div><div class="val">${v}</div></div>`).join("");
}

// eventi discreti
const EVENT_LBL = { ACTOR_SPAWN: "SPAWN", ACTOR_DEAD: "KIA", ACTOR_ENTER_SEAT: "ENTER SEAT", ACTOR_LEAVE_SEAT: "LEAVE SEAT", ACTOR_RESPAWN: "RESPAWN", ACTOR_DOWNED: "DOWNED" };
let eventCount = 0;
function pushEvents(evs) {
  if (!evs?.length) return;
  const ul = $("events");
  if (!eventCount) ul.innerHTML = "";
  for (const e of evs) {
    eventCount++;
    const k = String(e.type || "").replace("GAME_EVENT_TYPE_", "");
    const li = document.createElement("li");
    li.innerHTML = `<span class="t">${new Date().toLocaleTimeString("en-GB")}</span>${esc(EVENT_LBL[k] || k)}`;
    ul.prepend(li);
  }
  while (ul.children.length > 40) ul.lastChild.remove();
}

// ---------------------------------------------------------------- stream
let latest = null, dirty = false, lastFrameAt = 0;
function render() {
  if (dirty && latest) {
    dirty = false;
    renderGame(latest);
    renderActor(latest.actor);
    const hasVeh = renderVehicle(latest.vehicle);
    if (!hasVeh) { renderFlight(null); renderQuantum(null); }
    renderWeapons(latest.weapons);
    miningTick();
  }
  const stale = Date.now() - lastFrameAt > 2000;
  $("offline").classList.toggle("d-none", !stale || !linkStatus.connected);
  if (stale && linkStatus.connected) setText("offline-msg", "Stream stalled: no frame for 2 s");

}

let linkStatus = { connected: false };
function setLink(st) {
  linkStatus = st;
  const dot = $("link-dot");
  dot.className = "dot " + (st.connected ? "ok" : st.error ? "" : "warn");
  setText("link-text", `${(st.mode || "").toUpperCase()} · ${st.connected ? "LINKED" : st.error || "CONNECTING"}`);
  if (!st.connected) { $("offline").classList.remove("d-none"); setText("offline-msg", st.error || "Waiting for the game on 127.0.0.1:2942…"); }
}

function connect() {
  const es = new EventSource("/api/stream");
  es.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.type === "status") setLink(msg.data);
    else if (msg.type === "frame") {
      latest = msg.data; dirty = true; lastFrameAt = Date.now();
      pushEvents(msg.data.events?.events);
    }
  };
  es.onerror = () => setLink({ connected: false, error: "HoloPiP server unreachable", mode: "?" });
}

// ---------------------------------------------------------------- actions
let allActions = [];
async function loadActions() {
  try {
    const r = await fetch("/api/actions").then((x) => x.json());
    allActions = r.actions || [];
    if (r.error) setText("act-result", r.error);
  } catch (e) { setText("act-result", String(e)); }
  drawActions();
  drawPip();
}

const prettyAction = (n) => n.replace(/^v_/, "").replace(/_/g, " ").toUpperCase();
const prettyCat = (c) => (c || "other").replace(/_/g, " ").toUpperCase();

// Invia un'azione al gioco. Usata da entrambe le viste; `el` riceve il lampo ok/errore.
async function fireAction(name, hold, el) {
  const body = { action_name: name };
  if (hold) body.hold_ms = 1500;
  let ok = false;
  try {
    const r = await fetch("/api/action", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((x) => x.json());
    ok = /_OK$/.test(r.status || "");
    setText("act-result", `${name}${hold ? " (hold)" : ""} → ${enumShort(r.status, "TRIGGER_GAME_ACTION_STATUS_")} ${r.message || ""}`);
  } catch (e) { setText("act-result", `${name} → ${e}`); }
  if (el) {
    el.classList.remove("fired-ok", "fired-err"); void el.offsetWidth;   // riavvia l'animazione
    el.classList.add(ok ? "fired-ok" : "fired-err");
  }
}

// ---- vista elenco
function drawActions() {
  const q = $("act-filter").value.toLowerCase();
  const list = allActions.filter((a) => !q || a.action_name.toLowerCase().includes(q) || (a.category || "").toLowerCase().includes(q));
  // raggruppa per categoria (in live sono ~190 azioni in ~17 categorie)
  const groups = {};
  for (const a of list) (groups[a.category || "other"] ||= []).push(a);
  const btn = (a) =>
    `<button class="btn-pip ${a.holdable ? "hold" : ""}" data-a="${esc(a.action_name)}" data-h="${a.holdable ? 1 : 0}" title="${esc(a.action_name)}${a.holdable ? " · Shift+click = hold 1.5 s" : ""}">${esc(a.action_name.replace(/^v_/, ""))}</button>`;
  $("actions").innerHTML = Object.keys(groups).sort().map((c) =>
    `<div class="act-group"><div class="lbl">${esc(c.replace(/_/g, " "))} <span class="dim">${groups[c].length}</span></div><div class="d-flex flex-wrap gap-1">${groups[c].map(btn).join("")}</div></div>`
  ).join("") || '<span class="dim small">no actions: turn on “Game Telemetry Actions” in the game</span>';
}
$("act-filter").addEventListener("input", drawActions);
$("act-refresh").addEventListener("click", loadActions);
$("actions").addEventListener("click", (ev) => {
  const b = ev.target.closest("button[data-a]");
  if (b) fireAction(b.dataset.a, b.dataset.h === "1" && ev.shiftKey, b);
});

// ---- vista PiP: una categoria per pagina, come i pannelli in gioco
const pip = { cats: [], groups: {}, cat: 0, sel: {} };   // sel: indice selezionato per categoria
let actView = localStorage.getItem("holopip.actView") === "pip" ? "pip" : "list";

function setActView(v) {
  actView = v;
  localStorage.setItem("holopip.actView", v);
  $("act-list-view").classList.toggle("d-none", v === "pip");
  $("act-pip-view").classList.toggle("d-none", v !== "pip");
  $("act-view").textContent = v === "pip" ? "≡" : "▦";
  $("act-view").title = v === "pip" ? "List view (V)" : "PiP view (V)";
  $("act-view").setAttribute("aria-label", v === "pip" ? "List view" : "PiP view");
  if (v === "pip") drawPip();
}

function drawPip() {
  pip.groups = {};
  for (const a of allActions) (pip.groups[a.category || "other"] ||= []).push(a);
  pip.cats = Object.keys(pip.groups).sort();
  pip.cat = Math.min(pip.cat, Math.max(0, pip.cats.length - 1));
  $("ap-cats").innerHTML = pip.cats.map((c, i) =>
    `<button class="ap-cat" data-i="${i}">${esc(prettyCat(c))}</button>`).join("");
  drawPipPage();
}

function drawPipPage() {
  const c = pip.cats[pip.cat];
  const grid = $("ap-grid");
  if (!c) {
    setText("ap-cat-name", "—"); setText("ap-cat-idx", "");
    grid.innerHTML = '<span class="dim small">no actions: turn on “Game Telemetry Actions” in the game</span>';
    return;
  }
  const list = pip.groups[c];
  const sel = Math.min(pip.sel[c] ?? 0, list.length - 1);
  pip.sel[c] = sel;
  setText("ap-cat-name", prettyCat(c));
  setText("ap-cat-idx", `${pip.cat + 1}/${pip.cats.length}`);
  document.querySelectorAll("#ap-cats .ap-cat").forEach((b, i) => { b.classList.toggle("on", i === pip.cat); b.toggleAttribute("aria-current", i === pip.cat); });
  grid.innerHTML = list.map((a, i) =>
    `<button class="ap-tile ${a.holdable ? "hold" : ""} ${i === sel ? "sel" : ""}" data-i="${i}" title="${esc(a.action_name)}">` +
    `<span class="ap-n">${String(i + 1).padStart(2, "0")}</span><span class="ap-l">${esc(prettyAction(a.action_name))}</span>` +
    `${a.holdable ? '<span class="ap-h">HOLD</span>' : ""}</button>`).join("");
  grid.scrollTop = 0;
  keepVisible();
  const tab = document.querySelector("#ap-cats .ap-cat.on");
  if (tab) { const s = $("ap-cats"); s.scrollLeft = tab.offsetLeft - s.clientWidth / 2 + tab.offsetWidth / 2; }
}

// scorre solo la griglia (non la pagina) per tenere visibile il riquadro selezionato
function keepVisible() {
  const grid = $("ap-grid"), t = grid.querySelector(".ap-tile.sel");
  if (!t) return;
  if (t.offsetTop < grid.scrollTop) grid.scrollTop = t.offsetTop - 4;
  else if (t.offsetTop + t.offsetHeight > grid.scrollTop + grid.clientHeight) grid.scrollTop = t.offsetTop + t.offsetHeight - grid.clientHeight + 4;
}

function pipCat(d) {
  if (!pip.cats.length) return;
  pip.cat = (pip.cat + d + pip.cats.length) % pip.cats.length;
  drawPipPage();
}

function pipSelect(i) {
  const c = pip.cats[pip.cat];
  if (!c) return;
  const n = pip.groups[c].length;
  pip.sel[c] = Math.max(0, Math.min(n - 1, i));
  document.querySelectorAll("#ap-grid .ap-tile").forEach((t, k) => t.classList.toggle("sel", k === pip.sel[c]));
  keepVisible();
}

function pipFire(hold) {
  const c = pip.cats[pip.cat];
  if (!c) return;
  const i = pip.sel[c] ?? 0, a = pip.groups[c][i];
  if (a) fireAction(a.action_name, hold && a.holdable, $("ap-grid").children[i]);
}

const gridCols = () => getComputedStyle($("ap-grid")).gridTemplateColumns.split(" ").length || 1;

$("act-view").addEventListener("click", () => setActView(actView === "pip" ? "list" : "pip"));
$("ap-cats").addEventListener("click", (ev) => {
  const b = ev.target.closest(".ap-cat");
  if (b) { pip.cat = +b.dataset.i; drawPipPage(); }
});
document.querySelectorAll(".ap-arrow").forEach((b) => b.addEventListener("click", () => pipCat(+b.dataset.d)));

// clic / tocco su un riquadro: lo seleziona e lo esegue; pressione lunga (0,5 s) = hold
let press = null;
$("ap-grid").addEventListener("pointerdown", (ev) => {
  const t = ev.target.closest(".ap-tile");
  if (!t) return;
  pipSelect(+t.dataset.i);
  press = { t, long: false, timer: setTimeout(() => {
    if (!t.classList.contains("hold")) return;
    press.long = true; pipFire(true);
  }, 500) };
});
const endPress = () => { if (press) clearTimeout(press.timer); };
$("ap-grid").addEventListener("pointerup", endPress);
$("ap-grid").addEventListener("pointerleave", endPress);
$("ap-grid").addEventListener("pointercancel", endPress);
$("ap-grid").addEventListener("click", (ev) => {
  const t = ev.target.closest(".ap-tile");
  if (!t) return;
  if (press && press.t === t && press.long) { press = null; return; }   // già inviato come hold
  press = null;
  pipFire(ev.shiftKey);
});
$("ap-grid").addEventListener("contextmenu", (ev) => ev.preventDefault());   // niente menu sulla pressione lunga

// swipe orizzontale sul pannello = cambio categoria (iPad)
let swipe = null;
$("act-pip-view").addEventListener("touchstart", (ev) => {
  const p = ev.touches[0]; swipe = { x: p.clientX, y: p.clientY };
}, { passive: true });
$("act-pip-view").addEventListener("touchend", (ev) => {
  if (!swipe) return;
  const p = ev.changedTouches[0], dx = p.clientX - swipe.x, dy = p.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) pipCat(dx < 0 ? 1 : -1);
});

// tastiera, come nei menu del gioco. Non interferisce mentre si scrive nel filtro.
document.addEventListener("keydown", (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (ev.target.closest && ev.target.closest("input, textarea, select")) return;
  const k = ev.key;
  if (k === "v" || k === "V") { setActView(actView === "pip" ? "list" : "pip"); ev.preventDefault(); return; }
  if (!commandsPipVisible()) return;   // in modalità pagina solo se la pagina Commands è quella visibile
  const c = pip.cats[pip.cat], cur = c ? pip.sel[c] ?? 0 : 0, cols = gridCols();
  const keys = {
    q: () => pipCat(-1), Q: () => pipCat(-1), PageUp: () => pipCat(-1), "[": () => pipCat(-1),
    e: () => pipCat(1), E: () => pipCat(1), PageDown: () => pipCat(1), "]": () => pipCat(1),
    ArrowLeft: () => pipSelect(cur - 1), ArrowRight: () => pipSelect(cur + 1),
    // su/giù cambiano riga solo se la riga esiste (come nei menu del gioco)
    ArrowUp: () => { if (cur - cols >= 0) pipSelect(cur - cols); },
    ArrowDown: () => {
      const n = c ? pip.groups[c].length : 0;
      if (Math.floor(cur / cols) < Math.floor((n - 1) / cols)) pipSelect(Math.min(cur + cols, n - 1));
    },
    Home: () => pipSelect(0), End: () => pipSelect(1e9),
    Enter: () => pipFire(ev.shiftKey), " ": () => pipFire(ev.shiftKey),
  };
  if (keys[k]) { ev.preventDefault(); if (!ev.repeat || k.startsWith("Arrow")) keys[k](); }
});
setActView(actView);

// ---------------------------------------------------------------- modalità pagina
// Un solo pannello per volta a tutto schermo, come le pagine di un MFD; si scorre tra i pannelli
// con A/D (o Q/E e frecce quando non servono ai comandi), con i numeri, con lo swipe o con le schede.
const pages = [...document.querySelectorAll("main section.pip")].map((s) => ({
  el: s, key: s.dataset.title, label: s.dataset.label || s.querySelector(".pip-h > span").textContent.trim(),   // data-label per le intestazioni che cambiano
}));
let pageMode = localStorage.getItem("holopip.pageMode") === "1";
let pageIdx = Math.max(0, pages.findIndex((p) => p.key === localStorage.getItem("holopip.page")));
$("page-tabs").innerHTML = pages.map((p, i) => `<button class="ap-cat" data-i="${i}">${esc(p.label)}</button>`).join("");

// i tasti del pannello comandi valgono solo se quel pannello si vede
function commandsPipVisible() {
  return actView === "pip" && (!pageMode || pages[pageIdx].key === "ACTIONS");
}

function showPage(i) {
  pageIdx = (i + pages.length) % pages.length;
  localStorage.setItem("holopip.page", pages[pageIdx].key);
  pages.forEach((p, k) => p.el.classList.toggle("page-on", k === pageIdx));
  document.querySelectorAll("#page-tabs .ap-cat").forEach((b, k) => { b.classList.toggle("on", k === pageIdx); b.toggleAttribute("aria-current", k === pageIdx); });
  setText("page-idx", `${pageIdx + 1}/${pages.length}`);
  const tab = document.querySelector("#page-tabs .ap-cat.on"), s = $("page-tabs");
  if (tab) s.scrollLeft = tab.offsetLeft - s.clientWidth / 2 + tab.offsetWidth / 2;
  window.scrollTo(0, 0);
  if (pages[pageIdx].key === "ACTIONS" && actView === "pip") drawPipPage();
}

function setPageMode(on) {
  pageMode = on;
  localStorage.setItem("holopip.pageMode", on ? "1" : "0");
  document.body.classList.toggle("page-mode", on);
  $("pagebar").classList.toggle("d-none", !on);
  $("page-toggle").classList.toggle("on", on);
  $("page-toggle").setAttribute("aria-pressed", String(on));
  $("page-toggle").textContent = on ? "▦ ALL" : "▣ PiP";
  $("page-toggle").title = on ? "Show all panels (P)" : "One panel per page (P)";
  if (on) showPage(pageIdx);
  else { pages.forEach((p) => p.el.classList.remove("page-on")); if (actView === "pip") drawPipPage(); }
}

$("page-toggle").addEventListener("click", () => setPageMode(!pageMode));
$("page-tabs").addEventListener("click", (ev) => {
  const b = ev.target.closest(".ap-cat");
  if (b) showPage(+b.dataset.i);
});
document.querySelectorAll("[data-pd]").forEach((b) => b.addEventListener("click", () => showPage(pageIdx + +b.dataset.pd)));

// registrato dopo quello dei comandi: se i comandi hanno già usato il tasto (defaultPrevented) non cambia pagina
document.addEventListener("keydown", (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (ev.target.closest && ev.target.closest("input, textarea, select")) return;
  const k = ev.key;
  if (k === "p" || k === "P") { ev.preventDefault(); setPageMode(!pageMode); return; }
  if (!pageMode || ev.defaultPrevented) return;
  const step = { a: -1, A: -1, d: 1, D: 1, q: -1, Q: -1, e: 1, E: 1, ArrowLeft: -1, ArrowRight: 1, PageUp: -1, PageDown: 1 }[k];
  if (step) { ev.preventDefault(); if (!ev.repeat) showPage(pageIdx + step); return; }
  if (/^[1-9]$/.test(k) && +k <= pages.length) { ev.preventDefault(); showPage(+k - 1); }
});

// swipe orizzontale = pagina successiva/precedente (non sui comandi in vista PiP né sulle schede, che scorrono da sé)
let pswipe = null;
document.addEventListener("touchstart", (ev) => {
  pswipe = null;
  if (!pageMode || ev.touches.length !== 1) return;
  if (ev.target.closest("#act-pip-view:not(.d-none), .page-tabs, .ap-cats")) return;
  pswipe = { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
}, { passive: true });
document.addEventListener("touchend", (ev) => {
  if (!pswipe) return;
  const p = ev.changedTouches[0], dx = p.clientX - pswipe.x, dy = p.clientY - pswipe.y;
  pswipe = null;
  if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) showPage(pageIdx + (dx < 0 ? 1 : -1));
});
setPageMode(pageMode);

// ---------------------------------------------------------------- mining
// Il gioco non invia dati sul minerale: il carico si inserisce a mano. I prezzi arrivano da UEX Corp
// tramite il nostro server (/api/market/*), che non manda a UEX nessun dato della telemetria.
const MINING_MODE = "ACTOR_OPERATOR_MODE_MINING";
const mine = { ores: [], byId: {}, cargo: [], sel: null, tab: "raw", data: {} };
try {
  mine.cargo = JSON.parse(localStorage.getItem("holopip.cargo") || "[]")
    .filter((c) => Number.isInteger(c.id) && c.scu > 0);
} catch { mine.cargo = []; }
const saveCargo = () => localStorage.setItem("holopip.cargo", JSON.stringify(mine.cargo));

// sistema stellare attuale, dalla telemetria (resta nel browser)
const currentSystem = () => ((latest?.actor?.state?.location?.hierarchy || [])[0]?.display_name || "").toLowerCase();
const inSystem = (row, sys) => !!sys && !!row.system && sys.includes(row.system.toLowerCase());
const ageDays = (ts) => (Date.now() / 1000 - ts) / 86400;
const fmtAge = (ts) => (!ts ? "—" : ageDays(ts) < 1 ? `${Math.max(1, Math.round(ageDays(ts) * 24))} h` : `${Math.round(ageDays(ts))} d`);
const ageCls = (ts) => (!ts || ageDays(ts) > 60 ? "old" : ageDays(ts) > 14 ? "aging" : "");
const STALE_DAYS = 90;   // prezzi più vecchi: in fondo alla tabella e fuori dalla stima, se ce n'è uno più recente
const fresh = (r) => r.updated && ageDays(r.updated) <= STALE_DAYS;

// messaggio leggibile per gli errori dei prezzi: cosa è successo e cosa fare
function marketError(e) {
  const m = String(e && e.message || e);
  if (/UEX/.test(m) || /HTTP 502/.test(m)) return "UEX Corp is not answering: check your internet connection, then press ↻";
  if (/Failed to fetch|NetworkError/i.test(m)) return "HoloPiP server unreachable: is server.py still running?";
  return `prices unavailable (${m}): press ↻ to retry`;
}

async function mget(path) {
  const r = await fetch(path);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}

async function loadOres() {
  setText("m-status", "loading prices…");
  try {
    const j = await mget("/api/market/ores");
    mine.ores = j.ores;
    mine.byId = Object.fromEntries(j.ores.map((o) => [o.id, o]));
    $("m-ore").innerHTML = j.ores.map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join("");
    if (!mine.sel && mine.cargo.length) mine.sel = mine.cargo[0].id;
    if (mine.sel) $("m-ore").value = mine.sel;
    await refreshMarket();
  } catch (e) {
    setText("m-status", /disabled/.test(e.message) ? "prices turned off: the server runs with --no-market" : marketError(e));
  }
}

// prezzi di un minerale; il browser li tiene 5 minuti, il server 30
async function fetchOre(id, force) {
  const c = mine.data[id];
  if (c && !force && Date.now() - c.at < 300000) return c;
  const [sell, refine] = await Promise.all([mget(`/api/market/sell?id=${id}`), mget(`/api/market/refine?id=${id}`)]);
  return (mine.data[id] = { at: Date.now(), sell, refine });
}

async function refreshMarket(force = false) {
  const ids = [...new Set([...mine.cargo.map((c) => c.id), mine.sel])].filter((id) => mine.byId[id]);
  try {
    await Promise.all(ids.map((id) => fetchOre(id, force)));
    setText("m-status", `${mine.ores.length} ores · updated ${new Date().toLocaleTimeString("en-GB")}`);
  } catch (e) { setText("m-status", marketError(e)); }
  drawCargo(); drawMarketTable();
}

// miglior prezzo recente: prima nel sistema in cui sei, poi ovunque; se sono tutti vecchi, il migliore vecchio.
// Le righe arrivano già ordinate per prezzo.
function bestRow(rows) {
  const sys = currentSystem();
  return rows.find((r) => fresh(r) && inSystem(r, sys)) || rows.find(fresh) || rows[0] || null;
}

function drawCargo() {
  let total = 0, missing = false;
  $("m-cargo").innerHTML = mine.cargo.map((c, i) => {
    const o = mine.byId[c.id], d = mine.data[c.id];
    const best = d ? bestRow(d.sell.raw) : null;
    const value = best ? best.price * c.scu : null;
    if (value === null) missing = true; else total += value;
    return `<li class="${c.id === mine.sel ? "sel" : ""}" data-i="${i}">` +
      `<span class="m-name">${esc(o ? o.name : "#" + c.id)}</span><span class="m-q">${fmt(c.scu, 2)} SCU</span>` +
      `<span class="m-v">${value === null ? "—" : fmt(value) + " aUEC"}</span>` +
      `<button class="m-del" data-del="${i}" title="Remove" aria-label="Remove ${esc(o ? o.name : "#" + c.id)}">×</button>` +
      `<span class="m-where">${best ? "▸ " + esc(best.terminal) : ""}</span></li>`;
  }).join("") || '<li class="dim">add the ore you are carrying</li>';
  setText("m-total", mine.cargo.length ? `${fmt(total)} aUEC${missing ? " *" : ""}` : "—");
}

function drawMarketTable() {
  document.querySelectorAll("#m-tabs [data-t]").forEach((b) => { b.classList.toggle("on", b.dataset.t === mine.tab); b.setAttribute("aria-pressed", String(b.dataset.t === mine.tab)); });
  const o = mine.byId[mine.sel], d = mine.data[mine.sel], el = $("m-table");
  $("m-sel").innerHTML = o ? `${esc(o.name)}${o.refined_name ? ` <span class="dim">→ ${esc(o.refined_name)}</span>` : ""}` : "—";
  if (!o) { el.innerHTML = '<span class="dim small">pick an ore</span>'; return; }
  if (!d) { el.innerHTML = '<span class="dim small">loading prices…</span>'; return; }
  const sys = currentSystem(), scu = mine.cargo.find((c) => c.id === mine.sel)?.scu || 0;
  const here = (r) => (inSystem(r, sys) ? 1 : 0);
  // recenti prima, poi il tuo sistema; l'ordinamento è stabile, quindi dentro ogni gruppo resta l'ordine per prezzo
  const bySystem = (rows) => [...rows].sort((a, b) => fresh(b) - fresh(a) || here(b) - here(a));
  const mark = (r) => `<td class="m-here">${here(r) ? "◆" : ""}</td>`;
  const age = (r) => `<td class="r ${ageCls(r.updated)}">${fmtAge(r.updated)}</td>`;

  if (mine.tab === "refine") {
    const dots = (n) => "●".repeat(n || 0) + "○".repeat(Math.max(0, 3 - (n || 0)));
    const ys = bySystem(d.refine.yields).slice(0, 10);
    el.innerHTML = (ys.length
      ? `<table class="m-t"><thead><tr><th></th><th>REFINERY</th><th class="m-loc">LOCATION</th><th class="r">YIELD</th><th class="r">AGE</th></tr></thead><tbody>` +
        ys.map((r) => `<tr class="${here(r) ? "here" : ""} ${fresh(r) ? "" : "stale"}">${mark(r)}<td>${esc(r.terminal)}</td><td class="m-loc dim">${esc(r.place)}</td>` +
          `<td class="r ${r.bonus > 0 ? "up" : r.bonus < 0 ? "down" : ""}">${r.bonus > 0 ? "+" : ""}${fmt(r.bonus)}%</td>${age(r)}</tr>`).join("") + "</tbody></table>"
      : '<div class="dim small">no refinery yields reported for this ore</div>') +
      `<table class="m-t mt-2"><thead><tr><th>METHOD</th><th>YIELD</th><th>COST</th><th>SPEED</th></tr></thead><tbody>` +
      d.refine.methods.map((m) => `<tr><td>${esc(m.name)}</td><td class="dots">${dots(m.yield)}</td><td class="dots">${dots(m.cost)}</td><td class="dots">${dots(m.speed)}</td></tr>`).join("") +
      "</tbody></table>";
    return;
  }
  const rows = bySystem(mine.tab === "raw" ? d.sell.raw : d.sell.refined).slice(0, 10);
  if (!rows.length) {
    el.innerHTML = `<div class="dim small">${mine.tab === "refined" && !o.refined_id ? "this ore is only sold raw" : "no prices reported yet"}</div>`;
    return;
  }
  el.innerHTML = `<table class="m-t"><thead><tr><th></th><th>TERMINAL</th><th class="m-loc">LOCATION</th><th class="r">aUEC/SCU</th>${scu ? '<th class="r">VALUE</th>' : ""}<th class="r">AGE</th></tr></thead><tbody>` +
    rows.map((r) => `<tr class="${here(r) ? "here" : ""} ${fresh(r) ? "" : "stale"}">${mark(r)}<td>${esc(r.terminal)}</td><td class="m-loc dim">${esc(r.place)}</td>` +
      `<td class="r">${fmt(r.price)}</td>${scu ? `<td class="r">${fmt(r.price * scu)}</td>` : ""}${age(r)}</tr>`).join("") + "</tbody></table>" +
    (mine.tab === "refined" && scu ? '<div class="dim small mt-1">as if all your cargo were refined, before refining losses and costs</div>' : "");
}

$("m-add").addEventListener("click", () => {
  const id = +$("m-ore").value, scu = parseFloat(String($("m-scu").value).replace(",", "."));
  if (!mine.byId[id] || !(scu > 0) || scu > 100000) { $("m-scu").focus(); return; }
  const ex = mine.cargo.find((c) => c.id === id);
  if (ex) ex.scu = +(ex.scu + scu).toFixed(2); else mine.cargo.push({ id, scu: +scu.toFixed(2) });
  mine.sel = id; $("m-scu").value = "";
  saveCargo(); refreshMarket();
});
$("m-scu").addEventListener("keydown", (ev) => { if (ev.key === "Enter") $("m-add").click(); });
$("m-ore").addEventListener("change", () => { mine.sel = +$("m-ore").value; refreshMarket(); });
$("m-cargo").addEventListener("click", (ev) => {
  const del = ev.target.closest("[data-del]");
  if (del) {
    const c = mine.cargo.splice(+del.dataset.del, 1)[0];
    if (c && c.id === mine.sel) mine.sel = mine.cargo[0]?.id ?? null;
    saveCargo(); drawCargo(); drawMarketTable();
    return;
  }
  const li = ev.target.closest("li[data-i]");
  if (li) { mine.sel = mine.cargo[+li.dataset.i].id; $("m-ore").value = mine.sel; refreshMarket(); }
});
$("m-tabs").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-t]");
  if (b) { mine.tab = b.dataset.t; drawMarketTable(); }
});
$("m-refresh").addEventListener("click", () => refreshMarket(true));

// chiamata dal render: stato mining, salto automatico alla pagina, ricalcolo se cambi sistema
let lastOpMode, lastSys;
function miningTick() {
  const mode = latest?.actor?.state?.operator_mode;
  if (mode !== lastOpMode) {
    lastOpMode = mode;
    const mining = mode === MINING_MODE;
    setTag("m-mode", mining ? "MINING ACTIVE" : "—", mining ? "good" : "dim");
    if (mining && pageMode) showPage(pages.findIndex((p) => p.key === "MINING"));
  }
  const sys = currentSystem();
  if (sys !== lastSys) { lastSys = sys; drawCargo(); drawMarketTable(); }
}

connect();
loadActions();
loadOres();
setInterval(render, 50);
