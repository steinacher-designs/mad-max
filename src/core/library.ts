import type { Material, MaterialCategory } from './types';

// Materialvorlagen. Alle Werte sind Richtwerte (typische Dichten / Formate),
// KEINE Herstellerdaten. Preise sind Durchschnittspreise (Richtwerte, brutto) aus
// Baumarkt/Holzhandel AT/DE, Stand 12/2026 – im Betrieb durch Lieferantenpreise ersetzen.
// verified = false bis der Benutzer Herstellerdaten hinterlegt.

const C = (id: string, name: string, category: MaterialCategory, color: string, extra: Partial<Material> = {}): Material => ({
  id, name, category, color, grain: false, verified: false, ...extra,
});

const board = (id: string, name: string, subtype: string, color: string, density: number, thickness: number, grain = false, fmt: [number, number] = [2800, 2070]) =>
  C(id, name, 'Holzwerkstoff', color, { subtype, density, thickness, grain, sheetLength: fmt[0], sheetWidth: fmt[1] });

const wood = (id: string, name: string, color: string, density: number) =>
  C(id, `${name} massiv`, 'Massivholz', color, { subtype: name, density, grain: true });
const veneer = (id: string, name: string, color: string) =>
  C(id, `Furnier ${name}`, 'Furnier', color, { subtype: name, thickness: 0.6, grain: true, density: 700 });

