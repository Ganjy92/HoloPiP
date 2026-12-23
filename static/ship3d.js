// Modellino 3D olografico della nave, disegnato a mano su <canvas> (nessuna libreria).
// È una sagoma generica, non il modello reale: la telemetria non dice com'è fatta la nave.
// Ogni zona prende il colore dalla sua spia (annunciator), lo scafo dalla salute totale,
// la bolla degli scudi dal valore di ogni faccia (Front, Back, Left, Right).
"use strict";

// ?nofankit nell'indirizzo: ignora modelli e loghi del Fankit (per screenshot da condividere)
window.HOLO_NOFANKIT = new URLSearchParams(location.search).has("nofankit");

// Avviso richiesto dal Fankit Agreement: compare solo quando la pagina mostra un modello o un logo di CIG.
window.holoAsset = (() => {
  const on = new Set();
  return (kind, used) => {
    if (used) on.add(kind); else on.delete(kind);
    for (const id of ["ship-credit", "fankit-notice"]) { const el = document.getElementById(id); if (el) el.hidden = !on.size; }
  };
})();

window.Ship3D = (function () {
  const canvas = document.getElementById("ship-3d");
  if (!canvas || !canvas.getContext) return { update() {} };
  const ctx = canvas.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  // ---------------------------------------------------------------- colori
  const css = getComputedStyle(document.documentElement);
  const rgb = (name, fb) => {
    const h = (css.getPropertyValue(name).trim() || fb).replace("#", "");
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  };
  const C = { holo: rgb("--holo", "#4fd8ff"), amber: rgb("--amber", "#ffb347"), red: rgb("--red", "#ff4d5e"), off: [70, 98, 112] };
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  // salute 1 → ciano, 0.5 → ambra, 0.15 o meno → rosso
  function healthColor(r) {
    r = Math.max(0, Math.min(1, r));
    if (r >= 0.9) return C.holo;
    if (r >= 0.5) return mix(C.amber, C.holo, (r - 0.5) / 0.4);
    if (r >= 0.15) return mix(C.red, C.amber, (r - 0.15) / 0.35);
    return C.red;
  }
  // stato spia → colore + lampeggio
  function annColor(st) {
    st = st || "";
    if (st.includes("MAJOR")) return { c: C.red, flash: st.includes("FLASHING"), label: true };
    if (st.includes("MINOR")) return { c: C.amber, flash: st.includes("FLASHING"), label: true };
    if (st.endsWith("_OFF")) return { c: C.off, flash: false, label: false, off: true };
    if (st.endsWith("NOMINAL")) return { c: C.holo, flash: false, label: false };
    return { c: C.holo, flash: false, label: false, unknown: true };
  }

  // ---------------------------------------------------------------- geometria
  // x destra, y su, z verso il muso. Ogni zona è una lista di segmenti [p, q].
  const Z = { hull: [], thr: [], wpn: [], pwr: [], cool: [], qdrv: [], radr: [] };
  const anchors = {};
  const seg = (zone, a, b) => Z[zone].push([a, b]);
  const loop = (zone, pts) => pts.forEach((p, i) => seg(zone, p, pts[(i + 1) % pts.length]));
  const ring = (cx, cy, cz, rx, ry, n, axis = "z") => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, u = Math.cos(a) * rx, v = Math.sin(a) * ry;
    return axis === "z" ? [cx + u, cy + v, cz] : axis === "y" ? [cx + u, cy, cz + v] : [cx, cy + u, cz + v];
  });

  // fusoliera: sezioni ellittiche lungo z, unite da longheroni
  const stations = [[0.78, 0.11], [0.42, 0.2], [0.05, 0.25], [-0.45, 0.24], [-0.82, 0.17]];
  const N = 8;
  const secs = stations.map(([z, r]) => ring(0, 0.02, z, r * 1.25, r * 0.7, N));
  secs.forEach((s) => loop("hull", s));
  const nose = [0, 0, 1.18];
  for (let i = 0; i < N; i++) {
    seg("hull", nose, secs[0][i]);
    for (let k = 0; k < secs.length - 1; k++) seg("hull", secs[k][i], secs[k + 1][i]);
  }
  loop("hull", ring(0, 0.02, -0.86, 0.12, 0.07, N));             // ugello centrale
  // tettuccio
  loop("hull", [[0, 0.2, 0.55], [0.09, 0.15, 0.4], [0, 0.2, 0.18], [-0.09, 0.15, 0.4]]);
  // ali a freccia
  for (const s of [1, -1]) {
    loop("hull", [[0.28 * s, 0, 0.25], [1.02 * s, -0.02, -0.5], [1.02 * s, -0.02, -0.72], [0.3 * s, 0, -0.62]]);
    seg("hull", [0.6 * s, -0.01, -0.05], [0.66 * s, -0.01, -0.66]);
  }
  // motori: due gondole sotto le ali
  for (const s of [1, -1]) {
    const a = ring(0.42 * s, -0.06, -0.3, 0.1, 0.1, 6), b = ring(0.42 * s, -0.06, -0.98, 0.11, 0.11, 6);
    loop("thr", a); loop("thr", b);
    a.forEach((p, i) => seg("thr", p, b[i]));
    anchors.thr = [0.42, -0.06, -1.0];
  }
  // armi: cannoni alle estremità delle ali e sotto il muso
  for (const s of [1, -1]) {
    seg("wpn", [1.02 * s, -0.02, -0.62], [1.02 * s, -0.02, 0.18]);
    seg("wpn", [0.98 * s, -0.06, -0.55], [1.06 * s, -0.06, -0.55]);
    seg("wpn", [0.13 * s, -0.11, 0.35], [0.13 * s, -0.11, 0.92]);
  }
  anchors.wpn = [1.02, -0.02, 0.18];
  // reattore: ottaedro al centro della fusoliera (si vede attraverso lo scafo)
  {
    const c = [0, 0.02, -0.15], r = 0.12;
    const v = [[r, 0, 0], [-r, 0, 0], [0, r, 0], [0, -r, 0], [0, 0, r * 1.4], [0, 0, -r * 1.4]].map((d) => d.map((x, i) => x + c[i]));
    for (const a of [0, 1]) for (const b of [2, 3, 4, 5]) seg("pwr", v[a], v[b]);
    for (const a of [2, 3]) for (const b of [4, 5]) seg("pwr", v[a], v[b]);
    anchors.pwr = c;
  }
  // raffreddamento: due derive dorsali
  for (const s of [1, -1]) {
    loop("cool", [[0.16 * s, 0.14, -0.35], [0.24 * s, 0.46, -0.72], [0.24 * s, 0.46, -0.86], [0.16 * s, 0.12, -0.8]]);
    seg("cool", [0.18 * s, 0.24, -0.5], [0.22 * s, 0.38, -0.72]);
  }
  anchors.cool = [-0.24, 0.46, -0.79];
  // quantum: anello attorno alla coda
  loop("qdrv", ring(0, 0.02, -0.64, 0.36, 0.26, 16));
  loop("qdrv", ring(0, 0.02, -0.7, 0.36, 0.26, 16));
  anchors.qdrv = [0, -0.24, -0.67];
  // radar: antenna e disco dorsale
  seg("radr", [0, 0.17, 0.12], [0, 0.32, 0.12]);
  loop("radr", ring(0, 0.32, 0.12, 0.1, 0.1, 10, "y"));
  anchors.radr = [0, 0.32, 0.12];
  anchors.hull = [0, 0.02, 1.18];

  // bolla scudi: ellissoide di meridiani e paralleli, ogni segmento sa a quale faccia appartiene
  const SH_GENERIC = { rx: 1.3, ry: 0.62, rz: 1.45 };
  const shieldSegs = [];                 // sfera unitaria: la bolla si adatta alla nave al momento del disegno
  const sp = (lat, lon) => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
  const LON = 20, LAT = 7, STEP = 28;
  for (let j = 0; j < LON; j++) {
    const lon = (j / LON) * Math.PI * 2;
    for (let k = 0; k < STEP; k++) {
      const l0 = -Math.PI / 2 + (k / STEP) * Math.PI, l1 = -Math.PI / 2 + ((k + 1) / STEP) * Math.PI;
      shieldSegs.push([sp(l0, lon), sp(l1, lon), lon]);
    }
  }
  for (let i = 1; i < LAT; i++) {
    const lat = -Math.PI / 2 + (i / LAT) * Math.PI;
    for (let k = 0; k < STEP * 2; k++) {
      const a0 = (k / (STEP * 2)) * Math.PI * 2, a1 = ((k + 1) / (STEP * 2)) * Math.PI * 2;
      shieldSegs.push([sp(lat, a0), sp(lat, a1), (a0 + a1) / 2]);
    }
  }
  // lon 0 = muso, lon 90° = +x. Col muso verso +z e y in alto, +x è la sinistra del pilota.
  // Facce: 0 Front, 1 Back, 2 Left, 3 Right.
  function faceOf(lon, n) {
    if (n <= 1) return 0;
    const d = ((lon * 180) / Math.PI + 360) % 360;
    if (n === 2) return d < 90 || d >= 270 ? 0 : 1;
    if (d < 45 || d >= 315) return 0;
    if (d < 135) return 2;
    if (d < 225) return 1;
    return 3;
  }

  // ---------------------------------------------------------------- stato
  let st = null;
  const flashes = [0, 0, 0, 0];
  let lastFaces = [];
  let yaw = 0.7, pitch = 0.42, dragging = null, idleUntil = 0, lastT = 0;

  const ZONE_KEY = { thr: "thr", wpn: "wpn", pwr: "pwr", cool: "cool", qdrv: "qdrv", radr: "radr" };
  const ZONE_NAME = { thr: "ENGINES", wpn: "WEAPONS", pwr: "POWER", cool: "COOLING", qdrv: "QUANTUM", radr: "RADAR", hull: "HULL" };

  // ---------------------------------------------------------------- modelli veri (facoltativi)
  // tools/fankit_import.py converte i modelli del Fankit RSI in static/ships/<nome-nave>.json.
  // Senza quei file resta la sagoma generica qui sopra.
  let model = null, modelKey = null, shipFiles = null;
  const slug = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  (window.HOLO_NOFANKIT ? Promise.resolve({ files: [] }) : fetch("/api/ships").then((r) => (r.ok ? r.json() : { files: [] })))
    .then((d) => { shipFiles = d.files || []; modelKey = null; if (st) pickModel(st.name); })
    .catch(() => { shipFiles = []; });

  function pickModel(name) {
    const key = name || "";
    if (!shipFiles || key === modelKey) return;
    modelKey = key;
    // "Anvil F7C-M Super Hornet Mk II" usa anvil-f7c-m-super-hornet.json: vince il nome più lungo che combacia
    const s = slug(name);
    let best = null;
    for (const f of shipFiles) {
      const b = f.replace(/\.json$/, "");
      if ((s === b || s.startsWith(b + "-")) && (!best || b.length > best.length)) best = b;
    }
    if (!best) { setModel(null); return; }
    fetch(`ships/${encodeURIComponent(best)}.json`).then((r) => r.json())
      .then((m) => { if (modelKey === key) setModel(m); })
      .catch(() => { if (modelKey === key) setModel(null); });
  }

  function setModel(m) {
    model = null;
    if (m && Array.isArray(m.v) && Array.isArray(m.e)) {
      const P = [];
      for (let i = 0; i + 2 < m.v.length; i += 3) P.push([m.v[i], m.v[i + 1], m.v[i + 2]]);
      const zs = P.map((p) => p[2]), zmin = Math.min(...zs), zmax = Math.max(...zs);
      const rear = zmin + (zmax - zmin) * 0.1;
      const hull = [], thr = [];
      for (let i = 0; i + 1 < m.e.length; i += 2) {
        const a = P[m.e[i]], b = P[m.e[i + 1]];
        if (!a || !b) continue;
        (a[2] < rear && b[2] < rear ? thr : hull).push([a, b]);
      }
      const ext = (k) => Math.max(...P.map((p) => Math.abs(p[k])));
      model = {
        hull, thr,
        sh: { rx: ext(0) * 1.12 + 0.12, ry: ext(1) * 1.25 + 0.18, rz: ext(2) * 1.08 + 0.1 },
        rearC: [0, 0, zmin],
      };
    }
    canvas.closest(".ship-stage")?.classList.toggle("real", !!model);
    window.holoAsset("model", !!model);
  }

  function update(v) {
    st = v || null;
    if (v) pickModel(v.name);
    const faces = v?.shields?.faces || [];
    faces.forEach((r, i) => {
      if (lastFaces[i] !== undefined && lastFaces[i] - r > 0.06) flashes[i] = 1;   // colpo sullo scudo
    });
    lastFaces = faces.slice();
    canvas.setAttribute("aria-label", describe(v));
  }

  function describe(v) {
    if (!v) return "Ship model: no vehicle";
    const ann = v.annunciators || {};
    const bad = Object.keys(ZONE_KEY).filter((z) => /MINOR|MAJOR/.test(ann[ZONE_KEY[z]] || ""))
      .map((z) => `${ZONE_NAME[z].toLowerCase()} ${ann[ZONE_KEY[z]].includes("MAJOR") ? "major" : "minor"} warning`);
    const parts = [];
    if (v.health !== undefined) parts.push(`hull ${Math.round(v.health * 100)}%`);
    if (v.shields) parts.push(`shields ${Math.round(v.shields.level * 100)}%`);
    parts.push(bad.length ? bad.join(", ") : "all systems nominal");
    return `Ship model: ${parts.join(", ")}`;
  }

  // ---------------------------------------------------------------- input: trascina per ruotare
  canvas.addEventListener("pointerdown", (e) => {
    dragging = { x: e.clientX, y: e.clientY, yaw, pitch };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    yaw = dragging.yaw - (e.clientX - dragging.x) * 0.012;
    pitch = Math.max(-0.2, Math.min(1.3, dragging.pitch + (e.clientY - dragging.y) * 0.008));
  });
  const release = () => { dragging = null; idleUntil = performance.now() + 4000; };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("dblclick", () => { yaw = 0.7; pitch = 0.42; });

  // ---------------------------------------------------------------- disegno
  function size() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
    return { w: canvas.width, h: canvas.height };
  }

  function frame(t) {
    requestAnimationFrame(frame);
    if (document.hidden || !canvas.offsetParent) { lastT = t; return; }
    if (t - lastT < 31) return;          // 30 fps bastano per una rotazione lenta: metà lavoro
    const dt = Math.min(0.1, (t - lastT) / 1000 || 0); lastT = t;
    const still = reduced.matches;
    if (!dragging && !still && t > idleUntil) yaw += dt * 0.22;
    for (let i = 0; i < 4; i++) flashes[i] = Math.max(0, flashes[i] - dt * 1.4);

    const { w, h } = size();
    if (!w || !h) return;
    ctx.clearRect(0, 0, w, h);
    const scale = Math.min(w, h) * 0.34, cx = w / 2, cy = h * 0.5, cam = 4.2;
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), spt = Math.sin(pitch);
    const proj = ([x, y, z]) => {
      const x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw;           // imbardata
      const y2 = y * cp - z1 * spt, z2 = y * spt + z1 * cp;             // beccheggio (vista dall'alto)
      const k = cam / (cam - z2);
      return [cx + x1 * scale * k, cy - y2 * scale * k, z2];
    };
    const lw = Math.max(1, w / 320);
    ctx.lineCap = "round";
    ctx.globalCompositeOperation = "lighter";

    // profondità: i segmenti lontani sono più tenui. Quattro gruppi = quattro stroke() per zona.
    const BUCKETS = 4;
    const drawSegs = (segs, color, alpha, width) => {
      const paths = Array.from({ length: BUCKETS }, () => new Path2D());
      for (const [a, b] of segs) {
        const A = proj(a), B = proj(b);
        const d = Math.max(0, Math.min(0.999, ((A[2] + B[2]) / 2 + 1.5) / 3));
        const p = paths[Math.floor(d * BUCKETS)];
        p.moveTo(A[0], A[1]); p.lineTo(B[0], B[1]);
      }
      ctx.strokeStyle = `rgb(${color})`;
      ctx.lineWidth = width;
      paths.forEach((p, i) => { ctx.globalAlpha = alpha * (0.4 + 0.6 * ((i + 0.5) / BUCKETS)); ctx.stroke(p); });
    };
    const SH = model ? model.sh : SH_GENERIC;
    const floorY = -(SH.ry + 0.08);

    // griglia sotto la nave
    const floor = new Path2D();
    for (let i = -4; i <= 4; i++) {
      for (const [a, b] of [[[i * 0.4, floorY, -1.6], [i * 0.4, floorY, 1.6]], [[-1.6, floorY, i * 0.4], [1.6, floorY, i * 0.4]]]) {
        const A = proj(a), B = proj(b);
        floor.moveTo(A[0], A[1]); floor.lineTo(B[0], B[1]);
      }
    }
    ctx.strokeStyle = `rgb(${C.holo})`; ctx.lineWidth = lw * 0.6; ctx.globalAlpha = 0.07; ctx.stroke(floor);

    if (!st) {
      drawSegs(model ? model.hull : Z.hull, C.off, 0.5, lw);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      return;
    }

    const blink = (on) => (on ? (still ? 0.75 : 0.45 + 0.55 * (Math.sin(t / 90) > 0 ? 1 : 0)) : 1);
    const ann = st.annunciators || {};
    const pw = st.power || {};
    const pwrKey = { thr: "engines", wpn: "weapons", pwr: "powerplants", cool: "coolers", radr: "sensors" };

    // scudi: dietro e davanti alla nave, con una banda di scansione che scorre dal muso alla coda
    const faces = st.shields?.faces || [];
    const shAnn = annColor(ann.shld);
    if (faces.length) {
      const scan = still ? null : ((t / 2600) % 1) * 2 * SH.rz - SH.rz;
      // un tracciato per faccia e per fascia di profondità, più uno per la banda di scansione:
      // una ventina di stroke() invece di una per segmento
      const nf = faces.length;
      const paths = Array.from({ length: nf }, () => ({ depth: Array.from({ length: BUCKETS }, () => new Path2D()), scan: new Path2D() }));
      for (const [ua, ub, lon] of shieldSegs) {
        const f = faceOf(lon, nf);
        const a = [ua[0] * SH.rx, ua[1] * SH.ry, ua[2] * SH.rz], b = [ub[0] * SH.rx, ub[1] * SH.ry, ub[2] * SH.rz];
        const A = proj(a), B = proj(b);
        const d = Math.max(0, Math.min(0.999, ((A[2] + B[2]) / 2 + 1.5) / 3));
        paths[f].depth[Math.floor(d * BUCKETS)].moveTo(A[0], A[1]);
        paths[f].depth[Math.floor(d * BUCKETS)].lineTo(B[0], B[1]);
        if (scan !== null && Math.abs((a[2] + b[2]) / 2 + scan) < 0.12) { paths[f].scan.moveTo(A[0], A[1]); paths[f].scan.lineTo(B[0], B[1]); }
      }
      const bl = blink(shAnn.flash);
      paths.forEach((p, f) => {
        const r = faces[f] ?? 0, fl = flashes[f] || 0;
        ctx.strokeStyle = `rgb(${fl > 0.05 ? mix(healthColor(r), [255, 255, 255], fl * 0.6) : healthColor(r)})`;
        ctx.lineWidth = lw * (0.8 + fl);
        p.depth.forEach((path, i) => {
          ctx.globalAlpha = Math.min(1, (0.05 + 0.22 * r) * (0.35 + 0.65 * ((i + 0.5) / BUCKETS)) + 0.5 * fl) * bl;
          ctx.stroke(path);
        });
        if (scan !== null) { ctx.globalAlpha = Math.min(1, 0.2 * r * bl); ctx.stroke(p.scan); }
      });
    }

    // scafo colorato dalla salute
    const hullC = st.health !== undefined ? healthColor(st.health) : C.holo;
    drawSegs(model ? model.hull : Z.hull, hullC, model ? 0.7 : 0.85, lw * (model ? 0.9 : 1.2));

    // zone di sistema. Sul modello vero sappiamo dove sono solo i motori (la coda):
    // per gli altri sistemi in allarme compare solo l'etichetta, senza linea di richiamo.
    const labels = [];
    for (const z of Object.keys(ZONE_KEY)) {
      let s = annColor(ann[ZONE_KEY[z]]);
      if (s.unknown && pwrKey[z] && pw[pwrKey[z]] === false) s = annColor("ANNUNCIATOR_STATE_OFF");
      const glow = blink(s.flash);
      const segs = model ? (z === "thr" ? model.thr : null) : Z[z];
      if (segs) drawSegs(segs, s.c, (s.off ? 0.45 : 0.95) * glow, lw * (s.label ? 1.9 : model ? 1.1 : 1.4));
      if (s.label) labels.push([z, s.c, model ? (z === "thr" ? model.rearC : null) : anchors[z]]);
    }
    // scarichi dei motori (solo sagoma generica): tremolano quando i motori sono accesi
    const thrS = annColor(ann.thr);
    if (!model && !thrS.off && pw.engines !== false) {
      const len = still ? 0.22 : 0.18 + 0.08 * Math.abs(Math.sin(t / 70));
      for (const s of [1, -1]) {
        const segsE = ring(0.42 * s, -0.06, -0.98, 0.07, 0.07, 6).map((p) => [p, [0.42 * s, -0.06, -0.98 - len]]);
        drawSegs(segsE, thrS.c, 0.5, lw);
      }
    }

    // etichette solo per le zone in allarme, con linea di richiamo
    ctx.globalCompositeOperation = "source-over";
    ctx.font = `${Math.round(11 * (w / 320) + 2)}px "Share Tech Mono", monospace`;
    ctx.textBaseline = "middle";
    labels.forEach(([z, c, anchor], i) => {
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = `rgb(${c})`; ctx.fillStyle = `rgb(${c})`; ctx.lineWidth = lw;
      if (!anchor) {                       // nessun punto preciso sul modello: etichetta in alto a sinistra
        ctx.textAlign = "left";
        ctx.fillText(ZONE_NAME[z], w * 0.04, h * 0.06 + i * h * 0.07);
        return;
      }
      const [x, y] = proj(anchor);
      const right = x < cx;
      const lx = right ? w * 0.04 : w * 0.96, ly = h * 0.12 + i * h * 0.09;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(lx + (right ? 60 * (w / 320) : -60 * (w / 320)), ly); ctx.lineTo(lx, ly); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, lw * 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.textAlign = right ? "left" : "right";
      ctx.fillText(ZONE_NAME[z], lx, ly - 9 * (w / 320));
    });
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(frame);

  // vista fissa (per gli screenshot della documentazione): Ship3D.view(yaw, pitch)
  const view = (y, p) => { yaw = y; pitch = p; idleUntil = Infinity; };
  return { update, setModel, view };
})();
