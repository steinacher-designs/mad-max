import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { sampleProject } from '../src/core/project';
import { runOptimization } from '../src/core/cutlist';
import { buildWorkbook } from '../src/io/xlsx';
import { saveProjectFile, loadProjectFile } from '../src/io/files';
import { importFile, setOcctFactory } from '../src/io/import';
import { partDrawing, assemblyDrawing, drawingSvg } from '../src/io/drawings';
import { cutPlanDxf, camZip, sheetSvg } from '../src/io/exports';
import { checkProject } from '../src/core/checks';

const require = createRequire(import.meta.url);
const fileOf = (name: string, data: string | Buffer) => ({ name, arrayBuffer: async () => { const b = typeof data === 'string' ? Buffer.from(data) : data; return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; } });

beforeAll(() => { const occt = require('occt-import-js'); setOcctFactory(() => occt()); });

describe('Excel-Export', () => {
  it('erzeugt echte XLSX mit 10 Blättern, Kopfzeile fixiert, Filter, Summen', async () => {
    const prj = sampleProject();
    const buf = await buildWorkbook(prj, runOptimization(prj));
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as ArrayBuffer);
    expect(wb.worksheets.map(w => w.name)).toEqual(['Gesamtzuschnittliste', 'Plattenwerkstoffe', 'Massivholz', 'Furnierbedarf', 'Kantenbedarf', 'Beschlagsliste', 'Verbindungsmittel', 'CNC-Übersicht', 'Materialkosten', 'Projektübersicht']);
    const ws = wb.getWorksheet('Gesamtzuschnittliste')!;
    expect(ws.getRow(1).getCell(1).value).toBe('Pos.');
    expect(ws.views[0].state).toBe('frozen');
    expect(ws.autoFilter).toBeTruthy();
    expect(ws.getRow(1).font?.name).toBe('Century Gothic');
    const last = ws.getRow(ws.rowCount);
    expect(last.getCell(1).value).toBe('Summe');
    expect(String((last.getCell(4).value as any).formula)).toMatch(/SUBTOTAL/);
    const header = (ws.getRow(1).values as any[]).filter(Boolean);
    for (const h of ['Fertig L', 'Zuschnitt L', 'Kante vorne', 'Kante rechts', 'CNC-Datei', 'Volumen m³']) expect(header).toContain(h);
  });
});

describe('Projektspeicherung', () => {
  it('Speichern und Wiederherstellen ist verlustfrei (inkl. Original und Plänen)', async () => {
    const prj = sampleProject();
    prj.original = { fileName: 'modell.obj', format: 'OBJ', dataBase64: Buffer.from('o test\nv 0 0 0\n').toString('base64'), importedAt: '2026-01-01', meshes: [] };
    prj.plans.push({ id: 'pl1', name: 'plan.png', mime: 'image/png', kind: 'Ansicht', dataUrl: 'data:image/png;base64,' + Buffer.from([137, 80, 78, 71]).toString('base64'), assignedTo: [prj.parts[0].id] });
    const blob = await saveProjectFile(prj);
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    expect(Object.keys(zip.files)).toContain('original/modell.obj');
    const back = await loadProjectFile(blob);
    expect(back).toEqual(prj);
  });
});

