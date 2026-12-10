import { hardwarePriceByName } from '../core/hardware';
import ExcelJS from 'exceljs';
import type { Project } from '../core/types';
import { buildCutRows } from '../core/cutlist';
import { materialNeeds, computeMeasures } from '../core/measures';
import { buildAllPrograms } from '../core/cam';
import type { MaterialRun } from '../core/cutlist';

const FONT = 'Century Gothic';
const thin = { style: 'thin' as const, color: { argb: 'FFBFBFBF' } };

function sheet(wb: ExcelJS.Workbook, name: string, cols: { header: string; key: string; width: number; fmt?: string }[], rows: Record<string, unknown>[], sums: string[] = []) {
  const ws = wb.addWorksheet(name, {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 } },
    headerFooter: { oddHeader: `&L&"${FONT},Bold"madmax&C&"${FONT}"${name}&R&"${FONT}"&D`, oddFooter: `&L&"${FONT}"&F&R&"${FONT}"Seite &P / &N` },
  });
  ws.columns = cols.map(c => ({ header: c.header, key: c.key, width: c.width, style: { font: { name: FONT, size: 9 }, numFmt: c.fmt } }));
  for (const r of rows) ws.addRow(r);
  const head = ws.getRow(1);
  head.font = { name: FONT, size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF111111' } };
  head.alignment = { vertical: 'middle', wrapText: true };
  head.height = 28;
  ws.eachRow((row, i) => {
    row.eachCell({ includeEmpty: true }, c => { c.border = { bottom: thin }; if (i > 1) c.alignment = { vertical: 'top', wrapText: true }; });
  });
  if (rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: cols.length } };
  if (sums.length && rows.length) {
    const r = ws.addRow({});
    r.getCell(1).value = 'Summe';
    for (const k of sums) {
      const idx = cols.findIndex(c => c.key === k) + 1;
      const L = ws.getColumn(idx).letter;
      r.getCell(idx).value = { formula: `SUBTOTAL(9,${L}2:${L}${rows.length + 1})` };
    }
    r.font = { name: FONT, size: 9, bold: true };
    r.eachCell({ includeEmpty: true }, c => (c.border = { top: { style: 'medium', color: { argb: 'FF000000' } } }));
  }
  ws.pageSetup.printTitlesRow = '1:1';
  return ws;
}

/** Beschlagsteile aus dem 3D-Import (z. B. Vollauszüge, Stellfüße) nach Bezeichnung zusammengefasst */
function importedHardware(prj: Project) {
  const m = new Map<string, { name: string; qty: number; pos: number[] }>();
  for (const p of prj.parts) {
    if (p.kind !== 'Beschlag' && p.kind !== 'Metallteil') continue;
    const key = p.name.replace(/\s*(\d+|li|re|links|rechts|z\d+)\b/gi, '').replace(/\s+(Fach|Lade).*$/i, '').trim() || p.name;
    const e = m.get(key) ?? { name: key, qty: 0, pos: [] };
    e.qty += p.qty; e.pos.push(p.pos); m.set(key, e);
  }
  return [...m.values()].map(e => { const price = hardwarePriceByName(e.name); return { name: e.name, type: 'aus 3D-Modell', man: '—', art: '—', part: `Pos. ${e.pos.slice(0, 8).join(', ')}${e.pos.length > 8 ? ' …' : ''}`, qty: e.qty, ops: 0, price: price ?? null, sum: price ? price * e.qty : null, st: 'Geometrie importiert' }; });
}

