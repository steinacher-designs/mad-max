import type { Hardware, Part, DrillOp, Face, Vec3, HardwareType } from './types';
import { uid, round } from './geom';

/** Lokaler Punkt auf einer Fläche aus Flächenkoordinaten (u entlang X bzw. Y, v quer). */
export function facePoint(p: Part, face: Face, u: number, v: number): Vec3 {
  switch (face) {
    case 'top': return [u, v, p.thickness];
    case 'bottom': return [u, v, 0];
    case 'front': return [u, 0, v];
    case 'back': return [u, p.width, v];
    case 'left': return [0, u, v];
    case 'right': return [p.length, u, v];
  }
}

export interface HardwareTemplate {
  type: HardwareType;
  name: string;
  defaults: Record<string, number | string>;
  description: string;
  /** Ø-Preis brutto pro Stück (Richtwert 12/2026) */
  price?: number;
}

/** Vorlagen – nicht vom Hersteller verifiziert. Werte entsprechen gängigem System-32-Raster. */
export const HARDWARE_TEMPLATES: HardwareTemplate[] = [
  { type: 'Topfscharnier', name: 'Topfscharnier 35 mm (Vorlage)', defaults: { face: 'bottom', edge: 'left', cupDiameter: 35, cupDepth: 13, cupDistance: 4, endOffset: 100, count: 2 }, description: 'Topfbohrung Ø35 in Türinnenseite; K = Bohrabstand Türkante–Topfrand.', price: 8.5 },
  { type: 'Lochreihe', name: 'Lochreihe System 32 (Vorlage)', defaults: { face: 'top', startU: 96, endU: 600, frontOffset: 37, backOffset: 37, raster: 32, diameter: 5, depth: 12 }, description: 'Bodenträgerbohrungen Ø5, Raster 32 mm.' },
  { type: 'Griff', name: 'Stangengriff BA 128 (Vorlage)', defaults: { face: 'top', centerU: 0, centerV: 0, spacing: 128, diameter: 5, along: 'u' }, description: 'Durchgangsbohrungen Ø5 für Griffschrauben.' },
  { type: 'Schubladenführung', name: 'Schubladenführung (Vorlage)', defaults: { face: 'top', heightV: 0, frontOffset: 37, pitch: 224, holes: 3, diameter: 5, depth: 12 }, description: 'Befestigungsbohrungen in Korpusseite; Positionen der Herstellervorgabe angleichen.', price: 30 },
  { type: 'Sonstiges', name: 'Montageplatte / Bohrbild (Vorlage)', defaults: { face: 'top', points: '0,0', diameter: 5, depth: 12 }, description: 'Freies Bohrbild in Flächenkoordinaten u,v.' },
  { type: 'Fachbodenträger', name: 'Bodenträger Ø5 (Vorlage)', defaults: {}, description: 'Steckt in Lochreihe – keine eigene Bearbeitung.' },
  { type: 'Verstellfuß', name: 'Verstellfuß (Vorlage)', defaults: { face: 'bottom', inset: 50, diameter: 10, depth: 12 }, description: '4 Bohrungen im Boden, Abstand vom Rand.', price: 2.2 },
  { type: 'Möbelband', name: 'Möbelband', defaults: {}, description: 'Noch keine Bearbeitungslogik.' },
  { type: 'Klappenbeschlag', name: 'Klappenbeschlag', defaults: {}, description: 'Herstellerdaten nicht hinterlegt.' },
  { type: 'Push-to-open', name: 'Push-to-open', defaults: {}, description: 'Herstellerdaten nicht hinterlegt.' },
  { type: 'Magnetverschluss', name: 'Magnetverschluss', defaults: {}, description: 'Herstellerdaten nicht hinterlegt.' },
  { type: 'Kleiderstange', name: 'Kleiderstange', defaults: {}, description: 'Keine Bearbeitung.' },
  { type: 'Schloss', name: 'Möbelschloss', defaults: {}, description: 'Herstellerdaten nicht hinterlegt.' },
  { type: 'Kabeldurchführung', name: 'Kabeldurchführung Ø60', defaults: { face: 'top', centerU: 100, centerV: 100, diameter: 60 }, description: 'Durchgangsbohrung.' },
  { type: 'LED-Profil', name: 'LED-Profil', defaults: {}, description: 'Nut muss manuell definiert werden.' },
];

const n = (v: number | string | undefined, d = 0) => (typeof v === 'number' ? v : v === undefined ? d : Number(v));

/** Ø-Preis (Richtwert) für Beschlagsteile aus dem 3D-Import anhand der Bezeichnung */
export function hardwarePriceByName(name: string): number | undefined {
  const n = name.toLowerCase();
  if (/scharnier|topfband/.test(n)) return 8.5;
  if (/auszug|führung|fuehrung|schiene/.test(n)) return 30;
  if (/fuß|fuss|stellfu/.test(n)) return 2.2;
  return undefined;
}

