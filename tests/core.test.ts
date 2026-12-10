import { describe, it, expect } from 'vitest';
import { localToWorld, worldToLocal, isOrthonormal, partAABB } from '../src/core/geom';
import { computeMeasures, materialNeeds, totalLayerThickness } from '../src/core/measures';
import { sampleProject, makePart, singleLayer, edge, rebuildOps, emptyProject, addJoint, veneered } from '../src/core/project';
import { findContact, distribute, generateJointOps } from '../src/core/joints';
import { optimizePanelSaw, optimizeNesting, validateSheet, optimizeLinear, type CutItem } from '../src/core/optimize';
import { checkProject } from '../src/core/checks';
import { buildCamProgram, toWorkpiece, neutralCsv, buildAllPrograms } from '../src/core/cam';
import { buildCutRows, runOptimization } from '../src/core/cutlist';
import type { Frame, Vec3 } from '../src/core/types';

const X: Vec3 = [1, 0, 0], Y: Vec3 = [0, 1, 0], Z: Vec3 = [0, 0, 1];

describe('Maßeinheiten & Koordinatentransformation', () => {
  const f: Frame = { origin: [100, 200, 300], x: Z, y: Y, z: [-1, 0, 0] };
  it('Rahmen ist orthonormal und rechtshändig', () => expect(isOrthonormal(f)).toBe(true));
  it('lokal→welt→lokal ist verlustfrei', () => {
    for (const p of [[0, 0, 0], [720, 450, 19.2], [12.5, 37, 8]] as Vec3[]) {
      const back = worldToLocal(f, localToWorld(f, p));
      back.forEach((v, i) => expect(v).toBeCloseTo(p[i], 9));
    }
  });
  it('lokale Länge zeigt nach oben', () => expect(localToWorld(f, [720, 0, 0])).toEqual([100, 200, 1020]));
  it('AABB in mm', () => {
    const p = makePart(1, { name: 'S', group: 'K', kind: 'Seitenwand', L: 720, W: 450, T: 19.2, origin: [19.2, 0, 80], x: Z, y: Y });
    const b = partAABB(p);
    expect(b.min.map(v => +v.toFixed(6))).toEqual([0, 0, 80]);
    expect(b.max.map(v => +v.toFixed(6))).toEqual([19.2, 450, 800]);
  });
});

describe('Schichtaufbau, Kantenabzüge, Zuschnittmaße', () => {
  const p = makePart(1, {
    name: 'Tür', group: 'F', kind: 'Tür', L: 717, W: 597, T: 19.2, origin: [0, 0, 0], x: X, y: Y,
    layers: veneered('spa18', 18, 'f_eiche', 'f_gegenzug'),
    edges: { front: edge('Massivholzanleimer', 'k_anl_eiche', 5, 0), back: edge('ABS', 'k_abs2w', 2, 1), left: edge('Furnier', 'k_fu_eiche', 0.6, 1) },
    rawAllowance: 5,
  });
  const m = computeMeasures(p);
  it('Schichtsumme = 18 + 0,6 + 0,6', () => expect(totalLayerThickness(p.layers)).toBeCloseTo(19.2, 9));
  it('Bearbeitungsmaß = Fertig − Kantenstärken', () => {
    expect(m.machining.width).toBeCloseTo(597 - 5 - 2, 9);
    expect(m.machining.length).toBeCloseTo(717 - 0.6, 9);
    expect(m.machining.thickness).toBe(18);
  });
  it('Zuschnitt = Bearbeitung + Kantenzugaben', () => {
    expect(m.cut.width).toBeCloseTo(590 + 0 + 1, 9);
    expect(m.cut.length).toBeCloseTo(716.4 + 1, 9);
  });
  it('Rohmaß = Zuschnitt + 2 × Rohzugabe', () => {
    expect(m.raw.length).toBeCloseTo(717.4 + 10, 9);
    expect(m.raw.width).toBeCloseTo(591 + 10, 9);
  });
  it('Materialbedarf berücksichtigt Furnier beidseitig und Kanten', () => {
    const prj = emptyProject();
    const mats = new Map(prj.materials.map(x => [x.id, x]));
    const needs = materialNeeds([p], mats);
    const fu = needs.filter(n => n.kind === 'Furnier');
    expect(fu.length).toBe(2);
    const k = needs.find(n => n.materialId === 'k_anl_eiche')!;
    expect(k.lengthM).toBeCloseTo((717 + 40) / 1000, 9);
  });
});

