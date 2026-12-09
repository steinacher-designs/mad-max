// Freiform-Geometrie: orientierter Hüllquader (PCA), Erkennung von Konturplatten (Prismen) und Konturextraktion.
import type { Vec3, Frame } from './types';
import { cross, dot, norm, sub, len } from './geom';

/** Symmetrische 3×3-Eigenzerlegung (Jacobi). Liefert Eigenvektoren als Spalten. */
function jacobiEigen(A: number[][]): { values: number[]; vectors: Vec3[] } {
  const a = A.map(r => r.slice());
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    let off = 0;
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) off += a[i][j] ** 2;
    if (off < 1e-18) break;
    for (let p = 0; p < 3; p++) for (let q = p + 1; q < 3; q++) {
      if (Math.abs(a[p][q]) < 1e-15) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
      for (let k = 0; k < 3; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < 3; k++) { const vkp = v[k][p], vkq = v[k][q]; v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq; }
    }
  }
  return { values: [a[0][0], a[1][1], a[2][2]], vectors: [0, 1, 2].map(i => [v[0][i], v[1][i], v[2][i]] as Vec3) };
}

/** Rundet nahezu achsparallele Vektoren auf exakte Weltachsen (stabile Ergebnisse bei CAD-Daten). */
function snap(v: Vec3): Vec3 {
  const r = v.map(c => (Math.abs(c) < 1e-6 ? 0 : Math.abs(Math.abs(c) - 1) < 1e-6 ? Math.sign(c) : c)) as Vec3;
  return norm(r);
}

export interface OBB { frame: Frame; L: number; W: number; T: number }