describe('Geometrieimport & Bauteilerkennung', () => {
  const box = (name: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, off: number) => {
    const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    const f = [[1, 4, 3, 2], [5, 6, 7, 8], [1, 2, 6, 5], [2, 3, 7, 6], [3, 4, 8, 7], [4, 1, 5, 8]];
    return `o ${name}\n` + v.map(p => `v ${p.join(' ')}`).join('\n') + '\n' + f.map(q => 'f ' + q.map(i => i + off).join(' ')).join('\n') + '\n';
  };
  it('OBJ: Quader werden als Plattenbauteile erkannt, Maße in mm', async () => {
    const obj = box('Seite', 0, 0, 0, 19, 450, 720, 0) + box('Boden', 19, 0, 0, 781, 450, 19, 8);
    const r = await importFile(fileOf('k.obj', obj), { unit: 1, yUp: false, recognize: true });
    expect(r.parts.length).toBe(2);
    const seite = r.parts.find(p => p.name === 'Seite')!;
    expect([seite.length, seite.width, seite.thickness]).toEqual([720, 450, 19]);
    expect(seite.kind).toBe('Seitenwand');
    expect(seite.kindConfirmed).toBe(true); // Typ aus Name „Seite“
    const boden = r.parts.find(p => p.name === 'Boden')!;
    expect(boden.kind).toBe('Boden');
    expect(r.original!.dataBase64.length).toBeGreaterThan(10);
  });
  it('OBJ in Metern mit Y oben wird korrekt umgerechnet', async () => {
    const obj = box('Platte', 0, 0, 0, 0.8, 0.019, 0.4, 0);
    const r = await importFile(fileOf('m.obj', obj), { unit: 1000, yUp: true, recognize: true });
    const p = r.parts[0];
    expect([p.length, p.width, p.thickness]).toEqual([800, 400, 19]);
  });
  it('STL: Freiform wird als 3D-Freiformteil mit Volumen und Rohling übernommen', async () => {
    // Tetraeder
    const tri = (a: number[], b: number[], c: number[]) => `facet normal 0 0 0\nouter loop\nvertex ${a.join(' ')}\nvertex ${b.join(' ')}\nvertex ${c.join(' ')}\nendloop\nendfacet\n`;
    const A = [0, 0, 0], B = [100, 0, 0], C = [0, 100, 0], D = [0, 0, 100];
    const stl = `solid t\n${tri(A, C, B)}${tri(A, B, D)}${tri(A, D, C)}${tri(B, C, D)}endsolid t\n`;
    const r = await importFile(fileOf('t.stl', stl), { unit: 1, yUp: false, recognize: true });
    const p = r.parts[0];
    expect(p.freeformMeshId).toBeTruthy();
    expect(p.volume!).toBeCloseTo(100 ** 3 / 6, 0);
    expect(p.isMeshOnly).toBeFalsy();
  });
  it('OBJ: gedrehter Quader (30°) wird mit richtigen Maßen erkannt', async () => {
    const c = Math.cos(Math.PI / 6), sn = Math.sin(Math.PI / 6);
    const P = (x: number, y: number, z: number) => [x * c - y * sn + 500, x * sn + y * c + 200, z];
    const v = [[0, 0, 0], [800, 0, 0], [800, 400, 0], [0, 400, 0], [0, 0, 19], [800, 0, 19], [800, 400, 19], [0, 400, 19]].map(q => P(q[0], q[1], q[2]));
    const f = [[1, 4, 3, 2], [5, 6, 7, 8], [1, 2, 6, 5], [2, 3, 7, 6], [3, 4, 8, 7], [4, 1, 5, 8]];
    const obj = 'o Gedreht\n' + v.map(q => `v ${q.join(' ')}`).join('\n') + '\n' + f.map(q => 'f ' + q.join(' ')).join('\n') + '\n';
    const r = await importFile(fileOf('rot.obj', obj), { unit: 1, yUp: false, recognize: true });
    const p = r.parts[0];
    expect([p.length, p.width, p.thickness]).toEqual([800, 400, 19]);
    expect(p.outline).toBeUndefined(); expect(p.freeformMeshId).toBeUndefined();
  });
  it('OBJ: Platte mit Freiform-Umriss und Ausschnitt → Konturplatte + CNC-Kontur', async () => {
    // L-förmige 19-mm-Platte mit rechteckigem Ausschnitt, als Prisma trianguliert
    const outer: [number, number][] = [[0, 0], [600, 0], [600, 200], [250, 200], [250, 500], [0, 500]];
    const hole: [number, number][] = [[50, 50], [150, 50], [150, 120], [50, 120]];
    const T3 = await import('three');
    const shape = new T3.Shape(outer.map(([x, y]) => new T3.Vector2(x, y)));
    shape.holes.push(new T3.Path(hole.map(([x, y]) => new T3.Vector2(x, y))));
    const g = new T3.ExtrudeGeometry(shape, { depth: 19, bevelEnabled: false }).toNonIndexed();
    const pos = g.getAttribute('position');
    let txt = 'o Kontur\n';
    for (let i = 0; i < pos.count; i++) txt += `v ${pos.getX(i)} ${pos.getY(i)} ${pos.getZ(i)}\n`;
    for (let i = 0; i < pos.count; i += 3) txt += `f ${i + 1} ${i + 2} ${i + 3}\n`;
    const r = await importFile(fileOf('k.obj', txt), { unit: 1, yUp: false, recognize: true });
    const p = r.parts[0];
    expect(p.outline).toBeTruthy();
    expect(p.thickness).toBeCloseTo(19, 2);
    expect(p.holes!.length).toBe(1);
    const { area } = await import('../src/core/freeform');
    expect(Math.abs(area(p.outline!))).toBeCloseTo(600 * 200 + 250 * 300, 0);
    const { buildCamProgram } = await import('../src/core/cam');
    const prog = buildCamProgram(p);
    const k = prog.setups.flatMap(s2 => s2.ops).filter(o => o.type === 'Kontur');
    expect(k.length).toBe(2);
    expect(k.some(o => o.purpose.includes('Außen'))).toBe(true);
  });
  it('STEP über Open CASCADE (10 mm Würfel)', async () => {
    const buf = readFileSync('node_modules/occt-import-js/test/testfiles/cube-10x10mm/Cube 10x10.stp');
    const r = await importFile(fileOf('cube.stp', buf), { unit: 1, yUp: false, recognize: true });
    expect(r.meshes.length).toBeGreaterThan(0);
    const p = r.parts[0];
    expect(p.length).toBeCloseTo(10, 1); expect(p.thickness).toBeCloseTo(10, 1);
  });
  it('IGES über Open CASCADE', async () => {
    const buf = readFileSync('node_modules/occt-import-js/test/testfiles/cube-10x10mm/Cube 10x10.igs');
    const r = await importFile(fileOf('cube.igs', buf), { unit: 1, yUp: false, recognize: true });
    expect(r.meshes.length).toBeGreaterThan(0);
  });
  it('DXF: 3DFACE-Körper je Layer', async () => {
    const face = (pts: number[][]) => ['0', '3DFACE', '8', 'KORPUS', ...pts.flatMap((p, i) => [`1${i}`, String(p[0]), `2${i}`, String(p[1]), `3${i}`, String(p[2])])].join('\n');
    const dxf = ['0', 'SECTION', '2', 'ENTITIES', face([[0, 0, 0], [100, 0, 0], [100, 100, 0], [0, 100, 0]]), '0', 'ENDSEC', '0', 'EOF'].join('\n');
    const r = await importFile(fileOf('a.dxf', dxf), { unit: 1, yUp: false, recognize: false });
    expect(r.meshes.length).toBe(1);
    expect(r.meshes[0].name).toBe('KORPUS');
    expect(r.meshes[0].positions.length).toBe(18);
  });
  it('DWG wird ehrlich abgelehnt', async () => {
    await expect(importFile(fileOf('a.dwg', 'x'), { unit: 1, yUp: false, recognize: true })).rejects.toThrow(/DWG/);
  });
});

