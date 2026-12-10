import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import JSZip from 'jszip';
import type { Project } from '../core/types';
import type { SheetResult } from '../core/optimize';
import type { MaterialRun } from '../core/cutlist';
import { computeMeasures } from '../core/measures';
import { buildAllPrograms, neutralJson, neutralCsv, neutralDxf } from '../core/cam';
import type { Drawing } from './drawings';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function sheetSvg(sh: SheetResult, prj: Project, title: string, opts: { cuts?: boolean; scalePx?: number } = {}): string {
  const W = sh.length, H = sh.width;
  const byId = new Map(prj.parts.map(p => [p.id, p]));
  const parts = sh.placements.map(p => {
    const part = byId.get(p.partId);
    const fs = Math.max(14, Math.min(40, Math.min(p.w, p.h) / 5));
    const grain = part && part.grain !== 'none' ? (p.rotated ? 'v' : 'h') : '';
    const gl = grain === 'h' ? `<line x1="${p.x + 8}" y1="${p.y + p.h - 10}" x2="${p.x + Math.min(p.w - 8, 120)}" y2="${p.y + p.h - 10}" stroke="#999" stroke-width="2" marker-end="url(#ar)"/>`
      : grain === 'v' ? `<line x1="${p.x + p.w - 10}" y1="${p.y + p.h - 8}" x2="${p.x + p.w - 10}" y2="${p.y + Math.max(8, p.h - 120)}" stroke="#999" stroke-width="2" marker-end="url(#ar)"/>` : '';
    return `<g><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="#f2efe8" stroke="#111" stroke-width="2"/>
<text x="${p.x + p.w / 2}" y="${p.y + p.h / 2}" font-size="${fs * 1.4}" text-anchor="middle" dominant-baseline="middle" font-weight="700">${esc(p.label)}</text>
<text x="${p.x + p.w / 2}" y="${p.y + p.h / 2 + fs * 1.4}" font-size="${fs}" text-anchor="middle" fill="#444">${p.w.toFixed(1)} × ${p.h.toFixed(1)}</text>
${part && p.w > 250 && p.h > 120 ? `<text x="${p.x + p.w / 2}" y="${p.y + p.h / 2 - fs * 1.3}" font-size="${fs * 0.8}" text-anchor="middle" fill="#666">${esc(part.name)}</text>` : ''}${gl}</g>`;
  }).join('\n');
  const rem = sh.remnants.map(r => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="url(#hatch)" stroke="#2f7d4f" stroke-width="1.5" stroke-dasharray="8 6"/>`).join('');
  const cuts = opts.cuts !== false ? sh.cuts.map(c => `<line x1="${c.x1}" y1="${c.y1}" x2="${c.x2}" y2="${c.y2}" stroke="#b5562b" stroke-width="2.5"/><text x="${(c.x1 + c.x2) / 2 + 6}" y="${(c.y1 + c.y2) / 2 - 6}" font-size="18" fill="#b5562b">${c.order}</text>`).join('') : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -70 ${W + 40} ${H + 90}" font-family="Century Gothic, sans-serif">
<defs><pattern id="hatch" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="16" stroke="#9cc5ad" stroke-width="3"/></pattern>
<marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#999"/></marker></defs>
<text x="0" y="-30" font-size="34" font-weight="700">${esc(title)}</text>
<text x="${W}" y="-30" font-size="26" text-anchor="end">${W} × ${H} mm · Ausnutzung ${(sh.utilization * 100).toFixed(1)} %${sh.isRemnant ? ' · Restplatte' : ''}</text>
<rect x="0" y="0" width="${W}" height="${H}" fill="#fff" stroke="#111" stroke-width="3"/>${rem}${parts}${cuts}</svg>`;
}

export function cutPlanDxf(runs: MaterialRun[]): string {
  const L: string[] = ['0', 'SECTION', '2', 'ENTITIES'];
  const f = (v: number) => (Math.round(v * 1000) / 1000).toString();
  const rect = (layer: string, x: number, y: number, w: number, h: number) => { L.push('0', 'LWPOLYLINE', '8', layer, '90', '4', '70', '1'); for (const [px, py] of [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]) L.push('10', f(px), '20', f(py)); };
  const text = (layer: string, x: number, y: number, h: number, s: string) => L.push('0', 'TEXT', '8', layer, '10', f(x), '20', f(y), '30', '0', '40', f(h), '1', s);
  let oy = 0;
  for (const r of runs) for (const sh of r.result.sheets) {
    // DXF: Y nach oben → spiegeln, damit Darstellung der Vorschau entspricht
    const Y = (y: number, h = 0) => oy + sh.width - y - h;
    rect('PLATTE', 0, oy, sh.length, sh.width);
    text('TEXT', 0, oy + sh.width + 30, 30, `${r.material?.name ?? r.materialId} – Platte ${sh.index} – ${sh.length}x${sh.width}`);
    for (const p of sh.placements) { rect('BAUTEIL', p.x, Y(p.y, p.h), p.w, p.h); text('TEXT', p.x + 10, Y(p.y, p.h) + 10, 25, `${p.label} ${p.w.toFixed(1)}x${p.h.toFixed(1)}`); }
    for (const c of sh.cuts) L.push('0', 'LINE', '8', 'SCHNITT', '10', f(c.x1), '20', f(Y(c.y1)), '30', '0', '11', f(c.x2), '21', f(Y(c.y2)), '31', '0');
    for (const rm of sh.remnants) rect('REST', rm.x, Y(rm.y, rm.h), rm.w, rm.h);
    oy += sh.width + 300;
  }
  L.push('0', 'ENDSEC', '0', 'EOF');
  return L.join('\n');
}

/** Zeichnet ein SVG-ähnliches Primitivmodell direkt in jsPDF (Vektor). */
function pdfSheet(doc: jsPDF, sh: SheetResult, prj: Project, title: string) {
  const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight();
  const m = 12;
  const s = Math.min((pw - 2 * m) / sh.length, (ph - 2 * m - 26) / sh.width);
  const ox = m, oy = m + 16;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(title, m, m + 4);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
  doc.text(`${sh.length} × ${sh.width} mm · Ausnutzung ${(sh.utilization * 100).toFixed(1)} % · Schnittlänge ${(sh.cutLength / 1000).toFixed(1)} m${sh.isRemnant ? ' · Restplatte' : ''}`, m, m + 10);
  doc.setLineWidth(0.4); doc.rect(ox, oy, sh.length * s, sh.width * s);
  const byId = new Map(prj.parts.map(p => [p.id, p]));
  for (const r of sh.remnants) { doc.setDrawColor(47, 125, 79); doc.setLineDashPattern([1.5, 1], 0); doc.rect(ox + r.x * s, oy + r.y * s, r.w * s, r.h * s); doc.setLineDashPattern([], 0); }
  doc.setDrawColor(0);
  for (const p of sh.placements) {
    doc.setFillColor(242, 239, 232); doc.setLineWidth(0.25);
    doc.rect(ox + p.x * s, oy + p.y * s, p.w * s, p.h * s, 'FD');
    const cx = ox + (p.x + p.w / 2) * s, cy = oy + (p.y + p.h / 2) * s;
    const fs = Math.max(5, Math.min(11, Math.min(p.w, p.h) * s / 3));
    doc.setFontSize(fs); doc.setFont('helvetica', 'bold'); doc.text(p.label, cx, cy, { align: 'center' });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(fs * 0.7); doc.text(`${p.w.toFixed(1)} × ${p.h.toFixed(1)}`, cx, cy + fs * 0.45, { align: 'center' });
    const part = byId.get(p.partId);
    if (part && part.grain !== 'none') { doc.setDrawColor(150); if (p.rotated) doc.line(ox + (p.x + p.w) * s - 2, oy + (p.y + p.h) * s - 2, ox + (p.x + p.w) * s - 2, oy + (p.y + p.h) * s - Math.min(p.h * s - 2, 14)); else doc.line(ox + p.x * s + 2, oy + (p.y + p.h) * s - 2, ox + p.x * s + Math.min(p.w * s - 2, 14), oy + (p.y + p.h) * s - 2); doc.setDrawColor(0); }
  }
  doc.setDrawColor(181, 86, 43); doc.setLineWidth(0.35); doc.setTextColor(181, 86, 43); doc.setFontSize(5.5);
  for (const c of sh.cuts) { doc.line(ox + c.x1 * s, oy + c.y1 * s, ox + c.x2 * s, oy + c.y2 * s); doc.text(String(c.order), ox + ((c.x1 + c.x2) / 2) * s + 1, oy + ((c.y1 + c.y2) / 2) * s - 1); }
  doc.setTextColor(0); doc.setDrawColor(0);
}

export function cutPlanPdf(runs: MaterialRun[], prj: Project): Blob {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  let first = true;
  for (const r of runs) for (const sh of r.result.sheets) {
    if (!first) doc.addPage(); first = false;
    pdfSheet(doc, sh, prj, `${prj.name} – ${r.material?.name ?? r.materialId} – Platte ${sh.index}/${r.result.sheets.length}`);
  }
  // Zusammenfassung
  doc.addPage(); doc.setFontSize(12); doc.setFont('helvetica', 'bold'); doc.text('Zuschnittoptimierung – Zusammenfassung', 12, 16);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  let y = 26;
  for (const r of runs) {
    doc.text(`${r.material?.name ?? r.materialId}: ${r.result.sheetCount} Platten · Ausnutzung ${(r.result.utilization * 100).toFixed(1)} % · Verschnitt ${r.result.wasteM2.toFixed(2)} m² · Schnittlänge ${(r.result.cutLength / 1000).toFixed(1)} m · Kosten ${r.result.cost.toFixed(2)} €${r.result.unplaced.length ? ` · NICHT PLATZIERT: ${r.result.unplaced.map(u => u.label).join(', ')}` : ''}`, 12, y);
    y += 6;
  }
  doc.text(`Sägeblatt ${prj.cutSettings.kerf} mm · Besäumung ${prj.cutSettings.trim} mm · Mindestrest ${prj.cutSettings.minRemnant} mm`, 12, y + 4);
  return doc.output('blob');
}

/** Bauteiletiketten 70 × 37 mm (3 × 8 auf A4) mit QR-Code → öffnet madmax mit #teil=ID */
export async function labelsPdf(prj: Project, baseUrl: string): Promise<Blob> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const mats = new Map(prj.materials.map(m => [m.id, m]));
  const items = prj.parts.filter(p => !p.isMeshOnly).flatMap(p => Array.from({ length: p.qty }, () => p));
  let i = 0;
  for (const p of items) {
    if (i > 0 && i % 24 === 0) doc.addPage();
    const k = i % 24, col = k % 3, row = Math.floor(k / 3);
    const x = col * 70, y = 4.5 + row * 36;
    const url = `${baseUrl}#projekt=${encodeURIComponent(prj.id)}&teil=${encodeURIComponent(p.id)}`;
    const qr = await QRCode.toDataURL(url, { margin: 0, width: 220, errorCorrectionLevel: 'M' });
    doc.setDrawColor(210); doc.rect(x + 2, y + 1, 66, 33);
    doc.addImage(qr, 'PNG', x + 4, y + 4, 24, 24);
    const m = computeMeasures(p, prj.cutSettings.roundTo ?? 0);
    const carrier = p.layers.find(l => l.role === 'Träger');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text(String(p.pos), x + 31, y + 9);
    doc.setFontSize(8); doc.text(p.name.slice(0, 26), x + 31, y + 14);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7);
    doc.text(`Fertig ${p.length} × ${p.width} × ${p.thickness}`, x + 31, y + 18.5);
    doc.text(`Zuschn. ${m.cut.length.toFixed(1)} × ${m.cut.width.toFixed(1)}`, x + 31, y + 22);
    doc.text((mats.get(carrier?.materialId ?? '')?.name ?? '—').slice(0, 30), x + 31, y + 25.5);
    doc.text(`${p.group} · Faser ${p.grain === 'length' ? '↔ Länge' : p.grain === 'width' ? 'Breite' : '—'}`.slice(0, 34), x + 31, y + 29);
    doc.setFontSize(5.5); doc.setTextColor(120); doc.text(prj.name.slice(0, 50), x + 4, y + 32); doc.setTextColor(0);
    i++;
  }
  return doc.output('blob');
}

