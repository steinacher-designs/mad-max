import type { Project, Part, EdgeKey, Material } from './types';
import { computeMeasures, identityKey, areaM2, volumeM3, partWeightKg, isNonWoodPart } from './measures';
import type { CutItem, SheetDef, OptimizeResult, LinearItem } from './optimize';
import { optimizePanelSaw, optimizeNesting, optimizeLinear } from './optimize';
import { buildCamProgram } from './cam';

export interface CutRow {
  pos: string; group: string; name: string; qty: number; material: string; carrier: string; veneer: string;
  fL: number; fW: number; fT: number; cL: number; cW: number; cT: number; rL: number; rW: number;
  grain: string; edges: Record<EdgeKey, string>; surface: string; area: number; volume: number; weight: number; cnc: string; notes: string;
  partIds: string[]; carrierId: string; kind: string;
}

const edgeLabel = (p: Part, k: EdgeKey, mats: Map<string, Material>) => {
  const e = p.edges[k];
  if (e.type === 'keine') return '—';
  return `${e.type} ${e.thickness} mm${e.materialId ? ' ' + (mats.get(e.materialId)?.name ?? '') : ''}`.trim();
};

export function buildCutRows(prj: Project, merge = true): CutRow[] {
  const mats = new Map(prj.materials.map(m => [m.id, m]));
  const groups = new Map<string, Part[]>();
  for (const p of prj.parts.filter(x => !x.isMeshOnly && !isNonWoodPart(x))) {
    const k = merge ? identityKey(p) + '|' + p.layers.map(l => l.materialId).join() : p.id;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(p);
  }
  const rows: CutRow[] = [];
  for (const list of groups.values()) {
    const p = list[0];
    const rnd = (prj.cutSettings.roundTo ?? 0) > 0;
    const m = computeMeasures(p, prj.cutSettings.roundTo ?? 0);
    const qty = list.reduce((s, x) => s + x.qty, 0);
    const carrier = p.layers.find(l => l.role === 'Träger');
    const veneers = p.layers.filter(l => l.role === 'Deckfurnier' || l.role === 'Gegenzug').map(l => `${mats.get(l.materialId)?.name ?? l.materialId} (${l.side === 'top' ? 'S1' : l.side === 'bottom' ? 'S2' : 'beids.'})`);
    const surface = p.layers.filter(l => l.role === 'Oberfläche').map(l => mats.get(l.materialId)?.name ?? '').join(', ');
    rows.push({
      pos: list.map(x => x.pos).join(', '), group: [...new Set(list.map(x => x.group))].join(', '), name: list.length > 1 ? p.name.replace(/\s\d+$/, '') : p.name, qty,
      material: veneers.length ? `${mats.get(carrier?.materialId ?? '')?.name ?? '?'} furniert` : (mats.get(carrier?.materialId ?? '')?.name ?? '— nicht definiert —'),
      carrier: mats.get(carrier?.materialId ?? '')?.name ?? '—', veneer: veneers.join(' / ') || '—',
      // Konturteile: Fertigmaß = Hüllmaß der Kontur; bei aktiver Rundung ganzzahlig angezeigt, exakte Kontur im CNC-Programm
      fL: p.outline && rnd ? Math.round(m.finish.length) : m.finish.length, fW: p.outline && rnd ? Math.round(m.finish.width) : m.finish.width, fT: m.finish.thickness, cL: m.cut.length, cW: m.cut.width, cT: m.cut.thickness, rL: m.raw.length, rW: m.raw.width,
      grain: p.grain === 'length' ? 'Länge' : p.grain === 'width' ? 'Breite' : '—',
      edges: { front: edgeLabel(p, 'front', mats), back: edgeLabel(p, 'back', mats), left: edgeLabel(p, 'left', mats), right: edgeLabel(p, 'right', mats) },
      surface: surface || '—', area: areaM2(p) * qty, volume: volumeM3(p) * qty, weight: partWeightKg(p, mats) * qty,
      cnc: p.ops.length || p.outline?.length ? buildCamProgram(p, prj.machines[0]).fileBase : '—', notes: p.outline && rnd ? `Kontur – exakte Form lt. CNC-Programm. ${p.notes ?? ''}`.trim() : p.notes,
      partIds: list.map(x => x.id), carrierId: carrier?.materialId ?? '', kind: p.kind,
    });
  }
  rows.sort((a, b) => a.carrier.localeCompare(b.carrier) || b.cT - a.cT || parseInt(a.pos) - parseInt(b.pos));
  return rows;
}

