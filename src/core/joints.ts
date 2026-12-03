import type { Part, Joint, JointType, JointParams, Operation, Vec3, Face, DrillOp, PocketOp, GrooveOp } from './types';
import { partAABB, worldToLocal, dirWorldToLocal, faceFromLocalNormal, faceDepthExtent, uid, round } from './geom';

export interface Contact {
  axis: 0 | 1 | 2;          // Weltachse senkrecht zur Kontaktfläche
  plane: number;            // Koordinate der Kontaktebene
  /** Normale von A nach B (Weltrichtung) */
  nAB: Vec3;
  rect: { lo: [number, number]; hi: [number, number]; axes: [number, number] };
}

const TOL = 0.05;

/** Findet eine flächige Berührung zweier (achsparalleler) Bauteile. */
export function findContact(a: Part, b: Part): Contact | null {
  const A = partAABB(a), B = partAABB(b);
  for (const axis of [0, 1, 2] as const) {
    const o = [0, 1, 2].filter(i => i !== axis) as [number, number];
    const lo: [number, number] = [Math.max(A.min[o[0]], B.min[o[0]]), Math.max(A.min[o[1]], B.min[o[1]])];
    const hi: [number, number] = [Math.min(A.max[o[0]], B.max[o[0]]), Math.min(A.max[o[1]], B.max[o[1]])];
    if (hi[0] - lo[0] <= TOL || hi[1] - lo[1] <= TOL) continue;
    const n: Vec3 = [0, 0, 0];
    if (Math.abs(A.max[axis] - B.min[axis]) < TOL) { n[axis] = 1; return { axis, plane: A.max[axis], nAB: n, rect: { lo, hi, axes: o } }; }
    if (Math.abs(B.max[axis] - A.min[axis]) < TOL) { n[axis] = -1; return { axis, plane: A.min[axis], nAB: n, rect: { lo, hi, axes: o } }; }
  }
  return null;
}

/** Durchdringung (z. B. Rückwand in Nut) */
export function findPenetration(a: Part, b: Part): { min: Vec3; max: Vec3 } | null {
  const A = partAABB(a), B = partAABB(b);
  const min: Vec3 = [0, 0, 0], max: Vec3 = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    min[i] = Math.max(A.min[i], B.min[i]); max[i] = Math.min(A.max[i], B.max[i]);
    if (max[i] - min[i] <= TOL) return null;
  }
  return { min, max };
}

export const JOINT_DEFAULTS: Record<JointType, { params: JointParams; generator: boolean; note: string }> = {
  'Holzdübel': { params: { count: 3, diameter: 8, length: 35, edgeDistance: 50, depthA: 12, depthB: 24, glue: 'PVAc D3', offset: 0 }, generator: true, note: 'Normdübel nach gängiger Werkstattpraxis; Tiefen prüfen.' },
  'Lamello Classic': { params: { count: 2, diameter: 4, length: 56, edgeDistance: 70, depthA: 10, depthB: 10, glue: 'PVAc D3', offset: 0 }, generator: true, note: 'Lamelle Gr. 20 – Nutmaße sind Richtwerte, nicht vom Hersteller verifiziert.' },
  'Festool Domino': { params: { count: 2, diameter: 8, length: 40, edgeDistance: 60, depthA: 20, depthB: 20, glue: 'PVAc D3', offset: 0 }, generator: true, note: 'Domino 8×40 – Fräsmaße sind Richtwerte, nicht vom Hersteller verifiziert.' },
  'Confirmat': { params: { count: 2, diameter: 5, length: 50, edgeDistance: 50, depthA: 0, depthB: 45, glue: '—', offset: 0 }, generator: true, note: 'Flächenteil 7 mm durchgebohrt, Stirnteil 5 mm. Richtwerte.' },
  'Nut (eingeschoben)': { params: { count: 1, diameter: 0, length: 0, edgeDistance: 0, depthA: 0, depthB: 0, glue: '—', offset: 0.5 }, generator: true, note: 'Nut aus Durchdringung; Breite = Rückwandstärke + Spiel (offset).' },
  'Stumpf (Leim)': { params: { count: 0, diameter: 0, length: 0, edgeDistance: 0, depthA: 0, depthB: 0, glue: 'PVAc D3', offset: 0 }, generator: true, note: 'Keine Bearbeitung.' },
  'Minifix': { params: { count: 2, diameter: 15, length: 34, edgeDistance: 50, depthA: 12.5, depthB: 34, glue: '—', offset: 0 }, generator: false, note: 'Herstellerdaten nicht hinterlegt – keine Bearbeitung erzeugt.' },
  'Nut und Feder': { params: { count: 1, diameter: 0, length: 0, edgeDistance: 0, depthA: 0, depthB: 0, glue: 'PVAc D3', offset: 0 }, generator: false, note: 'Profilwerkzeug erforderlich – noch nicht implementiert.' },
  'Falz': { params: { count: 1, diameter: 0, length: 0, edgeDistance: 0, depthA: 0, depthB: 0, glue: 'PVAc D3', offset: 0 }, generator: false, note: 'Noch nicht implementiert.' },
  'Gehrung': { params: { count: 0, diameter: 0, length: 0, edgeDistance: 0, depthA: 0, depthB: 0, glue: 'PVAc D3', offset: 0 }, generator: false, note: 'Gehrungsschnitt – Geometrie noch nicht implementiert.' },
  'Lamello Clamex P': { params: { count: 2, diameter: 0, length: 0, edgeDistance: 70, depthA: 0, depthB: 0, glue: '—', offset: 0 }, generator: false, note: 'Herstellerdaten nicht hinterlegt.' },
  'Lamello Cabineo': { params: { count: 2, diameter: 0, length: 0, edgeDistance: 50, depthA: 0, depthB: 0, glue: '—', offset: 0 }, generator: false, note: 'Herstellerdaten nicht hinterlegt.' },
  'Schraube': { params: { count: 3, diameter: 4, length: 40, edgeDistance: 50, depthA: 0, depthB: 25, glue: '—', offset: 0 }, generator: false, note: 'Noch nicht implementiert.' },
};