/** Summe Beschläge (Ø-Preise): hinterlegte Beschläge + Beschlagsteile aus dem 3D-Import */
export function hardwareCost(prj: { hardware: Hardware[]; parts: Part[] }): number {
  let sum = prj.hardware.reduce((t, h) => t + (h.pricePerPiece ?? 0) * h.qty, 0);
  for (const p of prj.parts) if (p.kind === 'Beschlag' || p.kind === 'Metallteil') sum += (hardwarePriceByName(p.name) ?? 0) * p.qty;
  return sum;
}

/** Erzeugt Bohrungen für einen Beschlag. Gibt leere Liste zurück, wenn keine Logik existiert. */
export function generateHardwareOps(h: Hardware, part: Part): DrillOp[] {
  const P = h.params;
  const face = (P.face as Face) ?? 'top';
  const mk = (u: number, v: number, diameter: number, depth: number, purpose: string, through = false): DrillOp => ({
    kind: 'drill', id: uid('op'), at: facePoint(part, face, round(u), round(v)), face, diameter, depth: through ? part.thickness : depth, through, purpose, hardwareId: h.id,
  });
  const out: DrillOp[] = [];
  switch (h.type) {
    case 'Topfscharnier': {
      const r = n(P.cupDiameter, 35) / 2;
      const cupCenter = n(P.cupDistance, 4) + r;
      const edge = P.edge as string;
      const cnt = Math.max(2, n(P.count, 2));
      const off = n(P.endOffset, 100);
      // Scharniere entlang der Länge (u = X), Kante links/rechts = Y=0 / Y=W
      const along = edge === 'front' || edge === 'back' ? part.length : part.width;
      for (let i = 0; i < cnt; i++) {
        const t = off + (i * (along - 2 * off)) / (cnt - 1);
        let u: number, v: number;
        if (edge === 'front') { u = t; v = cupCenter; }
        else if (edge === 'back') { u = t; v = part.width - cupCenter; }
        else if (edge === 'left') { u = cupCenter; v = t; }
        else { u = part.length - cupCenter; v = t; }
        out.push(mk(u, v, n(P.cupDiameter, 35), n(P.cupDepth, 13), 'Topfbohrung'));
      }
      break;
    }
    case 'Lochreihe': {
      const s = n(P.startU), e = n(P.endU), r = n(P.raster, 32);
      for (let u = s; u <= e + 1e-6; u += r) {
        out.push(mk(u, n(P.frontOffset, 37), n(P.diameter, 5), n(P.depth, 12), 'Lochreihe'));
        out.push(mk(u, part.width - n(P.backOffset, 37), n(P.diameter, 5), n(P.depth, 12), 'Lochreihe'));
      }
      break;
    }
    case 'Griff': {
      const sp = n(P.spacing, 128) / 2;
      const cu = n(P.centerU), cv = n(P.centerV);
      if (P.along === 'v') { out.push(mk(cu, cv - sp, n(P.diameter, 5), 0, 'Griffbohrung', true)); out.push(mk(cu, cv + sp, n(P.diameter, 5), 0, 'Griffbohrung', true)); }
      else { out.push(mk(cu - sp, cv, n(P.diameter, 5), 0, 'Griffbohrung', true)); out.push(mk(cu + sp, cv, n(P.diameter, 5), 0, 'Griffbohrung', true)); }
      break;
    }
    case 'Schubladenführung': {
      const v = n(P.heightV);
      for (let i = 0; i < n(P.holes, 3); i++) {
        const d = n(P.frontOffset, 37) + i * n(P.pitch, 224);
        if (P.along === 'v') { if (d < part.width) out.push(mk(v, d, n(P.diameter, 5), n(P.depth, 12), 'Führung')); }
        else if (d < part.length) out.push(mk(d, v, n(P.diameter, 5), n(P.depth, 12), 'Führung'));
      }
      break;
    }
    case 'Verstellfuß': {
      const i = n(P.inset, 50);
      for (const [u, v] of [[i, i], [part.length - i, i], [i, part.width - i], [part.length - i, part.width - i]]) out.push(mk(u, v, n(P.diameter, 10), n(P.depth, 12), 'Verstellfuß'));
      break;
    }
    case 'Kabeldurchführung':
      out.push(mk(n(P.centerU), n(P.centerV), n(P.diameter, 60), 0, 'Kabeldurchführung', true));
      break;
    default: {
      // Generisches Bohrbild: points = "u,v;u,v;…"
      if (typeof P.points === 'string' && P.points.trim()) {
        for (const pair of String(P.points).split(';')) {
          const [u, v] = pair.split(',').map(Number);
          if (Number.isFinite(u) && Number.isFinite(v)) out.push(mk(u, v, n(P.diameter, 5), n(P.depth, 12), h.name));
        }
      }
    }
  }
  return out;
}