export interface MaterialRun { materialId: string; thickness: number; material?: Material; result: OptimizeResult; items: CutItem[] }

/** Zuschnittteile je Trägermaterial; verwendet Rohmaß (inkl. Zugaben). */
export function buildCutItems(prj: Project): Map<string, CutItem[]> {
  const mats = new Map(prj.materials.map(m => [m.id, m]));
  const out = new Map<string, CutItem[]>();
  for (const p of prj.parts.filter(x => !x.isMeshOnly && !isNonWoodPart(x))) {
    const carrier = p.layers.find(l => l.role === 'Träger');
    if (!carrier) continue;
    const mat = mats.get(carrier.materialId);
    if (mat?.category === 'Massivholz') continue;
    const m = computeMeasures(p, prj.cutSettings.roundTo ?? 0);
    const key = `${carrier.materialId}|${carrier.thickness}`;
    if (!out.has(key)) out.set(key, []);
    const grainMatters = !!mat?.grain && p.grain !== 'none';
    for (let i = 0; i < p.qty; i++) out.get(key)!.push({
      id: `${p.id}#${i}`, partId: p.id, label: String(p.pos),
      length: m.raw.length, width: m.raw.width,
      orientation: !grainMatters ? 'free' : p.grain === 'length' ? 'fixed' : 'cross',
    });
  }
  return out;
}

export function runOptimization(prj: Project, method: 'saw' | 'nest' = 'saw'): MaterialRun[] {
  const mats = new Map(prj.materials.map(m => [m.id, m]));
  const runs: MaterialRun[] = [];
  for (const [key, items] of buildCutItems(prj)) {
    const [materialId, t] = key.split('|');
    const mat = mats.get(materialId);
    let sheets: SheetDef[] = prj.stock.filter(s => s.materialId === materialId).map(s => ({ id: s.id, length: s.length, width: s.width, count: s.count, isRemnant: s.isRemnant, price: s.isRemnant ? 0 : mat?.pricePerM2 ?? 0 }));
    if (!sheets.length) sheets = [{ id: `auto_${materialId}`, length: mat?.sheetLength ?? 2800, width: mat?.sheetWidth ?? 2070, count: 50, isRemnant: false, price: mat?.pricePerM2 ?? 0 }];
    const s = { kerf: prj.cutSettings.kerf, trim: prj.cutSettings.trim, minRemnant: prj.cutSettings.minRemnant };
    const result = method === 'saw' ? optimizePanelSaw(items, sheets, s) : optimizeNesting(items, sheets, s);
    runs.push({ materialId, thickness: Number(t), material: mat, result, items });
  }
  return runs;
}

/** Massivholzteile: Längenzuschnitt auf Bohlen/Leisten */
export function runLinear(prj: Project, stockLength = 3000, count = 20) {
  const mats = new Map(prj.materials.map(m => [m.id, m]));
  const items: LinearItem[] = [];
  for (const p of prj.parts) {
    const c = p.layers.find(l => l.role === 'Träger');
    if (!c || mats.get(c.materialId)?.category !== 'Massivholz') continue;
    const m = computeMeasures(p, prj.cutSettings.roundTo ?? 0);
    for (let i = 0; i < p.qty; i++) items.push({ id: `${p.id}#${i}`, partId: p.id, label: String(p.pos), length: m.raw.length });
  }
  // Anleimer als Längenteile
  for (const p of prj.parts) for (const k of ['front', 'back', 'left', 'right'] as EdgeKey[]) {
    const e = p.edges[k];
    if (e.type !== 'Massivholzanleimer') continue;
    const L = (k === 'front' || k === 'back' ? p.length : p.width) + 40;
    for (let i = 0; i < p.qty; i++) items.push({ id: `${p.id}#${k}#${i}`, partId: p.id, label: `${p.pos}-${k[0].toUpperCase()}`, length: L });
  }
  return { items, ...optimizeLinear(items, [{ id: 'bohle', length: stockLength, count }], prj.cutSettings.kerf, 20) };
}