describe('Verbindungsmittel & Bohrpositionen', () => {
  const side = makePart(1, { name: 'Seite', group: 'K', kind: 'Seitenwand', L: 720, W: 450, T: 19, origin: [19, 0, 0], x: Z, y: Y, layers: singleLayer('spa18', 19) });
  const bottom = makePart(2, { name: 'Boden', group: 'K', kind: 'Boden', L: 800, W: 450, T: 19, origin: [19, 0, 0], x: X, y: Y, layers: singleLayer('spa18', 19) });
  it('Kontakt wird erkannt', () => {
    const c = findContact(side, bottom)!;
    expect(c).not.toBeNull();
    expect(c.axis).toBe(0);
    expect(c.plane).toBeCloseTo(19, 6);
  });
  it('symmetrische Verteilung', () => {
    expect(distribute(450, { count: 4, edgeDistance: 50 } as any)).toEqual([50, 50 + 350 / 3, 50 + 700 / 3, 400]);
    expect(distribute(450, { count: 1, edgeDistance: 50 } as any)).toEqual([225]);
    expect(distribute(450, { count: 3, edgeDistance: 0, spacing: 32 } as any)).toEqual([193, 225, 257]);
  });
  it('Dübel erzeugen zusammengehörige Bohrungen in beiden Teilen an derselben Weltposition', () => {
    const prj = emptyProject(); prj.parts = [side, bottom];
    const j = addJoint(prj, 'Holzdübel', side.id, bottom.id);
    expect(j.partA).toBe(side.id); // Seite = Flächenteil
    const r = generateJointOps(j, side, bottom);
    expect(r.opsA.length).toBe(3); expect(r.opsB.length).toBe(3);
    for (let i = 0; i < 3; i++) {
      const a = r.opsA[i], b = r.opsB[i];
      if (a.kind !== 'drill' || b.kind !== 'drill') throw new Error();
      const wa = localToWorld(side.frame, a.at), wb = localToWorld(bottom.frame, b.at);
      wa.forEach((v, k) => expect(v).toBeCloseTo(wb[k], 6));
      expect(a.face).toBe('bottom');          // Innenfläche der linken Seite
      expect(b.face).toBe('left');            // Stirnkante des Bodens
      expect(b.at[2]).toBeCloseTo(9.5, 6);    // Mitte der Plattenstärke
      expect(a.depth).toBe(12); expect(b.depth).toBe(24);
    }
  });
  it('Prüfung erkennt Durchbohrung', () => {
    const prj = emptyProject(); prj.parts = [structuredClone(side), structuredClone(bottom)];
    const j = addJoint(prj, 'Holzdübel', prj.parts[0].id, prj.parts[1].id);
    j.params.depthA = 25;
    rebuildOps(prj);
    expect(checkProject(prj).some(i => i.category === 'Durchbohrung' && i.severity === 'Fehler')).toBe(true);
  });
  it('Prüfung erkennt zu geringe Wandstärke bei Kantenbohrung', () => {
    const prj = emptyProject(); prj.parts = [structuredClone(side), structuredClone(bottom)];
    const j = addJoint(prj, 'Holzdübel', prj.parts[0].id, prj.parts[1].id);
    j.params.diameter = 14;
    rebuildOps(prj);
    expect(checkProject(prj).some(i => i.category === 'Materialstärke')).toBe(true);
  });
});

describe('Beispielprojekt', () => {
  const prj = sampleProject();
  it('hat Bauteile, Verbindungen, Beschläge, Bearbeitungen', () => {
    expect(prj.parts.length).toBeGreaterThan(20);
    expect(prj.joints.length).toBeGreaterThan(20);
    expect(prj.parts.reduce((s, p) => s + p.ops.length, 0)).toBeGreaterThan(100);
  });
  it('keine Fehler (Kollision/Durchbohrung/Randabstand) im Beispiel', () => {
    const errs = checkProject(prj).filter(i => i.severity === 'Fehler');
    expect(errs.map(e => e.message)).toEqual([]);
  });
  it('Rückwand erzeugt Nuten in Seiten, Boden und Deckel', () => {
    const grooves = prj.parts.flatMap(p => p.ops.filter(o => o.kind === 'groove' && o.purpose === 'Nut Rückwand').map(() => p.name));
    expect(grooves.filter(n => /Seitenwand|Boden$|Deckel/.test(n)).length).toBe(4);
  });
  it('Zuschnittliste fasst identische Teile zusammen', () => {
    const rows = buildCutRows(prj, true);
    expect(rows.length).toBeLessThan(prj.parts.length);
    expect(rows.reduce((s, r) => s + r.qty, 0)).toBe(prj.parts.reduce((s, p) => s + p.qty, 0));
  });
  it('Optimierung platziert alle Teile ohne Überlappung', () => {
    const runs = runOptimization(prj, 'saw');
    for (const r of runs) {
      expect(r.result.unplaced).toEqual([]);
      for (const s of r.result.sheets) expect(validateSheet(s, prj.cutSettings.kerf, prj.cutSettings.trim)).toEqual([]);
    }
  });
});