export const DEFAULT_MATERIALS: Material[] = [
  // Holzwerkstoffe
  board('spa19', 'Rohspanplatte 19 mm', 'Rohspanplatte', '#cdb89a', 650, 19),
  board('spa18', 'Rohspanplatte 18 mm', 'Rohspanplatte', '#cdb89a', 650, 18),
  board('spa16', 'Rohspanplatte 16 mm', 'Rohspanplatte', '#cdb89a', 650, 16),
  board('mfb19w', 'Melaminharzbeschichtete Spanplatte weiß 19 mm', 'MFB', '#f2f1ee', 650, 19),
  board('mfb19a', 'Melaminharzbeschichtete Spanplatte anthrazit 19 mm', 'MFB', '#3d3e40', 650, 19),
  board('fspa19', 'Furnierte Spanplatte (Rohling) 19 mm', 'Furnierte Spanplatte', '#c8a982', 650, 19, true),
  board('fspa_ei20', 'Furnierte Spanplatte Eiche 20 mm (beidseitig)', 'Furnierte Spanplatte', '#c09466', 660, 20, true),
  board('fspa_ei19', 'Furnierte Spanplatte Eiche 19 mm (beidseitig)', 'Furnierte Spanplatte', '#c09466', 660, 19, true),
  board('fspa_ei18', 'Furnierte Spanplatte Eiche 18 mm (beidseitig)', 'Furnierte Spanplatte', '#c09466', 660, 18, true),
  board('mdf19', 'MDF 19 mm', 'MDF', '#a98d6c', 750, 19),
  board('mdf20', 'MDF 20 mm (lackierfähig)', 'MDF', '#ecebe7', 740, 20),
  board('mdf8', 'MDF 8 mm', 'MDF', '#a98d6c', 780, 8),
  board('hdf3', 'HDF 3 mm', 'HDF', '#8b6e50', 900, 3),
  board('osb18', 'OSB 18 mm', 'OSB', '#c9a46a', 600, 18, false, [2500, 1250]),
  board('mpx18', 'Multiplex Birke 18 mm', 'Multiplex', '#e3cfa5', 680, 18, true, [2500, 1250]),
  board('mpx12', 'Multiplex Birke 12 mm', 'Multiplex', '#e3cfa5', 680, 12, true, [2500, 1250]),
  board('sph5', 'Sperrholz Birke 5 mm', 'Sperrholz', '#e8d4ac', 650, 5, true, [2500, 1250]),
  board('sph10', 'Sperrholz Pappel 10 mm', 'Sperrholz', '#e6d7b0', 450, 10, true, [2500, 1250]),
  board('tip19', 'Tischlerplatte 19 mm', 'Tischlerplatte', '#d9c39a', 480, 19, true, [5100, 2050]),
  board('3s19', 'Dreischichtplatte Fichte 19 mm', 'Dreischichtplatte', '#e8d3a2', 470, 19, true, [5000, 2050]),
  board('3s27', 'Dreischichtplatte Fichte 27 mm', 'Dreischichtplatte', '#e8d3a2', 470, 27, true, [5000, 2050]),
  board('lh26', 'Leimholzplatte Buche 26 mm', 'Leimholzplatte', '#d7a77a', 720, 26, true, [3000, 1200]),
  board('lh40e', 'Leimholzplatte Eiche 40 mm', 'Leimholzplatte', '#b98d5a', 700, 40, true, [4100, 1250]),
  board('lh20e', 'Leimholzplatte Eiche 20 mm', 'Leimholzplatte', '#b98d5a', 700, 20, true, [3000, 1200]),
  board('stab19', 'Stäbchenplatte 19 mm', 'Stäbchenplatte', '#d9c39a', 450, 19, true, [5100, 2050]),
  board('kpl12', 'Kompaktplatte 12 mm', 'Kompaktplatte', '#2c2c2c', 1400, 12, false, [4100, 1300]),
  board('hpl08', 'HPL-Schichtstoff 0,8 mm', 'HPL', '#efefec', 1400, 0.8, false, [3050, 1300]),
  board('lbp38', 'Leichtbauplatte 38 mm', 'Leichtbauplatte', '#e4dccf', 300, 38),
  board('wabe50', 'Wabenplatte 50 mm', 'Wabenplatte', '#e4dccf', 200, 50),
  board('bsph8', 'Biegesperrholz 8 mm', 'Biegesperrholz', '#e6d7b0', 500, 8, true, [2500, 1220]),
  board('bmdf8', 'Biege-MDF 8 mm', 'Biege-MDF', '#a98d6c', 750, 8),
  // Massivholz (Rohdichten lufttrocken, typische Literaturwerte)
  wood('m_eiche', 'Eiche', '#b88c5a', 690), wood('m_wildeiche', 'Wildeiche', '#ae8150', 690), wood('m_raeuchereiche', 'Räuchereiche', '#6e5038', 690),
  wood('m_buche', 'Buche', '#d9a878', 720), wood('m_esche', 'Esche', '#e0c9a0', 690), wood('m_ahorn', 'Ahorn', '#ecdcbb', 650),
  wood('m_nuss', 'Nussbaum', '#6b4a33', 640), wood('m_kirsche', 'Kirsche', '#b26e4a', 580), wood('m_birke', 'Birke', '#e8d4ac', 650),
  wood('m_fichte', 'Fichte', '#ecd8ab', 470), wood('m_tanne', 'Tanne', '#eddcb6', 450), wood('m_laerche', 'Lärche', '#c98f5a', 600),
  wood('m_zirbe', 'Zirbe', '#e4c391', 440), wood('m_kiefer', 'Kiefer', '#e2bb85', 520), wood('m_douglasie', 'Douglasie', '#d19a6c', 530),
  wood('m_erle', 'Erle', '#c98b62', 530), wood('m_ulme', 'Ulme', '#a6794e', 680), wood('m_kastanie', 'Kastanie', '#b38a5c', 590),
  wood('m_akazie', 'Akazie', '#a87a46', 750), wood('m_teak', 'Teak', '#9b6a3c', 670),
  // Furniere
  veneer('f_eiche', 'Eiche', '#c09466'), veneer('f_nuss', 'Nussbaum', '#704e36'), veneer('f_esche', 'Esche', '#e2cca3'),
  veneer('f_ahorn', 'Ahorn', '#eee0c0'), veneer('f_kirsche', 'Kirsche', '#b8744e'), veneer('f_raeuchereiche', 'Räuchereiche', '#6e5038'),
  veneer('f_gegenzug', 'Gegenzug (Abachi o. ä.)', '#e6d6b2'),
  // Kanten
  C('k_abs2w', 'ABS-Kante 2 mm weiß', 'Kante', '#f3f2ef', { thickness: 2 }),
  C('k_abs1w', 'ABS-Kante 1 mm weiß', 'Kante', '#f3f2ef', { thickness: 1 }),
  C('k_pvc2', 'PVC-Kante 2 mm', 'Kante', '#d8d8d8', { thickness: 2 }),
  C('k_fu_eiche', 'Furnierkante Eiche 0,6 mm', 'Kante', '#c09466', { thickness: 0.6, grain: true }),
  C('k_anl_eiche', 'Massivholzanleimer Eiche 5 mm', 'Kante', '#b88c5a', { thickness: 5, grain: true, density: 690 }),
  C('k_anl_nuss', 'Massivholzanleimer Nuss 5 mm', 'Kante', '#6b4a33', { thickness: 5, grain: true, density: 640 }),
  C('k_hpl', 'HPL-Kante 1 mm', 'Kante', '#efefec', { thickness: 1 }),
  // Weitere
  C('st', 'Stahl', 'Metall', '#7b7f84', { density: 7850 }), C('vst', 'Edelstahl', 'Metall', '#a7acb1', { density: 7900 }),
  C('alu', 'Aluminium', 'Metall', '#c4c8cc', { density: 2700 }), C('ms', 'Messing', 'Metall', '#c9a54a', { density: 8500 }),
  C('glas', 'Floatglas', 'Glas', '#bcd6d6', { density: 2500 }), C('spiegel', 'Spiegel', 'Glas', '#cfd8dc', { density: 2500 }),
  C('pmma', 'Acrylglas', 'Kunststoff', '#e5f0f3', { density: 1190 }), C('kunst', 'Kunststoff allgemein', 'Kunststoff', '#dcdcdc'),
  C('mineral', 'Mineralwerkstoff', 'Stein/Keramik', '#f4f3ef', { density: 1700 }), C('stein', 'Naturstein', 'Stein/Keramik', '#9e9a92', { density: 2700 }),
  C('keramik', 'Keramik', 'Stein/Keramik', '#d8d4cc', { density: 2300 }), C('lino', 'Möbellinoleum', 'Sonstiges', '#5b6b5a', { thickness: 2 }),
  C('filz', 'Filz', 'Textil/Leder', '#8a8a8a'), C('textil', 'Textil', 'Textil/Leder', '#a59f94'), C('leder', 'Leder', 'Textil/Leder', '#6d4c35'),
  C('polster', 'Polsterschaum', 'Textil/Leder', '#e9e3c8'),
  // Oberflächen
  C('o_hwo', 'Hartwachsöl farblos', 'Oberfläche', '#000000', { pricePerM2: 0 }),
  C('o_lack', 'Klarlack matt', 'Oberfläche', '#000000'),
];

