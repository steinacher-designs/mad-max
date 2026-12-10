import type { Part, Material, EdgeKey, Edge, Layer } from './types';

/** Längenzugabe je Kante beim Bekanten (Kappzugabe), mm gesamt je Kante */
export const EDGE_LENGTH_ALLOWANCE = 40;
/** Flächenzugabe Furnier je Seite in mm (Besäumzugabe beim Furnieren) */
export const VENEER_ALLOWANCE = 10;

export interface Dim3 { length: number; width: number; thickness: number }
export interface PartMeasures {
  finish: Dim3;      // Fertigmaß
  machining: Dim3;   // Bearbeitungsmaß: Plattenkern nach Formatierung, vor dem Bekanten
  cut: Dim3;         // Zuschnittmaß: Säge, inkl. Vorfräszugabe der Kanten
  raw: Dim3;         // Rohmaß: inkl. Rohzugabe (z. B. für Furnierpressung)
  carrierThickness: number;
  layerThickness: number;
}

const edgeReduce = (e: Edge) => (e.type === 'keine' || e.type === 'Gehrung' || e.type === 'Fase' || e.type === 'Rundung' || e.type === 'Profil') ? 0 : e.thickness;

export function totalLayerThickness(layers: Layer[]): number {
  return layers.reduce((s, l) => s + (l.side === 'both' ? 2 * l.thickness : l.thickness), 0);
}
export function carrierThickness(layers: Layer[]): number {
  return layers.filter(l => l.role === 'Träger').reduce((s, l) => s + l.thickness, 0);
}

/** Beschlags- und Metallteile aus dem Import: nicht im Holzzuschnitt, kein Trägermaterial nötig */
export function isNonWoodPart(p: Pick<Part, 'kind'>): boolean { return p.kind === 'Beschlag' || p.kind === 'Metallteil'; }

/** Aufrunden auf Raster (mm); 0 = unverändert */
export const roundUp = (v: number, step = 0) => (step > 0 ? Math.ceil(v / step - 1e-6) * step : v);

export function computeMeasures(p: Part, roundTo = 0): PartMeasures {
  const e = p.edges;
  const finish = { length: p.length, width: p.width, thickness: p.thickness };
  const lRed = edgeReduce(e.left) + edgeReduce(e.right);
  const wRed = edgeReduce(e.front) + edgeReduce(e.back);
  const carrier = carrierThickness(p.layers) || p.thickness;
  const machining = { length: finish.length - lRed, width: finish.width - wRed, thickness: carrier };
  const allow = (k: EdgeKey) => (e[k].type === 'keine' ? 0 : e[k].allowance);
  const cut = {
    length: machining.length + allow('left') + allow('right'),
    width: machining.width + allow('front') + allow('back'),
    thickness: carrier,
  };
  const raw = { length: cut.length + 2 * p.rawAllowance, width: cut.width + 2 * p.rawAllowance, thickness: carrier };
  if (roundTo > 0) { cut.length = roundUp(cut.length, roundTo); cut.width = roundUp(cut.width, roundTo); raw.length = roundUp(raw.length, roundTo); raw.width = roundUp(raw.width, roundTo); }
  return { finish, machining, cut, raw, carrierThickness: carrier, layerThickness: totalLayerThickness(p.layers) };
}

/** Plausibilität: Summe Schichten vs. Fertigstärke */
export function layerMismatch(p: Part): number {
  if (!p.layers.length) return 0;
  return Math.round((totalLayerThickness(p.layers) - p.thickness) * 1000) / 1000;
}

export function edgeLength(p: Part, k: EdgeKey): number {
  return k === 'front' || k === 'back' ? p.length : p.width;
}

export function areaM2(p: Part) { return (p.length * p.width) / 1e6; }
export function volumeM3(p: Part) { return (p.volume ?? p.length * p.width * p.thickness) / 1e9; }

export function partWeightKg(p: Part, mats: Map<string, Material>): number {
  const a = p.volume && p.thickness ? p.volume / p.thickness / 1e6 : areaM2(p);
  let kg = 0;
  if (!p.layers.length) return 0;
  for (const l of p.layers) {
    const m = mats.get(l.materialId);
    if (!m?.density) continue;
    const t = l.side === 'both' ? 2 * l.thickness : l.thickness;
    kg += a * (t / 1000) * m.density;
  }
  return kg * 1; // je Stück
}

