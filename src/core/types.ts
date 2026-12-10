// madmax – zentrales Datenmodell. Alle Längen in Millimetern, Winkel in Grad.

export type Vec3 = [number, number, number];

/** Lokales Bauteil-Koordinatensystem: X = Länge, Y = Breite, Z = Stärke.
 *  origin = Weltposition der lokalen Ecke (0,0,0). axes = orthonormale Weltvektoren. */
export interface Frame {
  origin: Vec3;
  x: Vec3;
  y: Vec3;
  z: Vec3;
}

export type MaterialCategory =
  | 'Holzwerkstoff' | 'Massivholz' | 'Furnier' | 'Kante' | 'Metall' | 'Glas'
  | 'Kunststoff' | 'Stein/Keramik' | 'Textil/Leder' | 'Oberfläche' | 'Sonstiges';

export interface Material {
  id: string;
  name: string;
  category: MaterialCategory;
  subtype?: string;
  manufacturer?: string;
  articleNo?: string;
  decorNo?: string;
  thickness?: number;
  sheetLength?: number;
  sheetWidth?: number;
  color: string;           // Hex für Darstellung
  texture?: string;
  grain: boolean;          // hat Faser-/Maserungsrichtung
  density?: number;        // kg/m³
  pricePerM2?: number;
  pricePerM?: number;
  pricePerPiece?: number;
  pricePerM3?: number;
  surface?: string;
  coating?: string;
  sandingAllowance?: number;
  machiningAllowance?: number;
  availability?: string;
  notes?: string;
  /** Vorlagen sind nicht verifiziert – Werte sind Richtwerte, keine Herstellerangaben. */
  verified: boolean;
}

export type LayerRole = 'Träger' | 'Deckfurnier' | 'Gegenzug' | 'Beschichtung' | 'Oberfläche';

export interface Layer {
  id: string;
  role: LayerRole;
  materialId: string;
  thickness: number;        // mm (Oberflächen typ. 0)
  side: 'core' | 'top' | 'bottom' | 'both';
  veneerPattern?: VeneerPattern;
}

export type VeneerPattern = 'gestürzt' | 'geschoben' | 'Buchbild' | 'Streifenfurnier' | 'Maserfurnier' | 'durchlaufend';

export type EdgeKey = 'front' | 'back' | 'left' | 'right';
/** front = lokale Y=0-Kante (Länge), back = Y=W, left = X=0, right = X=L */

export type EdgeType =
  | 'keine' | 'ABS' | 'PVC' | 'Furnier' | 'Massivholzanleimer' | 'HPL'
  | 'Gehrung' | 'Fase' | 'Rundung' | 'Profil';

export interface Edge {
  type: EdgeType;
  materialId?: string;
  thickness: number;      // Kantenstärke mm (reduziert Zuschnitt)
  height?: number;        // Kantenhöhe mm (Rohkante, z. B. Plattenstärke + 4)
  overhang?: number;      // Überstand je Seite mm
  radius?: number;
  chamferAngle?: number;
  allowance: number;      // Bearbeitungszugabe (z. B. Vorfräsen) mm
  visible: boolean;       // Sichtkante
  process?: string;
}

export type PartKind =
  | 'Seitenwand' | 'Boden' | 'Deckel' | 'Fachboden' | 'Rückwand' | 'Front' | 'Tür'
  | 'Ladenfront' | 'Ladenseite' | 'Ladenrückwand' | 'Ladenboden' | 'Sockel' | 'Rahmen'
  | 'Massivholzteil' | 'Metallteil' | 'Beschlag' | 'Platte' | 'Unbekannt';

export type PartStatus =
  | 'Nicht definiert' | 'Material definiert' | 'Konstruktion vollständig' | 'Verbindungen definiert'
  | 'Bearbeitungen vollständig' | 'Zuschnitt geplant' | 'CNC geprüft' | 'Zur Fertigung freigegeben'
  | 'Zugeschnitten' | 'Bekantet' | 'CNC-bearbeitet' | 'Montiert' | 'Fertig';