/** Kandidatenachsen: Weltachsen, Hauptachsen (PCA) und Flächennormalen der größten Flächen → kleinster Hüllquader. */
export function computeOBB(positions: number[]): OBB {
  const n = positions.length / 3;
  const pts: Vec3[] = [];
  for (let i = 0; i < n; i++) pts.push([positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]);
  const mean: Vec3 = [0, 0, 0];
  for (const p of pts) for (let k = 0; k < 3; k++) mean[k] += p[k] / n;
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of pts) { const d = sub(p, mean); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += d[i] * d[j] / n; }
  const candidates: Vec3[][] = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]];
  const eig = jacobiEigen(C).vectors.map(snap);
  candidates.push(orthonormalize(eig[0], eig[1]));
  // Normale der flächengrößten Dreiecksgruppe als Stärkenrichtung (Platten!)
  const normals = new Map<string, { n: Vec3; area: number }>();
  for (let i = 0; i + 8 < positions.length; i += 9) {
    const a = pts[i / 3], b = pts[i / 3 + 1], c = pts[i / 3 + 2];
    const cr = cross(sub(b, a), sub(c, a));
    const area = len(cr) / 2;
    if (area < 1e-9) continue;
    let nn = norm(cr);
    if (nn[0] < -1e-9 || (Math.abs(nn[0]) < 1e-9 && (nn[1] < -1e-9 || (Math.abs(nn[1]) < 1e-9 && nn[2] < 0)))) nn = [-nn[0], -nn[1], -nn[2]];
    const key = nn.map(x => x.toFixed(3)).join();
    const e = normals.get(key);
    if (e) e.area += area; else normals.set(key, { n: nn, area });
  }
  const top = [...normals.values()].sort((x, y) => y.area - x.area).slice(0, 4);
  for (const t of top) {
    const zN = snap(t.n);
    // In-Ebene-Richtung: PCA der projizierten Punkte
    const ref: Vec3 = Math.abs(zN[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const u0 = norm(cross(ref, zN));
    const v0 = cross(zN, u0);
    let sxx = 0, sxy = 0, syy = 0;
    for (const p of pts) { const d = sub(p, mean); const x = dot(d, u0), y = dot(d, v0); sxx += x * x; sxy += x * y; syy += y * y; }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    const u = snap(norm([u0[0] * Math.cos(ang) + v0[0] * Math.sin(ang), u0[1] * Math.cos(ang) + v0[1] * Math.sin(ang), u0[2] * Math.cos(ang) + v0[2] * Math.sin(ang)]));
    candidates.push(orthonormalize(u, cross(zN, u)));
    // exakte Kantenrichtungen der Dreiecke in dieser Ebene (Rechteckkanten → exakter Quader)
    const dirs: { d: Vec3; l: number }[] = [];
    for (let i = 0; i + 8 < positions.length; i += 9) {
      const a = pts[i / 3], b = pts[i / 3 + 1], c = pts[i / 3 + 2];
      const nn = norm(cross(sub(b, a), sub(c, a)));
      if (Math.abs(Math.abs(dot(nn, zN)) - 1) > 1e-4) continue;
      for (const [p0, p1] of [[a, b], [b, c], [c, a]] as [Vec3, Vec3][]) {
        const e = sub(p1, p0); const l = len(e); if (l < 1e-6) continue;
        dirs.push({ d: norm(e), l });
      }
    }
    dirs.sort((x, y) => y.l - x.l);
    const seen: Vec3[] = [];
    for (const { d } of dirs) {
      if (seen.length >= 12) break;
      if (seen.some(q => Math.abs(dot(q, d)) > 0.99999 || Math.abs(dot(q, d)) < 1e-5)) continue;
      seen.push(d);
      const ud = snap(d);
      candidates.push(orthonormalize(ud, cross(zN, ud)));
    }
    // zusätzlich: Kanten der Kontur parallel (Drehung in 5°-Schritten, feinste Wahl)
    for (let deg = 0; deg < 90; deg += 5) {
      const r = deg * Math.PI / 180;
      const uu = norm([u0[0] * Math.cos(r) + v0[0] * Math.sin(r), u0[1] * Math.cos(r) + v0[1] * Math.sin(r), u0[2] * Math.cos(r) + v0[2] * Math.sin(r)]);
      candidates.push(orthonormalize(snap(uu), cross(zN, snap(uu))));
    }
  }
  let best: OBB | null = null, bestVol = Infinity;
  for (const axes of candidates) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const p of pts) for (let k = 0; k < 3; k++) { const d = dot(p, axes[k]); min[k] = Math.min(min[k], d); max[k] = Math.max(max[k], d); }
    const ext = [0, 1, 2].map(k => max[k] - min[k]);
    const vol = ext[0] * ext[1] * Math.max(ext[2], 1e-6);
    if (vol < bestVol - 1e-6) {
      bestVol = vol;
      const order = [0, 1, 2].sort((i, j) => ext[j] - ext[i]);
      const x = axes[order[0]], y = axes[order[1]];
      let z = cross(x, y);
      const zi = order[2];
      // z zeigt evtl. entgegen axes[zi]
      const zSign = dot(z, axes[zi]) > 0 ? 1 : -1;
      z = norm(z);
      const o: Vec3 = [0, 0, 0];
      // Ursprung: min in x,y; in z je nach Richtung min oder max
      const ox = min[order[0]], oy = min[order[1]], oz = zSign > 0 ? min[zi] : -max[zi];
      for (let k = 0; k < 3; k++) o[k] = x[k] * ox + y[k] * oy + z[k] * oz;
      best = { frame: { origin: o, x, y, z }, L: ext[order[0]], W: ext[order[1]], T: ext[zi] };
    }
  }
  return best!;
}

function orthonormalize(a: Vec3, b: Vec3): Vec3[] {
  const x = norm(a);
  const y = norm(sub(b, x.map(c => c * dot(b, x)) as Vec3));
  return [x, y, cross(x, y)];
}

export interface PrismInfo { outline: [number, number][]; holes: [number, number][][] }

