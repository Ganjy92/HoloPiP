// Modellino 3D olografico della nave, disegnato a mano su <canvas> (nessuna libreria).
// È una sagoma generica, non il modello reale: la telemetria non dice com'è fatta la nave.
// Ogni zona prende il colore dalla sua spia (annunciator), lo scafo dalla salute totale,
// la bolla degli scudi dal valore di ogni faccia (Front, Back, Left, Right).
"use strict";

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
  const SH = { rx: 1.3, ry: 0.62, rz: 1.45 };
  const shieldSegs = [];
  const sp = (lat, lon) => [Math.cos(lat) * Math.sin(lon) * SH.rx, Math.sin(lat) * SH.ry, Math.cos(lat) * Math.cos(lon) * SH.rz];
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

  function update(v) {
    st = v || null;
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

    const drawSegs = (segs, color, alpha, width, mirror = false) => {
      ctx.strokeStyle = `rgb(${color})`;
      ctx.lineWidth = width;
      // profondità: i segmenti lontani sono più tenui
      for (const [a, b] of segs) {
        for (const m of mirror ? [1, -1] : [1]) {
          const A = proj(m === 1 ? a : [-a[0], a[1], a[2]]), B = proj(m === 1 ? b : [-b[0], b[1], b[2]]);
          const depth = (A[2] + B[2]) / 2;
          ctx.globalAlpha = alpha * (0.45 + 0.55 * Math.max(0, Math.min(1, (depth + 1.5) / 3)));
          ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
        }
      }
    };

    // griglia sotto la nave
    ctx.strokeStyle = `rgb(${C.holo})`; ctx.lineWidth = lw * 0.6;
    for (let i = -4; i <= 4; i++) {
      for (const [a, b] of [[[i * 0.4, -0.7, -1.6], [i * 0.4, -0.7, 1.6]], [[-1.6, -0.7, i * 0.4], [1.6, -0.7, i * 0.4]]]) {
        const A = proj(a), B = proj(b);
        ctx.globalAlpha = 0.07; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
      }
    }

    if (!st) {
      drawSegs(Z.hull, C.off, 0.5, lw);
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
      for (const [a, b, lon] of shieldSegs) {
        const f = faceOf(lon, faces.length), r = faces[f] ?? 0;
        const A = proj(a), B = proj(b);
        const depth = (A[2] + B[2]) / 2;
        let alpha = (0.05 + 0.22 * r) * (0.35 + 0.65 * Math.max(0, Math.min(1, (depth + 1.5) / 3)));
        if (scan !== null) alpha += 0.18 * Math.max(0, 1 - Math.abs((a[2] + b[2]) / 2 - -scan) / 0.18) * r;
        alpha += 0.5 * (flashes[f] || 0);
        alpha *= blink(shAnn.flash);
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.strokeStyle = `rgb(${flashes[f] > 0.05 ? mix(healthColor(r), [255, 255, 255], flashes[f] * 0.6) : healthColor(r)})`;
        ctx.lineWidth = lw * (0.8 + flashes[f]);
        ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
      }
    }

    // scafo colorato dalla salute
    const hullC = st.health !== undefined ? healthColor(st.health) : C.holo;
    drawSegs(Z.hull, hullC, 0.85, lw * 1.2);

    // zone di sistema
    const labels = [];
    for (const z of Object.keys(ZONE_KEY)) {
      let s = annColor(ann[ZONE_KEY[z]]);
      if (s.unknown && pwrKey[z] && pw[pwrKey[z]] === false) s = annColor("ANNUNCIATOR_STATE_OFF");
      const glow = blink(s.flash);
      drawSegs(Z[z], s.c, (s.off ? 0.45 : 0.95) * glow, lw * (s.label ? 1.9 : 1.4));
      if (s.label) labels.push([z, s.c]);
    }
    // scarichi dei motori: tremolano quando i motori sono accesi
    const thrS = annColor(ann.thr);
    if (!thrS.off && pw.engines !== false) {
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
    labels.forEach(([z, c], i) => {
      const [x, y] = proj(anchors[z]);
      const right = x < cx;
      const lx = right ? w * 0.04 : w * 0.96, ly = h * 0.12 + i * h * 0.09;
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = `rgb(${c})`; ctx.fillStyle = `rgb(${c})`; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(lx + (right ? 60 * (w / 320) : -60 * (w / 320)), ly); ctx.lineTo(lx, ly); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, lw * 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.textAlign = right ? "left" : "right";
      ctx.fillText(ZONE_NAME[z], lx, ly - 9 * (w / 320));
    });
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(frame);

  return { update };
})();
