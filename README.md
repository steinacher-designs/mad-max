<p align="center"><img src="docs/logo-mark.png" width="110" alt="madmax"><br><b style="font-size:28px">madmax</b></p>

<p align="center">
<b>3D-Konstruktions- und Fertigungssoftware für Tischlereien</b><br>
3D-Modell importieren → Bauteile definieren → Materialien zuweisen → Verbindungen konstruieren → Werkpläne hinterlegen → Fertigung kontrollieren → Zuschnitt optimieren → CNC-Daten exportieren
</p>

<p align="center">
<a href="https://steinacher-designs.github.io/mad-max/"><b>▶ Live-Vorschau im Browser</b></a> ·
<a href="https://steinacher-designs.github.io/mad-max/dev.html"><b>● Live-Entwicklung</b></a> ·
<a href="https://github.com/steinacher-designs/mad-max/releases">Downloads</a> ·
<a href="docs/KURZANLEITUNG.md">Kurzanleitung</a> ·
<a href="docs/STATUS.md">Entwicklungsstatus</a> ·
<a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
<img alt="Version" src="https://img.shields.io/badge/version-0.3.0-111">
<img alt="Status" src="https://img.shields.io/badge/status-in%20Entwicklung-b5562b">
<img alt="Tests" src="https://img.shields.io/badge/tests-46%20bestanden-2f7d4f">
<img alt="Plattform" src="https://img.shields.io/badge/Windows%2010%2F11-Desktop-555">
<img alt="Offline" src="https://img.shields.io/badge/offline-ja-555">
</p>

---

![3D-Arbeitsbereich](docs/screenshots/01-3d-modell.png)

## Aktueller Stand

**Version 0.1.0 – Entwicklungsvorschau.** Der durchgängige Ablauf vom 3D-Modell bis zur Zuschnittliste und zum neutralen CNC-Export funktioniert und ist mit 41 automatisierten Tests abgesichert. **Nicht** fertig: DWG- und IFC-Import, HOPS-Postprozessor (Spezifikation fehlt), verifizierte Herstellerdaten. Die vollständige, ehrliche Übersicht steht in [docs/STATUS.md](docs/STATUS.md).

> Alle Material-, Beschlags- und Verbindungsdaten sind **Vorlagen** und als nicht verifiziert gekennzeichnet. CNC-Dateien sind **Testexporte**. Produktionsfreigabe erst nach Prüfung im CAM-System der Maschine und Freigabe durch den Maschinenbediener.

## Funktionen

| Bereich | Umfang | Status |
|---|---|---|
| **3D-Arbeitsbereich** | Drehen, Zoomen, Auswahl/Mehrfachauswahl, Ausblenden, Isolieren, Transparenz, Schnittebene, Ortho/Perspektive, Draht/Kanten/Material, Abstands- und Winkelmessung, Kollisionsmarkierung | ✅ |
| **Explosion & Montage** | stufenlose Explosion, je Baugruppe, Positionsnummern, Montageanimation mit bearbeitbarer Reihenfolge | ✅ |
| **Import** | STEP, IGES (Open CASCADE), OBJ, STL, glTF/GLB, DXF (3D-Flächen); Original bleibt erhalten; Bauteilerkennung mit Bestätigung | ✅ / DXF teilweise |
| **Freiformen** | Konturplatten (beliebiger Umriss + Ausschnitte) mit CNC-Konturfräsung, 3D-Freiformteile mit Rohling, gedrehte Teile | ✅ (3D-Fräsbahnen ❌) |
| | DWG, IFC | ❌ noch nicht |
| **Material** | Bibliothek ≈ 90 Vorlagen, eigene Materialien, Import/Export, Schichtaufbau mit Furnierbild | ✅ |
| **Maße** | Roh-, Zuschnitt-, Bearbeitungs- und Fertigmaß aus Kanten und Zugaben | ✅ |
| **Kanten** | Editor je Kante, Klick auf Stirnfläche im 3D-Modell, Kantenbedarf | ✅ |
| **Verbindungen** | Holzdübel, Lamello Classic, Domino, Confirmat, eingeschobene Nut – erzeugen Bohrungen/Fräsungen in beiden Teilen | ✅ (Vorlagen) |
| | Minifix, Clamex, Cabineo, Gehrung, Nut & Feder | Eintrag ohne Bearbeitung |
| **Beschläge** | Topfband, Lochreihe System 32, Griff, Führung, Kabeldurchlass, freies Bohrbild | ✅ (Vorlagen) |
| **Projektprüfung** | Durchbohrung, Rand-/Wandabstand, Überschneidung, Kollision, Doppelteile, fehlende Daten – mit Sprung zum Bauteil | ✅ |
| **Excel-Zuschnittliste** | echte .xlsx, 10 Tabellenblätter, Filter, fixierte Kopfzeile, Summen, Druck | ✅ |
| **Zuschnittoptimierung** | Plattensäge mit Schnittfolge, CNC-Nesting, Längenzuschnitt, Restlager, manuelles Verschieben, PDF/SVG/DXF, QR-Etiketten | ✅ |
| **Zeichnungen** | Ansichten, Axonometrie, Explosion, Schnitt, Einzelteil mit Bohrbild, A4–A0, 1:1–1:50 | ✅ |
| **Werkpläne** | PDF/DXF/PNG/JPG/SVG hinterlegen, Zuordnung, geteilte Ansicht | ✅ |
| **CNC** | neutrale CAM-Struktur, Aufspannungen, Werkstückkoordinaten, Vorschau, JSON/DXF/CSV/ZIP | ✅ Testexport |
| | NC-HOPS (.hop), woodWOP, Maestro, Biesse, Format4 | ❌ vorbereitet, Spezifikation fehlt |
| **Projekt** | `.madmax`-Datei (Original, Pläne, Historie), Autosicherung, Rückgängig/Wiederherstellen, Freigabe-Sperre | ✅ |
| **Werkstattmodus** | schreibgeschützt, große Bedienelemente, Fortschritt dokumentieren | ✅ |

