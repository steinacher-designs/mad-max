// Technische Zeichnungen als Primitivliste (Papier-mm, y nach unten) → SVG / PDF / DXF
import type { Part, Project, Vec3, DrillOp } from '../core/types';
import { partAABB, partCorners, localToWorld, unionAABB } from '../core/geom';
import { explodeOffsets } from '../ui/explode';

export type Prim =
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; w?: number; dash?: boolean; layer?: string }
  | { t: 'rect'; x: number; y: number; w2: number; h: number; w?: number; dash?: boolean; fill?: boolean; layer?: string }
  | { t: 'circle'; x: number; y: number; r: number; w?: number; dash?: boolean; layer?: string }
  | { t: 'text'; x: number; y: number; s: string; size: number; bold?: boolean; anchor?: 'left' | 'center' | 'right'; rot?: number; w?: number; dash?: boolean; layer?: string };

export type Paper = 'A4' | 'A3' | 'A2' | 'A1' | 'A0';
export const PAPERS: Record<Paper, [number, number]> = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841] };
export const SCALES = [1, 2, 5, 10, 20, 25, 50];
export interface Drawing { title: string; paper: Paper; width: number; height: number; scale: number; items: Prim[] }

class Pen {
  items: Prim[] = [];
  line(x1: number, y1: number, x2: number, y2: number, w = 0.25, dash = false, layer = 'KONTUR') { this.items.push({ t: 'line', x1, y1, x2, y2, w, dash, layer }); }
  rect(x: number, y: number, w2: number, h: number, w = 0.35, dash = false, layer = 'KONTUR') { this.items.push({ t: 'rect', x, y, w2, h, w, dash, layer }); }
  circle(x: number, y: number, r: number, w = 0.2, dash = false, layer = 'BOHRUNG') { this.items.push({ t: 'circle', x, y, r, w, dash, layer }); }
  text(x: number, y: number, s: string, size = 2.5, o: { bold?: boolean; anchor?: 'left' | 'center' | 'right'; rot?: number } = {}) { this.items.push({ t: 'text', x, y, s, size, ...o, layer: 'TEXT' }); }
  dimH(x1: number, x2: number, y: number, yRef: number, label: string) {
    this.line(x1, yRef, x1, y + (y < yRef ? -1 : 1), 0.13, false, 'BEMASSUNG'); this.line(x2, yRef, x2, y + (y < yRef ? -1 : 1), 0.13, false, 'BEMASSUNG');
    this.line(x1, y, x2, y, 0.13, false, 'BEMASSUNG');
    this.line(x1 - 1, y + 1, x1 + 1, y - 1, 0.25, false, 'BEMASSUNG'); this.line(x2 - 1, y + 1, x2 + 1, y - 1, 0.25, false, 'BEMASSUNG');
    this.text((x1 + x2) / 2, y - 1, label, 2.5, { anchor: 'center' });
  }
  dimV(y1: number, y2: number, x: number, xRef: number, label: string) {
    this.line(xRef, y1, x + (x < xRef ? -1 : 1), y1, 0.13, false, 'BEMASSUNG'); this.line(xRef, y2, x + (x < xRef ? -1 : 1), y2, 0.13, false, 'BEMASSUNG');
    this.line(x, y1, x, y2, 0.13, false, 'BEMASSUNG');
    this.line(x - 1, y1 + 1, x + 1, y1 - 1, 0.25, false, 'BEMASSUNG'); this.line(x - 1, y2 + 1, x + 1, y2 - 1, 0.25, false, 'BEMASSUNG');
    this.text(x - 1, (y1 + y2) / 2, label, 2.5, { anchor: 'center', rot: 90 });
  }
}

const fmt = (v: number) => (Math.round(v * 10) / 10).toString().replace('.', ',');

