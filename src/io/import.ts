import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import DxfParser from 'dxf-parser';
import type { ImportedMesh, Part, PartKind, Project, Vec3 } from '../core/types';
import { makePart, singleLayer } from '../core/project';
import { uid, worldToLocal } from '../core/geom';
import { computeOBB, detectPrism, isFullRect, meshVolume } from '../core/freeform';
import { b64FromBuffer } from './files';

export const IMPORT_FORMATS = [
  { ext: ['step', 'stp'], name: 'STEP', status: 'ok' },
  { ext: ['iges', 'igs'], name: 'IGES', status: 'ok' },
  { ext: ['obj'], name: 'OBJ', status: 'ok' },
  { ext: ['stl'], name: 'STL', status: 'ok' },
  { ext: ['gltf', 'glb'], name: 'glTF / GLB', status: 'ok' },
  { ext: ['dxf'], name: 'DXF (3DFACE, Polyface, extrudierte Polylinien)', status: 'teilweise' },
  { ext: ['ifc'], name: 'IFC', status: 'nicht implementiert' },
  { ext: ['dwg'], name: 'DWG', status: 'nicht implementiert' },
] as const;

export interface ImportOptions { unit: number; yUp: boolean; recognize: boolean }
export interface ImportResult { meshes: ImportedMesh[]; parts: Part[]; log: string[] }

const ACI: Record<number, string> = { 1: '#ff0000', 2: '#ffff00', 3: '#00ff00', 4: '#00ffff', 5: '#0000ff', 6: '#ff00ff', 7: '#cccccc', 8: '#808080', 9: '#c0c0c0' };

function fromObject3D(root: THREE.Object3D): ImportedMesh[] {
  root.updateMatrixWorld(true);
  const out: ImportedMesh[] = [];
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    const ng = g.index ? g.toNonIndexed() : g;
    const pos = ng.getAttribute('position');
    const arr: number[] = Array.from(pos.array as Float32Array);
    let name = m.name || m.parent?.name || 'Körper';
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    const color = (mat as THREE.MeshStandardMaterial)?.color ? '#' + (mat as THREE.MeshStandardMaterial).color.getHexString() : undefined;
    if (!name.trim()) name = 'Körper';
    out.push({ id: uid('mesh'), name, color, layer: m.parent?.name || undefined, positions: arr });
  });
  return out;
}

/** UTF-8-Namen, die als Latin-1 gelesen wurden („FlÃ¼gel“ → „Flügel“), reparieren */
export function fixText(t: string): string {
  if (!/[ÃÂ][\u0080-\u00ff]/.test(t)) return t;
  try { return decodeURIComponent(escape(t)); } catch { return t; }
}

/** Bauteiltyp aus dem Namen (deutsche Tischlerbegriffe) */
export function kindFromName(name: string): PartKind | null {
  const n = name.toLowerCase();
  const has = (...w: string[]) => w.some(x => n.includes(x));
  if (has('stellfuß', 'stellfuss', 'verstellfuß', 'vollauszug', 'auszug', 'führung', 'scharnier', 'topfband', 'kabeldurchlass', 'abdeckring', 'griff', 'bodenträger', 'schloss', 'magnet', 'beschlag', 'schraube', 'dübel', 'verbinder')) return 'Beschlag';
  if (has('metall', 'stahl', 'alu')) return 'Metallteil';
  if (has('zarge')) return 'Ladenseite';
  if (has('ladenboden')) return 'Ladenboden';
  if (has('vorderstück', 'vorderstueck') || (has('rückwand', 'rueckwand') && has('lade'))) return 'Ladenrückwand';
  if (has('ladenfront', 'schubladenfront', 'schubkastenfront')) return 'Ladenfront';
  if (has('tür', 'tuer', 'klappe')) return 'Tür';
  if (has('front', 'blende') && !has('sockel')) return 'Front';
  if (has('sockel')) return 'Sockel';
  if (has('fachboden', 'einlegeboden')) return 'Fachboden';
  if (has('deckel', 'oberboden')) return 'Deckel';
  if (has('boden')) return 'Boden';
  if (has('rückwand', 'rueckwand')) return 'Rückwand';
  if (has('seite', 'wand', 'wange')) return 'Seitenwand';
  if (has('arbeitsplatte', 'abdeckplatte', 'platte')) return 'Platte';
  if (has('rahmen', 'leiste')) return 'Rahmen';
  return null;
}

