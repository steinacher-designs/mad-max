# madmax – Kurzanleitung

## 1. Projekt öffnen oder Modell importieren
- Beim ersten Start ist das **Beispielprojekt Sideboard** geladen (Menü *Projekt → Neu*).
- **Import** (oben): STEP, IGES, OBJ, STL, glTF/GLB, DXF wählen → Einheit und Achsrichtung prüfen → *Importieren*.
  Erkannte Platten sind mit **?** markiert: Bauteil anklicken → Typ prüfen → ✓ bestätigen. Freiformen bleiben **Netz**, bis du sie bewusst als Hüllquader übernimmst.
- Aus AutoCAD am besten mit `STEPOUT` als STEP exportieren (Volumenkörper bleiben einzeln).

## 2. 3D-Modell
- Linke Maustaste drehen, rechte verschieben, Mausrad zoomen. Klick = Auswahl, **Strg/Umschalt + Klick** = Mehrfachauswahl, **Esc** = Auswahl aufheben.
- **H** ausblenden, **I** isolieren, **Alt+A** alles zeigen. Ansichten Iso/Vorne/Links/…, Ortho/Perspektive, Schnittebene, Transparenz.
- Werkzeug **Lineal**: 2 Punkte = Abstand, 3. Punkt = Winkel. Werkzeug **Kante**: Stirnfläche anklicken → Kanteneditor.
- **Explosion**-Regler; im Baum beim Baugruppen-Symbol nur eine Baugruppe explodieren.

## 3. Bauteil definieren (rechts)
- **Teil**: Name, Baugruppe, Typ, Stückzahl, Maße, Roh-/Zuschnitt-/Bearbeitungs-/Fertigmaß, Status.
- **Material**: Schichten (Träger, Deckfurnier, Gegenzug, Oberfläche), Faserrichtung, Rohzugabe.
- **Kanten**: Art, Material, Stärke, Überstand, Zugabe je Kante.
- **Verb.**: Verbindungen und Beschläge des Teils, Parameter aufklappen.
- **Bearb.**: alle Bohrungen/Nuten/Taschen; manuelle Bohrung anlegen.

## 4. Verbindung konstruieren
Zwei sich berührende Bauteile mit Strg auswählen → rechts erscheinen passende Verbindungen → anklicken. Bohrungen entstehen in beiden Teilen; Anzahl, Abstände und Tiefen unter *Verb.* anpassen. Ein grauer Eintrag bedeutet, dass Herstellerdaten fehlen und deshalb keine Bearbeitung erzeugt wird.

## 5. Zuschnitt
Bereich **Zuschnitt**: Plattenoptimierung (Plattensäge oder CNC-Nesting), Zuschnittliste, Massivholz/Anleimer, Platten- und Restlager. Teile lassen sich per Ziehen verschieben, Überlappungen werden verhindert. Exporte: Excel, PDF, SVG, DXF, QR-Etiketten. Wird ein Etikett gescannt, öffnet sich das Bauteil in madmax.

## 6. Werkpläne
Links das Modell, rechts der Plan. Die Trennlinie lässt sich ziehen. *Zeichnung aus Modell* erzeugt Ansichten, Schnitt, Explosion und Einzelteile mit Bohrbild (A4–A0, Maßstab). *Hinterlegte Werkpläne* nimmt PDF, DXF und Bilder auf; sie lassen sich Bauteilen oder Baugruppen zuordnen.

## 7. CNC
Programme je Bauteil und Aufspannung mit Vorschau, Werkzeugzuordnung und Export als JSON/DXF/CSV/ZIP. **Testexporte!** Werkzeuge trägst du unter *Projekt → CNC-Maschinenprofil* ein. HOPS ist noch nicht verfügbar.

## 8. Fertigung & Werkstatt
*Projekt*: automatische Prüfung (Klick führt zum Bauteil), Fertigungsstatus und Freigabe (sperrt die Konstruktion). Der **Werkstattmodus** (oben rechts) ist schreibgeschützt und hat größere Bedienelemente. Status und Notizen lassen sich dort weiterhin pflegen. *Montage*: Schritt für Schritt mit Animation.

## 9. Speichern
**Strg+S** speichert die `.madmax`-Projektdatei mit Originalmodell, Plänen und Historie. Zusätzlich sichert madmax automatisch: im Browser im lokalen Speicher, in der Desktop-Version in `%APPDATA%\madmax\autosave` mit 10 Versionen. **Strg+Z / Strg+Y** machen rückgängig bzw. wiederholen.
