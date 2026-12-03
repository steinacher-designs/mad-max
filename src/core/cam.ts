// Neutrale CAM-Datenstruktur und Postprozessor-Registry.
// Maschinenspezifische Syntax wird hier NICHT erfunden.
import type { Part, Project, Operation, Face, MachineProfile, Vec3 } from './types';

export type CamOpType = 'Bohren vertikal' | 'Bohren horizontal' | 'Nut' | 'Tasche' | 'Kontur';
export interface CamOp {
  n: number;
  type: CamOpType;
  sourceOpId: string;
  purpose: string;
  /** Werkstückkoordinaten (mm) des Eintrittspunkts bzw. Start */
  x: number; y: number; z: number;
  /** Ende (Nut) */
  x2?: number; y2?: number;
  /** Konturpunkte (Werkstückkoordinaten) bei Konturfräsung */
  path?: [number, number][];
  /** Vorschubrichtung ins Material (Einheitsvektor, Werkstückkoordinaten) */
  dir: Vec3;
  diameter: number; width?: number; length?: number; depth: number; through: boolean;
  tool: { no: string | null; hint: string };
  status: 'ok' | 'Werkzeug fehlt' | 'Grenze überschritten';
}
export interface CamSetup { name: string; side: 'Seite 1' | 'Seite 2'; flipped: boolean; ops: CamOp[] }
export interface CamProgram {
  partId: string; pos: number; name: string; fileBase: string;
  workpiece: { length: number; width: number; thickness: number };
  zeroPoint: MachineProfile['zeroPoint'];
  setups: CamSetup[];
  testOnly: true;
}

/** Aufspannung 1: Seite 1 (oben) + Kanten (horizontal). Aufspannung 2: Seite 2 (unten, um X-Achse gewendet). */
export function setupOf(face: Face): 'Seite 1' | 'Seite 2' { return face === 'bottom' ? 'Seite 2' : 'Seite 1'; }

/** Lokale Bauteilkoordinaten → Werkstückkoordinaten der Aufspannung und Nullpunkt. */
export function toWorkpiece(p: Pick<Part, 'length' | 'width' | 'thickness'>, local: Vec3, setup: 'Seite 1' | 'Seite 2', zero: MachineProfile['zeroPoint']): Vec3 {
  let [x, y, z] = local;
  if (setup === 'Seite 2') { y = p.width - y; z = p.thickness - z; } // Wenden um X-Achse
  if (zero === 'links-hinten' || zero === 'rechts-hinten') y = p.width - y;
  if (zero === 'rechts-vorne' || zero === 'rechts-hinten') x = p.length - x;
  return [round(x), round(y), round(z)];
}
export function dirToWorkpiece(d: Vec3, setup: 'Seite 1' | 'Seite 2', zero: MachineProfile['zeroPoint']): Vec3 {
  let [x, y, z] = d;
  if (setup === 'Seite 2') { y = -y; z = -z; }
  if (zero === 'links-hinten' || zero === 'rechts-hinten') y = -y;
  if (zero === 'rechts-vorne' || zero === 'rechts-hinten') x = -x;
  return [x + 0, y + 0, z + 0];
}
const round = (v: number) => Math.round(v * 1000) / 1000;
const perim = (pts: [number, number][]) => pts.reduce((s, q, i) => { const r = pts[(i + 1) % pts.length]; return s + Math.hypot(r[0] - q[0], r[1] - q[1]); }, 0);
const inward: Record<Face, Vec3> = { top: [0, 0, -1], bottom: [0, 0, 1], front: [0, 1, 0], back: [0, -1, 0], left: [1, 0, 0], right: [-1, 0, 0] };

function findTool(m: MachineProfile | undefined, type: 'Bohrer' | 'Fräser', dia: number, depth: number) {
  const t = m?.tools.find(t2 => t2.type === type && Math.abs(t2.diameter - dia) < 0.01 && t2.maxDepth >= depth)
    ?? (type === 'Fräser' ? m?.tools.find(t2 => t2.type === 'Fräser' && t2.diameter <= dia + 0.01 && t2.maxDepth >= depth) : undefined);
  return t ? { no: t.no, hint: `${t.name}` } : { no: null, hint: `${type} Ø${dia}` };
}

