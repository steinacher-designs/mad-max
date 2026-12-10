// Zuschnittoptimierung: Plattensäge (Guillotine mit Schnittfolge), freies CNC-Nesting (MaxRects), 1D-Längenzuschnitt.

export interface CutItem {
  id: string;            // eindeutig je Stück
  partId: string;
  label: string;         // Positionsnummer
  length: number;        // entlang Faser (wenn vorhanden)
  width: number;
  /** 'fixed' = Länge muss entlang Plattenlänge; 'cross' = quer; 'free' = drehbar */
  orientation: 'fixed' | 'cross' | 'free';
}
export interface SheetDef { id: string; length: number; width: number; count: number; isRemnant: boolean; price?: number }
export interface Placement { itemId: string; partId: string; label: string; x: number; y: number; w: number; h: number; rotated: boolean }
export interface Cut { x1: number; y1: number; x2: number; y2: number; order: number }
export interface Rect { x: number; y: number; w: number; h: number }
export interface SheetResult {
  sheetId: string; index: number; length: number; width: number; isRemnant: boolean;
  placements: Placement[]; cuts: Cut[]; free: Rect[]; remnants: Rect[];
  usedArea: number; utilization: number; cutLength: number;
}
export interface OptimizeResult {
  method: 'Plattensäge' | 'CNC-Nesting';
  sheets: SheetResult[]; unplaced: CutItem[];
  sheetCount: number; utilization: number; wasteM2: number; cutLength: number; cost: number;
}
export interface OptSettings { kerf: number; trim: number; minRemnant: number }

function orientations(it: CutItem): [number, number, boolean][] {
  if (it.orientation === 'fixed') return [[it.length, it.width, false]];
  if (it.orientation === 'cross') return [[it.width, it.length, true]];
  return it.length === it.width ? [[it.length, it.width, false]] : [[it.length, it.width, false], [it.width, it.length, true]];
}

interface OpenSheet { def: SheetDef; free: Rect[]; placements: Placement[]; cuts: Cut[] }

function expandSheets(defs: SheetDef[]): SheetDef[] {
  // Restplatten zuerst verwenden, dann kleinere Formate
  const sorted = [...defs].sort((a, b) => (Number(b.isRemnant) - Number(a.isRemnant)) || (a.length * a.width - b.length * b.width));
  const out: SheetDef[] = [];
  for (const d of sorted) for (let i = 0; i < Math.max(0, d.count); i++) out.push(d);
  return out;
}