describe('Zuschnittoptimierung', () => {
  const items: CutItem[] = Array.from({ length: 30 }, (_, i) => ({ id: 'i' + i, partId: 'p' + i, label: String(i + 1), length: 300 + (i % 5) * 120, width: 200 + (i % 3) * 90, orientation: i % 4 === 0 ? 'fixed' : 'free' }));
  const sheets = [{ id: 's', length: 2800, width: 2070, count: 10, isRemnant: false }];
  const s = { kerf: 4, trim: 10, minRemnant: 200 };
  it('Plattensäge: keine Überlappung, alle Teile, Faser eingehalten', () => {
    const r = optimizePanelSaw(items, sheets, s);
    expect(r.unplaced.length).toBe(0);
    for (const sh of r.sheets) expect(validateSheet(sh, 4, 10)).toEqual([]);
    for (const sh of r.sheets) for (const p of sh.placements) {
      const it2 = items.find(x => x.id === p.itemId)!;
      if (it2.orientation === 'fixed') { expect(p.rotated).toBe(false); expect(p.w).toBe(it2.length); }
    }
    expect(r.utilization).toBeGreaterThan(0.5);
    expect(r.cutLength).toBeGreaterThan(0);
  });
  it('Guillotine-Schnitte liegen nie in einem Bauteil', () => {
    const r = optimizePanelSaw(items, sheets, s);
    for (const sh of r.sheets) for (const c of sh.cuts) for (const p of sh.placements) {
      if (c.x1 === c.x2) { const x = c.x1; const crossesY = Math.min(c.y2, p.y + p.h) - Math.max(c.y1, p.y) > 1e-6; expect(crossesY && x > p.x + 1e-6 && x < p.x + p.w - 1e-6).toBe(false); }
      else { const y = c.y1; const crossesX = Math.min(c.x2, p.x + p.w) - Math.max(c.x1, p.x) > 1e-6; expect(crossesX && y > p.y + 1e-6 && y < p.y + p.h - 1e-6).toBe(false); }
    }
  });
  it('Nesting: keine Überlappung', () => {
    const r = optimizeNesting(items, sheets, s);
    expect(r.unplaced.length).toBe(0);
    for (const sh of r.sheets) expect(validateSheet(sh, 4, 10)).toEqual([]);
  });
  it('Überlappungsprüfung erkennt manuelle Fehlplatzierung', () => {
    const errs = validateSheet({ length: 1000, width: 1000, placements: [{ itemId: 'a', partId: 'a', label: '1', x: 10, y: 10, w: 300, h: 300, rotated: false }, { itemId: 'b', partId: 'b', label: '2', x: 200, y: 200, w: 300, h: 300, rotated: false }] }, 4, 10);
    expect(errs.length).toBe(1);
  });
  it('Zu große Teile werden nicht platziert', () => {
    const r = optimizePanelSaw([{ id: 'x', partId: 'x', label: '1', length: 3000, width: 100, orientation: 'fixed' }], sheets, s);
    expect(r.unplaced.length).toBe(1);
  });
  it('Längenzuschnitt', () => {
    const r = optimizeLinear([{ id: 'a', partId: 'a', label: '1', length: 1400 }, { id: 'b', partId: 'b', label: '2', length: 1400 }, { id: 'c', partId: 'c', label: '3', length: 900 }], [{ id: 'bohle', length: 3000, count: 5 }], 4, 20);
    expect(r.bars.length).toBe(2);
    expect(r.unplaced.length).toBe(0);
  });
});

describe('CAM', () => {
  const p = makePart(1, { name: 'Test', group: 'G', kind: 'Platte', L: 600, W: 400, T: 19, origin: [0, 0, 0], x: X, y: Y });
  it('Werkstückkoordinaten Seite 2 werden gespiegelt', () => {
    expect(toWorkpiece(p, [100, 50, 0], 'Seite 2', 'links-vorne')).toEqual([100, 350, 19]);
    expect(toWorkpiece(p, [100, 50, 19], 'Seite 1', 'rechts-hinten')).toEqual([500, 350, 19]);
  });
  it('Programm sortiert und nummeriert, Werkzeug fehlt ohne Profil', () => {
    p.ops = [
      { kind: 'drill', id: 'a', at: [100, 50, 19], face: 'top', diameter: 8, depth: 12, through: false, purpose: 'x' },
      { kind: 'drill', id: 'b', at: [0, 50, 9.5], face: 'left', diameter: 8, depth: 24, through: false, purpose: 'y' },
      { kind: 'drill', id: 'c', at: [300, 50, 0], face: 'bottom', diameter: 5, depth: 12, through: false, purpose: 'z' },
    ];
    const prog = buildCamProgram(p);
    expect(prog.setups.length).toBe(2);
    expect(prog.setups[0].ops.map(o => o.type)).toEqual(['Bohren vertikal', 'Bohren horizontal']);
    expect(prog.setups[0].ops[1].dir).toEqual([1, 0, 0]);
    expect(prog.setups[1].ops[0].dir).toEqual([0, 0, -1]);
    expect(prog.setups[0].ops.every(o => o.status === 'Werkzeug fehlt')).toBe(true);
    expect(prog.testOnly).toBe(true);
  });
  it('CSV-Export enthält alle Bearbeitungen des Beispiels', () => {
    const prj = sampleProject();
    const progs = buildAllPrograms(prj);
    const lines = neutralCsv(progs).split('\r\n').length - 1;
    expect(lines).toBe(prj.parts.reduce((s, x) => s + x.ops.length, 0));
  });
});