export function buildCamProgram(p: Part, machine?: MachineProfile): CamProgram {
  const zero = machine?.zeroPoint ?? 'links-vorne';
  const setups: Record<'Seite 1' | 'Seite 2', CamSetup> = {
    'Seite 1': { name: 'Aufspannung 1 – Seite 1 + Kanten', side: 'Seite 1', flipped: false, ops: [] },
    'Seite 2': { name: 'Aufspannung 2 – Seite 2 (gewendet)', side: 'Seite 2', flipped: true, ops: [] },
  };
  const mk = (o: Operation): CamOp => {
    const s = setupOf(o.face);
    const dir = dirToWorkpiece(inward[o.face], s, zero);
    if (o.kind === 'drill') {
      const [x, y, z] = toWorkpiece(p, o.at, s, zero);
      const vertical = o.face === 'top' || o.face === 'bottom';
      const tool = findTool(machine, 'Bohrer', o.diameter, o.depth);
      return { n: 0, type: vertical ? 'Bohren vertikal' : 'Bohren horizontal', sourceOpId: o.id, purpose: o.purpose, x, y, z, dir, diameter: o.diameter, depth: o.depth, through: o.through, tool, status: tool.no ? 'ok' : 'Werkzeug fehlt' };
    }
    if (o.kind === 'groove') {
      const [x, y, z] = toWorkpiece(p, o.from, s, zero);
      const [x2, y2] = toWorkpiece(p, o.to, s, zero);
      const tool = findTool(machine, 'Fräser', o.width, o.depth);
      return { n: 0, type: 'Nut', sourceOpId: o.id, purpose: o.purpose, x, y, z, x2, y2, dir, diameter: o.width, width: o.width, depth: o.depth, through: false, tool, status: tool.no ? 'ok' : 'Werkzeug fehlt' };
    }
    const [x, y, z] = toWorkpiece(p, o.center, s, zero);
    const tool = findTool(machine, 'Fräser', o.width, o.depth);
    return { n: 0, type: 'Tasche', sourceOpId: o.id, purpose: o.purpose, x, y, z, dir, diameter: o.width, width: o.width, length: o.length, depth: o.depth, through: false, tool, status: tool.no ? 'ok' : 'Werkzeug fehlt' };
  };
  for (const o of p.ops) setups[setupOf(o.face)].ops.push(mk(o));
  // Konturfräsung (Konturplatten): Innenkonturen zuerst, Außenkontur zuletzt, durchgehend
  if (p.outline?.length) {
    const tool = findTool(machine, 'Fräser', 0, p.thickness);
    const conv = (poly: [number, number][]) => poly.map(([x, y]) => { const w = toWorkpiece(p, [x, y, p.thickness], 'Seite 1', zero); return [w[0], w[1]] as [number, number]; });
    const add = (poly: [number, number][], purpose: string) => { const path = conv(poly); setups['Seite 1'].ops.push({ n: 0, type: 'Kontur', sourceOpId: 'kontur', purpose, x: path[0][0], y: path[0][1], z: p.thickness, dir: [0, 0, -1], diameter: 0, length: Math.round(perim(path)), depth: p.thickness, through: true, path, tool: { no: tool.no, hint: tool.no ? tool.hint : 'Fräser (Kontur)' }, status: tool.no ? 'ok' : 'Werkzeug fehlt' }); };
    for (const h of p.holes ?? []) add(h, 'Innenkontur (Ausschnitt)');
    add(p.outline, 'Außenkontur');
  }
  const rank: Record<CamOpType, number> = { 'Bohren vertikal': 0, 'Bohren horizontal': 1, 'Tasche': 2, 'Nut': 3, 'Kontur': 4 };
  void rank;
  for (const s of Object.values(setups)) {
    // Sortierung: Typ → Durchmesser → Nächster-Nachbar-Weg
    const groups = new Map<string, CamOp[]>();
    for (const o of s.ops) { const k = `${rank[o.type]}|${o.diameter}`; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(o); }
    const ordered: CamOp[] = [];
    let cur = { x: 0, y: 0 };
    const kontur = groups.get('4|0'); if (kontur) { groups.delete('4|0'); }
    for (const k of [...groups.keys()].sort((a, b) => { const [ra, da] = a.split('|').map(Number); const [rb, db] = b.split('|').map(Number); return ra - rb || da - db; })) {
      const rest = [...groups.get(k)!];
      while (rest.length) {
        let bi = 0, bd = Infinity;
        rest.forEach((o, i) => { const d = Math.hypot(o.x - cur.x, o.y - cur.y); if (d < bd) { bd = d; bi = i; } });
        const o = rest.splice(bi, 1)[0];
        ordered.push(o); cur = { x: o.x2 ?? o.x, y: o.y2 ?? o.y };
      }
    }
    if (kontur) ordered.push(...kontur.filter(o => !o.purpose.startsWith('Außen')), ...kontur.filter(o => o.purpose.startsWith('Außen')));
    ordered.forEach((o, i) => (o.n = i + 1));
    s.ops = ordered;
    if (machine) for (const o of s.ops) if (o.x < 0 || o.y < 0 || o.x > machine.maxX || o.y > machine.maxY) o.status = 'Grenze überschritten';
  }
  const safe = p.name.replace(/[^A-Za-z0-9äöüÄÖÜß _-]/g, '').replace(/\s+/g, '_');
  return {
    partId: p.id, pos: p.pos, name: p.name, fileBase: `P${String(p.pos).padStart(3, '0')}_${safe}`,
    workpiece: { length: p.length, width: p.width, thickness: p.thickness }, zeroPoint: zero,
    setups: Object.values(setups).filter(s => s.ops.length), testOnly: true,
  };
}