let occtFactory: (() => Promise<any>) | null = null;
/** Für Tests/Desktop: eigene Open-CASCADE-Instanz setzen */
export function setOcctFactory(f: () => Promise<any>) { occtFactory = f; }
async function getOcct() {
  if (occtFactory) return occtFactory();
  const occtimportjs = (await import('occt-import-js')).default as any;
  const wasmUrl = (await import('occt-import-js/dist/occt-import-js.wasm?url')).default;
  return occtimportjs({ locateFile: () => wasmUrl });
}
async function loadOcct(buf: ArrayBuffer, kind: 'step' | 'iges', log: string[]): Promise<ImportedMesh[]> {
  const occt = await getOcct();
  const r = kind === 'step' ? occt.ReadStepFile(new Uint8Array(buf), null) : occt.ReadIgesFile(new Uint8Array(buf), null);
  if (!r.success) throw new Error('STEP/IGES konnte nicht gelesen werden.');
  log.push(`${r.meshes.length} Körper aus ${kind.toUpperCase()} gelesen (Open CASCADE, tesselliert).`);
  const names = new Map<number, string>();
  const walk = (n: any, path: string) => { for (const i of n.meshes ?? []) names.set(i, path || n.name); for (const c of n.children ?? []) walk(c, c.name || path); };
  if (r.root) walk(r.root, r.root.name);
  return r.meshes.map((m: any, i: number) => {
    const p: number[] = Array.from(m.attributes.position.array);
    const idx: number[] = Array.from(m.index.array);
    const flat: number[] = [];
    for (const k of idx) flat.push(p[k * 3], p[k * 3 + 1], p[k * 3 + 2]);
    const c = m.color ? '#' + new THREE.Color(m.color[0], m.color[1], m.color[2]).getHexString() : undefined;
    return { id: uid('mesh'), name: fixText(m.name || names.get(i) || `Körper ${i + 1}`), color: c, layer: names.get(i) ? fixText(names.get(i)!) : undefined, positions: flat };
  });
}

