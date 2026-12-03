# Technische Dokumentation

## Stack
| Schicht | Technologie | Grund |
|---|---|---|
| UI | React 18, TypeScript, eigenes CSS | schnell, typsicher, keine UI-Bibliothek nötig |
| 3D | Three.js über @react-three/fiber + drei | WebGL, Schnittebenen, Kanten, Gizmo |
| Zustand | Zustand + Snapshot-Undo | einfach, nachvollziehbar |
| CAD-Import | occt-import-js (Open CASCADE 7, WASM, LGPL) | STEP/IGES offline |
| Formate | three-Loader (OBJ/STL/glTF), dxf-parser | frei nutzbar |
| Excel | ExcelJS | echte .xlsx mit Formatierung |
| PDF | jsPDF (Ausgabe), pdf.js (Anzeige) | Vektor-PDF |
| Desktop | Electron 33, `app://`-Protokoll | offline, Windows-Installer (NSIS) |
| Tests | Vitest (Node) + Playwright-Durchläufe | |

Tauri wurde verworfen (Rust-Toolchain, WebView2-Unterschiede bei WebGL/WASM). SQLite ist noch nicht integriert: Bibliotheken liegen als JSON im Projekt und können exportiert werden.

## Koordinaten
- Welt: X rechts, Y nach hinten (Front = Y 0), Z oben, Einheit **mm**.
- Bauteil: `Frame { origin, x, y, z }` mit orthonormalen Achsen. Lokal gilt X = Länge, Y = Breite, Z = Stärke.
  `welt = origin + lx·x + ly·y + lz·z`, `lokal = [(w−o)·x, (w−o)·y, (w−o)·z]` (Transponierte; getestet).
- Flächen: `top` (Z = T, Seite 1), `bottom` (Z = 0, Seite 2), `front` (Y = 0), `back` (Y = W), `left` (X = 0), `right` (X = L). Kanten heißen wie die Stirnflächen.
- CAM: Aufspannung 1 = Seite 1 + Kanten, Aufspannung 2 = um die X-Achse gewendet (`y' = W − y`, `z' = T − z`). Danach folgt die Nullpunktspiegelung je Maschinenprofil.

## Maße
- Bearbeitungsmaß = Fertigmaß − Kantenstärken (nur Bandkanten/Anleimer)
- Zuschnittmaß = Bearbeitungsmaß + Kanten-Bearbeitungszugaben
- Rohmaß = Zuschnittmaß + 2 × Rohzugabe
- Kantenbedarf: Kantenlänge + 40 mm Kappzugabe. Furnier: Rohmaß + 10 mm je Seite.

## Verbindungen
`findContact()` sucht zwei achsparallele Hüllquader mit gemeinsamer Fläche (Toleranz 0,05 mm). Die Verbindungsmittel werden entlang der längeren Kontaktrichtung verteilt (symmetrisch mit Randabstand, fixer Abstand oder individuelle Positionen). Jede Position wird in **beide** lokalen Systeme transformiert. So entstehen Flächenbohrung (Teil A) und Stirnbohrung (Teil B) an derselben Weltposition. `findPenetration()` erzeugt Nuten für eingeschobene Teile.

## Optimierung
- **Plattensäge:** Guillotine, Best-Short-Side-Fit, 4 Sortierungen × 2 Teilungsregeln, beste Lösung (wenigste Fläche, letzte Platte am vollsten). Jeder Schnitt läuft durch das ganze freie Rechteck, die Reihenfolge der Entstehung ist eine ausführbare Schnittfolge (getestet: kein Schnitt durch ein Bauteil).
- **CNC-Nesting:** MaxRects mit Werkzeugabstand (nur Rechteckteile).
- **Längenzuschnitt:** First-Fit-Decreasing.
- Faser: `fixed`/`cross` verhindern das Drehen, `free` erlaubt es. Restplatten werden zuerst verwendet.

## Projektdatei `.madmax`
ZIP mit `project.json`, `original/<Originaldatei>` (unverändert), `plans/*` und `LIESMICH.txt`.

## Erweiterung um einen Postprozessor
`src/core/cam.ts → POSTPROCESSORS`: Eintrag mit `run(prog: CamProgram)` ergänzen. Eingabe ist die neutrale Struktur (Werkstückkoordinaten, Richtung, Werkzeug). Golden-File-Tests mit echten Referenzprogrammen anlegen.
