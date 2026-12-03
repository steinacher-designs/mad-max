import type { Frame, Vec3, Face, Part } from './types';

export const EPS = 1e-6;
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: Vec3): Vec3 => { const l = len(a); return l < EPS ? [0, 0, 0] : scale(a, 1 / l); };
export const round = (v: number, d = 3) => Math.round(v * 10 ** d) / 10 ** d;

/** Lokal → Welt: p = origin + lx·X + ly·Y + lz·Z */
export function localToWorld(f: Frame, p: Vec3): Vec3 {
  return [
    f.origin[0] + p[0] * f.x[0] + p[1] * f.y[0] + p[2] * f.z[0],
    f.origin[1] + p[0] * f.x[1] + p[1] * f.y[1] + p[2] * f.z[1],
    f.origin[2] + p[0] * f.x[2] + p[1] * f.y[2] + p[2] * f.z[2],
  ];
}
/** Welt → Lokal (orthonormale Achsen ⇒ inverse = transponierte Matrix) */
export function worldToLocal(f: Frame, w: Vec3): Vec3 {
  const d = sub(w, f.origin);
  return [dot(d, f.x), dot(d, f.y), dot(d, f.z)];
}
export function dirLocalToWorld(f: Frame, d: Vec3): Vec3 {
  return [d[0] * f.x[0] + d[1] * f.y[0] + d[2] * f.z[0], d[0] * f.x[1] + d[1] * f.y[1] + d[2] * f.z[1], d[0] * f.x[2] + d[1] * f.y[2] + d[2] * f.z[2]];
}
export function dirWorldToLocal(f: Frame, d: Vec3): Vec3 {
  return [dot(d, f.x), dot(d, f.y), dot(d, f.z)];
}

export function isOrthonormal(f: Frame, tol = 1e-6): boolean {
  return Math.abs(len(f.x) - 1) < tol && Math.abs(len(f.y) - 1) < tol && Math.abs(len(f.z) - 1) < tol &&
    Math.abs(dot(f.x, f.y)) < tol && Math.abs(dot(f.y, f.z)) < tol && Math.abs(dot(f.x, f.z)) < tol &&
    dot(cross(f.x, f.y), f.z) > 0;
}

export interface AABB { min: Vec3; max: Vec3 }

export function partCorners(p: Pick<Part, 'frame' | 'length' | 'width' | 'thickness'>): Vec3[] {
  const out: Vec3[] = [];
  for (const a of [0, p.length]) for (const b of [0, p.width]) for (const c of [0, p.thickness]) out.push(localToWorld(p.frame, [a, b, c]));
  return out;
}
export function partAABB(p: Pick<Part, 'frame' | 'length' | 'width' | 'thickness'>): AABB {
  const cs = partCorners(p);
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const c of cs) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], c[i]); max[i] = Math.max(max[i], c[i]); }
  return { min, max };
}
export function aabbOverlapVolume(a: AABB, b: AABB): number {
  let v = 1;
  for (let i = 0; i < 3; i++) {
    const o = Math.min(a.max[i], b.max[i]) - Math.max(a.min[i], b.min[i]);
    if (o <= 0) return 0;
    v *= o;
  }
  return v;
}
export function aabbCenter(a: AABB): Vec3 { return scale(add(a.min, a.max), 0.5); }
export function unionAABB(list: AABB[]): AABB {
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const a of list) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], a.min[i]); max[i] = Math.max(max[i], a.max[i]); }
  return { min, max };
}

/** Flächennormale (lokal, nach außen) */
export function faceNormal(face: Face): Vec3 {
  switch (face) {
    case 'top': return [0, 0, 1];
    case 'bottom': return [0, 0, -1];
    case 'front': return [0, -1, 0];
    case 'back': return [0, 1, 0];
    case 'left': return [-1, 0, 0];
    case 'right': return [1, 0, 0];
  }
}
export function faceFromLocalNormal(n: Vec3): Face {
  const ax = [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])];
  const i = ax.indexOf(Math.max(...ax));
  if (i === 0) return n[0] > 0 ? 'right' : 'left';
  if (i === 1) return n[1] > 0 ? 'back' : 'front';
  return n[2] > 0 ? 'top' : 'bottom';
}
/** Ausdehnung des Bauteils in Bohrrichtung von der Fläche aus */
export function faceDepthExtent(p: Pick<Part, 'length' | 'width' | 'thickness'>, face: Face): number {
  if (face === 'top' || face === 'bottom') return p.thickness;
  if (face === 'front' || face === 'back') return p.width;
  return p.length;
}

/** Achsparallele Rahmen-Erzeugung */
export function frameAxisAligned(origin: Vec3, x: Vec3, y: Vec3): Frame {
  return { origin, x, y, z: cross(x, y) };
}

export function uid(prefix = 'id'): string {
  return prefix + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
}

/** Ist der Rahmen achsparallel zur Welt (jede Achse = ±Weltachse)? */
export function isWorldAligned(f: Frame, tol = 1e-6): boolean {
  return [f.x, f.y, f.z].every(v => v.filter(c => Math.abs(c) > tol).length === 1);
}
/** Achsen zweier Rahmen parallel (bis auf Permutation/Vorzeichen)? */
export function framesAligned(a: Frame, b: Frame, tol = 1e-6): boolean {
  return [b.x, b.y, b.z].every(v => [a.x, a.y, a.z].some(w => Math.abs(Math.abs(dot(v, w)) - 1) < tol));
}

/** Orientierte Quader schneiden sich (Trennachsentest, 15 Achsen). shrink verkleinert beide Quader → Berührung ≠ Schnitt. */
export function obbIntersect(a: Pick<Part, 'frame' | 'length' | 'width' | 'thickness'>, b: Pick<Part, 'frame' | 'length' | 'width' | 'thickness'>, shrink = 0.05): boolean {
  const ha = [a.length / 2 - shrink, a.width / 2 - shrink, a.thickness / 2 - shrink], hb = [b.length / 2 - shrink, b.width / 2 - shrink, b.thickness / 2 - shrink];
  if (ha.some(h => h <= 0) || hb.some(h => h <= 0)) return false;
  const A = [a.frame.x, a.frame.y, a.frame.z], B = [b.frame.x, b.frame.y, b.frame.z];
  const ca = localToWorld(a.frame, [a.length / 2, a.width / 2, a.thickness / 2]), cb = localToWorld(b.frame, [b.length / 2, b.width / 2, b.thickness / 2]);
  const t = sub(cb, ca);
  const axes: Vec3[] = [...A, ...B];
  for (const u of A) for (const v of B) { const c = cross(u, v); if (len(c) > 1e-6) axes.push(norm(c)); }
  for (const L of axes) {
    const ra = ha.reduce((s, h, i) => s + h * Math.abs(dot(A[i], L)), 0);
    const rb = hb.reduce((s, h, i) => s + h * Math.abs(dot(B[i], L)), 0);
    if (Math.abs(dot(t, L)) > ra + rb) return false;
  }
  return true;
}