/** Positionen entlang der Fuge (mm ab Kontaktbeginn) */
export function distribute(L: number, p: JointParams): number[] {
  if (p.positions?.length) return p.positions.filter(x => x >= 0 && x <= L);
  const n = Math.max(0, Math.round(p.count));
  if (n === 0) return [];
  if (n === 1) return [L / 2];
  if (p.spacing && p.spacing > 0) {
    const span = p.spacing * (n - 1);
    const start = (L - span) / 2;
    return Array.from({ length: n }, (_, i) => start + i * p.spacing!);
  }
  const e = Math.min(p.edgeDistance, L / 2);
  return Array.from({ length: n }, (_, i) => e + (i * (L - 2 * e)) / (n - 1));
}

export interface GenResult { opsA: Operation[]; opsB: Operation[]; warnings: string[] }

function faceOf(part: Part, worldNormalOut: Vec3): Face {
  return faceFromLocalNormal(dirWorldToLocal(part.frame, worldNormalOut));
}

/** Erzeugt die Bearbeitungen einer Verbindung in beiden Bauteilen. */
export function generateJointOps(joint: Joint, a: Part, b: Part): GenResult {
  const warnings: string[] = [];
  const p = joint.params;
  if (!JOINT_DEFAULTS[joint.type].generator) return { opsA: [], opsB: [], warnings: [`${joint.type}: ${JOINT_DEFAULTS[joint.type].note}`] };

  if (joint.type === 'Nut (eingeschoben)') {
    const pen = findPenetration(a, b);
    if (!pen) return { opsA: [], opsB: [], warnings: ['Keine Durchdringung gefunden – Rückwand muss in das Teil hineinragen.'] };
    // Achse mit kleinster Ausdehnung der Durchdringung, die nicht B-Stärke ist → Nuttiefe
    const ext = [0, 1, 2].map(i => pen.max[i] - pen.min[i]);
    const bLocalZ = b.frame.z.map(Math.abs);
    const thickAxis = bLocalZ.indexOf(Math.max(...bLocalZ));
    const remaining = [0, 1, 2].filter(i => i !== thickAxis);
    const depthAxis = ext[remaining[0]] < ext[remaining[1]] ? remaining[0] : remaining[1];
    const runAxis = remaining.find(i => i !== depthAxis)!;
    const A = partAABB(a);
    // Von welcher Seite dringt B ein? Seite von A, auf der sich B-Rest befindet
    const B = partAABB(b);
    const fromMax = B.max[depthAxis] > A.max[depthAxis] - TOL || (B.min[depthAxis] + B.max[depthAxis]) / 2 > (A.min[depthAxis] + A.max[depthAxis]) / 2;
    const nOut: Vec3 = [0, 0, 0]; nOut[depthAxis] = fromMax ? 1 : -1;
    const face = faceOf(a, nOut);
    const surf = fromMax ? A.max[depthAxis] : A.min[depthAxis];
    const depth = ext[depthAxis];
    const mid = (pen.min[thickAxis] + pen.max[thickAxis]) / 2;
    const s: Vec3 = [0, 0, 0], e: Vec3 = [0, 0, 0];
    s[depthAxis] = surf; e[depthAxis] = surf;
    s[thickAxis] = mid; e[thickAxis] = mid;
    s[runAxis] = pen.min[runAxis]; e[runAxis] = pen.max[runAxis];
    const g: GrooveOp = {
      kind: 'groove', id: uid('op'), face, from: worldToLocal(a.frame, s).map(v => round(v)) as Vec3, to: worldToLocal(a.frame, e).map(v => round(v)) as Vec3,
      width: round(ext[thickAxis] + p.offset), depth: round(depth), purpose: 'Nut Rückwand', jointId: joint.id,
    };
    return { opsA: [g], opsB: [], warnings };
  }

  const c = findContact(a, b);
  if (!c) return { opsA: [], opsB: [], warnings: ['Bauteile berühren sich nicht flächig – Verbindung kann nicht erzeugt werden.'] };
  if (joint.type === 'Stumpf (Leim)') return { opsA: [], opsB: [], warnings };

  const [ax0, ax1] = c.rect.axes;
  const l0 = c.rect.hi[0] - c.rect.lo[0], l1 = c.rect.hi[1] - c.rect.lo[1];
  const runIdx = l0 >= l1 ? 0 : 1;
  const runAxis = runIdx === 0 ? ax0 : ax1, crossAxis = runIdx === 0 ? ax1 : ax0;
  const L = runIdx === 0 ? l0 : l1;
  const crossMid = runIdx === 0 ? (c.rect.lo[1] + c.rect.hi[1]) / 2 : (c.rect.lo[0] + c.rect.hi[0]) / 2;
  const runStart = c.rect.lo[runIdx];

  const nA = c.nAB, nB: Vec3 = [-nA[0], -nA[1], -nA[2]] as Vec3;
  const faceA = faceOf(a, nA), faceB = faceOf(b, nB);
  const extA = faceDepthExtent(a, faceA), extB = faceDepthExtent(b, faceB);

  const pos = distribute(L, p);
  const opsA: Operation[] = [], opsB: Operation[] = [];
  for (const t of pos) {
    const w: Vec3 = [0, 0, 0];
    w[c.axis] = c.plane; w[runAxis] = runStart + t; w[crossAxis] = crossMid + p.offset;
    const la = worldToLocal(a.frame, w).map(v => round(v)) as Vec3;
    const lb = worldToLocal(b.frame, w).map(v => round(v)) as Vec3;
    const tag = `${joint.type}`;
    if (joint.type === 'Holzdübel' || joint.type === 'Confirmat') {
      const isConf = joint.type === 'Confirmat';
      const dA = isConf ? extA : p.depthA;
      const da: DrillOp = { kind: 'drill', id: uid('op'), at: la, face: faceA, diameter: isConf ? 7 : p.diameter, depth: round(dA), through: isConf || dA >= extA - 1e-6, purpose: isConf ? 'Confirmat Durchgang Ø7' : `Dübel Ø${p.diameter}×${p.length}`, jointId: joint.id };
      const db: DrillOp = { kind: 'drill', id: uid('op'), at: lb, face: faceB, diameter: p.diameter, depth: p.depthB, through: p.depthB >= extB - 1e-6, purpose: isConf ? 'Confirmat Kernloch Ø5' : `Dübel Ø${p.diameter}×${p.length}`, jointId: joint.id };
      opsA.push(da); opsB.push(db);
      if (!isConf && Math.abs(p.depthA + p.depthB - p.length) > 4) warnings.push(`Bohrtiefen (${p.depthA}+${p.depthB}) passen nicht zur Dübellänge ${p.length} mm (Leimraum max. 4 mm).`);
    } else {
      const slot = (part: Part, at: Vec3, face: Face, depth: number): PocketOp => {
        const runLocal = dirWorldToLocal(part.frame, unitAxis(runAxis)).map(Math.abs);
        const along = (['x', 'y', 'z'] as const)[runLocal.indexOf(Math.max(...runLocal))];
        return { kind: 'pocket', id: uid('op'), face, center: at, length: joint.type === 'Lamello Classic' ? p.length : p.length / 2 + 2, width: p.diameter, depth, alongAxis: along, purpose: tag, jointId: joint.id };
      };
      opsA.push(slot(a, la, faceA, p.depthA));
      opsB.push(slot(b, lb, faceB, p.depthB));
    }
  }
  if (pos.length === 0 && joint.type !== 'Stumpf (Leim)') warnings.push('Keine Positionen – Anzahl prüfen.');
  return { opsA, opsB, warnings };
}

