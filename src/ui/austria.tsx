// Österreich-Modus: Oberfläche in Mundart, Berge, Wolken, Rot-Weiß-Rot.
// Ändert nur die Anzeige – Projektdaten, Bauteilnamen und Eingaben bleiben unberührt.
import { useEffect, useState } from 'react';
import { useTheme } from './pink';
import { useStore } from '../store';

/** Hochdeutsch → Mundart (nur vollständige UI-Beschriftungen, keine Teilwörter) */
const DICT: Record<string, string> = {
  // Hauptbereiche
  'Projekt': "S'Projekt", '3D-Modell': '3D-Gschicht', 'Konstruktion': 'Z’sammbau-Plan', 'Werkpläne': 'Werchplän',
  'Zuschnitt': 'Z’schnitt', 'CNC': 'CNC-Kastl', 'Montage': 'Z’sammbaun',
  // Kopfleiste
  'Import': 'Einalodn', 'Export': 'Ausalodn', 'Planungsmodus': 'Planerei', 'Werkstattmodus': 'Werkstått', 'Neu': 'Nei',
  'Leeres Projekt': 'Laares Projekt', 'Projekt öffnen (.madmax)': 'Projekt aufmåchn (.madmax)', 'Speichern unter … ': 'Speichan unta … ',
  'Versionshistorie': 'Wos bisher woa', 'Projektinformationen': 'Wos ma übas Projekt wissn', 'Projektname': 'Nama vom Projekt', 'Kunde': 'Kundschaft',
  // Seitenleisten
  'Struktur': 'Aufbau', 'Material': 'Zeig', 'Beschläge': 'Beschläg', 'Verb.': 'Gschraubts', 'Verbindungen': 'Vabindungen',
  'Alle zeigen': 'Ois zoagn', 'Isolieren': 'Alloa zoagn', 'Ausblenden': 'Wegtuan', 'Teil': 'Trumm', 'Kanten': 'Kantn', 'Bearb.': 'Werkln',
  'Bauteil': 'Trumm', 'Bezeichnung': 'Nama', 'Baugruppe': 'Gruppn', 'Typ': 'Wos is', 'Stückzahl': 'Wia vü', 'Anzahl': 'Wia vü',
  'Abmessungen (mm)': 'Wia groß (mm)', 'Länge (X)': 'Läng (X)', 'Breite (Y)': 'Broadn (Y)', 'Stärke (Z)': 'Dickn (Z)', 'Position X/Y/Z': 'Wo’s steht X/Y/Z',
  'Länge': 'Läng', 'Stärke': 'Dickn', 'Tiefe': 'Tiaf', 'Höhe': 'Hechn', 'Fläche': 'Flächn', 'Volumen': 'Wia vü drin is',
  'Kennwerte': 'Zoin', 'Gewicht': 'Gwicht', 'Materialkosten': 'Wos’s kost', 'Bearbeitungen': 'Werkln', 'Fertigung': 'Mochn',
  'Status': 'Wia schauts aus', 'Anmerkungen': 'Gschriebns', 'Oberfläche': 'Drüba', 'Schicht': 'Schicht’l', 'Schichtaufbau ': 'Wia’s aufbaut is ',
  'Rohformat L × B': 'Rohplattn L × B', 'Hersteller': 'Wer’s mocht', 'Vorlage': 'Vurlåg', 'Vorlagen': 'Vurlågn', 'entfernen': 'weg damit',
  'Kein Material definiert.': 'Ka Zeig ausgmocht.', 'Noch keine Bauteile.': 'No ka Trumm do.',
  // 3D-Fenster
  'Iso': 'Schräg', 'Vorne': 'Vuan', 'Links': 'Lings', 'Rechts': 'Rechts', 'Oben': 'Obn', 'Unten': 'Untn', 'Hinten': 'Hint’n',
  'Persp.': 'Echt', 'Ortho': 'Grod', 'Schattiert': 'Schattiat', 'Draht': 'Drahtl', 'Explosion': 'Ausanaund', 'Transparenz': 'Durchschaun',
  'Transparenz ': 'Durchschaun ', 'Schnitt': 'Aufschneidn', 'Pos.': 'Nr.',
  // Zuschnitt
  'Plattenoptimierung': 'Plattn eiteiln', 'Zuschnittliste': 'Z’schnittzettl', 'Massivholz / Anleimer': 'Massivholz / Anleima',
  'Platten- & Restlager': 'Plattn- & Restlåga', 'Neu optimieren': 'Nomoi ausrechnen', 'Excel-Zuschnittliste': 'Excel-Zettl', 'Etiketten (QR)': 'Pickerl (QR)',
  'Verfahren': 'Wia', 'Sägeblatt': 'Sågblått', 'Besäumung': 'Saum', 'Maße runden': 'Rund måchn', 'Zuschnitt runden': 'Rund måchn',
  'exakt': 'gaunz genau', 'auf ganze mm': 'auf gaunze mm', 'auf 0,5 mm': 'auf hoibe mm', 'identische Teile zusammenfassen': 'gleiche Trümma z’sammtuan',
  'Platte': 'Plattn', 'Rest': 'Rest’l', 'Mindestrest (mm)': 'Kloanstes Rest’l (mm)',
  // Prüfung / Status
  'keine Fehler': 'passt ois', 'Prüfung': 'Nåchschaun', 'Keine Auffälligkeiten.': 'Passt scho, nix gfundn.', 'In 3D prüfen': 'In 3D anschaun',
  'Fortschritt': 'Wia weit ma san', 'Fertigungsstatus': 'Wia weit’s is', 'vollständig': 'fertig', 'fehlt': 'fehlt no', 'freigegeben': 'passt, frei',
  'Zur Fertigung freigeben': 'Ab in d’ Werkstått', 'Freigabe aufheben': 'Doch no ned', 'verifiziert': 'gschaut', 'Verifiziert': 'Gschaut', 'unbestätigt': 'no ned gschaut',
  // Allgemein
  'Zurück': 'Z’ruck', 'Speichern': 'Speichan', 'Löschen': 'Weg damit', 'Abbrechen': 'Lossn', 'Übernehmen': 'Passt, nimm', 'Schließen': 'Zuamåchn',
  'Werkzeug': 'Werkzeig', 'Modell': 'Modö', 'Seite': 'Seitn', 'Winkel °': 'Winkl °', 'Quelle': 'Herkunft', 'Gruppieren': 'Z’sammtuan',
}
const PH: Record<string, string> = { 'Bauteile filtern …': 'Trümma suachn …' };