export function buildAllPrograms(prj: Project): CamProgram[] {
  return prj.parts.filter(p => !p.isMeshOnly && (p.ops.length || p.outline?.length)).map(p => buildCamProgram(p, prj.machines[0]));
}

// -------- Postprozessoren --------
export interface PostProcessor {
  id: string; name: string; available: boolean; extension: string; note: string;
  run?: (prog: CamProgram) => string | { name: string; content: string }[];
}

export function neutralJson(prog: CamProgram): string {
  return JSON.stringify({ format: 'madmax-neutral-cam', version: 1, hinweis: 'TESTEXPORT – nicht für die Produktion freigegeben', ...prog }, null, 2);
}

/** Neutrale DXF je Aufspannung: Kontur + Bohrungen als Kreise auf sprechenden Layern. */
export function neutralDxf(prog: CamProgram, setup: CamSetup): string {
  const L: string[] = ['0', 'SECTION', '2', 'ENTITIES'];
  const poly = (layer: string, pts: [number, number][]) => { L.push('0', 'LWPOLYLINE', '8', layer, '90', String(pts.length), '70', '1'); for (const [x, y] of pts) L.push('10', f(x), '20', f(y)); };
  const line = (layer: string, x1: number, y1: number, x2: number, y2: number) => L.push('0', 'LINE', '8', layer, '10', f(x1), '20', f(y1), '30', '0', '11', f(x2), '21', f(y2), '31', '0');
  const f = (v: number) => (Math.round(v * 1000) / 1000).toString();
  const { length: Lw, width: W } = prog.workpiece;
  line('ROHTEIL', 0, 0, Lw, 0); line('ROHTEIL', Lw, 0, Lw, W); line('ROHTEIL', Lw, W, 0, W); line('ROHTEIL', 0, W, 0, 0);
  for (const o of setup.ops) {
    if (o.type === 'Bohren vertikal') L.push('0', 'CIRCLE', '8', `BOHRUNG_D${o.diameter}_T${o.through ? 'DURCH' : o.depth}`, '10', f(o.x), '20', f(o.y), '30', '0', '40', f(o.diameter / 2));
    else if (o.type === 'Bohren horizontal') line(`HBOHRUNG_D${o.diameter}_T${o.depth}_Z${o.z}`, o.x, o.y, o.x + o.dir[0] * o.depth, o.y + o.dir[1] * o.depth);
    else if (o.type === 'Nut') line(`NUT_B${o.width}_T${o.depth}`, o.x, o.y, o.x2!, o.y2!);
    else if (o.type === 'Kontur' && o.path) poly(o.purpose.startsWith('Außen') ? `KONTUR_AUSSEN_T${o.depth}` : `KONTUR_INNEN_T${o.depth}`, o.path);
    else if (o.type === 'Tasche') L.push('0', 'POINT', '8', `TASCHE_${o.length}x${o.width}_T${o.depth}`, '10', f(o.x), '20', f(o.y), '30', '0');
  }
  L.push('0', 'ENDSEC', '0', 'EOF');
  return L.join('\n');
}

