# Changelog

Alle relevanten Änderungen an **madmax**. Format angelehnt an „Keep a Changelog“, Versionierung nach SemVer.

## [0.6.1] – 2026-12-10

### Geändert
- Mad-Max-Modus nerviger: Pop-ups alle 5–11 s (bis zu 6), Pop-ups hupfn beim Zuamochn davon, vertauschte Knöpfe, Rechen-Test („Bist du a Mensch?“), 3×-Bestätigung, Fake-Absturz, 3D-Ansicht steht kurz am Kopf, schiefe Oberfläche, Warte-Mauszeiger, bis zu 2 verweigerte Klicks hintereinander, Knöpfe weichen öfter aus
- Modus-Knopf ohne Farbpaletten-Symbol

## [0.6.0] – 2026-12-10

### Neu
- Mad-Max-Modus 😈: Das Programm ist bös auf dich – dunkle Wüsten-Optik, grantige Pop-ups in Mundart, verweigert manchmal einen Klick („Na, des moch i jetzt ned.“), Knöpfe weichen aus, Wackeln, Fake-„Lösche dein Projekt …“ (Schmäh), grantige Sprüche bei Aktionen, Abschieds-Drama beim Umschalten
- Sicherheit: Der Modus ändert, löscht oder speichert nie Projektdaten; Eingabefelder, 3D-Fenster und Modus-Auswahl werden nie blockiert, höchstens 1 Klick hintereinander wird verweigert, Esc schließt alle Pop-ups

## [0.5.0] – 2026-12-10

### Neu
- Modus-Auswahl oben rechts: Normal, Prinzessin (pink) und Österreich
- Österreich-Modus: Oberfläche in Mundart („Einalodn“, „Z’schnittzettl“, „passt ois“ …), Berge im 3D-Fenster, Almwiesen-Raster, Himmel, ziehende Wolken, Edelweiß-Muster, Rot-Weiß-Rot-Leiste, Schieberegler mit Fahnderl, Mundart-Sprüche bei Aktionen („Leiwand!“, „Bärig! A wahres Meisterstück!“)
- Projektdaten, Bauteilnamen und Eingaben bleiben in jedem Modus unverändert; Exporte bleiben Hochdeutsch

## [0.4.8] – 2026-12-10

### Geändert
- Pink-Modus: noch mehr Glitzer (5 Funkelebenen, 40 Sterne, glitzernde Kopfleiste, Knöpfe, Meldungen und Überschriften)
- Schnörkel-Linien, Perlen-Punktlinien und gestrichelter Rand entfernt

## [0.4.7] – 2026-12-10

### Geändert
- Pink-Modus noch prinzessiger: Zauberstab-Mauszeiger, Herzchen-und-Sterne-Muster, Schnörkel-Ecken im 3D-Fenster, Symbole an den Bereichen (🏰 🔮 🪄 📜 ✂️ 💎 👑), königliche Meldungen, rosa Raster und rosa Auswahl im 3D

## [0.4.6] – 2026-12-10

### Geändert
- Pink-Modus: drei Glitzerebenen mit goldenen und rosa Funken, mehr funkelnde Sterne, Perlenränder, Krönchen über dem aktiven Bereich, „Prinzessinnen-Edition“
- Kein Ruckeln: beim Drehen/Ziehen im 3D-Fenster pausiert die Deko automatisch, keine Glitzerspur beim Ziehen

## [0.4.5] – 2026-12-10

### Neu
- Pink-Modus: Schieberegler als Mascherl 🎀 auf rosa Band
- Pink-Modus: motivierende Prinzessinnen-Sprüche bei Aktionen; bei großen Aktionen (Export, Optimierung, Speichern, Import, Verbindungen …) groß mit Krönchen-Regen

### Behoben
- Pink-Modus ruckelte: keine Filter/Blend-Effekte mehr, nur noch GPU-freundliche Animationen, weniger Deko-Elemente

## [0.4.4] – 2026-12-10

### Geändert
- Pink-Modus noch glitzriger und prinzessiger: funkelnde Sterne, Glitzerspur hinter Maus/Finger, Schimmer, Krönchen auf dem Logo, verschnörkelte Schrift, Schloss, Perlenrand, glänzende Knöpfe und „Willkommen, Prinzessin!“

