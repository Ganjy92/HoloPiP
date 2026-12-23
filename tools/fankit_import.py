#!/usr/bin/env python3
"""Importa nella dashboard i modelli 3D e i loghi del Fankit ufficiale RSI, solo in locale.

Il Fankit si scarica da https://robertsspaceindustries.com/fankit dopo aver accettato il
Fankit Agreement. I suoi file appartengono a Cloud Imperium e NON vanno ripubblicati:
questo script li copia/converte in static/ships/ e static/brands/, che git ignora.

    python tools/fankit_import.py "C:\\percorso\\Fankit_Star_Citizen_..."

- 02_HOLOVIEWERS/*.ctm (OpenCTM, compressione MG2) → static/ships/<nome-nave>.json:
  un wireframe leggero (solo gli spigoli che disegnano la forma) per il modellino 3D.
- 03_LOGOS/*.png → static/brands/<produttore>.png, copiati senza modifiche.

Solo libreria standard di Python. Senza Fankit la dashboard funziona lo stesso, con la sagoma generica.
"""
from __future__ import annotations

import argparse
import json
import lzma
import math
import re
import shutil
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SHIPS = ROOT / "static" / "ships"
BRANDS = ROOT / "static" / "brands"


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


# ------------------------------------------------------------------ lettore OpenCTM
class CtmError(ValueError):
    pass


class Reader:
    def __init__(self, data: bytes):
        self.d, self.p = data, 0

    def take(self, n: int) -> bytes:
        if self.p + n > len(self.d):
            raise CtmError("file troncato")
        b = self.d[self.p:self.p + n]
        self.p += n
        return b

    def u32(self) -> int:
        return struct.unpack("<I", self.take(4))[0]

    def f32(self) -> float:
        return struct.unpack("<f", self.take(4))[0]

    def tag(self) -> bytes:
        return self.take(4)

    def string(self) -> str:
        return self.take(self.u32()).decode("utf-8", "replace")

    def packed_ints(self, count: int, size: int, signed: bool) -> list[int]:
        """Array di interi compresso con LZMA e salvato a piani di byte (formato OpenCTM)."""
        packed_size = self.u32()
        props = self.take(5)
        packed = self.take(packed_size)
        n = count * size
        # header .lzma "alone": proprietà (5 byte) + dimensione decompressa (8 byte)
        raw = lzma.decompress(props + struct.pack("<Q", n * 4) + packed, format=lzma.FORMAT_ALONE)
        if len(raw) < n * 4:
            raise CtmError("dati compressi incompleti")
        out = [0] * n
        for i in range(count):
            for k in range(size):
                j = i + k * count
                v = (raw[j] << 24) | (raw[j + n] << 16) | (raw[j + 2 * n] << 8) | raw[j + 3 * n]
                if signed:
                    v = -((v + 1) >> 1) if v & 1 else v >> 1
                out[i * size + k] = v
        return out