function frame(pen: Pen, paper: Paper, title: string, scale: number, prj: Project, sub: string) {
  const [W, H] = PAPERS[paper];
  pen.rect(10, 10, W - 20, H - 20, 0.5, false, 'RAHMEN');
  const bw = 120, bh = 28, bx = W - 10 - bw, by = H - 10 - bh;
  pen.rect(bx, by, bw, bh, 0.35, false, 'RAHMEN');
  pen.line(bx, by + 10, bx + bw, by + 10, 0.2, false, 'RAHMEN'); pen.line(bx, by + 19, bx + bw, by + 19, 0.2, false, 'RAHMEN'); pen.line(bx + 70, by + 10, bx + 70, by + bh, 0.2, false, 'RAHMEN');
  pen.text(bx + 3, by + 7, title, 4, { bold: true });
  pen.text(bx + 3, by + 15.5, prj.name.slice(0, 40), 2.5);
  pen.text(bx + 3, by + 25, sub.slice(0, 40), 2.2);
  pen.text(bx + 73, by + 15.5, `M ${scale === 1 ? '1:1' : '1:' + scale}  ·  ${paper}`, 2.5);
  pen.text(bx + 73, by + 25, `${new Date().toLocaleDateString('de-AT')} · madmax`, 2.2);
}

function chooseScale(sizes: [number, number], avail: [number, number]): number {
  for (const s of SCALES) if (sizes[0] / s <= avail[0] && sizes[1] / s <= avail[1]) return s;
  return SCALES[SCALES.length - 1];
}

