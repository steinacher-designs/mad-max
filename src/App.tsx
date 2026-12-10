import { PinkDeco, PinkToggle, PrincessQuotes } from './ui/pink';
import { AustriaDeco, AustriaDialect } from './ui/austria';
import { MadMode } from './ui/mad';
import { useEffect, useMemo, useState } from 'react';
import { useStore, clearAutosave, type View } from './store';
import { Sidebar } from './ui/Sidebar';
import { Inspector } from './ui/Inspector';
import { Viewport } from './ui/Viewport';
import { ProjectView } from './views/ProjectView';
import { CutView } from './views/CutView';
import { CncView } from './views/CncView';
import { PlansView } from './views/PlansView';
import { AssemblyView } from './views/AssemblyView';
import { Icon, Sel } from './ui/common';
import { checkProject } from './core/checks';
import { sampleProject, emptyProject, rebuildOps, renumber, detectInsertGrooves } from './core/project';
import { verkaufspultProject } from './core/verkaufspult';
import { saveProjectFile, loadProjectFile, download, pickFile } from './io/files';
import { importFile, IMPORT_FORMATS } from './io/import';
import { buildWorkbook } from './io/xlsx';
import { runOptimization } from './core/cutlist';
import { camZip, cutPlanPdf } from './io/exports';

const VIEWS: View[] = ['Projekt', '3D-Modell', 'Konstruktion', 'Werkpläne', 'Zuschnitt', 'CNC', 'Montage'];
export const isDesktop = () => !!(window as any).madmaxDesktop;
export const APP_VERSION = '0.6.1';