def read_ctm(path: Path) -> tuple[list[tuple[float, float, float]], list[tuple[int, int, int]]]:
    r = Reader(path.read_bytes())
    if r.tag() != b"OCTM":
        raise CtmError("non è un file OpenCTM")
    if r.u32() != 5:
        raise CtmError("versione OpenCTM non supportata")
    method = r.tag()
    nv, nt = r.u32(), r.u32()
    r.u32(); r.u32(); r.u32()          # mappe UV, attributi, flag: non servono
    r.string()                          # commento
    if method != b"MG2\0":
        raise CtmError(f"compressione {method!r} non supportata (serve MG2)")
    if r.tag() != b"MG2H":
        raise CtmError("intestazione MG2 mancante")
    prec = r.f32()
    r.f32()                             # precisione normali
    lo = [r.f32() for _ in range(3)]
    hi = [r.f32() for _ in range(3)]
    div = [r.u32() for _ in range(3)]
    size = [(hi[i] - lo[i]) / div[i] for i in range(3)]

    if r.tag() != b"VERT":
        raise CtmError("blocco VERT mancante")
    # gli interi sono uint32 in C: i delta negativi arrivano "avvolti" e vanno riletti come int32
    iv = [x - (1 << 32) if x >= 1 << 31 else x for x in r.packed_ints(nv, 3, False)]
    if r.tag() != b"GIDX":
        raise CtmError("blocco GIDX mancante")
    gidx = r.packed_ints(nv, 1, False)
    for i in range(1, nv):
        gidx[i] = (gidx[i] + gidx[i - 1]) & 0xFFFFFFFF

    verts = []
    prev_g, prev_dx = None, 0
    zdiv, ydiv = div[0] * div[1], div[0]
    for i in range(nv):
        g = gidx[i]
        gz, rem = divmod(g, zdiv)
        gy, gx = divmod(rem, ydiv)
        dx = iv[i * 3] + (prev_dx if g == prev_g else 0)
        verts.append((prec * dx + gx * size[0] + lo[0],
                      prec * iv[i * 3 + 1] + gy * size[1] + lo[1],
                      prec * iv[i * 3 + 2] + gz * size[2] + lo[2]))
        prev_g, prev_dx = g, dx

    if r.tag() != b"INDX":
        raise CtmError("blocco INDX mancante")
    ix = r.packed_ints(nt, 3, False)
    M = 0xFFFFFFFF                      # somme in aritmetica uint32, come nel lettore C
    for i in range(nt):
        if i:
            ix[i * 3] = (ix[i * 3] + ix[(i - 1) * 3]) & M
        ix[i * 3 + 2] = (ix[i * 3 + 2] + ix[i * 3]) & M
        if i and ix[i * 3] == ix[(i - 1) * 3]:
            ix[i * 3 + 1] = (ix[i * 3 + 1] + ix[(i - 1) * 3 + 1]) & M
        else:
            ix[i * 3 + 1] = (ix[i * 3 + 1] + ix[i * 3]) & M
    tris = [(ix[i * 3], ix[i * 3 + 1], ix[i * 3 + 2]) for i in range(nt)]
    if any(max(t) >= nv for t in tris):
        raise CtmError("indici dei triangoli fuori intervallo")
    return verts, tris


# ------------------------------------------------------------------ semplificazione
def sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def unit(a):
    n = math.sqrt(a[0] ** 2 + a[1] ** 2 + a[2] ** 2)
    return (a[0] / n, a[1] / n, a[2] / n) if n > 1e-12 else None


def wireframe(verts, tris, grid: int, angle: float, max_edges: int):
    """Wireframe leggero: raggruppa i vertici su una griglia, poi tiene gli spigoli che disegnano la forma.

    Uno spigolo conta se è un bordo aperto o se le facce che unisce sono piegate di almeno `angle` gradi.
    Fra questi tiene i `max_edges` più importanti (lunghi e netti): i dettagli piccoli spariscono,
    le linee principali della nave restano.
    """
    lo = [min(v[i] for v in verts) for i in range(3)]
    hi = [max(v[i] for v in verts) for i in range(3)]
    cell = (max(hi[i] - lo[i] for i in range(3)) or 1.0) / grid
    key_of, sums, remap = {}, [], []
    for v in verts:
        k = (int((v[0] - lo[0]) / cell), int((v[1] - lo[1]) / cell), int((v[2] - lo[2]) / cell))
        j = key_of.get(k)
        if j is None:
            j = key_of[k] = len(sums)
            sums.append([0.0, 0.0, 0.0, 0])
        s = sums[j]
        s[0] += v[0]; s[1] += v[1]; s[2] += v[2]; s[3] += 1
        remap.append(j)
    pts = [(s[0] / s[3], s[1] / s[3], s[2] / s[3]) for s in sums]

    faces = {}
    for a, b, c in tris:
        a, b, c = remap[a], remap[b], remap[c]
        if a == b or b == c or a == c:
            continue
        n = unit(cross(sub(pts[b], pts[a]), sub(pts[c], pts[a])))
        if n is not None:
            faces.setdefault(tuple(sorted((a, b, c))), n)

    edge_n: dict[tuple[int, int], list] = {}
    for (a, b, c), n in faces.items():
        for e in ((a, b), (b, c), (a, c)):
            edge_n.setdefault(e, []).append(n)
    cos_lim = math.cos(math.radians(angle))
    scored = []
    for (a, b), ns in edge_n.items():
        if len(ns) == 1:
            bend = 1.0                                    # bordo aperto
        else:
            dot = min(abs(ns[i][0] * ns[j][0] + ns[i][1] * ns[j][1] + ns[i][2] * ns[j][2])
                      for i in range(len(ns)) for j in range(i + 1, len(ns)))
            if dot >= cos_lim:
                continue                                  # superficie quasi piatta: niente linea
            bend = 1.0 - dot
        d = sub(pts[a], pts[b])
        scored.append((math.sqrt(d[0] ** 2 + d[1] ** 2 + d[2] ** 2) * (0.5 + bend), (a, b)))
    scored.sort(reverse=True)
    edges = [e for _, e in scored[:max_edges]]

    used = sorted({i for e in edges for i in e})
    newi = {o: n for n, o in enumerate(used)}
    return [pts[i] for i in used], [(newi[a], newi[b]) for a, b in edges], grid