function guillotineRun(items: CutItem[], defs: SheetDef[], s: OptSettings, splitRule: 'shorter' | 'longer'): { sheets: OpenSheet[]; unplaced: CutItem[] } {
  const pool = expandSheets(defs);
  const open: OpenSheet[] = [];
  const unplaced: CutItem[] = [];
  let cutOrder = 0;
  const newSheet = (): OpenSheet | null => {
    const def = pool.shift();
    if (!def) return null;
    const free: Rect[] = [{ x: s.trim, y: s.trim, w: def.length - 2 * s.trim, h: def.width - 2 * s.trim }];
    const sh: OpenSheet = { def, free, placements: [], cuts: [] };
    if (s.trim > 0) {
      sh.cuts.push({ x1: 0, y1: s.trim, x2: def.length, y2: s.trim, order: ++cutOrder }, { x1: s.trim, y1: 0, x2: s.trim, y2: def.width, order: ++cutOrder });
    }
    open.push(sh);
    return sh;
  };
  const tryPlace = (sh: OpenSheet, it: CutItem): boolean => {
    let best: { fi: number; w: number; h: number; rot: boolean; score: number } | null = null;
    sh.free.forEach((f, fi) => {
      for (const [w, h, rot] of orientations(it)) {
        if (w <= f.w + 1e-9 && h <= f.h + 1e-9) {
          const score = Math.min(f.w - w, f.h - h);
          if (!best || score < best.score) best = { fi, w, h, rot, score };
        }
      }
    });
    if (!best) return false;
    const b = best as { fi: number; w: number; h: number; rot: boolean };
    const f = sh.free[b.fi];
    sh.free.splice(b.fi, 1);
    sh.placements.push({ itemId: it.id, partId: it.partId, label: it.label, x: f.x, y: f.y, w: b.w, h: b.h, rotated: b.rot });
    const rw = f.w - b.w, rh = f.h - b.h;
    const horizontalFirst = splitRule === 'shorter' ? rw < rh : rw >= rh;
    if (horizontalFirst) {
      // durchgehender Schnitt über die ganze Breite des freien Rechtecks
      if (rh > 0) sh.cuts.push({ x1: f.x, y1: f.y + b.h, x2: f.x + f.w, y2: f.y + b.h, order: ++cutOrder });
      if (rw > 0) sh.cuts.push({ x1: f.x + b.w, y1: f.y, x2: f.x + b.w, y2: f.y + b.h, order: ++cutOrder });
      if (rh - s.kerf > 0) sh.free.push({ x: f.x, y: f.y + b.h + s.kerf, w: f.w, h: rh - s.kerf });
      if (rw - s.kerf > 0) sh.free.push({ x: f.x + b.w + s.kerf, y: f.y, w: rw - s.kerf, h: b.h });
    } else {
      if (rw > 0) sh.cuts.push({ x1: f.x + b.w, y1: f.y, x2: f.x + b.w, y2: f.y + f.h, order: ++cutOrder });
      if (rh > 0) sh.cuts.push({ x1: f.x, y1: f.y + b.h, x2: f.x + b.w, y2: f.y + b.h, order: ++cutOrder });
      if (rw - s.kerf > 0) sh.free.push({ x: f.x + b.w + s.kerf, y: f.y, w: rw - s.kerf, h: f.h });
      if (rh - s.kerf > 0) sh.free.push({ x: f.x, y: f.y + b.h + s.kerf, w: b.w, h: rh - s.kerf });
    }
    return true;
  };
  const fitsDef = (it: CutItem, d: SheetDef) => orientations(it).some(([w, h]) => w <= d.length - 2 * s.trim + 1e-9 && h <= d.width - 2 * s.trim + 1e-9);
  for (const it of items) {
    let ok = false;
    // Übergroße Teile sofort als nicht platzierbar melden – sonst würden sie den Plattenvorrat aufbrauchen
    if (!defs.some(d => fitsDef(it, d))) { unplaced.push(it); continue; }
    for (const sh of open) if (tryPlace(sh, it)) { ok = true; break; }
    const skipped: SheetDef[] = [];
    while (!ok) {
      const sh = newSheet();
      if (!sh) break;
      ok = tryPlace(sh, it);
      if (!ok && sh.placements.length === 0) { open.pop(); skipped.push(sh.def); /* Platte zu klein → nächste */ }
    }
    pool.unshift(...skipped);
    if (!ok) unplaced.push(it);
  }
  return { sheets: open, unplaced };
}

const sorters: ((a: CutItem, b: CutItem) => number)[] = [
  (a, b) => b.length * b.width - a.length * a.width,
  (a, b) => Math.max(b.length, b.width) - Math.max(a.length, a.width),
  (a, b) => b.length - a.length || b.width - a.width,
  (a, b) => b.width - a.width || b.length - a.length,
];

function finish(method: OptimizeResult['method'], open: OpenSheet[], unplaced: CutItem[], s: OptSettings): OptimizeResult {
  const sheets: SheetResult[] = open.map((o, i) => {
    const used = o.placements.reduce((t, p) => t + p.w * p.h, 0);
    const area = o.def.length * o.def.width;
    const remnants = o.free.filter(r => r.w >= s.minRemnant && r.h >= s.minRemnant);
    const cutLength = o.cuts.reduce((t, c) => t + Math.hypot(c.x2 - c.x1, c.y2 - c.y1), 0);
    return { sheetId: o.def.id, index: i + 1, length: o.def.length, width: o.def.width, isRemnant: o.def.isRemnant, placements: o.placements, cuts: o.cuts, free: o.free, remnants, usedArea: used, utilization: area ? used / area : 0, cutLength };
  });
  const total = sheets.reduce((t, s2) => t + s2.length * s2.width, 0);
  const used = sheets.reduce((t, s2) => t + s2.usedArea, 0);
  const priceOf = (id: string) => open.find(o => o.def.id === id)?.def.price ?? 0;
  return {
    method, sheets, unplaced,
    sheetCount: sheets.length,
    utilization: total ? used / total : 0,
    wasteM2: (total - used) / 1e6,
    cutLength: sheets.reduce((t, x) => t + x.cutLength, 0),
    cost: sheets.reduce((t, x) => t + (x.length * x.width / 1e6) * priceOf(x.sheetId), 0),
  };
}

