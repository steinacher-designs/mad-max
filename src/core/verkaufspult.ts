// Beispielprojekt 2: Verkaufspult nach Werkplan (DXF „Verkaufspult_Werkplan“), 3D-Modell in madmax.
// Hauptmaße aus dem Plan: Gesamtlänge 4100, gerader Teil 2808 + Eckbereich bis 3495 (Kundenseite),
// Tiefe 831, Höhen 80 Sockel / 750 Korpus / 40 Arbeitsplatte, schräger Flügel ≈ 15,5° (Außenkante 2233, Innenkante 1367).
// Konstruktive Details (Laden, Böden, Verbindungen) sind fachgerecht ergänzt – nicht aus dem Plan gemessen.
import type { Project, Part, Vec3 } from './types';
import { emptyProject, makePart, addJoint, addHardware, rebuildOps, singleLayer, veneered, edge, type PartInit } from './project';
import { add, scale } from './geom';

export function verkaufspultProject(): Project {
  const p = emptyProject('Verkaufspult – nach Werkplan');
  p.client = 'Werkplan Verkaufspult (DXF)';
  p.author = 'madmax';
  const parts: Part[] = [];
  p.parts = parts;
  let n = 0;
  const addP = (i: PartInit) => { const x = makePart(++n, i); parts.push(x); return x; };
  const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1];
  const S = 80, K = 750, T = 19, AP = 40, D = 812, CL = 19.2, FR = 20;
  const ZK = S + K; // 830 Oberkante Korpus
  const abs = () => edge('ABS', 'k_abs2w', 2, 1, true);
  const fu = () => edge('Furnier', 'k_fu_eiche', 0.6, 1, true);
  const mfb = () => singleLayer('mfb19w', T);
  const eiche = () => veneered('spa18', 18, 'f_eiche', 'f_gegenzug', 'o_hwo');
  const dowel = (a: Part, b: Part, count: number, ed = 50) => { const j = addJoint(p, 'Holzdübel', a.id, b.id); j.params.count = count; j.params.edgeDistance = ed; return j; };
  const groove = (a: Part, b: Part) => { const j = addJoint(p, 'Nut (eingeschoben)', a.id, b.id); j.params.offset = 0.5; return j; };
  const order: Part[] = [];

  // ---------- Korpusmodul (gerader Teil) ----------
  function carcass(x0: number, w: number, g: string, back = true) {
    const sl = addP({ name: `Seite links ${g}`, group: g, kind: 'Seitenwand', L: K, W: D, T, origin: [x0 + T, 0, S], x: Z, y: Y, layers: mfb(), edges: { front: abs() } });
    const sr = addP({ name: `Seite rechts ${g}`, group: g, kind: 'Seitenwand', L: K, W: D, T, origin: [x0 + w, 0, S], x: Z, y: Y, layers: mfb(), edges: { front: abs() } });
    const bo = addP({ name: `Boden ${g}`, group: g, kind: 'Boden', L: w - 2 * T, W: D, T, origin: [x0 + T, 0, S], x: X, y: Y, layers: mfb(), edges: { front: abs() } });
    const de = addP({ name: `Deckel ${g}`, group: g, kind: 'Deckel', L: w - 2 * T, W: D, T, origin: [x0 + T, 0, ZK - T], x: X, y: Y, layers: mfb(), edges: { front: abs() } });
    for (const s of [sl, sr]) { dowel(s, bo, 5); dowel(s, de, 5); }
    let rw: Part | undefined;
    if (back) {
      rw = addP({ name: `Rückwand ${g}`, group: g, kind: 'Rückwand', L: w - 2 * T + 20, W: K - 2 * T + 20, T: 8, origin: [x0 + T - 10, D - 12, S + T - 10], x: X, y: Z, layers: singleLayer('mdf8', 8), grain: 'none' });
      for (const q of [sl, sr, bo, de]) groove(q, rw);
    }
    order.push(bo, sl, sr, ...(rw ? [rw] : []), de);
    return { sl, sr, bo, de };
  }

  // ---------- Ladenmodul ----------
  function drawerModule(x0: number, w: number, g: string) {
    const c = carcass(x0, w, g);
    const fh = (K - 3 - 6) / 3;
    const heights = [180, 180, 150];
    for (let i = 0; i < 3; i++) {
      const z0 = S + 1.5 + i * (fh + 3);
      const nr = `${g.split(' ')[1]}.${3 - i}`;
      const lf = addP({ name: `Ladenfront ${nr}`, group: g, kind: 'Ladenfront', L: w - 3, W: fh, T: FR, origin: [x0 + 1.5, 0, z0], x: X, y: Z, layers: singleLayer('mdf20', FR), grain: 'none', notes: 'MDF lackiert, Push-to-open oder Griffmulde lt. Werkplan' });
      const bz = z0 + 25, bh = heights[i], t = 12, bx0 = x0 + T + 13, bx1 = x0 + w - T - 13;
      const gg = `Lade ${nr}`;
      const mp = () => singleLayer('mpx12', 12);
      const ls = addP({ name: `Ladenseite links ${nr}`, group: gg, kind: 'Ladenseite', L: 550, W: bh, T: t, origin: [bx0, 2, bz], x: Y, y: Z, layers: mp() });
      const rs = addP({ name: `Ladenseite rechts ${nr}`, group: gg, kind: 'Ladenseite', L: 550, W: bh, T: t, origin: [bx1 - t, 2, bz], x: Y, y: Z, layers: mp() });
      const vs = addP({ name: `Ladenvorderstück ${nr}`, group: gg, kind: 'Ladenrückwand', L: bx1 - bx0 - 2 * t, W: bh, T: t, origin: [bx0 + t, 2 + t, bz], x: X, y: Z, layers: mp() });
      const rk = addP({ name: `Ladenrückstück ${nr}`, group: gg, kind: 'Ladenrückwand', L: bx1 - bx0 - 2 * t, W: bh, T: t, origin: [bx0 + t, 552, bz], x: X, y: Z, layers: mp() });
      const lb = addP({ name: `Ladenboden ${nr}`, group: gg, kind: 'Ladenboden', L: bx1 - bx0 - 2 * t + 12, W: 550 - 2 * t + 12, T: 8, origin: [bx0 + t - 6, 2 + t - 6, bz + 10], x: X, y: Y, layers: singleLayer('mdf8', 8), grain: 'none' });
      for (const sd of [ls, rs]) for (const q of [vs, rk]) { const j = addJoint(p, 'Holzdübel', sd.id, q.id); Object.assign(j.params, { count: 2, diameter: 6, length: 30, edgeDistance: 35, depthA: 8, depthB: 22 }); }
      for (const q of [ls, rs, vs, rk]) groove(q, lb);
      const hU = bz - S + 40;
      addHardware(p, 'Schubladenführung', c.sl.id, { face: 'bottom', along: 'v', heightV: hU, frontOffset: 37, pitch: 256, holes: 2 }, `Vollauszug 550 (Vorlage) – Lade ${nr} links`);
      addHardware(p, 'Schubladenführung', c.sr.id, { face: 'top', along: 'v', heightV: hU, frontOffset: 37, pitch: 256, holes: 2 }, `Vollauszug 550 (Vorlage) – Lade ${nr} rechts`);
      addHardware(p, 'Griff', lf.id, { face: 'top', centerU: (w - 3) / 2, centerV: fh - 40, spacing: 320, along: 'u' }, 'Stangengriff BA 320 (Vorlage)');
      order.push(ls, rs, vs, rk, lb, lf);
    }
    return c;
  }

  // Gerader Teil: 2 Ladenmodule + Kassenmodul + Blindeck (Kundenseite bis 3495)
  drawerModule(0, 1058, 'Modul 1');
  drawerModule(1058, 1058, 'Modul 2');
  const m3 = carcass(2116, 692, 'Modul 3 Kasse');
  for (const [i, z] of [[1, 330], [2, 580]] as const) {
    const fb = addP({ name: `Fachboden Kasse ${i}`, group: 'Modul 3 Kasse', kind: 'Fachboden', L: 692 - 2 * T - 2, W: 770, T, origin: [2116 + T + 1, 20, z], x: X, y: Y, layers: mfb(), edges: { front: abs() }, notes: 'lose auf Bodenträgern' });
    order.push(fb);
  }
  addHardware(p, 'Lochreihe', m3.sl.id, { face: 'bottom', startU: 150, endU: 600, frontOffset: 37, backOffset: 49 }, 'Lochreihe Kasse links');
  addHardware(p, 'Lochreihe', m3.sr.id, { face: 'top', startU: 150, endU: 600, frontOffset: 37, backOffset: 49 }, 'Lochreihe Kasse rechts');
  const eck = carcass(2808, 687, 'Eckmodul');
  const blende = addP({ name: 'Blende Eckmodul', group: 'Eckmodul', kind: 'Front', L: 687 - 3, W: K - 3, T: FR, origin: [2809.5, 0, S + 1.5], x: X, y: Z, layers: singleLayer('mdf20', FR), grain: 'none', notes: 'Blindeck – fest verschraubt' });
  order.push(blende);
  void eck;

  // Verkleidung Kundenseite (Eiche furniert), Endseite, Sockel, Arbeitsplatte
  const vk1 = addP({ name: 'Verkleidung Kundenseite 1', group: 'Verkleidung', kind: 'Front', L: 2116, W: ZK, T: CL, origin: [0, D + CL, 0], x: X, y: Z, layers: eiche(), edges: { front: fu(), back: fu(), left: fu(), right: fu() }, rawAllowance: 5, notes: 'Furnierbild durchlaufend mit Verkleidung 2' });
  const vk2 = addP({ name: 'Verkleidung Kundenseite 2', group: 'Verkleidung', kind: 'Front', L: 3495 - 2116, W: ZK, T: CL, origin: [2116, D + CL, 0], x: X, y: Z, layers: eiche(), edges: { front: fu(), back: fu(), left: fu(), right: fu() }, rawAllowance: 5 });
  const endL = addP({ name: 'Wange links (Sichtseite)', group: 'Verkleidung', kind: 'Seitenwand', L: D + CL + FR, W: ZK, T: CL, origin: [-CL, -FR, 0], x: Y, y: Z, layers: eiche(), edges: { front: fu(), back: fu(), left: fu(), right: fu() }, rawAllowance: 5 });
  for (const part of parts.filter(q => q.kind === 'Seitenwand' && q.frame.x[2] === 1 && q.frame.y[1] === 1 && q.group !== 'Verkleidung')) {
    const target = part.frame.origin[0] <= 2116 ? vk1 : vk2;
    dowel(target, part, 3, 120);
  }
  const sk1 = addP({ name: 'Sockelblende 1', group: 'Sockel', kind: 'Sockel', L: 1747.5, W: S, T, origin: [0, 59, 0], x: X, y: Z, layers: singleLayer('mdf19', T), grain: 'none' });
  const sk2 = addP({ name: 'Sockelblende 2', group: 'Sockel', kind: 'Sockel', L: 1747.5, W: S, T, origin: [1747.5, 59, 0], x: X, y: Z, layers: singleLayer('mdf19', T), grain: 'none' });
  const ap = addP({ name: 'Arbeitsplatte gerade', group: 'Arbeitsplatte', kind: 'Massivholzteil', L: 3495, W: D + CL + FR, T: AP, origin: [0, -FR, ZK], x: X, y: Y, layers: singleLayer('lh40e', AP), grain: 'length', notes: 'Eiche Leimholz geölt; Befestigung mit Tischplattenverbindern' });
  addHardware(p, 'Kabeldurchführung', ap.id, { face: 'top', centerU: 2460, centerV: 300, diameter: 60 }, 'Kabeldurchlass Kasse Ø60');
  order.unshift(sk1, sk2);
  order.push(vk1, vk2, endL, ap);

  // ---------- Schräger Flügel (gedrehtes Bauteilsystem) ----------
  const th = 15.5 * Math.PI / 180, sn = Math.sin(th), cs = Math.cos(th);
  const u: Vec3 = [sn, -cs, 0], v: Vec3 = [cs, sn, 0];
  const O: Vec3 = [2827, 0, 0];
  const P = (a: number, b: number, z: number): Vec3 => add(add(add(O, scale(u, a)), scale(v, b)), [0, 0, z]);
  const minusU: Vec3 = [-u[0], -u[1], 0];
  void minusU;
  const Wd = D + CL;                // 831,2 Tiefe senkrecht
  const a0 = Wd * Math.tan(th);     // Beginn, damit der Flügel den Eckbereich nicht durchdringt
  const aEnd = 1367;
  const g = 'Flügel (schräg)';
  const sideAt = (name: string, aOuter: number) => addP({ name, group: g, kind: 'Seitenwand', L: K, W: D, T, origin: P(aOuter, 0, S), x: Z, y: v, layers: mfb(), edges: { front: abs() } });
  const fs = sideAt('Flügel Seite Anfang', a0 + T);
  const fe = sideAt('Flügel Seite Ende', aEnd);
  const fm = addP({ name: 'Flügel Mittelwand', group: g, kind: 'Seitenwand', L: K - 2 * T, W: D, T, origin: P(780, 0, S + T), x: Z, y: v, layers: mfb(), edges: { front: abs() } });
  const fb = addP({ name: 'Flügel Boden', group: g, kind: 'Boden', L: aEnd - T - (a0 + T), W: D, T, origin: P(a0 + T, 0, S), x: u, y: v, layers: mfb(), edges: { front: abs() } });
  const fd = addP({ name: 'Flügel Deckel', group: g, kind: 'Deckel', L: aEnd - T - (a0 + T), W: D, T, origin: P(a0 + T, 0, ZK - T), x: u, y: v, layers: mfb(), edges: { front: abs() } });
  const f1 = addP({ name: 'Flügel Fachboden 1', group: g, kind: 'Fachboden', L: 780 - T - (a0 + T), W: 790, T, origin: P(a0 + T, 0, 445), x: u, y: v, layers: mfb(), edges: { front: abs() } });
  const f2 = addP({ name: 'Flügel Fachboden 2', group: g, kind: 'Fachboden', L: aEnd - T - 780, W: 790, T, origin: P(780, 0, 445), x: u, y: v, layers: mfb(), edges: { front: abs() } });
  for (const s of [fs, fe]) { dowel(s, fb, 5); dowel(s, fd, 5); }
  for (const q of [fb, fd]) { const j = addJoint(p, 'Lamello Classic', q.id, fm.id); j.params.count = 3; }
  dowel(fs, f1, 3); dowel(fm, f1, 3); dowel(fm, f2, 3); dowel(fe, f2, 3);
  const fvk = addP({ name: 'Flügel Verkleidung Kundenseite', group: 'Verkleidung', kind: 'Front', L: aEnd - a0, W: ZK, T: CL, origin: P(a0, Wd, 0), x: u, y: Z, layers: eiche(), edges: { front: fu(), back: fu(), left: fu(), right: fu() }, rawAllowance: 5 });
  for (const s of [fs, fe]) dowel(fvk, s, 3, 120);
  const fw = addP({ name: 'Flügel Wange (Sichtseite)', group: 'Verkleidung', kind: 'Seitenwand', L: Wd + FR, W: ZK, T: CL, origin: P(aEnd, -FR, 0), x: v, y: Z, layers: eiche(), edges: { front: fu(), back: fu(), left: fu(), right: fu() }, rawAllowance: 5 });
  const fsk = addP({ name: 'Flügel Sockelblende', group: 'Sockel', kind: 'Sockel', L: aEnd - a0, W: S, T, origin: P(a0, 59, 0), x: u, y: Z, layers: singleLayer('mdf19', T), grain: 'none' });
  const fap = addP({ name: 'Arbeitsplatte Flügel', group: 'Arbeitsplatte', kind: 'Massivholzteil', L: aEnd + CL - a0, W: Wd + FR, T: AP, origin: P(a0, -FR, ZK), x: u, y: v, layers: singleLayer('lh40e', AP), grain: 'length', notes: 'Stoß zur geraden Platte mit Arbeitsplattenverbinder' });
  order.push(fsk, fb, fs, fm, fe, f1, f2, fd, fvk, fw, fap);

  // Sockel ↔ Böden
  for (const b of parts.filter(q => q.kind === 'Boden' && q.group.startsWith('Modul'))) for (const sk of [sk1, sk2]) {
    const pen = b.frame.origin[0] < sk.frame.origin[0] + sk.length && b.frame.origin[0] + b.length > sk.frame.origin[0];
    if (pen) dowel(b, sk, 2, 80);
  }
  dowel(fb, fsk, 3, 80);

  // Plan-Orientierung: Ansicht von der Kundenseite → Laden links, Flügel rechts. Modell wurde mit Bedienseite bei Y=0
  // aufgebaut; Spiegelung in X stellt die richtige (nicht spiegelverkehrte) Anordnung her.
  mirrorX(p, 3495);
  p.machines[0].maxX = 4200; // Platzhalter: Arbeitsplatte 3495 mm – tatsächlichen Arbeitsbereich der Maschine eintragen
  rebuildOps(p);
  p.stock = [
    { id: 'st_mfb', materialId: 'mfb19w', length: 2800, width: 2070, thickness: 19, count: 10, isRemnant: false },
    { id: 'st_spa18', materialId: 'spa18', length: 2800, width: 2070, thickness: 18, count: 3, isRemnant: false },
    { id: 'st_mdf20', materialId: 'mdf20', length: 2800, width: 2070, thickness: 20, count: 3, isRemnant: false },
    { id: 'st_mdf8', materialId: 'mdf8', length: 2800, width: 2070, thickness: 8, count: 4, isRemnant: false },
    { id: 'st_mdf19', materialId: 'mdf19', length: 2800, width: 2070, thickness: 19, count: 1, isRemnant: false },
    { id: 'st_mpx', materialId: 'mpx12', length: 2500, width: 1250, thickness: 12, count: 6, isRemnant: false },
    { id: 'st_lh40', materialId: 'lh40e', length: 4100, width: 1250, thickness: 40, count: 2, isRemnant: false },
  ];
  p.assemblyOrder = [...new Set([...order, ...parts].map(x => x.id))];
  for (const part of parts) part.status = part.ops.length ? 'Bearbeitungen vollständig' : 'Konstruktion vollständig';
  p.versions.push({ at: new Date().toISOString(), note: 'Verkaufspult nach Werkplan modelliert' });
  return p;
}

/** Spiegelt alle Bauteile an der Ebene X = xMax/2 und hält die Rahmen rechtshändig (Z-Achse wird umgedreht). */
export function mirrorX(p: Project, xMax: number) {
  const M = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];
  for (const part of p.parts) {
    const f = part.frame;
    const x = M(f.x), y = M(f.y), mz = M(f.z);
    const o = M(f.origin); o[0] += xMax;
    part.frame = { origin: [o[0] + mz[0] * part.thickness, o[1] + mz[1] * part.thickness, o[2] + mz[2] * part.thickness], x, y, z: [-mz[0], -mz[1], -mz[2]] };
  }
  for (const h of p.hardware) if (h.params.face === 'top') h.params.face = 'bottom'; else if (h.params.face === 'bottom') h.params.face = 'top';
}