/** Durchschnittspreise brutto inkl. MwSt., Stand 12/2026 (Mittel aus Baumarkt-/Holzhandelspreisen AT/DE).
 *  Richtwerte – keine verbindlichen Angebote. Fehlt ein Eintrag, gibt es keinen belastbaren Durchschnitt. */
export const PRICE_NOTE = 'Ø-Preis brutto, Stand 12/2026 (Baumarkt/Holzhandel AT/DE) – Richtwert, durch Lieferantenpreis ersetzen';
export const AVERAGE_PRICES: Record<string, Partial<Pick<Material, 'pricePerM2' | 'pricePerM' | 'pricePerM3' | 'pricePerPiece'>>> = {
  spa19: { pricePerM2: 13 }, spa18: { pricePerM2: 12.5 }, spa16: { pricePerM2: 10.5 },
  mfb19w: { pricePerM2: 19 }, mfb19a: { pricePerM2: 19 },
  fspa19: { pricePerM2: 38 }, fspa_ei19: { pricePerM2: 38 }, fspa_ei18: { pricePerM2: 38 }, fspa_ei20: { pricePerM2: 40 },
  mdf19: { pricePerM2: 20 }, mdf20: { pricePerM2: 22 }, mdf8: { pricePerM2: 13.5 }, hdf3: { pricePerM2: 7.5 },
  osb18: { pricePerM2: 11 }, mpx18: { pricePerM2: 50 }, mpx12: { pricePerM2: 38 },
  tip19: { pricePerM2: 69 }, '3s19': { pricePerM2: 43 },
  lh40e: { pricePerM2: 140 }, lh20e: { pricePerM2: 77 },
  m_eiche: { pricePerM3: 2000 },
  k_abs2w: { pricePerM: 0.5 }, k_fu_eiche: { pricePerM: 1.2 },
  o_hwo: { pricePerM2: 3.5 },
};
for (const m of DEFAULT_MATERIALS) {
  const pr = AVERAGE_PRICES[m.id];
  if (pr) { Object.assign(m, pr); m.notes = PRICE_NOTE; }
}

/** Ergänzt fehlende Bibliotheksmaterialien und Ø-Preise in älteren Projekten (überschreibt nichts Eingetragenes). */
export function syncLibrary(materials: Material[]): Material[] {
  const have = new Map(materials.map(m => [m.id, m]));
  for (const d of DEFAULT_MATERIALS) {
    const m = have.get(d.id);
    if (!m) { materials.push(structuredClone(d)); continue; }
    const pr = AVERAGE_PRICES[d.id];
    const hasPrice = !!(m.pricePerM2 || m.pricePerM || m.pricePerM3 || m.pricePerPiece);
    if (pr && !hasPrice) { Object.assign(m, pr); if (!m.notes) m.notes = PRICE_NOTE; }
  }
  return materials;
}

export const EDGE_TYPES = ['keine', 'ABS', 'PVC', 'Furnier', 'Massivholzanleimer', 'HPL', 'Gehrung', 'Fase', 'Rundung', 'Profil'] as const;