const SKIP = 'input, textarea, select, .tree, [contenteditable], .pquote, .atquote, code, pre, .planbox svg';
const orig = new WeakMap<Text, string>();

function translateNode(n: Text) {
  const raw = n.data;
  const key = raw.trim();
  if (!key) return;
  const t = DICT[key];
  if (!t) return;
  const el = n.parentElement;
  if (!el || el.closest(SKIP)) return;
  if (!orig.has(n)) orig.set(n, raw);
  n.data = raw.replace(key, t);
}
function walk(root: Node) {
  if (root.nodeType === 3) { translateNode(root as Text); return; }
  if (!(root instanceof Element)) return;
  if (root.closest(SKIP)) return;
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) translateNode(n as Text);
  root.querySelectorAll<HTMLInputElement>('input[placeholder]').forEach(i => {
    const p = PH[i.placeholder]; if (p) { i.dataset.phOrig = i.placeholder; i.placeholder = p; }
  });
}
function restoreAll() {
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) { const o = orig.get(n as Text); if (o !== undefined) { (n as Text).data = o; orig.delete(n as Text); } }
  document.querySelectorAll<HTMLInputElement>('input[data-ph-orig]').forEach(i => { i.placeholder = i.dataset.phOrig!; delete i.dataset.phOrig; });
}