export async function camZip(prj: Project): Promise<Blob> {
  const zip = new JSZip();
  const progs = buildAllPrograms(prj);
  zip.file('LIESMICH.txt', [
    'madmax – CNC-Export (TESTEXPORT)', '',
    'Diese Dateien sind NICHT für die Produktion freigegeben.',
    'Produktionsfreigabe erfordert: passendes Maschinenprofil, gültige Werkzeugdaten,',
    'erfolgreiche Prüfung im CAM-System der Maschine und Freigabe durch den Maschinenbediener.', '',
    'Inhalt:', '  json/  – neutrale Bearbeitungsdaten je Bauteil (Werkstückkoordinaten, Aufspannungen)',
    '  dxf/   – Kontur und Bohrungen je Aufspannung auf Layern (BOHRUNG_D<Ø>_T<Tiefe>, NUT_B<Breite>_T<Tiefe>, ...)',
    '  bearbeitungen.csv – Gesamtliste', '',
    'NC-HOPS (.hop): nicht enthalten – Postprozessor ohne verifizierte Spezifikation nicht implementiert.',
  ].join('\r\n'));
  for (const p of progs) {
    zip.file(`json/${p.fileBase}.json`, neutralJson(p));
    for (const s of p.setups) zip.file(`dxf/${p.fileBase}_${s.side.replace(' ', '')}.dxf`, neutralDxf(p, s));
  }
  zip.file('bearbeitungen.csv', '﻿' + neutralCsv(progs));
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export function drawingPdf(d: Drawing): Blob {
  const fmt = d.paper.toLowerCase() as 'a4';
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: fmt });
  for (const e of d.items) {
    doc.setLineWidth(e.w ?? 0.25);
    if (e.dash) doc.setLineDashPattern([2, 1.2], 0); else doc.setLineDashPattern([], 0);
    if (e.t === 'line') doc.line(e.x1, e.y1, e.x2, e.y2);
    else if (e.t === 'rect') doc.rect(e.x, e.y, e.w2, e.h, e.fill ? 'S' : 'S');
    else if (e.t === 'circle') doc.circle(e.x, e.y, e.r, 'S');
    else if (e.t === 'text') { doc.setFontSize(e.size * 2.835); doc.setFont('helvetica', e.bold ? 'bold' : 'normal'); doc.text(e.s, e.x, e.y, { align: e.anchor ?? 'left', angle: e.rot ?? 0 }); }
  }
  return doc.output('blob');
}