function loadDxf(text: string, log: string[]): ImportedMesh[] {
  const parser = new (DxfParser as any)();
  const dxf = parser.parseSync(text);
  const byLayer = new Map<string, number[]>();
  const push = (layer: string, ...tri: number[][]) => { if (!byLayer.has(layer)) byLayer.set(layer, []); byLayer.get(layer)!.push(...tri.flat()); };
  let faces = 0, extr = 0, skipped = 0;
  const blocks = dxf.blocks ?? {};
  const handle = (e: any, off: Vec3 = [0, 0, 0], layerOverride?: string) => {
    const layer = layerOverride ?? e.layer ?? '0';
    const v = (p: any): number[] => [p.x + off[0], p.y + off[1], (p.z ?? 0) + off[2]];
    if (e.type === '3DFACE') {
      const vs = e.vertices.map(v);
      push(layer, vs[0], vs[1], vs[2]);
      if (vs[3] && (vs[3][0] !== vs[2][0] || vs[3][1] !== vs[2][1] || vs[3][2] !== vs[2][2])) push(layer, vs[0], vs[2], vs[3]);
      faces++;
    } else if ((e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') && e.thickness && e.shape) {
      // Geschlossene Polylinie mit Objekthöhe → Prisma
      const pts = e.vertices.map((p: any) => [p.x + off[0], p.y + off[1], (e.elevation ?? p.z ?? 0) + off[2]]);
      const t = e.thickness;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const a2 = [a[0], a[1], a[2] + t], b2 = [b[0], b[1], b[2] + t];
        push(layer, a, b, b2, a, b2, a2);
      }
      for (let i = 1; i < pts.length - 1; i++) { push(layer, pts[0], pts[i + 1], pts[i]); const top = (p: number[]) => [p[0], p[1], p[2] + t]; push(layer, top(pts[0]), top(pts[i]), top(pts[i + 1])); }
      extr++;
    } else if (e.type === 'POLYLINE' && e.vertices?.some((x: any) => x.faceA !== undefined)) {
      const verts = e.vertices.filter((x: any) => x.faceA === undefined);
      for (const f of e.vertices.filter((x: any) => x.faceA !== undefined)) {
        const ids = [f.faceA, f.faceB, f.faceC, f.faceD].filter((x: number) => x).map((x: number) => Math.abs(x) - 1);
        if (ids.length >= 3) push(layer, v(verts[ids[0]]), v(verts[ids[1]]), v(verts[ids[2]]));
        if (ids.length === 4) push(layer, v(verts[ids[0]]), v(verts[ids[2]]), v(verts[ids[3]]));
      }
      faces++;
    } else if (e.type === 'INSERT' && blocks[e.name]) {
      const o: Vec3 = [off[0] + (e.position?.x ?? 0), off[1] + (e.position?.y ?? 0), off[2] + (e.position?.z ?? 0)];
      if (e.rotation || (e.xScale && e.xScale !== 1)) { skipped++; return; }
      for (const be of blocks[e.name].entities ?? []) handle(be, o, `${e.name}`);
    } else skipped++;
  };
  for (const e of dxf.entities ?? []) handle(e);
  log.push(`DXF: ${faces} Flächen/Netze, ${extr} extrudierte Polylinien, ${skipped} nicht unterstützte Elemente übersprungen.`);
  if (skipped) log.push('Hinweis: ACIS-Volumenkörper (3DSOLID) in DXF sind nicht lesbar – in AutoCAD als STEP exportieren (Befehl STEPOUT).');
  const layerColor = (name: string) => { const l = dxf.tables?.layer?.layers?.[name]; return l ? ACI[l.colorIndex] ?? '#b0b0b0' : '#b0b0b0'; };
  return [...byLayer].map(([layer, positions]) => ({ id: uid('mesh'), name: layer, layer, color: layerColor(layer), positions }));
}

function transform(meshes: ImportedMesh[], o: ImportOptions) {
  for (const m of meshes) {
    const p = m.positions;
    for (let i = 0; i < p.length; i += 3) {
      let x = p[i] * o.unit, y = p[i + 1] * o.unit, z = p[i + 2] * o.unit;
      if (o.yUp) { const ny = -z; z = y; y = ny; }
      p[i] = x; p[i + 1] = y; p[i + 2] = z;
    }
  }
}

