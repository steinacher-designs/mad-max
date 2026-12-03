# CONTINUE – Übergabe für die nächste Entwicklungssitzung

Stand: 2026-12-03 · Version 0.3.0 · Branch `main` · Live: https://steinacher-designs.github.io/mad-max/

## Sofort weiterarbeiten

```bash
git clone https://github.com/steinacher-designs/mad-max && cd mad-max
npm ci
npm run dev          # http://localhost:5173 – Änderungen live
npm test             # 46 Tests müssen grün sein
npx vite-node scripts/examples.ts   # Beispieldateien neu erzeugen
```

Im Browser steht der Zustand für Diagnose unter `window.__madmax` (Zustand-Store) zur Verfügung.

## Architektur (Kurzfassung)

- `src/core/` – reine Logik ohne UI, voll getestet: `types` (Datenmodell), `geom` (lokale Koordinatensysteme), `measures` (Maße, Materialbedarf), `joints` (Kontakterkennung + Bohrungen), `hardware`, `optimize` (Guillotine, MaxRects, 1D), `checks` (Projektprüfung), `cam` (neutrale CAM-Struktur, Postprozessor-Registry), `cutlist`, `project` (Beispielprojekt, rebuildOps)
- `src/io/` – Dateien: `import` (OCCT/OBJ/STL/glTF/DXF + Erkennung), `xlsx`, `exports` (PDF/SVG/DXF/Etiketten/CNC-ZIP), `drawings` (Zeichnungsprimitive → SVG/PDF/DXF), `files` (.madmax-ZIP)
- `src/ui/`, `src/views/` – React-Oberfläche; `src/store.ts` – Zustand mit Undo/Redo (Snapshots) und Autosicherung
- `electron/` – Desktop-Hülle mit `app://`-Protokoll, Speichern-Dialog, rotierende Autosicherung in `%APPDATA%/madmax/autosave`
- Generierte Bearbeitungen (`jointId`/`hardwareId`) werden bei jeder Änderung über `rebuildOps()` neu erzeugt; manuelle Bearbeitungen bleiben erhalten.

## Technische Entscheidungen

- Welt: X rechts, Y nach hinten (Front bei Y = 0), Z oben; Bauteil lokal X = Länge, Y = Breite, Z = Stärke.
- Bauteilgeometrie ist derzeit ein Quader (plus Bearbeitungen). Netze aus dem Import bleiben „Netz“, bis der Benutzer sie bewusst als Hüllquader übernimmt.
- Kontakterkennung für Verbindungen arbeitet mit achsparallelen Hüllquadern → schräg liegende Bauteile werden noch nicht unterstützt.
- Keine erfundenen Herstellerdaten: Vorlagen sind `verified: false`; Verbindungen ohne Daten erzeugen keine Bearbeitung.
- HOPS: Postprozessor absichtlich nicht implementiert (siehe unten).
- Statt SQLite wird die Bibliothek als JSON im Projekt gespeichert sowie per Import/Export ausgetauscht (läuft so auch im Browser). SQLite folgt für die Desktop-Version.
- CSP erlaubt `unsafe-eval`, weil Open CASCADE (Emscripten/Embind) das braucht.

## Freiformen (seit 0.3.0)
- `src/core/freeform.ts`: orientierter Hüllquader (Weltachsen, PCA, Flächennormalen + 5°-Drehungen → kleinstes Volumen), Prisma-Erkennung (alle Punkte auf z=0/z=T), Konturextraktion aus Randkanten der Deckfläche.
- Bauteil-Felder `outline`/`holes` (Konturplatte) und `freeformMeshId`/`volume` (3D-Freiform). Viewer: `ExtrudeGeometry` bzw. Originalnetz in lokalen Koordinaten.
- CNC: Konturen als `Kontur`-Operationen (Innen vor Außen), DXF-Layer `KONTUR_INNEN_T…`/`KONTUR_AUSSEN_T…`. Keine Werkzeugradiuskorrektur – macht das CAM-System.
- Offen: Nesting mit echter Kontur (derzeit Hüllrechteck), Kanten entlang Freiform-Umriss, 3D-Fräsbahnen.
- iPhone-Icon: Dateinamen tragen Version (`*-v2.png`) wegen iOS-Icon-Cache – bei Icon-Änderung erneut hochzählen.