export interface MaterialNeed {
  materialId: string;
  kind: 'Platte' | 'Massivholz' | 'Furnier' | 'Kante' | 'Oberfläche' | 'Sonstiges';
  areaM2: number;
  lengthM: number;
  volumeM3: number;
  pieces: number;
  cost: number;
}

/** Materialbedarf aus Bauteilen inkl. Zugaben (ohne Verschnitt aus Plattenoptimierung) */
export function materialNeeds(parts: Part[], mats: Map<string, Material>): MaterialNeed[] {
  const acc = new Map<string, MaterialNeed>();
  const get = (id: string, kind: MaterialNeed['kind']) => {
    const key = id + '|' + kind;
    if (!acc.has(key)) acc.set(key, { materialId: id, kind, areaM2: 0, lengthM: 0, volumeM3: 0, pieces: 0, cost: 0 });
    return acc.get(key)!;
  };
  for (const p of parts) {
    if (p.isMeshOnly || isNonWoodPart(p)) continue;
    const m = computeMeasures(p);
    for (const l of p.layers) {
      const mat = mats.get(l.materialId);
      if (!mat) continue;
      if (l.role === 'Träger') {
        const kind = mat.category === 'Massivholz' ? 'Massivholz' : 'Platte';
        const n = get(l.materialId, kind);
        n.areaM2 += (m.raw.length * m.raw.width / 1e6) * p.qty;
        n.volumeM3 += (m.raw.length * m.raw.width * m.raw.thickness / 1e9) * p.qty;
        n.pieces += p.qty;
      } else if (l.role === 'Deckfurnier' || l.role === 'Gegenzug' || l.role === 'Beschichtung') {
        const sides = l.side === 'both' ? 2 : 1;
        const n = get(l.materialId, 'Furnier');
        n.areaM2 += ((m.raw.length + 2 * VENEER_ALLOWANCE) * (m.raw.width + 2 * VENEER_ALLOWANCE) / 1e6) * sides * p.qty;
        n.pieces += p.qty * sides;
      } else if (l.role === 'Oberfläche') {
        const n = get(l.materialId, 'Oberfläche');
        const sides = l.side === 'both' ? 2 : 1;
        n.areaM2 += areaM2(p) * sides * p.qty;
      }
    }
    for (const k of ['front', 'back', 'left', 'right'] as EdgeKey[]) {
      const e = p.edges[k];
      if (e.type === 'keine' || !e.materialId) continue;
      const n = get(e.materialId, 'Kante');
      n.lengthM += ((edgeLength(p, k) + EDGE_LENGTH_ALLOWANCE) / 1000) * p.qty;
      n.pieces += p.qty;
    }
  }
  for (const n of acc.values()) {
    const mat = mats.get(n.materialId);
    if (!mat) continue;
    if (n.kind === 'Kante') n.cost = n.lengthM * (mat.pricePerM ?? 0);
    else if (n.kind === 'Massivholz' && mat.pricePerM3) n.cost = n.volumeM3 * mat.pricePerM3;
    else n.cost = n.areaM2 * (mat.pricePerM2 ?? 0);
  }
  return [...acc.values()];
}

/** Gruppierungsschlüssel: identische Teile dürfen zusammengefasst werden */
export function identityKey(p: Part): string {
  const ops = p.ops.map(o => {
    if (o.kind === 'drill') return `d${o.face}${o.at.map(v => v.toFixed(1))}${o.diameter}${o.depth}`;
    if (o.kind === 'groove') return `g${o.face}${o.from.map(v => v.toFixed(1))}${o.to.map(v => v.toFixed(1))}${o.width}${o.depth}`;
    return `p${o.face}${o.center.map(v => v.toFixed(1))}${o.length}${o.width}${o.depth}`;
  }).sort().join(';');
  const edges = (['front', 'back', 'left', 'right'] as EdgeKey[]).map(k => `${p.edges[k].type}${p.edges[k].materialId}${p.edges[k].thickness}`).join(',');
  const layers = p.layers.map(l => `${l.role}${l.materialId}${l.thickness}${l.side}`).join(',');
  return [p.length, p.width, p.thickness, p.grain, layers, edges, ops].join('|');
}