/** Teilt Netze in zusammenhängende Körper (Vertex-Schweißung) – trennt Blöcke, die als ein Netz kommen. */
export function splitConnected(m: ImportedMesh): ImportedMesh[] {
  const p = m.positions, nTri = p.length / 9;
  if (nTri > 200000 || nTri === 0) return [m];
  const key = (i: number) => `${p[i].toFixed(3)},${p[i + 1].toFixed(3)},${p[i + 2].toFixed(3)}`;
  const vid = new Map<string, number>();
  const triV: number[][] = [];
  for (let t = 0; t < nTri; t++) {
    const ids = [0, 1, 2].map(k => { const s = key(t * 9 + k * 3); if (!vid.has(s)) vid.set(s, vid.size); return vid.get(s)!; });
    triV.push(ids);
  }
  const parent = Array.from({ length: vid.size }, (_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  for (const [a, b, c] of triV) { parent[find(b)] = find(a); parent[find(c)] = find(a); }
  const groups = new Map<number, number[]>();
  triV.forEach((ids, t) => { const r = find(ids[0]); if (!groups.has(r)) groups.set(r, []); groups.get(r)!.push(t); });
  if (groups.size <= 1) return [m];
  let i = 0;
  return [...groups.values()].map(tris => ({ id: uid('mesh'), name: `${m.name} ${++i}`, layer: m.layer, color: m.color, positions: tris.flatMap(t => p.slice(t * 9, t * 9 + 9)) }));
}

/** Bauteilerkennung mit orientiertem Hüllquader: Quader → Platte, Prisma → Konturplatte, sonst 3D-Freiform. */
export function recognize(meshes: ImportedMesh[], all: { min: number[]; max: number[] }): Part[] {
  const parts: Part[] = [];
  let pos = 0;
  for (const m of meshes) {
    if (m.positions.length < 9) continue;
    const obb = computeOBB(m.positions);
    const local: number[] = [];
    for (let i = 0; i < m.positions.length; i += 3) local.push(...worldToLocal(obb.frame, [m.positions[i], m.positions[i + 1], m.positions[i + 2]]));
    const vol = meshVolume(m.positions);
    const boxVol = obb.L * obb.W * obb.T;
    const L = round(obb.L), W = round(obb.W), T = round(obb.T);
    const { min, max } = worldBox(m.positions);
    const ti = dominant(obb.frame.z), li = dominant(obb.frame.x);
    const base = { name: m.name, group: m.layer ?? 'Import', L, W, T, origin: obb.frame.origin, x: obb.frame.x, y: obb.frame.y, layers: [] as Part['layers'], grain: 'length' as const };
    const byName = kindFromName(m.name);
    const finish = (part: Part, notes: string) => {
      part.frame.z = obb.frame.z; part.sourceMeshId = m.id; part.status = 'Nicht definiert';
      if (byName) { part.kind = byName; part.kindConfirmed = true; } else part.kindConfirmed = false;
      if (byName === 'Beschlag' || byName === 'Metallteil') { part.notes = `${byName} aus Import – nicht im Holzzuschnitt.`; part.grain = 'none'; }
      else part.notes = notes + (byName ? ' Typ aus Bauteilname übernommen.' : '');
      parts.push(part);
    };
    if (boxVol > 0 && Math.abs(vol - boxVol) / boxVol < 0.02) {
      const part = makePart(++pos, { ...base, kind: classify(ti, li, min, max, all, T) });
      part.meshVerified = true;
      if (Math.abs(vol - boxVol) / boxVol > 0.003) part.volume = vol; // annähernd Quader (z. B. Gehrung, Bohrungen)
      finish(part, 'Aus Import erkannt (Quader).');
      continue;
    }
    const prism = T <= 80 ? detectPrism(local, obb.T, Math.max(0.05, obb.T * 0.002)) : null;
    if (prism && !isFullRect(prism.outline, obb.L, obb.W)) {
      const part = makePart(++pos, { ...base, kind: T <= 10 ? 'Rückwand' : 'Platte' });
      part.outline = prism.outline.map(([x, y]) => [round(x), round(y)] as [number, number]);
      part.holes = prism.holes.map(h => h.map(([x, y]) => [round(x), round(y)] as [number, number]));
      part.volume = vol; part.meshVerified = true;
      finish(part, `Konturplatte (Freiform-Umriss, ${part.outline.length} Punkte${part.holes.length ? `, ${part.holes.length} Ausschnitt(e)` : ''}) – Konturfräsung im CNC-Export.`);
      continue;
    }
    const part = makePart(++pos, { ...base, kind: 'Massivholzteil' });
    part.freeformMeshId = m.id; part.volume = vol;
    finish(part, `3D-Freiform (Volumen ${(vol / 1e3).toFixed(0)} cm³). Rohling = Hüllquader ${L} × ${W} × ${T} mm. Formgebung nicht im CNC-Export (3D-Fräsen).`);
  }
  return parts;
}
const round = (v: number) => Math.round(v * 100) / 100;
const dominant = (v: Vec3) => { const a = v.map(Math.abs); return a.indexOf(Math.max(...a)); };
function worldBox(p: number[]) { const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[i + k]); max[k] = Math.max(max[k], p[i + k]); } return { min, max }; }