export default function App() {
  const s = useStore();
  const prj = s.project;
  const issues = useMemo(() => checkProject(prj), [prj]);
  const collisions = useMemo(() => new Set(issues.filter(i => i.category === 'Kollision' && i.severity === 'Fehler' && i.partId).map(i => i.partId!)), [issues]);
  useEffect(() => { useStore.setState({ collisions } as any); }, [collisions]);
  const [menu, setMenu] = useState<'' | 'datei' | 'export'>('');
  const [importDlg, setImportDlg] = useState<File | null>(null);

  // Tastenkürzel
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const st = useStore.getState();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? st.redo() : st.undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); st.redo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveAs(); }
      else if (e.key === 'Escape') st.set({ selection: [], tool: 'auswahl' });
      else if (e.key.toLowerCase() === 'h' && st.selection.length) st.set({ hidden: new Set([...st.hidden, ...st.selection]), selection: [] });
      else if (e.key.toLowerCase() === 'i' && st.selection.length) st.set({ isolated: st.selection });
      else if (e.key.toLowerCase() === 'a' && e.altKey) st.set({ hidden: new Set(), isolated: null });
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  // QR-Etikett: #teil=<id>
  useEffect(() => {
    const go = () => {
      const m = /teil=([^&]+)/.exec(location.hash);
      if (m) { const id = decodeURIComponent(m[1]); if (useStore.getState().project.parts.some(p => p.id === id)) { useStore.setState({ selection: [id], view: '3D-Modell', isolated: null }); useStore.getState().notify('Bauteil aus Etikett geöffnet.'); } else useStore.getState().notify('Bauteil aus Etikett nicht im geöffneten Projekt.', 'warn'); }
    };
    go(); window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, []);
  useEffect(() => { document.title = `${prj.name} – madmax`; }, [prj.name]);

  const saveAs = async () => {
    const st = useStore.getState();
    const blob = await saveProjectFile(st.project);
    download(blob, `${st.project.name.replace(/[^\wäöüÄÖÜß\- ]/g, '').trim() || 'projekt'}.madmax`);
    useStore.setState({ dirty: false });
    st.notify('Projektdatei gespeichert (.madmax).');
  };
  const open = async () => {
    const [f] = await pickFile('.madmax,.zip');
    if (!f) return;
    try { const p = await loadProjectFile(f); s.setProject(p, 'Projekt geöffnet'); s.notify(`„${p.name}“ geöffnet.`); } catch (e: any) { s.notify('Öffnen fehlgeschlagen: ' + e.message, 'err'); }
  };
  const doImport = async () => {
    const [f] = await pickFile(IMPORT_FORMATS.flatMap(x => x.ext.map(e => '.' + e)).join(','));
    if (f) setImportDlg(f);
  };
  const exp = async (k: string) => {
    setMenu('');
    try {
      if (k === 'projekt') return saveAs();
      if (k === 'xlsx') { const b = await buildWorkbook(prj, runOptimization(prj, 'saw')); download(new Blob([b]), `${prj.name}_Zuschnittliste.xlsx`); }
      if (k === 'pdf') download(cutPlanPdf(runOptimization(prj, 'saw'), prj), `${prj.name}_Zuschnittplan.pdf`);
      if (k === 'cnc') download(await camZip(prj), `${prj.name}_CNC_Test.zip`);
      if (k === 'json') download(JSON.stringify(prj, null, 1), `${prj.name}.json`, 'application/json');
      s.notify('Export erstellt.');
    } catch (e: any) { s.notify('Export fehlgeschlagen: ' + e.message, 'err'); }
  };
  const errs = issues.filter(i => i.severity === 'Fehler').length, warns = issues.filter(i => i.severity === 'Warnung').length;
  const sel = prj.parts.filter(p => s.selection.includes(p.id));
  const view = s.view;
  return <div className={'app' + (s.workshop ? ' workshop' : '')} onClick={() => menu && setMenu('')}>
    <PinkDeco />
    <PrincessQuotes />
    <AustriaDeco />
    <AustriaDialect />
    <MadMode />
    <div className="topbar">
      <div className="brand"><img src="./icons/mark-v2.png" alt="" width={24} height={24} style={{ display: 'block' }} />madmax <small>v{APP_VERSION}</small></div>
      <input className="prjname" value={prj.name} disabled={s.workshop || prj.locked} onChange={e => useStore.setState({ project: { ...prj, name: e.target.value }, dirty: true })} />
      {s.dirty && <span className="hint" title="Automatisch lokal gesichert">● ungespeichert · Autosicherung aktiv</span>}
      <span className="sp" />
      <div className="menu"><button className="btn ghost" onClick={e => { e.stopPropagation(); setMenu(menu === 'datei' ? '' : 'datei'); }}><Icon n="folder" /><span className="lbl">Projekt</span></button>
        {menu === 'datei' && <div className="dd" onClick={e => e.stopPropagation()}>
          <button onClick={() => { setMenu(''); open(); }}>Projekt öffnen (.madmax)</button>
          <button onClick={() => { setMenu(''); saveAs(); }}>Speichern unter … <span className="hint" style={{ marginLeft: 'auto' }}>Strg+S</span></button>
          <div className="hd">Neu</div>
          <button onClick={() => { setMenu(''); if (confirmLoss()) s.setProject(emptyProject(), 'Neues Projekt'); }}>Leeres Projekt</button>
          <button onClick={() => { setMenu(''); if (confirmLoss()) { s.setProject(sampleProject(), 'Beispielprojekt geladen'); s.set({ viewPreset: { name: 'iso', n: s.viewPreset.n + 1 } }); } }}>Beispielprojekt Sideboard</button>
          <button onClick={() => { setMenu(''); if (confirmLoss()) { s.setProject(verkaufspultProject(), 'Beispielprojekt Verkaufspult geladen'); s.set({ view: '3D-Modell', viewPreset: { name: 'iso', n: s.viewPreset.n + 1 } }); } }}>Beispielprojekt Verkaufspult (nach Werkplan)</button>
          <div className="hd">Sicherung</div>
          <button onClick={() => { setMenu(''); clearAutosave(); s.notify('Lokale Autosicherung gelöscht.'); }}>Autosicherung zurücksetzen</button>
        </div>}
      </div>
      <button className="btn ghost" title="Speichern (Strg+S)" onClick={saveAs}><Icon n="save" /></button>
      <button className="btn ghost" title="Rückgängig (Strg+Z)" disabled={!s.past.length} onClick={s.undo}><Icon n="undo" /></button>
      <button className="btn ghost" title="Wiederherstellen (Strg+Y)" disabled={!s.future.length} onClick={s.redo}><Icon n="redo" /></button>
      <button className="btn" disabled={s.workshop || prj.locked} onClick={doImport}><Icon n="import" /><span className="lbl">Import</span></button>
      <div className="menu"><button className="btn" onClick={e => { e.stopPropagation(); setMenu(menu === 'export' ? '' : 'export'); }}><Icon n="export" /><span className="lbl">Export</span></button>
        {menu === 'export' && <div className="dd" onClick={e => e.stopPropagation()}>
          <button onClick={() => exp('projekt')}>Projektdatei (.madmax)</button>
          <button onClick={() => exp('xlsx')}>Excel-Zuschnittliste (.xlsx)</button>
          <button onClick={() => exp('pdf')}>Zuschnittplan (.pdf)</button>
          <button onClick={() => exp('cnc')}>CNC neutral – Testexport (.zip)</button>
          <button onClick={() => exp('json')}>Projektdaten (.json)</button>
          <div className="hd">Weitere Exporte in den Bereichen Zuschnitt, CNC und Werkpläne</div>
        </div>}
      </div>
      <PinkToggle />
      <button className={'btn' + (s.workshop ? ' on' : '')} style={{ marginLeft: 8 }} onClick={() => s.set({ workshop: !s.workshop, tool: 'auswahl' })} title="Reduzierte Oberfläche, Konstruktion schreibgeschützt"><Icon n="wrench" /><span className="lbl">{s.workshop ? 'Werkstattmodus' : 'Planungsmodus'}</span></button>
    </div>
    <div className="nav">
      {VIEWS.filter(v => !s.workshop || v !== 'Konstruktion').map(v => <button key={v} className={view === v ? 'active' : ''} onClick={() => s.set({ view: v, assemblyStep: null })}>{v}</button>)}
      <span className="sp" />
      {!isDesktop() && <a className="pill" style={{ alignSelf: 'center', marginRight: 6, textDecoration: 'none', color: 'var(--accent)' }} href="./dev.html" target="_blank" rel="noopener">● Live-Entwicklung</a>}
      {!isDesktop() && <span className="pill desk" style={{ alignSelf: 'center' }} title="Browser-Vorschau: Dateien werden heruntergeladen statt direkt gespeichert. Autosicherung im Browser-Speicher.">Browser-Vorschau</span>}
      {prj.locked && <span className="pill ok" style={{ alignSelf: 'center', marginLeft: 6 }}><Icon n="lock" size={11} />freigegeben</span>}
    </div>
    {view === 'Projekt' && <div className="main full"><ProjectView /></div>}
    {(view === '3D-Modell' || view === 'Konstruktion') && <div className="main"><Sidebar /><Viewport /><div className="panel right"><Inspector /></div></div>}
    {view === 'Werkpläne' && <div className="main full"><PlansView /></div>}
    {view === 'Zuschnitt' && <div className="main full"><CutView /></div>}
    {view === 'CNC' && <div className="main full"><CncView /></div>}
    {view === 'Montage' && <AssemblyView />}
    <div className="status">
      <span>Auswahl: <b>{sel.length ? sel.length === 1 ? `Pos. ${sel[0].pos} ${sel[0].name} · ${sel[0].length} × ${sel[0].width} × ${sel[0].thickness} mm` : `${sel.length} Bauteile` : '—'}</b></span>
      {sel.length === 1 && <span>Ursprung: <b className="mono">{sel[0].frame.origin.map(v => v.toFixed(1)).join(' / ')}</b></span>}
      <span className="sp" />
      <span style={{ cursor: 'pointer' }} onClick={() => s.set({ view: 'Projekt' })}>{errs ? <span className="pill err">{errs} Fehler</span> : <span className="pill ok">keine Fehler</span>} {warns > 0 && <span className="pill warn">{warns} Warnungen</span>}</span>
      <span>Fertigung: <b>{prj.parts.filter(p => p.status === 'Fertig').length}/{prj.parts.length} fertig</b></span>
      <span>mm · {s.workshop ? 'Werkstatt' : 'Planung'}</span>
    </div>
    {s.toast && <div className={'toast ' + s.toast.kind}>{s.toast.text}</div>}
    {importDlg && <ImportDialog file={importDlg} onClose={() => setImportDlg(null)} />}
  </div>;
}