export const PART_STATUSES: PartStatus[] = [
  'Nicht definiert', 'Material definiert', 'Konstruktion vollständig', 'Verbindungen definiert',
  'Bearbeitungen vollständig', 'Zuschnitt geplant', 'CNC geprüft', 'Zur Fertigung freigegeben',
  'Zugeschnitten', 'Bekantet', 'CNC-bearbeitet', 'Montiert', 'Fertig',
];

export type Face = 'top' | 'bottom' | 'front' | 'back' | 'left' | 'right';
/** top = Z=T (Seite 1), bottom = Z=0, front = Y=0, back = Y=W, left = X=0, right = X=L */

export interface DrillOp {
  kind: 'drill';
  id: string;
  /** Eintrittspunkt in lokalen Bauteilkoordinaten (mm) */
  at: Vec3;
  face: Face;
  diameter: number;
  depth: number;
  through: boolean;
  purpose: string;         // z. B. "Dübel 8×35", "Topfband"
  jointId?: string;
  hardwareId?: string;
}

export interface GrooveOp {
  kind: 'groove';
  id: string;
  face: Face;
  /** Start/Ende der Nutmittellinie auf der Fläche (lokale Koordinaten, auf Flächenebene) */
  from: Vec3;
  to: Vec3;
  width: number;
  depth: number;
  purpose: string;
  jointId?: string;
}

export interface PocketOp {
  kind: 'pocket';
  id: string;
  face: Face;
  /** Mittelpunkt auf der Fläche, Rechteck entlang Flächenachsen */
  center: Vec3;
  length: number;   // entlang erster Flächenachse
  width: number;
  depth: number;
  /** Ausrichtung entlang lokaler Achse */
  alongAxis: 'x' | 'y' | 'z';
  purpose: string;
  jointId?: string;
  hardwareId?: string;
}

export type Operation = DrillOp | GrooveOp | PocketOp;

export interface Part {
  id: string;
  pos: number;              // Positionsnummer
  name: string;
  group: string;            // Baugruppe
  kind: PartKind;
  kindConfirmed: boolean;   // vom Benutzer bestätigt
  qty: number;
  length: number;           // Fertigmaß X
  width: number;            // Fertigmaß Y
  thickness: number;        // Fertigmaß Z (sollte = Summe Schichten)
  frame: Frame;
  layers: Layer[];
  edges: Record<EdgeKey, Edge>;
  grain: 'length' | 'width' | 'none';
  rawAllowance: number;     // Rohzugabe je Seite (z. B. für Furnierpressen)
  ops: Operation[];
  status: PartStatus;
  notes: string;
  hidden?: boolean;
  sourceMeshId?: string;    // Verweis auf Originalgeometrie
  isMeshOnly?: boolean;     // (alt) importiertes Netz ohne Bauteildefinition
  /** Konturplatte: Außenkontur in lokalen XY-Koordinaten (mm), gegen den Uhrzeigersinn */
  outline?: [number, number][];
  /** Innenkonturen (Ausschnitte) der Konturplatte */
  holes?: [number, number][][];
  /** 3D-Freiform: Verweis auf Originalnetz (Weltkoordinaten in project.original.meshes) */
  freeformMeshId?: string;
  /** Tatsächliches Volumen (mm³) bei Kontur/Freiform */
  volume?: number;
  meshVerified?: boolean;
}

export type JointType =
  | 'Holzdübel' | 'Lamello Classic' | 'Festool Domino' | 'Confirmat' | 'Minifix'
  | 'Nut und Feder' | 'Nut (eingeschoben)' | 'Falz' | 'Stumpf (Leim)' | 'Gehrung' | 'Lamello Clamex P'
  | 'Lamello Cabineo' | 'Schraube';