/** Übersetzt die Oberfläche laufend in Mundart (gebündelt pro Frame, damit nix ruckelt) */
export function AustriaDialect() {
  const on = useTheme() === 'at';
  useEffect(() => {
    if (!on) return;
    walk(document.body);
    let pending = new Set<Node>(), raf = 0;
    const flush = () => { raf = 0; const list = pending; pending = new Set(); list.forEach(walk); };
    const mo = new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'characterData') { const t = m.target as Text; if (!orig.has(t) || DICT[t.data.trim()]) pending.add(t); }
        else m.addedNodes.forEach(n => pending.add(n));
      }
      if (!raf && pending.size) raf = requestAnimationFrame(flush);
    });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true });
    return () => { mo.disconnect(); cancelAnimationFrame(raf); restoreAll(); };
  }, [on]);
  return null;
}

const QUOTES_SMALL = [
  'Passt scho! 👍', 'Leiwand! 🏔️', 'Schee wos d’ do måchst! 🌲', 'Gaunz a Feine Oabeit! 🪵', 'Weida so, des wird wos! ⛰️',
  'Ois im Lot! 📐', 'Do schaust, gö? 😄', 'A Hackler bist! 🔨', 'Ned schlecht, Herr Nachbar! 🐄', 'Langsam owa sicha! 🥾',
];
const QUOTES_BIG = [
  'Bärig! A wahres Meisterstück! 🏔️✨', 'Oida, des is ur leiwand! 🎉', 'Do kau ma nur sogn: Hut ab! 🎩', 'Des is a Hit – bis aufi auf’n Großglockner! ⛰️',
  'Do jodlt sogar da Hausberg! 🎶', 'So guat, do gibt’s glei a Kaiserschmarrn! 🥞', 'Hawedere, des håt si auszoit! 💪', 'Weltklasse aus da Werkstått! 🇦🇹',
];
const COOL = /export|excel|optimier|cnc|gespeichert|angelegt|importiert|zugewiesen|erstellt|freigegeben|pdf|dxf|etikett/i;
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];

/** Österreich-Deko (Wolken, Edelweiß) und Mundart-Sprüche bei Aktionen */
export function AustriaDeco() {
  const on = useTheme() === 'at';
  const [q, setQ] = useState<{ text: string; big: boolean; id: number } | null>(null);
  const [hello, setHello] = useState(false);
  useEffect(() => {
    if (!on) return;
    setHello(true);
    const h = setTimeout(() => setHello(false), 2600);
    let lastSmall = 0, lastBig = 0, timer: ReturnType<typeof setTimeout> | undefined;
    const show = (big: boolean) => {
      const now = Date.now();
      if (big ? now - lastBig < 2500 : now - lastSmall < 9000 || now - lastBig < 4000) return;
      if (big) lastBig = now; else lastSmall = now;
      setQ({ text: pick(big ? QUOTES_BIG : QUOTES_SMALL), big, id: now });
      clearTimeout(timer);
      timer = setTimeout(() => setQ(null), big ? 3800 : 2800);
    };
    const unsub = useStore.subscribe((st, prev) => {
      if (st.toast && st.toast !== prev.toast && st.toast.kind === 'ok' && COOL.test(st.toast.text)) show(true);
      else if (st.past.length > prev.past.length && st.project !== prev.project) show(false);
    });
    return () => { unsub(); clearTimeout(timer); clearTimeout(h); };
  }, [on]);
  if (!on) return null;
  return <>
    <div className="atdeco" aria-hidden>
      <span className="cloud c1">☁️</span><span className="cloud c2">☁️</span><span className="cloud c3">☁️</span>
      {hello && <div className="athello">Servus und griaß di! 🏔️</div>}
    </div>
    {q && <div className={'atquote' + (q.big ? ' big' : '')} key={q.id} aria-live="polite">
      {q.big && <div className="atrain" aria-hidden>{Array.from({ length: 12 }, (_, i) => <span key={i} style={{ left: (i * 8 + 4) + '%', animationDelay: (i % 4) * 0.15 + 's' }}>{['🏔️', '🌲', '🥨', '🎿', '🐄', '🇦🇹'][i % 6]}</span>)}</div>}
      <div className="ptext">{q.text}</div>
    </div>}
  </>;
}