function score(r: { sheets: OpenSheet[]; unplaced: CutItem[] }) {
  const area = r.sheets.reduce((t, s) => t + s.def.length * s.def.width, 0);
  const last = r.sheets[r.sheets.length - 1];
  const lastUsed = last ? last.placements.reduce((t, p) => t + p.w * p.h, 0) : 0;
  return r.unplaced.length * 1e15 + area * 10 - lastUsed / 1e3; // weniger Fläche, letzte Platte möglichst voll
}

export function optimizePanelSaw(items: CutItem[], sheets: SheetDef[], s: OptSettings): OptimizeResult {
  let best: { sheets: OpenSheet[]; unplaced: CutItem[] } | null = null;
  for (const sorter of sorters) for (const rule of ['shorter', 'longer'] as const) {
    const r = guillotineRun([...items].sort(sorter), sheets, s, rule);
    if (!best || score(r) < score(best)) best = r;
  }
  return finish('Plattensäge', best!.sheets, best!.unplaced, s);
}

// ---------- MaxRects (freies CNC-Nesting, Rechteckteile) ----------
function maxRectsRun(items: CutItem[], defs: SheetDef[], s: OptSettings): { sheets: OpenSheet[]; unplaced: CutItem[] } {
  const pool = expandSheets(defs);
  const open: OpenSheet[] = [];
  const unplaced: CutItem[] = [];
  const sp = s.kerf; // Werkzeugdurchmesser als Abstand
  const place = (sh: OpenSheet, it: CutItem) => {
    let best: { r: Rect; w: number; h: number; rot: boolean; sc: number } | null = null;
    for (const r of sh.free) for (const [w0, h0, rot] of orientations(it)) {
      const w = w0 + sp, h = h0 + sp;
      if (w <= r.w + 1e-9 && h <= r.h + 1e-9) {
        const sc = Math.min(r.w - w, r.h - h);
        if (!best || sc < best.sc) best = { r, w, h, rot, sc };
      }
    }
    if (!best) return false;
    const b = best as { r: Rect; w: number; h: number; rot: boolean };
    const node: Rect = { x: b.r.x, y: b.r.y, w: b.w, h: b.h };
    sh.placements.push({ itemId: it.id, partId: it.partId, label: it.label, x: node.x, y: node.y, w: b.w - sp, h: b.h - sp, rotated: b.rot });
    const nf: Rect[] = [];
    for (const f of sh.free) {
      if (node.x >= f.x + f.w || node.x + node.w <= f.x || node.y >= f.y + f.h || node.y + node.h <= f.y) { nf.push(f); continue; }
      if (node.x > f.x) nf.push({ x: f.x, y: f.y, w: node.x - f.x, h: f.h });
      if (node.x + node.w < f.x + f.w) nf.push({ x: node.x + node.w, y: f.y, w: f.x + f.w - node.x - node.w, h: f.h });
      if (node.y > f.y) nf.push({ x: f.x, y: f.y, w: f.w, h: node.y - f.y });
      if (node.y + node.h < f.y + f.h) nf.push({ x: f.x, y: node.y + node.h, w: f.w, h: f.y + f.h - node.y - node.h });
    }
    sh.free = nf.filter((a, i) => !nf.some((b2, j) => j !== i && a.x >= b2.x && a.y >= b2.y && a.x + a.w <= b2.x + b2.w && a.y + a.h <= b2.y + b2.h && (j < i || !(a.x === b2.x && a.y === b2.y && a.w === b2.w && a.h === b2.h))));
    return true;
  };
  for (const it of items) {
    let ok = open.some(sh => place(sh, it));
    while (!ok) {
      const def = pool.shift();
      if (!def) break;
      const sh: OpenSheet = { def, free: [{ x: s.trim, y: s.trim, w: def.length - 2 * s.trim, h: def.width - 2 * s.trim }], placements: [], cuts: [] };
      open.push(sh);
      ok = place(sh, it);
      if (!ok && sh.placements.length === 0) open.pop();
    }
    if (!ok) unplaced.push(it);
  }
  return { sheets: open, unplaced };
}