/** Einzelteilzeichnung mit Bohrbild (Seite 1 / Seite 2), Kantenansichten und Bohrtabelle */
export function partDrawing(prj: Project, p: Part, paper: Paper = 'A3', scaleIn: number | 'auto' = 'auto'): Drawing {
  const pen = new Pen();
  const [W, H] = PAPERS[paper];
  const availW = W - 40 - 125, availH = H - 70;
  const scale = scaleIn === 'auto' ? chooseScale([p.length + p.thickness * 2 + 60, p.width + p.thickness * 2 + 60], [availW, availH]) : scaleIn;
  const k = 1 / scale;
  const x0 = 30, y0 = 34;
  const L = p.length * k, B = p.width * k, T = Math.max(p.thickness * k, 1.2);
  // Draufsicht Seite 1: lokale X nach rechts, lokale Y nach oben (Papier: y nach unten)
  const top = { x: x0, y: y0 + T + 14 };
  pen.text(top.x, top.y - T - 10, 'Seite 1 (Draufsicht) – Bohrungen Seite 2 gestrichelt', 2.5, { bold: true });
  const mapTop = (x: number, y: number) => [top.x + x * k, top.y + B - y * k];
  if (p.outline?.length) {
    pen.rect(top.x, top.y, L, B, 0.13, true, 'ROHTEIL');
    for (const poly of [p.outline, ...(p.holes ?? [])]) for (let i = 0; i < poly.length; i++) { const [ax, ay] = mapTop(...poly[i]); const [bx, by] = mapTop(...poly[(i + 1) % poly.length]); pen.line(ax, ay, bx, by, 0.4, false, 'KONTUR'); }
  } else pen.rect(top.x, top.y, L, B);
  // Kantenansicht vorne (Y=0) unter der Draufsicht
  const fv = { x: top.x, y: top.y + B + 6 };
  pen.rect(fv.x, fv.y, L, T, 0.3);
  // Seitenansicht links (X=0) rechts neben Draufsicht
  const sv = { x: top.x + L + 6, y: top.y };
  pen.rect(sv.x, sv.y, T, B, 0.3);
  // Kanten markieren
  const edgeMark = (k2: 'front' | 'back' | 'left' | 'right') => p.edges[k2].type !== 'keine';
  if (edgeMark('front')) pen.line(top.x, top.y + B + 0.6, top.x + L, top.y + B + 0.6, 0.7, false, 'KANTE');
  if (edgeMark('back')) pen.line(top.x, top.y - 0.6, top.x + L, top.y - 0.6, 0.7, false, 'KANTE');
  if (edgeMark('left')) pen.line(top.x - 0.6, top.y, top.x - 0.6, top.y + B, 0.7, false, 'KANTE');
  if (edgeMark('right')) pen.line(top.x + L + 0.6, top.y, top.x + L + 0.6, top.y + B, 0.7, false, 'KANTE');
  // Faserrichtung
  if (p.grain !== 'none') { const gx = top.x + 6, gy = top.y + 6; if (p.grain === 'length') { pen.line(gx, gy, gx + 18, gy, 0.2, false, 'TEXT'); pen.line(gx + 15, gy - 1.2, gx + 18, gy, 0.2, false, 'TEXT'); pen.line(gx + 15, gy + 1.2, gx + 18, gy, 0.2, false, 'TEXT'); } else { pen.line(gx, gy, gx, gy + 18, 0.2, false, 'TEXT'); } pen.text(gx, gy + (p.grain === 'length' ? 4 : 22), 'Faser', 2); }
  const rows: string[][] = [];
  let n = 0;
  for (const o of p.ops) {
    n++;
    if (o.kind === 'drill') {
      const d = o as DrillOp;
      const r = Math.max(d.diameter / 2 * k, 0.4);
      if (d.face === 'top' || d.face === 'bottom') {
        const [cx, cy] = mapTop(d.at[0], d.at[1]);
        pen.circle(cx, cy, r, 0.2, d.face === 'bottom');
        if (r > 1.2) { pen.line(cx - r - 1, cy, cx + r + 1, cy, 0.1, false, 'MITTELLINIE'); pen.line(cx, cy - r - 1, cx, cy + r + 1, 0.1, false, 'MITTELLINIE'); }
      } else if (d.face === 'front' || d.face === 'back') {
        const cx = fv.x + d.at[0] * k, cz = fv.y + T - d.at[2] * k;
        pen.circle(cx, cz, Math.min(r, T / 2), 0.2, d.face === 'back');
        const [tx, ty] = mapTop(d.at[0], d.at[1]); const dir = d.face === 'front' ? 1 : -1;
        pen.line(tx, ty, tx, ty - dir * d.depth * k, 0.25, true, 'HBOHRUNG');
      } else {
        const cy = sv.y + B - d.at[1] * k, cx = sv.x + d.at[2] * k;
        pen.circle(cx, cy, Math.min(r, T / 2), 0.2, d.face === 'right');
        const [tx, ty] = mapTop(d.at[0], d.at[1]); const dir = d.face === 'left' ? 1 : -1;
        pen.line(tx, ty, tx + dir * d.depth * k, ty, 0.25, true, 'HBOHRUNG');
      }
      rows.push([String(n), faceName(d.face), fmt(d.at[0]), fmt(d.at[1]), fmt(d.at[2]), `Ø${fmt(d.diameter)}`, d.through ? 'durch' : fmt(d.depth), d.purpose]);
    } else if (o.kind === 'groove') {
      const [ax, ay] = mapTop(o.from[0], o.from[1]); const [bx, by] = mapTop(o.to[0], o.to[1]);
      const hw = o.width / 2 * k;
      if (Math.abs(ax - bx) > Math.abs(ay - by)) { pen.line(ax, ay - hw, bx, by - hw, 0.25, o.face === 'bottom', 'NUT'); pen.line(ax, ay + hw, bx, by + hw, 0.25, o.face === 'bottom', 'NUT'); }
      else { pen.line(ax - hw, ay, bx - hw, by, 0.25, o.face === 'bottom', 'NUT'); pen.line(ax + hw, ay, bx + hw, by, 0.25, o.face === 'bottom', 'NUT'); }
      rows.push([String(n), faceName(o.face), `${fmt(o.from[0])}→${fmt(o.to[0])}`, `${fmt(o.from[1])}→${fmt(o.to[1])}`, fmt(o.from[2]), `B ${fmt(o.width)}`, fmt(o.depth), o.purpose]);
    } else {
      const [cx, cy] = mapTop(o.center[0], o.center[1]);
      if (o.face === 'top' || o.face === 'bottom') {
        const horiz = o.alongAxis === 'x';
        const w = (horiz ? o.length : o.width) * k, h = (horiz ? o.width : o.length) * k;
        pen.rect(cx - w / 2, cy - h / 2, w, h, 0.2, o.face === 'bottom', 'TASCHE');
      } else pen.line(cx - 2, cy, cx + 2, cy, 0.4, true, 'TASCHE');
      rows.push([String(n), faceName(o.face), fmt(o.center[0]), fmt(o.center[1]), fmt(o.center[2]), `${fmt(o.length)}×${fmt(o.width)}`, fmt(o.depth), o.purpose]);
    }
    // Nummer
  }
  // Bemaßung
  pen.dimH(top.x, top.x + L, top.y - 6, top.y, fmt(p.length));
  pen.dimV(top.y, top.y + B, top.x - 7, top.x, fmt(p.width));
  pen.dimV(fv.y, fv.y + T, fv.x - 7, fv.x, fmt(p.thickness));
  // Bohrtabelle rechts
  const tx = W - 10 - 122, ty = 18;
  pen.text(tx, ty, `Bearbeitungen (${rows.length}) – lokale Koordinaten, Nullpunkt links vorne unten`, 2.3, { bold: true });
  const cols = [0, 7, 24, 40, 56, 68, 84, 96];
  const head = ['Nr', 'Fläche', 'X', 'Y', 'Z', 'Ø/B', 'Tiefe', 'Zweck'];
  head.forEach((h, i) => pen.text(tx + cols[i], ty + 6, h, 2, { bold: true }));
  pen.line(tx, ty + 7.2, tx + 122, ty + 7.2, 0.2, false, 'TEXT');
  const maxRows = Math.floor((H - 60 - ty) / 3.6);
  rows.slice(0, maxRows).forEach((r, j) => r.forEach((c, i) => pen.text(tx + cols[i], ty + 10.5 + j * 3.6, c.slice(0, i === 7 ? 16 : 14), 1.9)));
  if (rows.length > maxRows) pen.text(tx, ty + 10.5 + maxRows * 3.6, `… ${rows.length - maxRows} weitere (siehe CNC-Export)`, 1.9);
  const mats = new Map(prj.materials.map(m => [m.id, m]));
  const info = [`Pos. ${p.pos} – ${p.name}`, `Baugruppe ${p.group} · ${p.qty} Stk.`, `Fertigmaß ${fmt(p.length)} × ${fmt(p.width)} × ${fmt(p.thickness)} mm`,
    `Aufbau: ${p.layers.map(l => `${mats.get(l.materialId)?.name ?? l.materialId}${l.thickness ? ' ' + fmt(l.thickness) : ''}`).join(' + ')}`.slice(0, 120),
    `Kanten v/h/l/r: ${(['front', 'back', 'left', 'right'] as const).map(e => p.edges[e].type === 'keine' ? '—' : `${p.edges[e].type} ${fmt(p.edges[e].thickness)}`).join(' / ')}`];
  info.forEach((s, i) => pen.text(30, H - 34 + i * 4, s, 2.4, { bold: i === 0 }));
  frame(pen, paper, `Pos. ${p.pos} ${p.name}`.slice(0, 34), scale, prj, 'Einzelteilzeichnung mit Bohrbild');
  return { title: `Einzelteil_P${p.pos}`, paper, width: W, height: H, scale, items: pen.items };
}

