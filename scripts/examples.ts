// Erzeugt die Beispieldateien unter examples/ aus dem Beispielprojekt.
import { writeFileSync, mkdirSync } from 'node:fs';
import JSZip from 'jszip';
import { sampleProject } from '../src/core/project';
import { runOptimization, runLinear } from '../src/core/cutlist';
import { buildWorkbook } from '../src/io/xlsx';
import { saveProjectFile } from '../src/io/files';
import { cutPlanPdf, cutPlanDxf, sheetSvg, camZip, labelsPdf, drawingPdf } from '../src/io/exports';
import { partDrawing, assemblyDrawing, drawingSvg } from '../src/io/drawings';
import { neutralCsv, buildAllPrograms } from '../src/core/cam';
import { checkProject } from '../src/core/checks';
import { verkaufspultProject } from '../src/core/verkaufspult';

const out = 'examples';
mkdirSync(`${out}/zuschnittplaene`, { recursive: true });
mkdirSync(`${out}/zeichnungen`, { recursive: true });
const buf = async (b: Blob) => Buffer.from(await b.arrayBuffer());
const prj = sampleProject();
const runs = runOptimization(prj, 'saw');
writeFileSync(`${out}/Sideboard-Eiche.madmax`, await buf(await saveProjectFile(prj)));
writeFileSync(`${out}/Sideboard-Eiche_Zuschnittliste.xlsx`, Buffer.from(await buildWorkbook(prj, runs) as ArrayBuffer));
writeFileSync(`${out}/zuschnittplaene/Zuschnittplan.pdf`, await buf(cutPlanPdf(runs, prj)));
writeFileSync(`${out}/zuschnittplaene/Zuschnittplan.dxf`, cutPlanDxf(runs));
for (const r of runs) for (const sh of r.result.sheets) writeFileSync(`${out}/zuschnittplaene/${r.materialId}_Platte${sh.index}.svg`, sheetSvg(sh, prj, `${r.material?.name} – Platte ${sh.index}`));
const nest = runOptimization(prj, 'nest');
writeFileSync(`${out}/zuschnittplaene/Zuschnittplan_CNC-Nesting.pdf`, await buf(cutPlanPdf(nest, prj)));
writeFileSync(`${out}/CNC_Testexport_neutral.zip`, await buf(await camZip(prj)));
writeFileSync(`${out}/Bearbeitungen.csv`, '﻿' + neutralCsv(buildAllPrograms(prj)));
writeFileSync(`${out}/Bauteiletiketten_QR.pdf`, await buf(await labelsPdf(prj, 'https://steinacher-designs.github.io/mad-max/')));
for (const v of ['Vorderansicht', 'Seitenansicht', 'Draufsicht', 'Axonometrie', 'Explosionszeichnung', 'Schnitt'] as const) {
  const d = assemblyDrawing(prj, v, 'A3');
  writeFileSync(`${out}/zeichnungen/${v}.pdf`, await buf(drawingPdf(d)));
  writeFileSync(`${out}/zeichnungen/${v}.svg`, drawingSvg(d));
}
for (const name of ['Seitenwand links', 'Drehtür', 'Boden', 'Mittelwand', 'Ladenseite links 1']) {
  const p = prj.parts.find(x => x.name === name)!;
  const d = partDrawing(prj, p, 'A3');
  writeFileSync(`${out}/zeichnungen/Einzelteil_P${p.pos}_${name.replace(/\s/g, '_')}.pdf`, await buf(drawingPdf(d)));
  writeFileSync(`${out}/zeichnungen/Einzelteil_P${p.pos}_${name.replace(/\s/g, '_')}.svg`, drawingSvg(d));
}
writeFileSync(`${out}/Materialbibliothek.json`, JSON.stringify({ format: 'madmax-materials', materials: prj.materials }, null, 1));
const lin = runLinear(prj);
const issues = checkProject(prj);
writeFileSync(`${out}/Projektpruefung.txt`, issues.map(i => `[${i.severity}] ${i.category}: ${i.message}`).join('\n') + '\n');
console.log(`Beispiele erzeugt: ${runs.reduce((a, r) => a + r.result.sheetCount, 0)} Platten, ${lin.bars.length} Massivholzstäbe, ${issues.filter(i => i.severity === 'Fehler').length} Fehler`);
for (const r of runs) console.log(`  ${r.material?.name}: ${r.result.sheetCount} Platten, ${(r.result.utilization * 100).toFixed(1)} %`);

// Zweites Beispiel: Verkaufspult (Werkplan selbst wird nicht veröffentlicht)
const vp = verkaufspultProject();
const vruns = runOptimization(vp, 'saw');
mkdirSync(`${out}/verkaufspult`, { recursive: true });
writeFileSync(`${out}/verkaufspult/Verkaufspult.madmax`, await buf(await saveProjectFile(vp)));
writeFileSync(`${out}/verkaufspult/Verkaufspult_Zuschnittliste.xlsx`, Buffer.from(await buildWorkbook(vp, vruns) as ArrayBuffer));
writeFileSync(`${out}/verkaufspult/Verkaufspult_Zuschnittplan.pdf`, await buf(cutPlanPdf(vruns, vp)));
for (const v of ['Vorderansicht', 'Draufsicht', 'Axonometrie', 'Explosionszeichnung'] as const) writeFileSync(`${out}/verkaufspult/${v}.pdf`, await buf(drawingPdf(assemblyDrawing(vp, v, 'A3'))));
writeFileSync(`${out}/verkaufspult/CNC_Testexport.zip`, await buf(await camZip(vp)));
console.log(`Verkaufspult: ${vp.parts.length} Teile, ${vruns.reduce((a, r) => a + r.result.sheetCount, 0)} Platten, Fehler: ${checkProject(vp).filter(i => i.severity === 'Fehler').length}`);
