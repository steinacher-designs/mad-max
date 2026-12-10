import type { Project, Part, Edge, EdgeKey, Layer, Frame, Vec3, Joint, JointType, Hardware, HardwareType, PartKind, MachineProfile } from './types';
import { DEFAULT_MATERIALS } from './library';
import { uid, cross } from './geom';
import { generateJointOps, JOINT_DEFAULTS, orderPair, findPenetration } from './joints';
import { obbIntersect, partAABB, aabbOverlapVolume } from './geom';
import { generateHardwareOps, HARDWARE_TEMPLATES } from './hardware';

export const noEdge = (): Edge => ({ type: 'keine', thickness: 0, allowance: 0, visible: false });
export const edge = (type: Edge['type'], materialId: string, thickness: number, allowance = 1, visible = true): Edge => ({ type, materialId, thickness, allowance, visible, overhang: 2 });

export function emptyProject(name = 'Neues Projekt'): Project {
  const now = new Date().toISOString();
  return {
    format: 'madmax-project', formatVersion: 1, id: uid('prj'), name, client: '', author: '', createdAt: now, modifiedAt: now,
    materials: structuredClone(DEFAULT_MATERIALS), parts: [], joints: [], hardware: [], plans: [], machines: [defaultMachine()],
    stock: [], cutSettings: { kerf: 4.4, trim: 10, minRemnant: 200, allowRotateNoGrain: true }, assemblyOrder: [], versions: [{ at: now, note: 'Projekt angelegt' }], locked: false,
  };
}

/** Maschinenprofil-Vorlage: bewusst OHNE Werkzeugnummern (müssen aus der Maschine übernommen werden). */
export function defaultMachine(): MachineProfile {
  return { id: 'm_holzher', manufacturer: 'HOLZ-HER', model: '(Modell eintragen)', control: 'CAMPUS / NC-HOPS', hopsVersion: '', tools: [], maxX: 3000, maxY: 1300, maxZ: 100, zeroPoint: 'links-vorne', safetyZ: 20, verified: false };
}

export interface PartInit {
  name: string; group: string; kind: PartKind; L: number; W: number; T: number; origin: Vec3; x: Vec3; y: Vec3;
  layers?: Layer[]; edges?: Partial<Record<EdgeKey, Edge>>; grain?: Part['grain']; rawAllowance?: number; notes?: string; qty?: number;
}
export function makePart(pos: number, i: PartInit): Part {
  const frame: Frame = { origin: i.origin, x: i.x, y: i.y, z: cross(i.x, i.y) };
  return {
    id: uid('part'), pos, name: i.name, group: i.group, kind: i.kind, kindConfirmed: true, qty: i.qty ?? 1,
    length: i.L, width: i.W, thickness: i.T, frame, layers: i.layers ?? [],
    edges: { front: noEdge(), back: noEdge(), left: noEdge(), right: noEdge(), ...(i.edges ?? {}) },
    grain: i.grain ?? 'length', rawAllowance: i.rawAllowance ?? 0, ops: [], status: 'Material definiert', notes: i.notes ?? '',
  };
}

export const singleLayer = (materialId: string, t: number): Layer[] => [{ id: uid('ly'), role: 'Träger', materialId, thickness: t, side: 'core' }];
export const veneered = (carrier: string, ct: number, face: string, back: string, finish?: string): Layer[] => {
  const l: Layer[] = [
    { id: uid('ly'), role: 'Träger', materialId: carrier, thickness: ct, side: 'core' },
    { id: uid('ly'), role: 'Deckfurnier', materialId: face, thickness: 0.6, side: 'top', veneerPattern: 'geschoben' },
    { id: uid('ly'), role: face === back ? 'Deckfurnier' : 'Gegenzug', materialId: back, thickness: 0.6, side: 'bottom' },
  ];
  if (finish) l.push({ id: uid('ly'), role: 'Oberfläche', materialId: finish, thickness: 0, side: 'both' });
  return l;
};

