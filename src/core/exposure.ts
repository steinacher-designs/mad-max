// Sichtbarkeit von Bauteilkanten: Eine Kante ist „frei“, wenn vor ihrer Stirnfläche kein anderes Holzteil anliegt.
import type { Part, EdgeKey, Vec3 } from './types';
import { localToWorld, worldToLocal } from './geom';

function insidePart(p: Part, w: Vec3, tol = 0.6): boolean {
  if (p.isMeshOnly) return false;
  const l = worldToLocal(p.frame, w);
  if (p.outline?.length) {
    if (l[2] < -tol || l[2] > p.thickness + tol) return false;
    return pointInPoly(l[0], l[1], p.outline) && !(p.holes ?? []).some(h => pointInPoly(l[0], l[1], h));
  }
  return l[0] > -tol && l[0] < p.length + tol && l[1] > -tol && l[1] < p.width + tol && l[2] > -tol && l[2] < p.thickness + tol;
}
function pointInPoly(x: number, y: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Prüfpunkte 2 mm vor der Stirnfläche der Kante (lokal) */
function probes(p: Part, k: EdgeKey): Vec3[] {
  const t = p.thickness / 2, o = 2;
  const along = (n: number) => [0.15, 0.5, 0.85].map(f => f * n);
  switch (k) {
    case 'front': return along(p.length).map(x => [x, -o, t] as Vec3);
    case 'back': return along(p.length).map(x => [x, p.width + o, t] as Vec3);
    case 'left': return along(p.width).map(y => [-o, y, t] as Vec3);
    case 'right': return along(p.width).map(y => [p.length + o, y, t] as Vec3);
  }
}

/** Freie (sichtbare) Kanten eines Quaderteils – mindestens 2 von 3 Prüfpunkten nicht verdeckt */
export function exposedEdges(p: Part, others: Part[]): EdgeKey[] {
  const out: EdgeKey[] = [];
  const near = others.filter(q => q !== p && q.kind !== 'Beschlag' && q.kind !== 'Metallteil' && !q.isMeshOnly);
  for (const k of ['front', 'back', 'left', 'right'] as EdgeKey[]) {
    const pts = probes(p, k).map(l => localToWorld(p.frame, l));
    const covered = pts.filter(w => near.some(q => insidePart(q, w))).length;
    if (covered < 2) out.push(k);
  }
  return out;
}
