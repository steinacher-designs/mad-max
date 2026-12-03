# Entwicklungsstatus – ehrliche Übersicht (0.1.0)

✅ implementiert und getestet · 🟡 teilweise / mit Einschränkungen · ❌ nicht implementiert

| Anforderung | Status | Anmerkung |
|---|---|---|
| Lokale Desktop-App Windows, offline | 🟡 | Electron-App fertig. Den Installer baut GitHub Actions (Windows-Runner), auf echtem Windows noch ungetestet |
| Keine Abos/APIs, lokale Daten | ✅ | |
| Automatische Sicherung, Undo/Redo | ✅ | |
| SQLite | ❌ | JSON in Projektdatei + Bibliotheks-Import/Export |
| Import STEP/IGES/OBJ/STL/glTF | ✅ | orientierter Hüllquader: Platten (auch gedreht), Konturplatten mit CNC-Kontur, 3D-Freiformen; Bohrungen aus STEP werden noch nicht als Bearbeitung übernommen |
| Freiformen | 🟡 | Konturplatten: ✅ inkl. Konturfräsung. Echte 3D-Freiformen: Darstellung, Material, Rohling ✅; 3D-Fräsbahnen ❌ |
| Import DXF | 🟡 | 3DFACE, Polyface, extrudierte Polylinien, Blöcke ohne Rotation; kein 3DSOLID |
| Import DWG / IFC | ❌ | Hinweis auf STEP/DXF; Roadmap |
| Layer, Blöcke, Namen, Farben | 🟡 | Namen/Farben/Layer ja; Baugruppen aus STEP-Struktur nur als Gruppenname |
| Automatische Bauteilerkennung + Bestätigung | ✅ | heuristisch, immer unbestätigt |
| Originalmodell bleibt erhalten | ✅ | |
| Trennen/Gruppieren/Umbenennen | 🟡 | Trennen zusammenhängender Netze automatisch; Gruppieren/Umbenennen manuell |
| 3D-Viewer (alle Funktionen §4) | ✅ | Dickenmessung über Eigenschaften/Messwerkzeug |
| Explosion, je Baugruppe, Montageanimation | ✅ | Verbindungsmittel als Bearbeitungen sichtbar |
| Materialbibliothek | ✅ | Vorlagen unverifiziert, Preise leer |
| Furnierbilder | 🟡 | als Eigenschaft; keine Darstellung/Optimierung zusammenhängender Furnierbilder |
| Mehrschichtaufbauten, 4 Maßarten | ✅ | |
| Kanteneditor im 3D | ✅ | Formkanten (Fase/Radius/Profil) nur als Daten |
| Verbindungen mit Bearbeitungen | 🟡 | Dübel, Lamello Classic, Domino, Confirmat, Nut; übrige ohne Daten |
| Herstellerverbindungen verifiziert | ❌ | bewusst nicht erfunden |
| Beschlagsbibliothek | 🟡 | generische Vorlagen; Herstellerdaten fehlen; Hersteller-CAD als Referenz importierbar |
| Bauteilverzeichnis, Synchronisation | ✅ | |
| Werkpläne laden/zuordnen/Split-View | ✅ | DWG-Pläne nein |
| Zeichnungen aus Modell | ✅ | ohne Entfernung verdeckter Kanten, Bemaßung vereinfacht |
| Excel-Zuschnittliste (10 Blätter) | ✅ | |
| Plattensäge / Nesting / Längen | ✅ | Furnierzuschnitt nicht separat optimiert |
| Manuelles Verschieben | 🟡 | wird nicht im Projekt gespeichert |
| Export PDF/Excel/SVG/DXF, QR-Etiketten | ✅ | |
| Neutrale CAM-Struktur, Vorschau, ZIP | ✅ | Testexport |
| HOPS-Postprozessor | ❌ | Referenzdateien nötig (siehe CONTINUE.md) |
| Maschinenprofil | 🟡 | 1 Profil, Werkzeuge manuell, keine Aggregate/Sauger |
| Produktionsdashboard, Projektprüfung | ✅ | |
| Planungs-/Werkstattmodus | ✅ | Tablet nicht getestet |
| Beispielprojekt + Ausgaben | ✅ | `examples/` |
| Automatisierte Tests | ✅ | 41 |
| GitHub, Pages, Actions, Live-Entwicklung | ✅ | |