/** Entfernt generierte Bearbeitungen und erzeugt sie aus Verbindungen und Beschlägen neu. */
export function rebuildOps(p: Project): { warnings: Map<string, string[]> } {
  const warnings = new Map<string, string[]>();
  const byId = new Map(p.parts.map(x => [x.id, x]));
  for (const part of p.parts) part.ops = part.ops.filter(o => !o.jointId && !('hardwareId' in o && o.hardwareId));
  for (const j of p.joints) {
    const a = byId.get(j.partA), b = byId.get(j.partB);
    if (!a || !b) { warnings.set(j.id, ['Bauteil fehlt']); continue; }
    const r = generateJointOps(j, a, b);
    a.ops.push(...r.opsA); b.ops.push(...r.opsB);
    if (r.warnings.length) warnings.set(j.id, r.warnings);
  }
  for (const h of p.hardware) {
    const part = byId.get(h.partId);
    if (!part) continue;
    const ops = generateHardwareOps(h, part);
    h.opIds = ops.map(o => o.id);
    part.ops.push(...ops);
  }
  return { warnings };
}

export function addJoint(p: Project, type: JointType, idA: string, idB: string): Joint {
  const a = p.parts.find(x => x.id === idA)!, b = p.parts.find(x => x.id === idB)!;
  const [A, B] = type === 'Nut (eingeschoben)' ? (a.thickness <= b.thickness ? [b, a] : [a, b]) : orderPair(a, b);
  const j: Joint = { id: uid('jt'), type, partA: A.id, partB: B.id, params: structuredClone(JOINT_DEFAULTS[type].params), productionReady: false, note: JOINT_DEFAULTS[type].note };
  p.joints.push(j);
  return j;
}

export function addHardware(p: Project, type: HardwareType, partId: string, params: Record<string, number | string> = {}, name?: string, qty = 1): Hardware {
  const t = HARDWARE_TEMPLATES.find(h => h.type === type);
  const h: Hardware = { id: uid('hw'), type, name: name ?? t?.name ?? type, partId, qty, params: { ...(t?.defaults ?? {}), ...params }, verified: false, opIds: [], pricePerPiece: t?.price };
  p.hardware.push(h);
  return h;
}

export function renumber(p: Project) { p.parts.forEach((x, i) => (x.pos = i + 1)); }