describe('Zeichnungen & Plan-Exporte', () => {
  const prj = sampleProject();
  it('Einzelteilzeichnung enthält Bohrungen und Bemaßung', () => {
    const side = prj.parts.find(p => p.name === 'Seitenwand links')!;
    const d = partDrawing(prj, side, 'A3');
    expect(d.items.filter(i => i.t === 'circle').length).toBeGreaterThan(20);
    expect(drawingSvg(d)).toContain('720');
    expect([1, 2, 5, 10]).toContain(d.scale);
  });
  it('Gesamtansichten', () => {
    for (const v of ['Vorderansicht', 'Seitenansicht', 'Draufsicht', 'Axonometrie', 'Explosionszeichnung', 'Schnitt'] as const) {
      const d = assemblyDrawing(prj, v, 'A3');
      expect(d.items.length).toBeGreaterThan(50);
    }
  });
  it('Zuschnittplan DXF/SVG und CNC-ZIP', async () => {
    const runs = runOptimization(prj);
    const dxf = cutPlanDxf(runs);
    expect(dxf).toMatch(/LWPOLYLINE/); expect(dxf.trim().endsWith('EOF')).toBe(true);
    expect(sheetSvg(runs[0].result.sheets[0], prj, 'x')).toMatch(/^<svg/);
    const zip = await JSZip.loadAsync(await (await camZip(prj)).arrayBuffer());
    const names = Object.keys(zip.files);
    expect(names.some(n => n.startsWith('json/P'))).toBe(true);
    expect(names.some(n => n.endsWith('.hop'))).toBe(false);
    expect(await zip.file('LIESMICH.txt')!.async('string')).toMatch(/TESTEXPORT/);
  });
  it('Beispiel hat nach Export unveränderte Prüfung', () => {
    expect(checkProject(prj).filter(i => i.severity === 'Fehler')).toEqual([]);
  });
});

describe('Namen & Beschläge aus Import', async () => {
  const { fixText, kindFromName } = await import('../src/io/import');
  it('repariert Latin-1-gelesene UTF-8-Namen', () => {
    expect(fixText('FlÃ¼gel')).toBe('Flügel');
    expect(fixText('Drehtür')).toBe('Drehtür');
  });
  it('erkennt Typ aus deutschem Bauteilnamen', () => {
    expect(kindFromName('Zarge links Fach 1 Lade 1')).toBe('Ladenseite');
    expect(kindFromName('Ladenfront Fach 2 Lade 3')).toBe('Ladenfront');
    expect(kindFromName('Drehtür Flügel unten')).toBe('Tür');
    expect(kindFromName('Vollauszug li Fach 1 Lade 1')).toBe('Beschlag');
    expect(kindFromName('Stellfuss 07')).toBe('Beschlag');
    expect(kindFromName('Korpusboden Fach 3')).toBe('Boden');
    expect(kindFromName('Fachboden S32 oben Fach 3')).toBe('Fachboden');
    expect(kindFromName('Ladenboden Fach 1 Lade 2')).toBe('Ladenboden');
  });
});
