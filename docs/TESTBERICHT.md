# Testbericht – madmax 0.1.0 (2026-12-03)

## Automatisierte Tests (Vitest) – 41/41 bestanden
| Bereich | Tests |
|---|---|
| Maßeinheiten & Koordinatentransformation | Rahmen orthonormal, lokal↔Welt verlustfrei, AABB in mm |
| Schichtaufbau, Kantenabzüge, Zuschnittmaße | Schichtsumme, Bearbeitungs-/Zuschnitt-/Rohmaß, Furnier- und Kantenbedarf |
| Verbindungsmittel & Bohrpositionen | Kontakterkennung, Verteilung (symmetrisch, fix), Dübelbohrungen in beiden Teilen an identischer Weltposition, Flächenzuordnung, Prüfung Durchbohrung, Prüfung Wandstärke |
| Beispielprojekt | Umfang, **0 Prüfungsfehler**, Rückwandnuten, Zusammenfassung der Zuschnittliste, Optimierung ohne Überlappung |
| Zuschnittoptimierung | Guillotine: vollständig, Faser eingehalten, kein Schnitt durch ein Teil; Nesting ohne Überlappung; Überlappungsprüfung; Übergrößen; Längenzuschnitt |
| CAM | Werkstückkoordinaten Seite 2 und Nullpunkte, Sortierung/Nummerierung, fehlendes Werkzeug, CSV vollständig |
| Excel-Export | 10 Blätter, Kopfzeile, fixiert, Autofilter, Century Gothic, Summenformeln, Pflichtspalten |
| Projektspeicherung | Speichern und Laden verlustfrei inkl. Originalmodell und Plänen |
| Geometrieimport & Erkennung | OBJ (mm, m + Y oben), STL-Netz, STEP und IGES über Open CASCADE, DXF-3DFACE, DWG-Ablehnung |
| Zeichnungen & Exporte | Einzelteil mit Bohrungen, 6 Gesamtansichten, DXF/SVG-Zuschnittplan, CNC-ZIP ohne .hop, mit Testvermerk |

## Oberflächentests (Chrome headless, Playwright)
- Start, 3D-Darstellung (WebGL), alle 7 Bereiche geöffnet und per Screenshot geprüft
- Auswahl, Inspektor, Explosion, Schnittebene, Montageanimation, Werkstattmodus
- Import über den Dialog: STEP (Freiform → Netz), OBJ (5 Platten erkannt, Kamera passt sich an)
- Downloads: Excel-Zuschnittliste, QR-Etiketten
- Gefundene und behobene Fehler: Dübel-Durchbohrung wurde als „gewollt“ markiert; Leerstellen im Layout (Eingabefelder in Zeilen); CSP blockierte Open CASCADE; Kamera passte sich nach dem Import nicht an; Electron-Startfehler (Initialisierungsreihenfolge)

## Desktop (Electron unter Xvfb)
Die Anwendung startet über `app://`. Projekt geladen (30 Teile), WebGL-Canvas vorhanden, Desktop-API verfügbar, lokaler Speicher funktioniert, WASM/fetch liefert 200.

## Nicht getestet / offen
- Windows-Installer auf echtem Windows 10/11 (Build per GitHub Action)
- Große Modelle (> 500 Bauteile), echte AutoCAD-Exporte von Kunden
- Tablet-Bedienung (Touch) im Werkstattmodus
- CNC-Dateien auf einer Maschine (bewusst nicht: Testexport)