// ------------------------------------------------------------------
// Beispielprojekt: Sideboard Eiche furniert, 1200 × 450 × 800 mm
// Welt: X nach rechts, Y nach hinten (Front bei Y=0), Z nach oben.
// ------------------------------------------------------------------
export function sampleProject(): Project {
  const p = emptyProject('Sideboard Eiche – Beispielprojekt');
  p.client = 'Musterkunde'; p.author = 'madmax';
  const T = 19.2; // 18 Träger + 2 × 0,6 Furnier
  const W = 1200, D = 450, H = 800, S = 80;
  const korpus = () => veneered('spa18', 18, 'f_eiche', 'f_eiche', 'o_hwo');
  const anl = () => edge('Massivholzanleimer', 'k_anl_eiche', 5, 0, true);
  const fu = () => edge('Furnier', 'k_fu_eiche', 0.6, 1, true);
  const parts: Part[] = [];
  p.parts = parts;
  let n = 0;
  const add = (i: PartInit) => { const x = makePart(++n, i); parts.push(x); return x; };
  const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1], nX: Vec3 = [-1, 0, 0], nY: Vec3 = [0, -1, 0];
  void nX; void nY;

  // Sockel (MDF 19)
  const sk = (name: string, i: Omit<PartInit, 'name' | 'group' | 'kind' | 'layers' | 'T'>) => add({ name, group: 'Sockel', kind: 'Sockel', T: 19, layers: singleLayer('mdf19', 19), grain: 'none', ...i });
  const sv = sk('Sockel vorne', { L: 1140, W: S, origin: [30, 49, 0], x: X, y: Z });
  const sh = sk('Sockel hinten', { L: 1140, W: S, origin: [30, 419, 0], x: X, y: Z });
  const sl = sk('Sockel links', { L: 351, W: S, origin: [30, 49, 0], x: Y, y: Z });
  const sr = sk('Sockel rechts', { L: 351, W: S, origin: [1151, 49, 0], x: Y, y: Z });
  // Korpus
  const boden = add({ name: 'Boden', group: 'Korpus', kind: 'Boden', L: W - 2 * T, W: D, T, origin: [T, 0, S], x: X, y: Y, layers: korpus(), edges: { front: anl() }, rawAllowance: 5 });
  const sideL = add({ name: 'Seitenwand links', group: 'Korpus', kind: 'Seitenwand', L: H - S, W: D, T, origin: [T, 0, S], x: Z, y: Y, layers: korpus(), edges: { front: anl() }, rawAllowance: 5 });
  const sideR = add({ name: 'Seitenwand rechts', group: 'Korpus', kind: 'Seitenwand', L: H - S, W: D, T, origin: [W, 0, S], x: Z, y: Y, layers: korpus(), edges: { front: anl() }, rawAllowance: 5 });
  const mitte = add({ name: 'Mittelwand', group: 'Korpus', kind: 'Seitenwand', L: H - S - 2 * T, W: 430, T, origin: [W / 2 + T / 2, 0, S + T], x: Z, y: Y, layers: korpus(), edges: { front: anl() }, rawAllowance: 5 });
  const rw = add({ name: 'Rückwand', group: 'Korpus', kind: 'Rückwand', L: W - 2 * T + 20, W: H - S - 2 * T + 20, T: 8, origin: [T - 10, 438, S + T - 10], x: X, y: Z, layers: singleLayer('mdf8', 8), grain: 'none', notes: 'In Nut 10 mm tief, 12 mm von hinten' });
  const deckel = add({ name: 'Deckel', group: 'Korpus', kind: 'Deckel', L: W - 2 * T, W: D, T, origin: [T, 0, H - T], x: X, y: Y, layers: korpus(), edges: { front: anl() }, rawAllowance: 5 });
  const fach = add({ name: 'Fachboden', group: 'Korpus', kind: 'Fachboden', L: W / 2 - T / 2 - T - 2, W: 408, T, origin: [T + 1, 20, 430], x: X, y: Y, layers: korpus(), edges: { front: anl() }, rawAllowance: 5, notes: 'Lose auf Bodenträgern, 1 mm Luft je Seite' });
  // Tür
  const doorH = H - S - 3, doorW = W / 2 - 1.5 - 1.5;
  const tuer = add({ name: 'Drehtür', group: 'Fronten', kind: 'Tür', L: doorH, W: doorW, T, origin: [1.5, -T, S + 1.5], x: Z, y: X, layers: veneered('spa18', 18, 'f_eiche', 'f_gegenzug', 'o_hwo'), edges: { front: fu(), back: fu(), left: fu(), right: fu() }, rawAllowance: 5, notes: 'Furnierbild geschoben' });
  // Laden
  const frontH = (doorH - 6) / 3;
  const ladenFronts: Part[] = [];
  for (let i = 0; i < 3; i++) {
    const z0 = S + 1.5 + i * (frontH + 3);
    const lf = add({ name: `Ladenfront ${3 - i}`, group: `Lade ${3 - i}`, kind: 'Ladenfront', L: doorW, W: frontH, T, origin: [W / 2 + 1.5, 0, z0], x: X, y: Z, layers: veneered('spa18', 18, 'f_eiche', 'f_gegenzug', 'o_hwo'), edges: { front: fu(), back: fu(), left: fu(), right: fu() }, grain: 'width', rawAllowance: 5, notes: 'Furnierbild durchlaufend über alle Ladenfronten' });
    ladenFronts.push(lf);
    const bz = z0 + 20, bh = 150, x0 = W / 2 + T / 2 + 13, x1 = W - T - 13, t = 12;
    const g = `Lade ${3 - i}`;
    const mpx = () => singleLayer('mpx12', 12);
    const ls = add({ name: `Ladenseite links ${3 - i}`, group: g, kind: 'Ladenseite', L: 400, W: bh, T: t, origin: [x0, 2, bz], x: Y, y: Z, layers: mpx() });
    const rs = add({ name: `Ladenseite rechts ${3 - i}`, group: g, kind: 'Ladenseite', L: 400, W: bh, T: t, origin: [x1 - t, 2, bz], x: Y, y: Z, layers: mpx() });
    const vs = add({ name: `Ladenvorderstück ${3 - i}`, group: g, kind: 'Ladenrückwand', L: x1 - x0 - 2 * t, W: bh, T: t, origin: [x0 + t, 2 + t, bz], x: X, y: Z, layers: mpx() });
    const rk = add({ name: `Ladenrückstück ${3 - i}`, group: g, kind: 'Ladenrückwand', L: x1 - x0 - 2 * t, W: bh, T: t, origin: [x0 + t, 402, bz], x: X, y: Z, layers: mpx() });
    const lb = add({ name: `Ladenboden ${3 - i}`, group: g, kind: 'Ladenboden', L: x1 - x0 - 2 * t + 12, W: 400 - 2 * t + 12, T: 8, origin: [x0 + t - 6, 2 + t - 6, bz + 10], x: X, y: Y, layers: singleLayer('mdf8', 8), grain: 'none' });
    for (const side of [ls, rs]) for (const q of [vs, rk]) {
      const j = addJoint(p0(), 'Holzdübel', side.id, q.id);
      Object.assign(j.params, { count: 2, diameter: 6, length: 30, edgeDistance: 35, depthA: 8, depthB: 22 });
    }
    for (const q of [ls, rs, vs, rk]) { const j = addJoint(p0(), 'Nut (eingeschoben)', q.id, lb.id); j.params.offset = 0.5; }
    // Führungen in Korpus (rechte Seite: Innenfläche = top; Mittelwand rechte Fläche = bottom)
    const hU = bz - S + 40;
    addHardware(p0(), 'Schubladenführung', sideR.id, { face: 'top', along: 'v', heightV: hU, frontOffset: 37, pitch: 224, holes: 2 }, 'Schubladenführung Vollauszug (Vorlage) – rechts', 1);
    addHardware(p0(), 'Schubladenführung', mitte.id, { face: 'bottom', along: 'v', heightV: hU - T, frontOffset: 37, pitch: 224, holes: 2 }, 'Schubladenführung Vollauszug (Vorlage) – links', 1);
    addHardware(p0(), 'Griff', lf.id, { face: 'top', centerU: doorW / 2, centerV: frontH / 2, spacing: 128, along: 'u' }, 'Stangengriff BA 128 (Vorlage)');
  }
  function p0() { return p; }
  p.parts = parts;

  const dowel = (a: Part, b: Part, count: number) => { const j = addJoint(p, 'Holzdübel', a.id, b.id); j.params.count = count; return j; };
  dowel(sideL, boden, 4); dowel(sideR, boden, 4); dowel(sideL, deckel, 4); dowel(sideR, deckel, 4);
  const lam = (a: Part, b: Part) => { const j = addJoint(p, 'Lamello Classic', a.id, b.id); j.params.count = 3; j.params.edgeDistance = 70; return j; };
  lam(boden, mitte); lam(deckel, mitte);
  for (const q of [sideL, sideR, boden, deckel]) addJoint(p, 'Nut (eingeschoben)', q.id, rw.id);
  for (const s2 of [sl, sr]) for (const q of [sv, sh]) { const j = dowel(q, s2, 2); j.params.edgeDistance = 20; }
  for (const q of [sv, sh]) { const j = dowel(boden, q, 3); j.params.edgeDistance = 100; }

  // Beschläge
  addHardware(p, 'Topfscharnier', tuer.id, { face: 'top', edge: 'front', cupDistance: 4, endOffset: 100, count: 2 }, 'Topfscharnier 110° aufliegend (Vorlage)', 2);
  const hz = [S + 1.5 + 100 - S, S + 1.5 + doorH - 100 - S];
  addHardware(p, 'Sonstiges', sideL.id, { face: 'bottom', points: hz.map(z => `${z - 16},37;${z + 16},37`).join(';'), diameter: 5, depth: 12 }, 'Montageplatte Topfscharnier (Vorlage)', 2);
  addHardware(p, 'Griff', tuer.id, { face: 'bottom', centerU: doorH / 2, centerV: doorW - 40, spacing: 128, along: 'u' }, 'Stangengriff BA 128 (Vorlage)');
  addHardware(p, 'Lochreihe', sideL.id, { face: 'bottom', startU: 160, endU: 576, frontOffset: 37, backOffset: 49 }, 'Lochreihe Fachboden links', 1);
  addHardware(p, 'Lochreihe', mitte.id, { face: 'top', startU: 160 - T, endU: 576 - T, frontOffset: 37, backOffset: 37 }, 'Lochreihe Fachboden rechts', 1);
  addHardware(p, 'Fachbodenträger', fach.id, {}, 'Bodenträger Ø5 (Vorlage)', 4);
  addHardware(p, 'Verstellfuß', boden.id, { face: 'bottom', inset: 60 }, 'Sockelausgleich (Vorlage)', 4).params.note = 'optional';
  // Fräsung: Kabeldurchführung in Rückwand
  addHardware(p, 'Kabeldurchführung', rw.id, { face: 'top', centerU: 900, centerV: 600, diameter: 60 }, 'Kabeldurchlass Ø60');
  // Verstellfüße kollidieren mit Sockel → entfernen, Beispiel bleibt sauber
  p.hardware = p.hardware.filter(h => h.type !== 'Verstellfuß');

  rebuildOps(p);
  p.stock = [
    { id: 'st_spa18', materialId: 'spa18', length: 2800, width: 2070, thickness: 18, count: 5, isRemnant: false },
    { id: 'st_mpx12', materialId: 'mpx12', length: 2500, width: 1250, thickness: 12, count: 3, isRemnant: false },
    { id: 'st_mdf8', materialId: 'mdf8', length: 2800, width: 2070, thickness: 8, count: 2, isRemnant: false },
    { id: 'st_mdf19', materialId: 'mdf19', length: 2800, width: 2070, thickness: 19, count: 1, isRemnant: false },
    { id: 'st_rest1', materialId: 'spa18', length: 1300, width: 800, thickness: 18, count: 1, isRemnant: true },
  ];
  p.assemblyOrder = [sv, sh, sl, sr, boden, sideL, sideR, mitte, rw, deckel, fach,
    ...parts.filter(x => x.group.startsWith('Lade') && x.kind !== 'Ladenfront'), ...ladenFronts, tuer].map(x => x.id);
  for (const part of p.parts) part.status = part.ops.length ? 'Bearbeitungen vollständig' : 'Konstruktion vollständig';
  p.versions.push({ at: new Date().toISOString(), note: 'Beispielprojekt erzeugt' });
  return p;
}

