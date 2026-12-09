import type { Project, Part, DrillOp, Face } from './types';
import { partAABB, aabbOverlapVolume, faceDepthExtent, obbIntersect, isWorldAligned } from './geom';
import { layerMismatch, isNonWoodPart } from './measures';
import { JOINT_DEFAULTS, generateJointOps } from './joints';
import { exposedEdges } from './exposure';

export type Severity = 'Fehler' | 'Warnung' | 'Hinweis';
export interface Issue { severity: Severity; category: string; message: string; partId?: string; jointId?: string; hardwareId?: string }

export const MIN_WALL = 3;   // Mindestwandstärke neben Bohrungen
export const MIN_EDGE = 3;   // Mindestrandabstand Bohrungsrand → Bauteilkante

/** 2D-Koordinaten der Bohrung auf ihrer Fläche + Flächenmaße */
export function faceCoords(p: Part, o: { at: [number, number, number]; face: Face }): { u: number; v: number; U: number; V: number } {
  const [x, y, z] = o.at;
  switch (o.face) {
    case 'top': case 'bottom': return { u: x, v: y, U: p.length, V: p.width };
    case 'front': case 'back': return { u: x, v: z, U: p.length, V: p.thickness };
    case 'left': case 'right': return { u: y, v: z, U: p.width, V: p.thickness };
  }
}

export function checkDrill(p: Part, d: DrillOp): Issue[] {
  const out: Issue[] = [];
  const ext = faceDepthExtent(p, d.face);
  const r = d.diameter / 2;
  const { u, v, U, V } = faceCoords(p, d);
  const tag = `Pos. ${p.pos} ${p.name}: ${d.purpose} (Ø${d.diameter})`;
  if (u < -1e-6 || v < -1e-6 || u > U + 1e-6 || v > V + 1e-6) out.push({ severity: 'Fehler', category: 'Unzulässige Bohrung', message: `${tag} liegt außerhalb des Bauteils.`, partId: p.id });
  if (!d.through && d.depth >= ext - 1e-6) out.push({ severity: 'Fehler', category: 'Durchbohrung', message: `${tag}: Tiefe ${d.depth} mm ≥ Materialstärke ${ext} mm – ungewollte Durchbohrung.`, partId: p.id });
  else if (!d.through && ext - d.depth < 2) out.push({ severity: 'Warnung', category: 'Durchbohrung', message: `${tag}: Restwandstärke nur ${(ext - d.depth).toFixed(1)} mm.`, partId: p.id });
  const edgeFace = d.face !== 'top' && d.face !== 'bottom';
  const wall = Math.min(u, U - u, v, V - v) - r;
  if (edgeFace && Math.min(v, V - v) - r < MIN_WALL) out.push({ severity: 'Fehler', category: 'Materialstärke', message: `${tag}: Wandstärke neben Bohrung ${(Math.min(v, V - v) - r).toFixed(1)} mm < ${MIN_WALL} mm.`, partId: p.id });
  else if (wall < MIN_EDGE) out.push({ severity: 'Fehler', category: 'Randabstand', message: `${tag}: Randabstand ${wall.toFixed(1)} mm < ${MIN_EDGE} mm.`, partId: p.id });
  return out;
}