function unitAxis(i: number): Vec3 { const v: Vec3 = [0, 0, 0]; v[i] = 1; return v; }

/** Schlägt passende Verbindungen für eine Bauteilpaarung vor. */
export function suggestJoints(a: Part, b: Part): JointType[] {
  if (findPenetration(a, b)) {
    if (a.kind === 'Rückwand' || b.kind === 'Rückwand' || Math.min(a.thickness, b.thickness) <= 10) return ['Nut (eingeschoben)'];
    return [];
  }
  const c = findContact(a, b);
  if (!c) return [];
  const minT = Math.min(a.thickness, b.thickness);
  const out: JointType[] = [];
  if (minT >= 15) out.push('Holzdübel', 'Lamello Classic', 'Festool Domino', 'Confirmat');
  else if (minT >= 12) out.push('Holzdübel', 'Lamello Classic');
  out.push('Stumpf (Leim)', 'Minifix', 'Lamello Clamex P', 'Lamello Cabineo', 'Gehrung');
  return out;
}

/** Ordnet A/B so, dass A das Flächenteil (Bohrung in die Fläche) ist. */
export function orderPair(a: Part, b: Part): [Part, Part] {
  const c = findContact(a, b);
  if (!c) return [a, b];
  const fa = faceOf(a, c.nAB);
  return fa === 'top' || fa === 'bottom' ? [a, b] : [b, a];
}