/** Erkennt eingeschobene Teile (Rückwand, Ladenboden in Nut) aus der Durchdringung und legt Nut-Verbindungen an. */
export function detectInsertGrooves(p: Project): number {
  const wood = p.parts.filter(x => !x.isMeshOnly && x.kind !== 'Beschlag' && x.kind !== 'Metallteil');
  const have = new Set(p.joints.map(j => [j.partA, j.partB].sort().join('|')));
  let n = 0;
  for (const b of wood) {
    if (b.thickness > 12) continue;
    for (const a of wood) {
      if (a === b || a.thickness <= b.thickness) continue;
      if (have.has([a.id, b.id].sort().join('|'))) continue;
      if (aabbOverlapVolume(partAABB(a), partAABB(b)) <= 0 || !obbIntersect(a, b, 0.1)) continue;
      const pen = findPenetration(a, b);
      if (!pen) continue;
      const ext = [0, 1, 2].map(i => pen.max[i] - pen.min[i]).sort((x, y) => x - y);
      // Nut: dünnes Teil steckt mit seiner Stärke vollständig und höchstens 16 mm tief im dickeren Teil
      if (Math.abs(ext[0] - b.thickness) < 0.2 ? ext[1] > 16 : ext[0] > 16) continue;
      if (Math.min(ext[0], ext[1]) > a.thickness * 0.75) continue;
      const j = addJoint(p, 'Nut (eingeschoben)', a.id, b.id);
      j.params.offset = 0; j.note = 'Aus Durchdringung im 3D-Modell erkannt';
      have.add([a.id, b.id].sort().join('|'));
      n++;
    }
  }
  if (n) rebuildOps(p);
  return n;
}