export function drawingDxf(d: Drawing): string {
  const L: string[] = ['0', 'SECTION', '2', 'ENTITIES'];
  const f = (v: number) => (Math.round(v * 1000) / 1000).toString();
  const H = d.height;
  for (const e of d.items) {
    const layer = e.layer ?? '0';
    if (e.t === 'line') L.push('0', 'LINE', '8', layer, '10', f(e.x1), '20', f(H - e.y1), '30', '0', '11', f(e.x2), '21', f(H - e.y2), '31', '0');
    else if (e.t === 'rect') { L.push('0', 'LWPOLYLINE', '8', layer, '90', '4', '70', '1'); for (const [x, y] of [[e.x, e.y], [e.x + e.w2, e.y], [e.x + e.w2, e.y + e.h], [e.x, e.y + e.h]]) L.push('10', f(x), '20', f(H - y)); }
    else if (e.t === 'circle') L.push('0', 'CIRCLE', '8', layer, '10', f(e.x), '20', f(H - e.y), '30', '0', '40', f(e.r));
    else if (e.t === 'text') L.push('0', 'TEXT', '8', layer, '10', f(e.x), '20', f(H - e.y), '30', '0', '40', f(e.size), '1', e.s);
  }
  L.push('0', 'ENDSEC', '0', 'EOF');
  return L.join('\n');
}