export interface JointParams {
  count: number;
  diameter: number;
  length: number;          // Gesamtlänge Verbindungsmittel
  edgeDistance: number;    // Randabstand erster/letzter
  spacing?: number;        // fixer Abstand (sonst symmetrisch verteilt)
  depthA: number;          // Bohrtiefe im Teil A (Fläche)
  depthB: number;          // Bohrtiefe im Teil B (Stirn/Kante)
  glue: string;
  offset: number;          // Versatz quer zur Fuge, 0 = Mitte Stärke
  positions?: number[];    // individuelle Verteilung (mm ab Kontaktbeginn)
}

export interface Joint {
  id: string;
  type: JointType;
  partA: string;           // Flächenteil (wird in Fläche gebohrt)
  partB: string;           // Stirnteil (wird in Kante gebohrt)
  params: JointParams;
  productionReady: boolean; // nur mit verifizierten Daten
  verifiedSource?: string;
  note?: string;
}

export type HardwareType =
  | 'Topfscharnier' | 'Schubladenführung' | 'Fachbodenträger' | 'Lochreihe' | 'Griff'
  | 'Verstellfuß' | 'Möbelband' | 'Klappenbeschlag' | 'Push-to-open' | 'Magnetverschluss'
  | 'Kleiderstange' | 'Schloss' | 'Kabeldurchführung' | 'LED-Profil' | 'Sonstiges';

export interface Hardware {
  id: string;
  type: HardwareType;
  name: string;
  manufacturer?: string;
  articleNo?: string;
  partId: string;           // Träger-Bauteil
  relatedPartId?: string;   // z. B. Korpusseite beim Topfband
  qty: number;
  params: Record<string, number | string>;
  verified: boolean;
  pricePerPiece?: number;
  opIds: string[];
}

export interface PlanDoc {
  id: string;
  name: string;
  mime: string;
  kind: 'Grundriss' | 'Ansicht' | 'Schnitt' | 'Detail' | 'Möblierungsplan' | 'Werkzeichnung' | 'Beschlagszeichnung' | 'Montageanleitung';
  dataUrl: string;          // eingebettet
  assignedTo: string[];     // Part- oder Gruppen-IDs
}

export interface OriginalModel {
  fileName: string;
  format: string;
  dataBase64: string;       // unverändertes Original
  importedAt: string;
  meshes: ImportedMesh[];
}

export interface ImportedMesh {
  id: string;
  name: string;
  layer?: string;
  color?: string;
  positions: number[];      // Dreiecke, mm, Welt
  indices?: number[];
}

export interface MachineProfile {
  id: string;
  manufacturer: string;
  model: string;
  control: string;
  hopsVersion?: string;
  tools: { no: string; name: string; diameter: number; maxDepth: number; type: 'Bohrer' | 'Fräser' | 'Säge' }[];
  maxX: number; maxY: number; maxZ: number;
  zeroPoint: 'links-vorne' | 'links-hinten' | 'rechts-vorne' | 'rechts-hinten';
  safetyZ: number;
  verified: boolean;
}

export interface SheetStock {
  id: string;
  materialId: string;
  length: number;
  width: number;
  thickness: number;
  count: number;
  isRemnant: boolean;
}

export interface CutSettings {
  kerf: number;
  trim: number;
  minRemnant: number;
  allowRotateNoGrain: boolean;
  /** Zuschnitt- und Rohmaße auf dieses Raster aufrunden (mm), 0 = exakt */
  roundTo?: number;
}

export interface VersionEntry {
  at: string;
  note: string;
}

export interface Project {
  format: 'madmax-project';
  formatVersion: 1;
  id: string;
  name: string;
  client: string;
  author: string;
  createdAt: string;
  modifiedAt: string;
  materials: Material[];
  parts: Part[];
  joints: Joint[];
  hardware: Hardware[];
  plans: PlanDoc[];
  original?: OriginalModel;
  machines: MachineProfile[];
  stock: SheetStock[];
  cutSettings: CutSettings;
  assemblyOrder: string[];   // Part-IDs
  versions: VersionEntry[];
  locked: boolean;           // freigegeben → Werkstatt darf nicht ändern
}