## [0.4.3] – 2026-12-10

### Neu
- Pink-Modus 👑: Schalter oben rechts – alles pink, Glitzer, schwebende Blumen, Krönchen und Herzen (nur Optik, Projektdaten bleiben unverändert; wird im Browser gemerkt)

## [0.4.2] – 2026-12-10

### Neu
- Zuschnitt: Einstellung „Maße runden“ (exakt / 0,5 mm / ganze mm) – Zuschnitt- und Rohmaße werden immer aufgerundet
- Materialbibliothek mit Durchschnittspreisen (brutto, Stand 12/2026, Baumarkt/Holzhandel AT/DE) als Richtwerte; ältere Projekte bekommen fehlende Preise automatisch ergänzt, eingetragene Preise bleiben
- Beschlagsvorlagen mit Ø-Preisen (Topfscharnier, Vollauszug, Stellfuß); Beschlagsliste und Materialkosten in der Excel-Liste mit Preis und Summe
- Furnierte Spanplatte Eiche 18 / 19 / 20 mm als fertige Plattenwerkstoffe

### Behoben
- Plattenoptimierung: ein übergroßes Teil hat den ganzen Plattenvorrat aufgebraucht, dadurch blieben alle weiteren Teile unplatziert

## [0.4.1] – 2026-12-10

### Geändert
- Kollisionen werden nur noch mit roten Kanten markiert, die Holzoptik bleibt sichtbar
- App lädt immer die neueste Version (Service Worker: Netzwerk zuerst)
- Kantenprüfung nur für frei liegende Kanten; Scharniere aus dem 3D-Modell zählen
- Maßstäbliche Holzmaserung, umlaufende Kante bei Konturplatten

## [0.4.0] – 2026-12-10

### Neu
- **Bauteiltyp aus dem Namen:** Zarge, Ladenfront, Drehtür, Fachboden, Korpusboden … werden aus den Bauteilnamen im STEP erkannt
- **Beschläge aus dem 3D-Modell** (Vollauszug, Topfscharnier, Stellfuß, Kabeldurchlass …) werden als Beschlag geführt: nicht im Holzzuschnitt, in der Beschlagsliste
- **Nuten automatisch erkennen:** eingeschobene Teile (Ladenboden, Rückwand) werden aus der Durchdringung erkannt und als Nut-Bearbeitung angelegt
- **Material nach Plattenstärke zuweisen** (Projekt) und für eine Mehrfachauswahl (Inspektor)
- Umlaute in STEP-Namen werden korrekt gelesen; exakter Hüllquader über echte Kantenrichtungen
- Kollisionsprüfung: Kontur-/Freiform-/Gehrungsteile werden als Hinweis zur Sichtprüfung gemeldet statt als Fehlalarm
- 48 automatisierte Tests

## [0.3.0] – 2026-12-03

### Neu
- **Freiform-Import:** Jeder importierte Körper wird mit einem orientierten Hüllquader vermessen, auch gedrehte Teile.
  - Quader → normales Plattenbauteil (gedreht oder achsparallel)
  - Platte mit beliebigem Umriss und Ausschnitten → **Konturplatte**: echte Form in 3D und Zeichnung, **Außen- und Innenkontur als CNC-Fräsung** (neutrales JSON/DXF)
  - Echte 3D-Freiform → **Freiformteil**: Originalform sichtbar, Material zuweisbar, Rohling (Hüllquader) in Zuschnitt und Kosten, Gewicht aus echtem Volumen
- **Handy-Layout überarbeitet:** feste Kopf- und Navigationsleiste, Icon-Buttons, wischbare Werkzeugleiste, Eigenschaften direkt unter dem 3D-Modell, kein seitliches Überlaufen
- **Neues Icon:** pinkes M auf Lila (App, Handy, Windows, Favicon)
- 46 automatisierte Tests

## [0.2.0] – 2026-12-03