export function checkProject(p: Project): Issue[] {
  const issues: Issue[] = [];
  const mats = new Map(p.materials.map(m => [m.id, m]));
  const parts = p.parts.filter(x => !x.isMeshOnly);
  const woodParts = parts.filter(x => !isNonWoodPart(x));
  for (const m of p.parts.filter(x => x.isMeshOnly)) issues.push({ severity: 'Warnung', category: 'Import', message: `${m.name}: importiertes Netz noch nicht als Bauteil definiert.`, partId: m.id });

  for (const x of woodParts) {
    const tag = `Pos. ${x.pos} ${x.name}`;
    const carrier = x.layers.find(l => l.role === 'Träger');
    if (!carrier) issues.push({ severity: 'Fehler', category: 'Material', message: `${tag}: kein Trägermaterial definiert.`, partId: x.id });
    else if (!mats.has(carrier.materialId)) issues.push({ severity: 'Fehler', category: 'Material', message: `${tag}: Material „${carrier.materialId}“ nicht in Bibliothek.`, partId: x.id });
    if (!(x.thickness > 0)) issues.push({ severity: 'Fehler', category: 'Plattenstärke', message: `${tag}: keine Plattenstärke.`, partId: x.id });
    const mm = layerMismatch(x);
    if (Math.abs(mm) > 0.05) issues.push({ severity: 'Warnung', category: 'Schichtaufbau', message: `${tag}: Schichtsumme weicht um ${mm} mm von der Fertigstärke ab.`, partId: x.id });
    if (x.length <= 0 || x.width <= 0 || x.length > 6000 || x.width > 3000 || x.thickness > 200) issues.push({ severity: 'Warnung', category: 'Maße', message: `${tag}: unplausible Maße ${x.length}×${x.width}×${x.thickness}.`, partId: x.id });
    if (!x.kindConfirmed) issues.push({ severity: 'Hinweis', category: 'Erkennung', message: `${tag}: Bauteiltyp „${x.kind}“ unsicher erkannt – bitte bestätigen.`, partId: x.id });
    const isFront = x.kind === 'Tür' || x.kind === 'Ladenfront' || x.kind === 'Front';
    const m = carrier ? mats.get(carrier.materialId) : undefined;
    const needsEdge = m?.subtype === 'Rohspanplatte' || m?.subtype === 'MFB' || m?.subtype === 'Furnierte Spanplatte';
    if (needsEdge && !x.outline && !x.freeformMeshId && x.kind !== 'Rückwand') {
      // nur frei liegende (sichtbare) Kanten brauchen eine Kante
      for (const k of exposedEdges(x, woodParts)) if (x.edges[k].type === 'keine') issues.push({ severity: 'Warnung', category: 'Kanten', message: `${tag}: freie Kante „${({ front: 'vorne', back: 'hinten', left: 'links', right: 'rechts' } as const)[k]}“ ohne Kantenbelegung (Spanplatte offen).`, partId: x.id });
    }
    for (const o of x.ops) {
      if (o.kind === 'drill') issues.push(...checkDrill(x, o));
      else if (o.kind === 'groove' || o.kind === 'pocket') {
        const ext = faceDepthExtent(x, o.face);
        if (o.depth >= ext) issues.push({ severity: 'Fehler', category: 'Fräsung', message: `${tag}: ${o.purpose} Tiefe ${o.depth} ≥ ${ext} mm – nicht ausführbar.`, partId: x.id });
      }
    }
    // überlappende Bohrungen auf gleicher Fläche
    const drills = x.ops.filter((o): o is DrillOp => o.kind === 'drill');
    for (let i = 0; i < drills.length; i++) for (let j = i + 1; j < drills.length; j++) {
      const a = drills[i], b = drills[j];
      if (a.face !== b.face) continue;
      const ca = faceCoords(x, a), cb = faceCoords(x, b);
      const d = Math.hypot(ca.u - cb.u, ca.v - cb.v);
      if (d < (a.diameter + b.diameter) / 2) issues.push({ severity: 'Fehler', category: 'Überschneidung', message: `${tag}: ${a.purpose} und ${b.purpose} überschneiden sich (Abstand ${d.toFixed(1)} mm).`, partId: x.id });
    }
    // Querbohrungen: Bohrung in Fläche trifft Bohrung aus Kante
    for (const a of drills) for (const b of drills) {
      if (a === b || a.face === b.face) continue;
      const aFace = a.face === 'top' || a.face === 'bottom';
      const bEdge = !(b.face === 'top' || b.face === 'bottom');
      if (!aFace || !bEdge) continue;
      // Endpunkt der Kantenbohrung in lokalen Koordinaten
      const dir = { front: [0, 1, 0], back: [0, -1, 0], left: [1, 0, 0], right: [-1, 0, 0] }[b.face as 'front'] as number[];
      const end = b.at.map((v, i) => v + dir[i] * b.depth);
      const zTop = a.face === 'top' ? x.thickness - a.depth : a.depth;
      const hitZ = a.face === 'top' ? b.at[2] + b.diameter / 2 > zTop : b.at[2] - b.diameter / 2 < zTop;
      const inPlane = Math.hypot(end[0] - a.at[0], end[1] - a.at[1]) < (a.diameter + b.diameter) / 2 && hitZ;
      if (inPlane) issues.push({ severity: 'Warnung', category: 'Kollision', message: `${tag}: ${b.purpose} trifft ${a.purpose}.`, partId: x.id });
    }
  }

  // Kollisionen (außer eingeschobene Nutteile)
  const grooved = new Set(p.joints.filter(j => j.type === 'Nut (eingeschoben)').map(j => [j.partA, j.partB].sort().join('|')));
  const boxes = woodParts.map(x => ({ x, b: partAABB(x) }));
  const grooveHosts = new Set(p.joints.filter(j => j.type === 'Nut (eingeschoben)').map(j => j.partA));
  const approx = (x: Part) => {
    if (x.outline || x.freeformMeshId) return true;
    if (!x.volume) return false;
    const dev = Math.abs(x.volume - x.length * x.width * x.thickness) / (x.length * x.width * x.thickness);
    return dev > (grooveHosts.has(x.id) ? 0.03 : 0.003); // Nuten im Modell erklären kleine Abweichungen
  };
  const approxCount = woodParts.filter(approx).length;
  if (approxCount) issues.push({ severity: 'Hinweis', category: 'Kollision', message: `${approxCount} Kontur-/Freiform-/Gehrungsteil(e): Kollisionsprüfung nur für Quaderteile – diese Teile bitte im 3D-Modell sichtprüfen.` });
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    if (approx(boxes[i].x) || approx(boxes[j].x)) continue;
    const bothAligned = isWorldAligned(boxes[i].x.frame) && isWorldAligned(boxes[j].x.frame);
    const v = bothAligned ? aabbOverlapVolume(boxes[i].b, boxes[j].b) : (aabbOverlapVolume(boxes[i].b, boxes[j].b) > 0 && obbIntersect(boxes[i].x, boxes[j].x, 0.3) ? 1001 : 0);
    if (v > 1) {
      const key = [boxes[i].x.id, boxes[j].x.id].sort().join('|');
      if (grooved.has(key)) continue;
      issues.push({ severity: 'Fehler', category: 'Kollision', message: `Pos. ${boxes[i].x.pos} ${boxes[i].x.name} und Pos. ${boxes[j].x.pos} ${boxes[j].x.name} durchdringen sich${bothAligned ? ` (${(v / 1000).toFixed(1)} cm³)` : ''}.`, partId: boxes[i].x.id });
    }
    const a = boxes[i].b, b = boxes[j].b;
    if (a.min.every((v2, k) => Math.abs(v2 - b.min[k]) < 0.01) && a.max.every((v2, k) => Math.abs(v2 - b.max[k]) < 0.01))
      issues.push({ severity: 'Fehler', category: 'Doppelt', message: `Pos. ${boxes[i].x.pos} und Pos. ${boxes[j].x.pos} sind deckungsgleich (doppeltes Bauteil).`, partId: boxes[j].x.id });
  }

  // Verbindungen
  const byId = new Map(p.parts.map(x => [x.id, x]));
  for (const j of p.joints) {
    const a = byId.get(j.partA), b = byId.get(j.partB);
    if (!a || !b) { issues.push({ severity: 'Fehler', category: 'Verbindung', message: `Verbindung ${j.type}: Bauteil fehlt.`, jointId: j.id }); continue; }
    if (!JOINT_DEFAULTS[j.type].generator) issues.push({ severity: 'Fehler', category: 'Verbindung unvollständig', message: `${j.type} zwischen Pos. ${a.pos} und Pos. ${b.pos}: ${JOINT_DEFAULTS[j.type].note}`, jointId: j.id, partId: a.id });
    const r = generateJointOps(j, a, b);
    for (const w of r.warnings) issues.push({ severity: 'Warnung', category: 'Verbindung', message: `${j.type} Pos. ${a.pos}↔${b.pos}: ${w}`, jointId: j.id, partId: a.id });
    if (!j.productionReady && (j.type.startsWith('Lamello') || j.type === 'Festool Domino' || j.type === 'Minifix')) issues.push({ severity: 'Hinweis', category: 'Herstellerdaten', message: `${j.type} Pos. ${a.pos}↔${b.pos}: nicht als produktionsfähig gekennzeichnet (Herstellerdaten nicht verifiziert).`, jointId: j.id, partId: a.id });
  }
  // Beschläge
  for (const h of p.hardware) {
    if (!h.verified) issues.push({ severity: 'Hinweis', category: 'Beschlag', message: `${h.name}: Vorlage, Bohrbild nicht vom Hersteller verifiziert.`, hardwareId: h.id, partId: h.partId });
  }
  for (const x of parts.filter(q => q.kind === 'Tür')) {
    const box = partAABB(x);
    const importedHinge = parts.some(q => q.kind === 'Beschlag' && /scharnier|topfband|band/i.test(q.name) && (() => { const b = partAABB(q); return [0, 1, 2].every(i => b.min[i] < box.max[i] + 60 && b.max[i] > box.min[i] - 60); })());
    if (!importedHinge && !p.hardware.some(h => h.partId === x.id && (h.type === 'Topfscharnier' || h.type === 'Möbelband'))) issues.push({ severity: 'Warnung', category: 'Fehlende Beschläge', message: `Pos. ${x.pos} ${x.name}: Tür ohne Scharnier.`, partId: x.id });
  }
  // CNC
  const mach = p.machines[0];
  if (!mach || !mach.tools.length) issues.push({ severity: 'Hinweis', category: 'CNC-Konfiguration', message: 'Kein Werkzeug im Maschinenprofil hinterlegt – CNC-Export nur als Testexport.' });
  if (mach) for (const x of parts) if (x.ops.length && (x.length > mach.maxX || x.width > mach.maxY)) issues.push({ severity: 'Fehler', category: 'CNC', message: `Pos. ${x.pos} ${x.name} überschreitet den Arbeitsbereich der Maschine.`, partId: x.id });
  if (!p.plans.length) issues.push({ severity: 'Hinweis', category: 'Werkpläne', message: 'Keine Werkpläne hinterlegt.' });
  return issues;
}