export function neutralCsv(progs: CamProgram[]): string {
  const rows = [['Pos', 'Bauteil', 'Aufspannung', 'Nr', 'Typ', 'Zweck', 'X', 'Y', 'Z', 'X2', 'Y2', 'Richtung', 'Ø/Breite', 'Länge', 'Tiefe', 'Durchgang', 'Werkzeug', 'Status']];
  for (const p of progs) for (const s of p.setups) for (const o of s.ops)
    rows.push([String(p.pos), p.name, s.side, String(o.n), o.type, o.purpose, String(o.x), String(o.y), String(o.z), String(o.x2 ?? ''), String(o.y2 ?? ''), o.dir.join('/'), String(o.width ?? o.diameter), String(o.length ?? ''), String(o.depth), o.through ? 'ja' : 'nein', o.tool.no ?? `FEHLT (${o.tool.hint})`, o.status]);
  return rows.map(r => r.map(c => /[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join(';')).join('\r\n');
}

export const POSTPROCESSORS: PostProcessor[] = [
  { id: 'neutral-json', name: 'Neutral (JSON)', available: true, extension: '.json', note: 'Vollständige Bearbeitungsdaten je Bauteil.', run: neutralJson },
  { id: 'neutral-dxf', name: 'Neutral (DXF je Aufspannung)', available: true, extension: '.dxf', note: 'Kontur und Bohrungen auf Layern – Layer-Konvention muss im CAM-System zugeordnet werden.', run: (p) => p.setups.map(s => ({ name: `${p.fileBase}_${s.side.replace(' ', '')}.dxf`, content: neutralDxf(p, s) })) },
  { id: 'hops', name: 'HOLZ-HER NC-HOPS (.hop)', available: false, extension: '.hop', note: 'Nicht implementiert: keine verifizierte HOPS-Spezifikation verfügbar. Benötigt: HOPS-Makrodokumentation der eingesetzten Version, Referenz-.hop-Dateien aus CAMPUS mit Bohrungen (V/H), Nut, Tasche sowie Werkzeugliste der Maschine.' },
  { id: 'woodwop', name: 'HOMAG woodWOP (.mpr)', available: false, extension: '.mpr', note: 'Vorbereitet – Spezifikation und Referenzdateien erforderlich.' },
  { id: 'maestro', name: 'SCM Maestro', available: false, extension: '.pgmx', note: 'Vorbereitet – Spezifikation erforderlich.' },
  { id: 'biesse', name: 'Biesse bSolid/CIX', available: false, extension: '.cix', note: 'Vorbereitet – Spezifikation erforderlich.' },
  { id: 'felder', name: 'Felder F4 Format4', available: false, extension: '', note: 'Vorbereitet – Spezifikation erforderlich.' },
];