## Screenshots

| | |
|---|---|
| ![Explosion](docs/screenshots/02-explosion.png) Explosionsansicht | ![Schnitt](docs/screenshots/03-schnitt.png) Schnittebene, Bearbeitungen |
| ![Zuschnitt](docs/screenshots/04-zuschnitt.png) Plattenoptimierung mit Schnittfolge | ![CNC](docs/screenshots/05-cnc.png) CNC-Vorschau je Aufspannung |
| ![Werkpläne](docs/screenshots/06-werkplaene.png) Einzelteilzeichnung mit Bohrbild | ![Projekt](docs/screenshots/07-projekt.png) Projektprüfung & Fertigungsstatus |
| ![Werkstatt](docs/screenshots/08-werkstatt-montage.png) Werkstattmodus, Montageablauf | |

## Beispielprojekt

Sideboard Eiche furniert, 1200 × 450 × 800 mm: furnierte Spanplatten mit Massivholzanleimern, Fachboden auf Lochreihe, Rückwand in Nut, drei Laden mit Multiplex-Zargen, Drehtür mit Topfscharnieren, Holzdübel, Lamellos, Griffbohrungen und Kabeldurchlass. 30 Bauteile, 40 Verbindungen, 219 Bearbeitungen, 0 Prüfungsfehler.

Erzeugte Beispieldateien liegen in [`examples/`](examples): Projektdatei, Excel-Zuschnittliste, Zuschnittpläne (PDF/SVG/DXF), Zeichnungen, QR-Etiketten, neutraler CNC-Testexport.

## Auf dem Handy

[Live-Vorschau](https://steinacher-designs.github.io/mad-max/) öffnen und installieren: **Android/Chrome:** Menü ⋮ → „App installieren“. **iPhone/Safari:** Teilen → „Zum Home-Bildschirm“. Danach startet madmax wie eine App und läuft auch offline.

## Installation

**Windows 10/11:** Unter [Releases](https://github.com/steinacher-designs/mad-max/releases) `madmax-Setup-x.y.z.exe` (Installer) oder `madmax-portable-x.y.z.exe` laden. Die Dateien sind nicht signiert, deshalb zeigt Windows SmartScreen beim ersten Start einen Hinweis („Weitere Informationen → Trotzdem ausführen“).

**Browser:** [Live-Vorschau](https://steinacher-designs.github.io/mad-max/), läuft vollständig lokal im Browser. Nur in der Desktop-Version gibt es den „Speichern unter“-Dialog und die rotierende Autosicherung im Dateisystem.

**Aus dem Quellcode:**

```bash
npm ci
npm run dev        # Entwicklungsserver http://localhost:5173
npm test           # automatisierte Tests
npm run electron   # Desktop (nach npm run build)
npm run dist:win   # Windows-Installer (unter Windows; unter Linux wird Wine benötigt)
```

## Technologie

React 18 · TypeScript · Three.js / react-three-fiber · Zustand · Open CASCADE (occt-import-js, WASM) · ExcelJS · jsPDF · pdf.js · JSZip · dxf-parser · Vite · Vitest · Electron. Keine kostenpflichtigen APIs, keine Cloud, keine Abos, alles offline.

Details: [docs/TECHNIK.md](docs/TECHNIK.md) · Tests: [docs/TESTBERICHT.md](docs/TESTBERICHT.md)

## Roadmap

1. **0.2** – Herstellerdaten-Workflow (verifizierte Bohrbilder Blum/Hettich/Häfele aus Originalunterlagen), Minifix/Clamex/Cabineo-Bearbeitungen, Gehrung als Geometrie
2. **0.3** – HOPS-Postprozessor auf Basis echter CAMPUS-Referenzdateien, Werkzeugbibliothek je Maschine
3. **0.4** – DWG (über ODA File Converter, falls lizenzrechtlich möglich) und IFC (web-ifc), echte B-Rep-Bauteile statt Hüllquader
4. **0.5** – SQLite-Bibliotheken in der Desktop-Version, mehrere Maschinenprofile, woodWOP-Postprozessor
5. **1.0** – Produktionsreife nach Praxistest in einer Tischlerei

## Entwicklung

Jeder Push auf `main` führt die Tests aus und aktualisiert die Live-Vorschau (GitHub Actions → Pages). Ein Tag `v*` baut den Windows-Installer auf einem Windows-Runner und legt ein Release an. Offene Aufgaben und nächste Schritte stehen in [CONTINUE.md](CONTINUE.md).