def orient(pts):
    """Nei modelli del Fankit X è il fianco, Y l'alto e il muso guarda verso -Z.

    Il modellino vuole il muso verso +z: giriamo di 180° attorno all'asse verticale.
    La misura più grande diventa 2,3 unità, come la sagoma generica.
    """
    lo = [min(p[i] for p in pts) for i in range(3)]
    hi = [max(p[i] for p in pts) for i in range(3)]
    ext = [hi[i] - lo[i] for i in range(3)]
    c = [(hi[i] + lo[i]) / 2 for i in range(3)]
    k = 2.3 / max(ext)
    if ext[1] > 1.5 * ext[2]:
        # alcuni modelli sono salvati "in piedi" (muso verso +Y): li corichiamo
        return [(-(p[0] - c[0]) * k, -(p[2] - c[2]) * k, (p[1] - c[1]) * k) for p in pts], [ext[0], ext[2], ext[1]]
    return [(-(p[0] - c[0]) * k, (p[1] - c[1]) * k, -(p[2] - c[2]) * k) for p in pts], ext


def convert(ctm: Path, out: Path, args) -> str:
    verts, tris = read_ctm(ctm)
    pts, edges, grid = wireframe(verts, tris, args.grid, args.angle, args.max_edges)
    pts, ext = orient(pts)
    if args.flip_nose:
        pts = [(-x, y, -z) for x, y, z in pts]
    if args.flip_up:
        pts = [(-x, -y, z) for x, y, z in pts]
    name = ctm.stem
    model = {
        "name": name,
        "source": "RSI Fankit",
        "notice": "Model © Cloud Imperium Rights LLC and Cloud Imperium Rights Ltd. Personal use only.",
        "size": [round(x, 3) for x in ext],
        "v": [round(c, 3) for p in pts for c in p],
        "e": [i for e in edges for i in e],
    }
    out.write_text(json.dumps(model, separators=(",", ":")), encoding="utf-8")
    return f"{name}: {len(verts)} vertici, {len(tris)} triangoli -> {len(edges)} spigoli"