### Neu
- **Beispielprojekt 2: Verkaufspult** nach Werkplan (4100 × 831 × 870 mm, schräger Flügel 15,5°, 76 Bauteile, 105 Verbindungen, 551 Bearbeitungen)
- Gedrehte Baugruppen: Verbindungen und Nuten zwischen gleich ausgerichteten, schräg liegenden Bauteilen; Kollisionsprüfung mit orientierten Quadern (Trennachsentest)
- DXF-Werkplanansicht mit Blöcken, Bemaßungen, Bögen, Zoom; ANSI-Kodierung
- Handy-App: installierbar (PWA), offline nutzbar, mobiles Layout
- Live-Entwicklungsseite (`dev.html`), Programm-Icon
- 44 automatisierte Tests

## [0.1.0] – 2026-12-03 · erste Entwicklungsversion (Vorschau)

### Neu
- Datenmodell in Millimetern: Bauteile mit lokalem Koordinatensystem, Schichtaufbau, Kanten, Bearbeitungen, Verbindungen, Beschläge, Werkpläne, Versionshistorie
- 3D-Arbeitsbereich: Drehen/Zoomen/Verschieben, Auswahl & Mehrfachauswahl, Ausblenden/Isolieren, Transparenz, Schnittebene X/Y/Z, Perspektive/Orthogonal, Ansichten (Iso, Vorne, Seiten, Oben, Hinten), Material/Schattiert/Kanten/Draht, Abstands- und Winkelmessung, Kollisionsmarkierung, Positionsnummern, Bildexport
- Explosionsansicht (stufenlos, baugruppenweise), Montageanimation mit bearbeitbarer Reihenfolge
- Materialbibliothek (≈ 90 Vorlagen, als „nicht verifiziert“ gekennzeichnet), Import/Export als JSON
- Mehrschichtige Aufbauten (Träger, Deck-/Gegenzugfurnier, Oberfläche) mit Roh-, Zuschnitt-, Bearbeitungs- und Fertigmaß
- Kanteneditor (je Kante, auch per Klick im 3D-Modell)
- Parametrische Verbindungen mit echten Bearbeitungen: Holzdübel, Lamello Classic, Festool Domino, Confirmat, eingeschobene Nut (Rückwand/Ladenboden); weitere Typen als Einträge ohne Bearbeitung gekennzeichnet
- Beschlagsvorlagen mit Bohrbild: Topfscharnier, Lochreihe System 32, Griff, Schubladenführung, Verstellfuß, Kabeldurchlass, freies Bohrbild
- Automatische Projektprüfung (Durchbohrung, Randabstand, Wandstärke, Überschneidung, Kollision, doppelte Teile, fehlendes Material/Kanten/Beschläge, CNC-Konfiguration)
- Excel-Zuschnittliste (.xlsx, 10 Tabellenblätter, Century Gothic, Filter, fixierte Kopfzeile, Summen, Druckeinstellungen)
- Zuschnittoptimierung: Plattensäge (Guillotine mit Schnittfolge), freies CNC-Nesting, Massivholz-Längenzuschnitt; Restplattenlager, manuelles Verschieben mit Überlappungsschutz; Export PDF/SVG/DXF; QR-Etiketten
- Technische Zeichnungen aus dem Modell (Ansichten, Axonometrie, Explosion, Schnitt, Einzelteil mit Bohrbild) A4–A0, Maßstäbe 1:1–1:50 + benutzerdefiniert, Export PDF/SVG/DXF
- Werkpläne hochladen (PDF, DXF, PNG, JPG, SVG), Bauteilen/Baugruppen zuordnen, geteilte Ansicht mit einstellbarer Größe
- Neutrale CAM-Struktur, Aufspannungen, Werkstückkoordinaten, Werkzeugzuordnung; Export JSON/DXF/CSV/ZIP (Testexport)
- Import: STEP, IGES (Open CASCADE/WASM), OBJ, STL, glTF/GLB, DXF (3DFACE, Polyface, extrudierte Polylinien) mit Bauteilerkennung
- Projektdatei `.madmax` (ZIP mit Originalmodell, Plänen, Historie), Autosicherung, Rückgängig/Wiederherstellen
- Planungs- und Werkstattmodus
- Electron-Desktop-Hülle, Windows-Installer-Workflow, GitHub-Pages-Live-Vorschau
- 41 automatisierte Tests