const faceName = (f: string) => ({ top: 'S1', bottom: 'S2', front: 'K vorne', back: 'K hinten', left: 'K links', right: 'K rechts' } as Record<string, string>)[f] ?? f;

export type AssemblyView = 'Vorderansicht' | 'Seitenansicht' | 'Draufsicht' | 'Axonometrie' | 'Explosionszeichnung' | 'Schnitt';

/** Gesamtansichten: orthogonale Projektion der Bauteil-Hüllquader, Axonometrie (Isometrie 30°) */
export function assemblyDrawing(prj: Project, view: AssemblyView, paper: Paper = 'A3', scaleIn: number | 'auto' = 'auto', explode = 0.6): Drawing {
  const pen = new Pen();
  const [W, H] = PAPERS[paper];
  const parts = prj.parts.filter(p => !p.isMeshOnly);
  const offs = view === 'Explosionszeichnung' ? explodeOffsets(prj, explode, null) : new Map<string, Vec3>();
  const proj = (v: Vec3): [number, number] => {
    switch (view) {
      case 'Vorderansicht': return [v[0], -v[2]];
      case 'Seitenansicht': return [v[1], -v[2]];
      case 'Draufsicht': return [v[0], -v[1]];
      case 'Schnitt': return [v[1], -v[2]];
      default: { const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6); return [(v[0] - v[1]) * c, -(v[2] + (v[0] + v[1]) * s)]; }
    }
  };
  const polys: { id: string; pos: number; pts: [number, number][]; edges: [number, number][]; depth: number; cut?: boolean }[] = [];
  const cutX = (() => { const b = unionAABB(parts.map(partAABB)); return (b.min[0] + b.max[0]) / 2 - 30; })();
  for (const p of parts) {
    const off = offs.get(p.id) ?? [0, 0, 0];
    const cs = partCorners(p).map(c => [c[0] + off[0], c[1] + off[1], c[2] + off[2]] as Vec3);
    const b = partAABB(p);
    if (view === 'Schnitt' && (b.max[0] < cutX)) continue;
    const pts = cs.map(proj);
    // Indizes: (a,b,c) ∈ {0,1}³ → i = a*4+b*2+c
    const edges: [number, number][] = [];
    for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) edges.push([i, i | bit]);
    const depth = view === 'Vorderansicht' ? b.min[1] : view === 'Seitenansicht' || view === 'Schnitt' ? -b.max[0] : view === 'Draufsicht' ? -b.max[2] : -(b.max[0] - b.min[1] + b.max[2]);
    polys.push({ id: p.id, pos: p.pos, pts, edges, depth, cut: view === 'Schnitt' && b.min[0] <= cutX });
  }
  const all = polys.flatMap(p => p.pts);
  const minX = Math.min(...all.map(p => p[0])), maxX = Math.max(...all.map(p => p[0])), minY = Math.min(...all.map(p => p[1])), maxY = Math.max(...all.map(p => p[1]));
  const avail: [number, number] = [W - 60, H - 80];
  const scale = scaleIn === 'auto' ? chooseScale([maxX - minX + 80, maxY - minY + 80], avail) : scaleIn;
  const k = 1 / scale;
  const ox = 30 + (avail[0] - (maxX - minX) * k) / 2 - minX * k, oy = 25 + (avail[1] - (maxY - minY) * k) / 2 - minY * k;
  const tr = (p: [number, number]) => [ox + p[0] * k, oy + p[1] * k] as [number, number];
  polys.sort((a, b) => b.depth - a.depth);
  for (const pl of polys) {
    for (const [a, b] of pl.edges) { const A = tr(pl.pts[a]), B = tr(pl.pts[b]); pen.line(A[0], A[1], B[0], B[1], pl.cut ? 0.5 : 0.22); }
    if (view === 'Explosionszeichnung' || view === 'Axonometrie') {
      const c = pl.pts.reduce((s, q) => [s[0] + q[0] / 8, s[1] + q[1] / 8], [0, 0]);
      const C = tr(c as [number, number]);
      if (view === 'Explosionszeichnung') { pen.circle(C[0], C[1], 2.4, 0.2, false, 'POSITION'); pen.text(C[0], C[1] + 0.9, String(pl.pos), 2.2, { anchor: 'center' }); }
    }
  }
  if (view === 'Vorderansicht' || view === 'Seitenansicht' || view === 'Draufsicht') {
    const A = tr([minX, minY]), B = tr([maxX, maxY]);
    pen.dimH(A[0], B[0], B[1] + 10, B[1], fmt(maxX - minX));
    pen.dimV(A[1], B[1], A[0] - 10, A[0], fmt(maxY - minY));
  }
  frame(pen, paper, view, scale, prj, view === 'Schnitt' ? `Schnitt bei X = ${fmt(cutX)} mm` : 'Gesamtansicht');
  return { title: view, paper, width: W, height: H, scale, items: pen.items };
}

export function drawingSvg(d: Drawing): string {
  const parts = d.items.map(e => {
    const st = `stroke="#111" stroke-width="${e.w ?? 0.25}" fill="none"${e.dash ? ' stroke-dasharray="1.6 1"' : ''}`;
    if (e.t === 'line') return `<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" ${st}/>`;
    if (e.t === 'rect') return `<rect x="${e.x}" y="${e.y}" width="${e.w2}" height="${e.h}" ${st}/>`;
    if (e.t === 'circle') return `<circle cx="${e.x}" cy="${e.y}" r="${e.r}" ${st}/>`;
    const a = e.anchor === 'center' ? 'middle' : e.anchor === 'right' ? 'end' : 'start';
    return `<text x="${e.x}" y="${e.y}" font-size="${e.size}" text-anchor="${a}"${e.bold ? ' font-weight="700"' : ''}${e.rot ? ` transform="rotate(${-e.rot} ${e.x} ${e.y})"` : ''}>${e.s.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${d.width} ${d.height}" width="${d.width}mm" height="${d.height}mm" font-family="Century Gothic, sans-serif"><rect width="100%" height="100%" fill="#fff"/>${parts}</svg>`;
}

export { localToWorld };