function classify(ti: number, li: number, min: number[], max: number[], all: { min: number[]; max: number[] }, T: number): PartKind {
  if (T > 40) return 'Massivholzteil';
  if (T <= 10) return 'Rückwand';
  const H = all.max[2] - all.min[2], D = all.max[1] - all.min[1];
  if (ti === 0 && li === 2) return 'Seitenwand';
  if (ti === 2) {
    if (min[2] - all.min[2] < H * 0.2) return 'Boden';
    if (all.max[2] - max[2] < H * 0.05) return 'Deckel';
    return 'Fachboden';
  }
  if (ti === 1) {
    if (min[1] - all.min[1] < D * 0.05) return max[2] - min[2] < H * 0.15 ? 'Sockel' : 'Front';
    if (all.max[1] - max[1] < D * 0.1) return 'Rückwand';
  }
  return 'Platte';
}

export async function importFile(file: { name: string; arrayBuffer(): Promise<ArrayBuffer> }, opt: ImportOptions): Promise<ImportResult & { original: Project['original'] }> {
  const ext = file.name.split('.').pop()!.toLowerCase();
  const buf = await file.arrayBuffer();
  const log: string[] = [];
  let meshes: ImportedMesh[] = [];
  if (ext === 'step' || ext === 'stp') meshes = await loadOcct(buf, 'step', log);
  else if (ext === 'iges' || ext === 'igs') meshes = await loadOcct(buf, 'iges', log);
  else if (ext === 'obj') meshes = fromObject3D(new OBJLoader().parse(new TextDecoder().decode(buf)));
  else if (ext === 'stl') { const g = new STLLoader().parse(buf); const m = new THREE.Mesh(g); m.name = file.name.replace(/\.stl$/i, ''); meshes = fromObject3D(m); }
  else if (ext === 'gltf' || ext === 'glb') {
    const gltf = await new Promise<any>((res, rej) => new GLTFLoader().parse(buf, '', res, rej));
    meshes = fromObject3D(gltf.scene);
  } else if (ext === 'dxf') meshes = loadDxf(new TextDecoder().decode(buf), log);
  else if (ext === 'dwg') throw new Error('DWG wird nicht direkt unterstützt (proprietäres Format, kein frei nutzbarer Konverter integriert). Bitte in AutoCAD als STEP (STEPOUT) oder DXF exportieren, oder den kostenlosen ODA File Converter nutzen.');
  else if (ext === 'ifc') throw new Error('IFC-Import ist noch nicht implementiert. Bitte als STEP oder glTF exportieren.');
  else throw new Error(`Format .${ext} wird nicht unterstützt.`);
  transform(meshes, opt);
  if (opt.recognize) meshes = meshes.flatMap(splitConnected);
  log.push(`${meshes.length} Körper importiert.`);
  const all = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (const m of meshes) for (let i = 0; i < m.positions.length; i += 3) for (let k = 0; k < 3; k++) { all.min[k] = Math.min(all.min[k], m.positions[i + k]); all.max[k] = Math.max(all.max[k], m.positions[i + k]); }
  const parts = opt.recognize ? recognize(meshes, all) : [];
  const boxes = parts.filter(p => !p.outline && !p.freeformMeshId).length, contours = parts.filter(p => p.outline).length, free = parts.filter(p => p.freeformMeshId).length;
  if (opt.recognize) log.push(`${boxes} Platten, ${contours} Konturplatten, ${free} 3D-Freiformen erkannt (unbestätigt – bitte Material zuweisen).`);
  return { meshes, parts, log, original: { fileName: file.name, format: ext.toUpperCase(), dataBase64: b64FromBuffer(buf), importedAt: new Date().toISOString(), meshes } };
}

/** Wandelt ein Netz-Bauteil (Hüllquader) in ein Plattenbauteil um – nur nach Benutzerbestätigung. */
export function meshPartToBox(p: Part, materialId: string): Part {
  return { ...p, isMeshOnly: false, meshVerified: false, layers: singleLayer(materialId, p.thickness), notes: (p.notes ? p.notes + ' ' : '') + 'Hüllquader manuell als Bauteil übernommen.' };
}
