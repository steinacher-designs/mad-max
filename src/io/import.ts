import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import DxfParser from 'dxf-parser';
import type { ImportedMesh, Part, PartKind, Project, Vec3 } from '../core/types';
import { makePart, singleLayer } from '../core/project';
import { uid } from '../core/geom';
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
    return { id: uid('mesh'), name: m.name || names.get(i) || `Körper ${i + 1}`, color: c, layer: names.get(i), positions: flat };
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

function meshVolume(p: number[]): number {
  let v = 0;
  for (let i = 0; i < p.length; i += 9) {
    const a = new THREE.Vector3(p[i], p[i + 1], p[i + 2]), b = new THREE.Vector3(p[i + 3], p[i + 4], p[i + 5]), c = new THREE.Vector3(p[i + 6], p[i + 7], p[i + 8]);
    v += a.dot(b.clone().cross(c)) / 6;
  }
  return Math.abs(v);
}

/** Bauteilerkennung: achsparallele Quader → Plattenbauteil mit unsicherer Typzuordnung. */
export function recognize(meshes: ImportedMesh[], all: { min: number[]; max: number[] }): Part[] {
  const parts: Part[] = [];
  let pos = 0;
  for (const m of meshes) {
    const p = m.positions;
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[i + k]); max[k] = Math.max(max[k], p[i + k]); }
    const d = [0, 1, 2].map(k => max[k] - min[k]);
    const boxVol = d[0] * d[1] * d[2];
    const vol = meshVolume(p);
    const isBox = boxVol > 0 && Math.abs(vol - boxVol) / boxVol < 0.02;
    const order = [0, 1, 2].sort((a, b) => d[b] - d[a]);
    const [li, wi, ti] = order;
    const T = d[ti];
    if (!isBox) {
      const part = makePart(++pos, { name: m.name, group: m.layer ?? 'Import', kind: T < 6 ? 'Metallteil' : 'Unbekannt', L: d[li], W: d[wi], T, origin: min as Vec3, x: unit(li), y: unit(wi) });
      part.isMeshOnly = true; part.kindConfirmed = false; part.sourceMeshId = m.id; part.status = 'Nicht definiert';
      part.notes = `Netzgeometrie (Volumen ${(vol / 1e3).toFixed(0)} cm³ ≠ Hüllquader) – nicht als fertigungsfähig übernommen.`;
      parts.push(part); continue;
    }
    const x = unit(li), y = unit(wi);
    const z = cross3(x, y);
    const origin = min.slice() as Vec3;
    for (let k = 0; k < 3; k++) if (x[k] < 0 || y[k] < 0 || z[k] < 0) origin[k] = max[k];
    const kind = classify(ti, li, min, max, all, T);
    const part = makePart(++pos, { name: m.name, group: m.layer ?? 'Import', kind, L: round(d[li]), W: round(d[wi]), T: round(T), origin, x, y, layers: [], grain: T > 40 ? 'length' : 'length' });
    part.kindConfirmed = false; part.sourceMeshId = m.id; part.meshVerified = true; part.status = 'Nicht definiert';
    part.notes = 'Aus Import erkannt (Quader) – Typ bitte bestätigen.';
    parts.push(part);
  }
  return parts;
}
const round = (v: number) => Math.round(v * 100) / 100;
const unit = (i: number): Vec3 => { const v: Vec3 = [0, 0, 0]; v[i] = 1; return v; };
const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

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
  const boxes = parts.filter(p => !p.isMeshOnly).length;
  if (opt.recognize) log.push(`${boxes} Quader als Plattenbauteile erkannt (unbestätigt), ${parts.length - boxes} Netze ohne Fertigungsgeometrie.`);
  return { meshes, parts, log, original: { fileName: file.name, format: ext.toUpperCase(), dataBase64: b64FromBuffer(buf), importedAt: new Date().toISOString(), meshes } };
}

/** Wandelt ein Netz-Bauteil (Hüllquader) in ein Plattenbauteil um – nur nach Benutzerbestätigung. */
export function meshPartToBox(p: Part, materialId: string): Part {
  return { ...p, isMeshOnly: false, meshVerified: false, layers: singleLayer(materialId, p.thickness), notes: (p.notes ? p.notes + ' ' : '') + 'Hüllquader manuell als Bauteil übernommen.' };
}