describe('Beispielprojekt Verkaufspult (gedrehter Flügel)', async () => {
  const { verkaufspultProject } = await import('../src/core/verkaufspult');
  const prj = verkaufspultProject();
  it('ist vollständig und fehlerfrei', () => {
    expect(prj.parts.length).toBeGreaterThan(60);
    const errs = checkProject(prj).filter(i => i.severity === 'Fehler').map(i => i.message);
    expect(errs).toEqual([]);
    const warns = checkProject(prj).filter(i => i.severity === 'Warnung').map(i => i.message);
    expect(warns.filter(w => /berühren sich nicht|Durchdringung/.test(w))).toEqual([]);
  });
  it('Dübel im gedrehten Flügel liegen in beiden Teilen an derselben Weltposition', () => {
    const fb = prj.parts.find(p => p.name === 'Flügel Boden')!;
    const fs = prj.parts.find(p => p.name === 'Flügel Seite Anfang')!;
    const j = prj.joints.find(x => x.partA === fs.id && x.partB === fb.id)!;
    const da = fs.ops.filter(o => o.jointId === j.id), db = fb.ops.filter(o => o.jointId === j.id);
    expect(da.length).toBe(5); expect(db.length).toBe(5);
    for (let i = 0; i < 5; i++) {
      const a = da[i], b = db[i];
      if (a.kind !== 'drill' || b.kind !== 'drill') throw new Error();
      const wa = localToWorld(fs.frame, a.at), wb = localToWorld(fb.frame, b.at);
      wa.forEach((v, k) => expect(v).toBeCloseTo(wb[k], 4));
    }
  });
  it('alle Teile werden zugeschnitten', () => {
    for (const r of runOptimization(prj, 'saw')) expect(r.result.unplaced.map(u => u.label)).toEqual([]);
  });
});

describe('Rundung & Ø-Preise', () => {
  it('rundet Zuschnittmaße immer auf', async () => {
    const { computeMeasures, roundUp } = await import('../src/core/measures');
    expect(roundUp(730.1, 1)).toBe(731);
    expect(roundUp(730, 1)).toBe(730);
    expect(roundUp(730.2, 0.5)).toBe(730.5);
    const prj = sampleProject();
    const p = prj.parts[0];
    const exact = computeMeasures(p), r = computeMeasures(p, 1);
    expect(r.cut.length).toBe(Math.ceil(exact.cut.length - 1e-6));
    expect(r.finish.length).toBe(exact.finish.length);
  });
  it('ergänzt Ø-Preise in alten Projekten ohne Eingetragenes zu überschreiben', async () => {
    const { syncLibrary, DEFAULT_MATERIALS } = await import('../src/core/library');
    const mats = structuredClone(DEFAULT_MATERIALS).map(m => ({ ...m, pricePerM2: undefined as number | undefined, pricePerM: undefined as number | undefined, pricePerM3: undefined as number | undefined }));
    mats.find(m => m.id === 'mdf19')!.pricePerM2 = 99;
    syncLibrary(mats);
    expect(mats.find(m => m.id === 'mdf19')!.pricePerM2).toBe(99);
    expect(mats.find(m => m.id === 'spa19')!.pricePerM2).toBeGreaterThan(0);
  });
});

describe('Optimierung mit Übergrößen', () => {
  it('übergroßes Teil blockiert die übrigen Teile nicht', async () => {
    const { optimizePanelSaw } = await import('../src/core/optimize');
    const items = [{ id: 'big', partId: 'big', label: 'XL', length: 5000, width: 900, orientation: 'fixed' as const }, { id: 'a', partId: 'a', label: 'A', length: 800, width: 400, orientation: 'free' as const }];
    const r = optimizePanelSaw(items, [{ id: 's', length: 2800, width: 2070, count: 5, isRemnant: false, price: 10 }], { kerf: 4, trim: 10, minRemnant: 200 });
    expect(r.unplaced.map(u => u.id)).toEqual(['big']);
    expect(r.sheetCount).toBe(1);
  });
});