function confirmLoss() { return !useStore.getState().dirty || window.confirm('Ungespeicherte Änderungen verwerfen? (Rückgängig bleibt möglich)'); }

function ImportDialog({ file, onClose }: { file: File; onClose: () => void }) {
  const s = useStore();
  const ext = file.name.split('.').pop()!.toLowerCase();
  const [unit, setUnit] = useState(ext === 'gltf' || ext === 'glb' ? '1000' : '1');
  const [yUp, setYUp] = useState(ext === 'gltf' || ext === 'glb' || ext === 'obj');
  const [recognize, setRecognize] = useState(true);
  const [mode, setMode] = useState<'neu' | 'hinzu'>('neu');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const run = async () => {
    setBusy(true);
    try {
      const r = await importFile(file, { unit: Number(unit), yUp, recognize });
      setLog(r.log);
      const base = mode === 'neu' ? emptyProject(file.name.replace(/\.[^.]+$/, '')) : structuredClone(s.project);
      base.original = r.original;
      base.parts.push(...r.parts);
      renumber(base); rebuildOps(base);
      const grooves = detectInsertGrooves(base);
      if (grooves) r.log.push(`${grooves} Nut(en) für eingeschobene Teile erkannt.`);
      base.assemblyOrder = base.parts.map(p => p.id);
      s.setProject(base, `Import ${file.name}`);
      s.set({ view: '3D-Modell', viewPreset: { name: 'iso', n: s.viewPreset.n + 1 } });
      s.notify(r.log.join(' '), r.parts.some(p => p.isMeshOnly) ? 'warn' : 'ok');
      onClose();
    } catch (e: any) { setLog([e.message]); }
    setBusy(false);
  };
  return <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.25)', display: 'grid', placeItems: 'center', zIndex: 80 }} onClick={onClose}>
    <div style={{ background: '#fff', width: 480, border: '1px solid var(--line2)' }} onClick={e => e.stopPropagation()}>
      <div className="sec"><h4>3D-Modell importieren</h4><b>{file.name}</b> <span className="hint">({(file.size / 1024).toFixed(0)} kB)</span></div>
      <div className="sec"><div className="kv">
        <label>Einheit der Datei</label><Sel value={unit} options={[{ v: '1', l: 'Millimeter' }, { v: '10', l: 'Zentimeter' }, { v: '1000', l: 'Meter' }, { v: '25.4', l: 'Zoll' }]} onChange={setUnit} />
        <label>Achsen</label><Sel value={yUp ? 'y' : 'z'} options={[{ v: 'z', l: 'Z oben (CAD, AutoCAD, STEP)' }, { v: 'y', l: 'Y oben (glTF, viele OBJ)' }]} onChange={v => setYUp(v === 'y')} />
        <label>Bauteilerkennung</label><Sel value={recognize ? 'ja' : 'nein'} options={['ja', 'nein']} onChange={v => setRecognize(v === 'ja')} />
        <label>Ziel</label><Sel value={mode} options={[{ v: 'neu', l: 'Neues Projekt' }, { v: 'hinzu', l: 'Zum aktuellen Projekt hinzufügen' }]} onChange={v => setMode(v as 'neu' | 'hinzu')} />
      </div>
        <p className="hint">Die Originaldatei wird unverändert in der Projektdatei gespeichert. Erkannte Bauteile sind unbestätigt; Netzgeometrien werden nicht automatisch als fertigungsfähig übernommen.</p>
        {log.map((l, i) => <div key={i} className="pill warn" style={{ marginTop: 4, whiteSpace: 'normal' }}>{l}</div>)}
      </div>
      <div className="sec row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Abbrechen</button><button className="btn primary" disabled={busy} onClick={run}>{busy ? 'Importiere …' : 'Importieren'}</button></div>
    </div>
  </div>;
}