/** Prüft, ob ein Netz (lokale Koordinaten) eine Platte konstanter Stärke ist; liefert dann Außen- und Innenkonturen. */
export function detectPrism(local: number[], T: number, tol = 0.05): PrismInfo | null {
  if (T <= 0) return null;
  for (let i = 2; i < local.length; i += 3) { const z = local[i]; if (Math.abs(z) > tol && Math.abs(z - T) > tol) return null; }
  // Deckfläche: Dreiecke mit allen Punkten bei z = T
  const key = (x: number, y: number) => `${x.toFixed(3)},${y.toFixed(3)}`;
  const edges = new Map<string, { a: string; b: string; n: number }>();
  const pt = new Map<string, [number, number]>();
  let topTris = 0;
  for (let i = 0; i + 8 < local.length; i += 9) {
    const zs = [local[i + 2], local[i + 5], local[i + 8]];
    if (!zs.every(z => Math.abs(z - T) <= tol)) continue;
    topTris++;
    const ks = [0, 1, 2].map(k => { const x = local[i + k * 3], y = local[i + k * 3 + 1]; const kk = key(x, y); pt.set(kk, [x, y]); return kk; });
    for (const [a, b] of [[ks[0], ks[1]], [ks[1], ks[2]], [ks[2], ks[0]]]) {
      if (a === b) continue;
      const ek = a < b ? a + '|' + b : b + '|' + a;
      const e = edges.get(ek);
      if (e) e.n++; else edges.set(ek, { a, b, n: 1 });
    }
  }
  if (!topTris) return null;
  const boundary = [...edges.values()].filter(e => e.n === 1);
  if (boundary.length < 3) return null;
  const adj = new Map<string, string[]>();
  for (const e of boundary) { (adj.get(e.a) ?? adj.set(e.a, []).get(e.a)!).push(e.b); (adj.get(e.b) ?? adj.set(e.b, []).get(e.b)!).push(e.a); }
  const used = new Set<string>();
  const loops: [number, number][][] = [];
  for (const e of boundary) {
    const ek = e.a < e.b ? e.a + '|' + e.b : e.b + '|' + e.a;
    if (used.has(ek)) continue;
    const loop: string[] = [e.a];
    let prev = e.a, cur = e.b; used.add(ek);
    for (let guard = 0; guard < 100000 && cur !== e.a; guard++) {
      loop.push(cur);
      const next = (adj.get(cur) ?? []).find(nb => { const k = cur < nb ? cur + '|' + nb : nb + '|' + cur; return nb !== prev && !used.has(k); });
      if (!next) break;
      used.add(cur < next ? cur + '|' + next : next + '|' + cur);
      prev = cur; cur = next;
    }
    if (loop.length >= 3) loops.push(simplify(loop.map(k => pt.get(k)!)));
  }
  if (!loops.length) return null;
  loops.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  const outer = area(loops[0]) < 0 ? [...loops[0]].reverse() : loops[0];
  const holes = loops.slice(1).map(l => (area(l) > 0 ? [...l].reverse() : l));
  return { outline: outer, holes };
}

export function area(poly: [number, number][]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length]; s += x1 * y2 - x2 * y1; }
  return s / 2;
}
export function perimeter(poly: [number, number][]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length]; s += Math.hypot(x2 - x1, y2 - y1); }
  return s;
}
/** Entfernt kollineare Zwischenpunkte */
function simplify(poly: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[(i - 1 + poly.length) % poly.length], c = poly[i], n = poly[(i + 1) % poly.length];
    const cr = (c[0] - p[0]) * (n[1] - c[1]) - (c[1] - p[1]) * (n[0] - c[0]);
    if (Math.abs(cr) > 1e-6 * Math.max(1, Math.hypot(c[0] - p[0], c[1] - p[1]) * Math.hypot(n[0] - c[0], n[1] - c[1]))) out.push(c);
  }
  return out.length >= 3 ? out : poly;
}

/** Ist die Kontur ein Rechteck über die gesamte Fläche (dann ist es eine normale Platte)? */
export function isFullRect(outline: [number, number][], L: number, W: number, tol = 0.1): boolean {
  return Math.abs(Math.abs(area(outline)) - L * W) < tol * Math.max(L, W);
}

/** Volumen eines geschlossenen Dreiecksnetzes (mm³) */
export function meshVolume(p: number[]): number {
  let v = 0;
  for (let i = 0; i + 8 < p.length; i += 9) {
    const a: Vec3 = [p[i], p[i + 1], p[i + 2]], b: Vec3 = [p[i + 3], p[i + 4], p[i + 5]], c: Vec3 = [p[i + 6], p[i + 7], p[i + 8]];
    v += dot(a, cross(b, c)) / 6;
  }
  return Math.abs(v);
}