## Beispielprojekte
- `sampleProject()` – Sideboard Eiche (30 Teile)
- `verkaufspultProject()` – Verkaufspult nach Kunden-Werkplan (76 Teile, schräger Flügel). Der Original-DXF-Werkplan liegt **nicht** im Repository (Kundendaten, enthält Fremdblöcke mit Weitergabeverbot), sondern nur in der lokal übergebenen Projektdatei. Annäherungen: Eckbereich als Blindeck, Dreieckszwickel zwischen Eckmodul und Flügel offen (nur Rechteckbauteile), Ladeneinteilung/Verbindungen fachgerecht ergänzt.

## Bekannte Fehler / Einschränkungen

- Holztextur liegt je Fläche einmal (nicht maßstabsgetreu gekachelt); Schnittebene schneidet die Kantenlinien (Edges) nicht.
- Manuell verschobene Zuschnittteile verlieren die Schnittfolge (wird angezeigt) und werden nicht im Projekt gespeichert.
- Querbohrungsprüfung (Fläche ↔ Kante) ist vereinfacht.
- Zeichnungen: keine verdeckten Kanten entfernt (Hüllquader-Umrisse), Bemaßung nur Gesamtmaße + Bohrtabelle.
- DXF-Import: ACIS-Körper (3DSOLID) nicht lesbar → STEP verwenden.
- Bundle ~2,5 MB (gzip ~750 kB) – Code-Splitting für ExcelJS/jsPDF wäre sinnvoll.
- Windows-Build unter Linux braucht Wine → Installer wird per GitHub Action auf `windows-latest` gebaut (Tag `v*` oder manuell „Run workflow“).
- Programm-Icon fehlt (Electron-Standardicon).

## Benötigte Referenzdateien für NC-HOPS (HOLZ-HER CAMPUS)

1. HOPS-Version und Dokumentation der Makros (Bohren vertikal/horizontal, Nut, Tasche, Kontur, Werkstückdefinition, Variablen)
2. Je eine in CAMPUS erstellte und auf der Maschine erfolgreich gelaufene `.hop`-Datei mit: a) Vertikalbohrungen Ø5/Ø8/Ø35, b) Horizontalbohrungen in allen 4 Kanten, c) Nut, d) Tasche, e) Formatfräsung, f) Werkstück mit Wenden (Seite 2)
3. Werkzeugliste der Maschine (Nummern, Durchmesser, Aggregate, Spindelpositionen)
4. Nullpunkt- und Anschlagkonvention der Maschine, Sauger/Spannmittel
Mit diesen Dateien: Postprozessor `src/core/cam.ts → POSTPROCESSORS['hops']` implementieren, Ausgabe gegen die Referenzdateien testen (Golden-File-Tests).

## Nächste Schritte (in dieser Reihenfolge)

1. Installer v0.2.0 (Releases) auf Windows 11 installieren und testen; Tags können aus dieser Umgebung nicht gepusht werden → Release über Actions → „Windows-Installer (Release)“ → Run workflow (Version aus package.json)
1b. Polygonale Bauteile (Zwickel, Schrägschnitte) als Kontur statt Quader
3. Manuelle Zuschnittanordnung im Projekt speichern
4. Herstellerdaten-Workflow: Formular „Bohrbild aus Herstellerunterlage übernehmen“ + Quelle, dann `verified = true`
5. Minifix/Clamex/Cabineo-Generatoren nach verifizierten Daten
6. Gehrung und Formkanten als Geometrie (Three-CSG oder OCCT-B-Rep)
7. HOPS-Postprozessor (sobald Referenzdateien vorliegen)
8. IFC über `web-ifc`, DWG über ODA File Converter (Lizenz prüfen)
9. Code-Splitting, Performance-Test mit 500+ Bauteilen