export function optimizeNesting(items: CutItem[], sheets: SheetDef[], s: OptSettings): OptimizeResult {
  let best: { sheets: OpenSheet[]; unplaced: CutItem[] } | null = null;
  for (const sorter of sorters) {
    const r = maxRectsRun([...items].sort(sorter), sheets, s);
    if (!best || score(r) < score(best)) best = r;
  }
  const res = finish('CNC-Nesting', best!.sheets, best!.unplaced, s);
  // Fräsweg ≈ Umfang je Teil
  for (const sh of res.sheets) sh.cutLength = sh.placements.reduce((t, p) => t + 2 * (p.w + p.h), 0);
  res.cutLength = res.sheets.reduce((t, x) => t + x.cutLength, 0);
  return res;
}

/** Prüft auf Überlappungen und Plattenüberschreitung. Gibt Fehlertexte zurück. */
export function validateSheet(sh: { length: number; width: number; placements: Placement[] }, kerf = 0, trim = 0): string[] {
  const errs: string[] = [];
  const P = sh.placements;
  for (const p of P) {
    if (p.x < trim - 1e-6 || p.y < trim - 1e-6 || p.x + p.w > sh.length - trim + 1e-6 || p.y + p.h > sh.width - trim + 1e-6) errs.push(`Pos. ${p.label} liegt außerhalb der nutzbaren Platte.`);
  }
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    const a = P[i], b = P[j];
    const ox = Math.min(a.x + a.w + kerf, b.x + b.w + kerf) - Math.max(a.x, b.x);
    const oy = Math.min(a.y + a.h + kerf, b.y + b.h + kerf) - Math.max(a.y, b.y);
    const sepX = a.x + a.w + kerf <= b.x + 1e-6 || b.x + b.w + kerf <= a.x + 1e-6;
    const sepY = a.y + a.h + kerf <= b.y + 1e-6 || b.y + b.h + kerf <= a.y + 1e-6;
    if (!sepX && !sepY && ox > 1e-6 && oy > 1e-6) errs.push(`Pos. ${a.label} überschneidet Pos. ${b.label} (inkl. Schnittfuge).`);
  }
  return errs;
}

// ---------- 1D Längenzuschnitt (Massivholz) ----------
export interface LinearItem { id: string; partId: string; label: string; length: number }
export interface LinearStock { id: string; length: number; count: number }
export interface LinearBar { stockId: string; length: number; pieces: { itemId: string; label: string; start: number; length: number }[]; rest: number }
export function optimizeLinear(items: LinearItem[], stock: LinearStock[], kerf: number, trimEach: number): { bars: LinearBar[]; unplaced: LinearItem[]; utilization: number } {
  const pool: LinearStock[] = [];
  for (const s of [...stock].sort((a, b) => a.length - b.length)) for (let i = 0; i < s.count; i++) pool.push(s);
  const bars: LinearBar[] = [];
  const unplaced: LinearItem[] = [];
  for (const it of [...items].sort((a, b) => b.length - a.length)) {
    let bar = bars.filter(b => b.rest >= it.length + kerf).sort((a, b) => a.rest - b.rest)[0];
    if (!bar) {
      const idx = pool.findIndex(s => s.length - 2 * trimEach >= it.length);
      if (idx < 0) { unplaced.push(it); continue; }
      const s = pool.splice(idx, 1)[0];
      bar = { stockId: s.id, length: s.length, pieces: [], rest: s.length - 2 * trimEach };
      bars.push(bar);
    }
    const start = bar.length - trimEach - bar.rest;
    bar.pieces.push({ itemId: it.id, label: it.label, start, length: it.length });
    bar.rest -= it.length + kerf;
  }
  const total = bars.reduce((t, b) => t + b.length, 0);
  const used = bars.reduce((t, b) => t + b.pieces.reduce((u, p) => u + p.length, 0), 0);
  return { bars, unplaced, utilization: total ? used / total : 0 };
}