export async function buildWorkbook(prj: Project, runs: MaterialRun[]): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'madmax'; wb.created = new Date();
  const mats = new Map(prj.materials.map(m => [m.id, m]));
  const rows = buildCutRows(prj, true);
  const mm = '0.0', m2 = '0.000', eur = '#,##0.00 "€"';

  const cutCols = [
    { header: 'Pos.', key: 'pos', width: 8 }, { header: 'Baugruppe', key: 'group', width: 14 }, { header: 'Bauteil', key: 'name', width: 22 },
    { header: 'Stk.', key: 'qty', width: 6 }, { header: 'Material', key: 'material', width: 24 }, { header: 'Trägermaterial', key: 'carrier', width: 20 },
    { header: 'Furnier', key: 'veneer', width: 22 },
    { header: 'Fertig L', key: 'fL', width: 9, fmt: mm }, { header: 'Fertig B', key: 'fW', width: 9, fmt: mm }, { header: 'Fertig S', key: 'fT', width: 8, fmt: mm },
    { header: 'Zuschnitt L', key: 'cL', width: 10, fmt: mm }, { header: 'Zuschnitt B', key: 'cW', width: 10, fmt: mm }, { header: 'Zuschnitt S', key: 'cT', width: 9, fmt: mm },
    { header: 'Faser', key: 'grain', width: 8 },
    { header: 'Kante vorne', key: 'eF', width: 18 }, { header: 'Kante hinten', key: 'eB', width: 18 }, { header: 'Kante links', key: 'eL', width: 18 }, { header: 'Kante rechts', key: 'eR', width: 18 },
    { header: 'Oberfläche', key: 'surface', width: 16 }, { header: 'Fläche m²', key: 'area', width: 9, fmt: m2 }, { header: 'Volumen m³', key: 'volume', width: 10, fmt: '0.0000' },
    { header: 'CNC-Datei', key: 'cnc', width: 24 }, { header: 'Bemerkungen', key: 'notes', width: 30 },
  ];
  const flat = (r: typeof rows[number]) => ({ ...r, eF: r.edges.front, eB: r.edges.back, eL: r.edges.left, eR: r.edges.right });
  sheet(wb, 'Gesamtzuschnittliste', cutCols, rows.map(flat), ['qty', 'area', 'volume']);
  sheet(wb, 'Plattenwerkstoffe', cutCols, rows.filter(r => mats.get(r.carrierId)?.category === 'Holzwerkstoff').map(flat), ['qty', 'area', 'volume']);
  sheet(wb, 'Massivholz', cutCols, rows.filter(r => mats.get(r.carrierId)?.category === 'Massivholz').map(flat), ['qty', 'volume']);

  const needs = materialNeeds(prj.parts, mats);
  const needRow = (n: typeof needs[number]) => ({ material: mats.get(n.materialId)?.name ?? n.materialId, kind: n.kind, area: n.areaM2, len: n.lengthM, vol: n.volumeM3, pcs: n.pieces, cost: n.cost, verified: mats.get(n.materialId)?.verified ? 'ja' : 'Vorlage' });
  const needCols = [{ header: 'Material', key: 'material', width: 34 }, { header: 'Art', key: 'kind', width: 12 }, { header: 'Fläche m²', key: 'area', width: 11, fmt: m2 }, { header: 'Länge lfm', key: 'len', width: 11, fmt: '0.00' }, { header: 'Volumen m³', key: 'vol', width: 11, fmt: '0.0000' }, { header: 'Stück', key: 'pcs', width: 8 }, { header: 'Kosten', key: 'cost', width: 12, fmt: eur }, { header: 'Daten', key: 'verified', width: 10 }];
  sheet(wb, 'Furnierbedarf', needCols, needs.filter(n => n.kind === 'Furnier').map(needRow), ['area', 'cost']);
  const edgeRows: Record<string, unknown>[] = [];
  for (const p of prj.parts) for (const k of ['front', 'back', 'left', 'right'] as const) {
    const e = p.edges[k]; if (e.type === 'keine') continue;
    edgeRows.push({ pos: p.pos, name: p.name, edge: { front: 'vorne', back: 'hinten', left: 'links', right: 'rechts' }[k], type: e.type, material: mats.get(e.materialId ?? '')?.name ?? '—', t: e.thickness, len: ((k === 'front' || k === 'back' ? p.length : p.width) + 40) / 1000 * p.qty, qty: p.qty });
  }
  sheet(wb, 'Kantenbedarf', [{ header: 'Pos.', key: 'pos', width: 6 }, { header: 'Bauteil', key: 'name', width: 24 }, { header: 'Kante', key: 'edge', width: 8 }, { header: 'Art', key: 'type', width: 18 }, { header: 'Material', key: 'material', width: 30 }, { header: 'Stärke', key: 't', width: 8, fmt: mm }, { header: 'Länge lfm (inkl. 40 mm)', key: 'len', width: 14, fmt: '0.00' }, { header: 'Stk.', key: 'qty', width: 6 }], edgeRows, ['len']);
  const byId = new Map(prj.parts.map(p => [p.id, p]));
  const hwRows: Record<string, unknown>[] = [...prj.hardware.map(h => ({ name: h.name, type: h.type, man: h.manufacturer ?? '—', art: h.articleNo ?? '—', part: `${byId.get(h.partId)?.pos}. ${byId.get(h.partId)?.name}`, qty: h.qty, ops: h.opIds.length, price: h.pricePerPiece ?? null, sum: h.pricePerPiece ? h.pricePerPiece * h.qty : null, st: h.verified ? 'verifiziert' : 'Vorlage – nicht verifiziert' })), ...importedHardware(prj)];
  sheet(wb, 'Beschlagsliste', [{ header: 'Beschlag', key: 'name', width: 36 }, { header: 'Typ', key: 'type', width: 18 }, { header: 'Hersteller', key: 'man', width: 14 }, { header: 'Art.-Nr.', key: 'art', width: 14 }, { header: 'Bauteil', key: 'part', width: 26 }, { header: 'Stk.', key: 'qty', width: 6 }, { header: 'Bohrungen', key: 'ops', width: 10 }, { header: 'Ø-Preis/Stk.', key: 'price', width: 12, fmt: eur }, { header: 'Summe', key: 'sum', width: 12, fmt: eur }, { header: 'Status', key: 'st', width: 22 }],
    hwRows, ['qty', 'sum']);
  sheet(wb, 'Verbindungsmittel', [{ header: 'Verbindung', key: 'type', width: 18 }, { header: 'Teil A (Fläche)', key: 'a', width: 26 }, { header: 'Teil B (Kante)', key: 'b', width: 26 }, { header: 'Anzahl', key: 'n', width: 8 }, { header: 'Ø / Stärke', key: 'd', width: 10 }, { header: 'Länge', key: 'l', width: 8 }, { header: 'Tiefe A', key: 'da', width: 8 }, { header: 'Tiefe B', key: 'db', width: 8 }, { header: 'Leim', key: 'glue', width: 10 }, { header: 'Produktionsfähig', key: 'ready', width: 14 }],
    prj.joints.map(j => ({ type: j.type, a: `${byId.get(j.partA)?.pos}. ${byId.get(j.partA)?.name}`, b: `${byId.get(j.partB)?.pos}. ${byId.get(j.partB)?.name}`, n: j.params.count, d: j.params.diameter, l: j.params.length, da: j.params.depthA, db: j.params.depthB, glue: j.params.glue, ready: j.productionReady ? 'ja' : 'nein' })), ['n']);
  const progs = buildAllPrograms(prj);
  sheet(wb, 'CNC-Übersicht', [{ header: 'Pos.', key: 'pos', width: 6 }, { header: 'Bauteil', key: 'name', width: 26 }, { header: 'Datei', key: 'file', width: 28 }, { header: 'Aufspannungen', key: 'su', width: 12 }, { header: 'Bearbeitungen', key: 'ops', width: 12 }, { header: 'Werkzeug fehlt', key: 'miss', width: 12 }, { header: 'Status', key: 'st', width: 26 }],
    progs.map(p => { const ops = p.setups.flatMap(s => s.ops); return { pos: p.pos, name: p.name, file: p.fileBase, su: p.setups.length, ops: ops.length, miss: ops.filter(o => o.status !== 'ok').length, st: 'TESTEXPORT – nicht freigegeben' }; }), ['ops']);
  const costRows = needs.map(needRow);
  for (const r of runs) costRows.push({ material: `${r.material?.name ?? r.materialId} – Platten lt. Optimierung`, kind: 'Platte' as const, area: r.result.sheets.reduce((t, s) => t + s.length * s.width / 1e6, 0), len: 0, vol: 0, pcs: r.result.sheetCount, cost: r.result.cost, verified: '' });
  for (const h of hwRows) if (h.sum) costRows.push({ material: `Beschlag: ${h.name}`, kind: 'Beschlag' as never, area: 0, len: 0, vol: 0, pcs: h.qty as number, cost: h.sum as number, verified: 'Ø-Preis' });
  sheet(wb, 'Materialkosten', needCols, costRows, ['cost']);

  const ws = wb.addWorksheet('Projektübersicht', { pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true } });
  ws.columns = [{ width: 30 }, { width: 50 }];
  const info: [string, string | number][] = [
    ['Projekt', prj.name], ['Kunde', prj.client], ['Bearbeiter', prj.author], ['Erstellt', new Date(prj.createdAt).toLocaleString('de-AT')], ['Exportiert', new Date().toLocaleString('de-AT')],
    ['Bauteile (Stück)', prj.parts.filter(p => !p.isMeshOnly).reduce((s, p) => s + p.qty, 0)], ['Zuschnittpositionen', rows.length], ['Verbindungen', prj.joints.length], ['Beschläge', prj.hardware.reduce((s, h) => s + h.qty, 0)],
    ['Bearbeitungen gesamt', prj.parts.reduce((s, p) => s + p.ops.length, 0)], ['Rohplatten lt. Optimierung', runs.reduce((s, r) => s + r.result.sheetCount, 0)],
    ['Gesamtfläche Fertigmaß m²', Number(prj.parts.reduce((s, p) => s + computeMeasures(p).finish.length * computeMeasures(p).finish.width / 1e6 * p.qty, 0).toFixed(3))],
    ['Hinweis', 'Materialdaten sind Vorlagen (nicht verifiziert). CNC-Daten sind Testexporte.'],
  ];
  ws.addRow(['madmax – Projektübersicht']).font = { name: FONT, size: 14, bold: true };
  ws.addRow([]);
  for (const [k, v] of info) { const r = ws.addRow([k, v]); r.font = { name: FONT, size: 10 }; r.getCell(1).font = { name: FONT, size: 10, bold: true }; r.eachCell(c => (c.border = { bottom: thin })); }
  // Projektübersicht als erstes Blatt? Reihenfolge laut Vorgabe: zuletzt.
  return wb.xlsx.writeBuffer() as Promise<ArrayBuffer>;
}