# ------------------------------------------------------------------ loghi
# nome del produttore come lo scrive il gioco → file del Fankit (preferiti i loghi chiari, su fondo trasparente)
LOGOS = {
    "aegis-dynamics": ["AEGIS_DYNAMICS_WHITE.png"],
    "anvil-aerospace": ["ANVIL_AEROSPACE_WHITE.png"],
    "aopoa": ["Aopoa_Logo_Main_Light.png"],
    "argo-astronautics": ["Argo_Logo_Main_Light.png"],
    "banu": ["BANU_WHITE.png"],
    "consolidated-outland": ["CONSOLIDATED_OUTLAND_WHITE.png"],
    "crusader-industries": ["CRUSADER_INDUSTRIES_WHITE.png"],
    "drake-interplanetary": ["DRAKE_INTERPLANETARY_WHITE.png"],
    "esperia": ["ESPERIA_NO_BACKGROUND.png", "ESPERIA_WHITE.png"],
    "gatac-manufacture": ["Gatac_Logo_Main_Light.png"],
    "greycat-industrial": ["Logos_Ships_Greycat_White_4k.png", "GREYCAT_WHITE.png"],
    "grey-s-market": ["Mfr_greysmarket_logo_alt_white_4k.png", "GREYSMARKET_WHITE.png"],
    "kruger-intergalactic": ["KRUGER_INTERGALACTIC_WHITE.png"],
    "misc": ["MISC_Logo_SecondaryMark_white.png", "MISC_Logo_PrimaryMark.png"],
    "musashi": ["MISC_Logo_SecondaryMark_white.png", "MISC_Logo_PrimaryMark.png"],
    "mirai": ["MISC_Mirai_Logo_IconMark_4k.png", "MISC_Mirai_Logo_IconMark.png"],
    "origin-jumpworks": ["ORIGIN_JUMPWORKS_WHITE.png"],
    "roberts-space-industries": ["RSI_WHITE.png"],
    "rsi": ["RSI_WHITE.png"],
    "tumbril": ["TUMBRIL_WHITE.png"],
}


def find_dir(root: Path, name: str) -> Path | None:
    hits = [p for p in root.rglob(name) if p.is_dir()]
    return hits[0] if hits else None


def main() -> int:
    ap = argparse.ArgumentParser(description="Importa modelli 3D e loghi dal Fankit RSI (solo uso locale).")
    ap.add_argument("fankit", type=Path, help="cartella del Fankit estratto")
    ap.add_argument("--grid", type=int, default=96, help="risoluzione della griglia di semplificazione (default 96)")
    ap.add_argument("--angle", type=float, default=40.0, help="piega minima per tenere uno spigolo (gradi, default 40)")
    ap.add_argument("--max-edges", type=int, default=2200, help="spigoli massimi per nave (default 2200)")
    ap.add_argument("--only", help="converte solo i modelli che contengono questo testo")
    ap.add_argument("--flip-nose", action="store_true", help="gira il modello di 180° (muso al contrario)")
    ap.add_argument("--flip-up", action="store_true", help="capovolge il modello (sotto sopra)")
    ap.add_argument("--no-logos", action="store_true", help="non copiare i loghi")
    args = ap.parse_args()

    if not args.fankit.is_dir():
        print(f"Cartella non trovata: {args.fankit}", file=sys.stderr)
        return 1
    SHIPS.mkdir(parents=True, exist_ok=True)
    BRANDS.mkdir(parents=True, exist_ok=True)

    holo = find_dir(args.fankit, "02_HOLOVIEWERS")
    ctms = sorted(holo.glob("*.ctm")) if holo else []
    if args.only:
        ctms = [c for c in ctms if args.only.lower() in c.stem.lower()]
    print(f"Modelli 3D: {len(ctms)}")
    for c in ctms:
        try:
            print("  " + convert(c, SHIPS / f"{slug(c.stem)}.json", args))
        except (CtmError, lzma.LZMAError, struct.error, ZeroDivisionError) as e:
            print(f"  {c.name}: saltato ({e})")

    if not args.no_logos:
        logos = find_dir(args.fankit, "03_LOGOS")
        n = 0
        for target, names in LOGOS.items():
            src = next((logos / f for f in names if logos and (logos / f).is_file()), None)
            if src:
                shutil.copyfile(src, BRANDS / f"{target}{src.suffix.lower()}")
                n += 1
        print(f"Loghi copiati: {n}")
    print("Fatto. Ricarica la pagina della dashboard.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
