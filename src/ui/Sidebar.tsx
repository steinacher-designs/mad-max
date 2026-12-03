import { useMemo, useState } from 'react';
import { useStore } from '../store';
import type { Material, MaterialCategory } from '../core/types';
import { HARDWARE_TEMPLATES } from '../core/hardware';
import { JOINT_DEFAULTS } from '../core/joints';
import { uid } from '../core/geom';
import { download, pickFile } from '../io/files';
import { Icon, NumField, TextField, Sel } from './common';

type T = 'Struktur' | 'Material' | 'Beschläge' | 'Verbindungen';

export function Sidebar() {
  const [tab, setTab] = useState<T>('Struktur');
  return <div className="panel">
    <div className="ptabs">{(['Struktur', 'Material', 'Beschläge', 'Verbindungen'] as T[]).map(t => <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{t === 'Verbindungen' ? 'Verb.' : t}</button>)}</div>
    <div className="pbody">
      {tab === 'Struktur' && <Tree />}
      {tab === 'Material' && <MaterialLib />}
      {tab === 'Beschläge' && <HardwareLib />}
      {tab === 'Verbindungen' && <JointLib />}
    </div>
  </div>;
}

function Tree() {
  const prj = useStore(s => s.project);
  const sel = useStore(s => s.selection);
  const hidden = useStore(s => s.hidden);
  const s = useStore();
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const groups = useMemo(() => {
    const m = new Map<string, typeof prj.parts>();
    for (const p of prj.parts) { if (q && !(`${p.pos} ${p.name} ${p.kind}`.toLowerCase().includes(q.toLowerCase()))) continue; if (!m.has(p.group)) m.set(p.group, []); m.get(p.group)!.push(p); }
    return m;
  }, [prj.parts, q]);
  const mats = new Map(prj.materials.map(m => [m.id, m]));
  const toggle = (id: string) => { const h = new Set(hidden); h.has(id) ? h.delete(id) : h.add(id); s.set({ hidden: h }); };
  return <>
    <div className="sec" style={{ padding: 8 }}>
      <input className="field" placeholder="Bauteile filtern …" value={q} onChange={e => setQ(e.target.value)} />
      <div className="row" style={{ marginTop: 6 }}>
        <button className="btn sm" onClick={() => s.set({ hidden: new Set(), isolated: null })}>Alle zeigen</button>
        <button className="btn sm" disabled={!sel.length} onClick={() => s.set({ isolated: sel })}>Isolieren</button>
        <button className="btn sm" disabled={!sel.length} onClick={() => s.set({ hidden: new Set([...hidden, ...sel]), selection: [] })}>Ausblenden</button>
      </div>
      {s.isolated && <div className="pill info" style={{ marginTop: 6 }}>Isoliert: {s.isolated.length} Teil(e)</div>}
    </div>
    <div className="tree">
      {[...groups].map(([g, list]) => <div key={g}>
        <div className="grp" onClick={() => { const c = new Set(closed); c.has(g) ? c.delete(g) : c.add(g); setClosed(c); }}>
          <Icon n={closed.has(g) ? 'down' : 'up'} size={11} /> {g} <span style={{ marginLeft: 'auto' }}>{list.length}</span>
          <button className="eye" title="Baugruppe explodieren" onClick={e => { e.stopPropagation(); s.set({ explodeGroup: s.explodeGroup === g ? null : g, explode: s.explodeGroup === g ? 0 : Math.max(s.explode, 0.6) }); }}><Icon n="box" size={12} /></button>
          <button className="eye" title="Baugruppe auswählen" onClick={e => { e.stopPropagation(); s.select(list.map(p => p.id)); }}><Icon n="cursor" size={12} /></button>
        </div>
        {!closed.has(g) && list.map(p => {
          const carrier = p.layers.find(l => l.role === 'Deckfurnier') ?? p.layers.find(l => l.role === 'Träger');
          return <div key={p.id} className={'item' + (sel.includes(p.id) ? ' sel' : '')} onClick={e => s.select([p.id], e.ctrlKey || e.metaKey || e.shiftKey)}>
            <span className="pos">{p.pos}</span>
            <span className="swatch" style={{ background: carrier ? mats.get(carrier.materialId)?.color : '#ddd' }} />
            <span className="nm" title={p.name}>{p.name}</span>
            {p.isMeshOnly ? <span className="pill warn">Netz</span> : !p.kindConfirmed ? <span className="pill warn">?</span> : null}
            <button className={'eye' + (hidden.has(p.id) ? ' off' : '')} onClick={e => { e.stopPropagation(); toggle(p.id); }}><Icon n={hidden.has(p.id) ? 'eyeoff' : 'eye'} size={13} /></button>
          </div>;
        })}
      </div>)}
      {!prj.parts.length && <div className="empty">Noch keine Bauteile.<br />Über „Import“ ein 3D-Modell laden.</div>}
    </div>
  </>;
}

const CATS: MaterialCategory[] = ['Holzwerkstoff', 'Massivholz', 'Furnier', 'Kante', 'Metall', 'Glas', 'Kunststoff', 'Stein/Keramik', 'Textil/Leder', 'Oberfläche', 'Sonstiges'];

function MaterialLib() {
  const prj = useStore(s => s.project);
  const edit = useStore(s => s.edit);
  const notify = useStore(s => s.notify);
  const ro = useStore(s => s.workshop) || prj.locked;
  const [cat, setCat] = useState<MaterialCategory | 'Alle'>('Holzwerkstoff');
  const [open, setOpen] = useState<string | null>(null);
  const list = prj.materials.filter(m => cat === 'Alle' || m.category === cat);
  const upd = (id: string, fn: (m: Material) => void) => edit(x => { const m = x.materials.find(q => q.id === id); if (m) fn(m); }, 'Material geändert', false);
  return <>
    <div className="sec" style={{ padding: 8 }}>
      <Sel value={cat} options={['Alle', ...CATS] as const} onChange={v => setCat(v)} />
      <div className="row" style={{ marginTop: 6 }}>
        {!ro && <button className="btn sm" onClick={() => { const id = uid('mat'); edit(x => { x.materials.push({ id, name: 'Neues Material', category: cat === 'Alle' ? 'Holzwerkstoff' : cat, color: '#cccccc', grain: false, verified: false }); }, 'Material angelegt', false); setOpen(id); }}><Icon n="plus" />Neu</button>}
        <button className="btn sm" onClick={() => download(JSON.stringify({ format: 'madmax-materials', materials: prj.materials }, null, 1), 'madmax-materialbibliothek.json', 'application/json')}><Icon n="export" />Export</button>
        {!ro && <button className="btn sm" onClick={async () => {
          const [f] = await pickFile('.json'); if (!f) return;
          try { const d = JSON.parse(await f.text()); const ms: Material[] = d.materials ?? d; let n = 0; edit(x => { for (const m of ms) { const i = x.materials.findIndex(q => q.id === m.id); if (i >= 0) x.materials[i] = m; else x.materials.push(m); n++; } }, 'Materialbibliothek importiert', false); notify(`${ms.length} Materialien importiert.`); } catch (e) { notify('Datei ist keine Materialbibliothek.', 'err'); }
        }}><Icon n="import" />Import</button>}
      </div>
      <p className="hint" style={{ marginTop: 6 }}>● = Vorlage, nicht verifiziert. Preise, Artikel- und Dekornummern bitte aus Herstellerunterlagen eintragen.</p>
    </div>
    {list.map(m => <div key={m.id} style={{ borderBottom: '1px solid var(--line)' }}>
      <div className="tree"><div className="item" style={{ paddingLeft: 12 }} onClick={() => setOpen(open === m.id ? null : m.id)}>
        <span className="swatch" style={{ background: m.color }} /><span className="nm">{m.name}</span>{!m.verified && <span title="nicht verifiziert" style={{ color: 'var(--warn)' }}>●</span>}
      </div></div>
      {open === m.id && <div className="sec" style={{ background: '#fff' }}><div className="kv">
        <label>Bezeichnung</label><TextField value={m.name} disabled={ro} onChange={v => upd(m.id, x => (x.name = v))} />
        <label>Kategorie</label><Sel value={m.category} disabled={ro} options={CATS} onChange={v => upd(m.id, x => (x.category = v))} />
        <label>Hersteller</label><TextField value={m.manufacturer ?? ''} disabled={ro} onChange={v => upd(m.id, x => (x.manufacturer = v))} />
        <label>Artikelnummer</label><TextField value={m.articleNo ?? ''} disabled={ro} onChange={v => upd(m.id, x => (x.articleNo = v))} />
        <label>Dekornummer</label><TextField value={m.decorNo ?? ''} disabled={ro} onChange={v => upd(m.id, x => (x.decorNo = v))} />
        <label>Stärke</label><NumField value={m.thickness} disabled={ro} onChange={v => upd(m.id, x => (x.thickness = v))} />
        <label>Rohformat L × B</label><div className="row" style={{ flexWrap: 'nowrap' }}><NumField value={m.sheetLength} disabled={ro} onChange={v => upd(m.id, x => (x.sheetLength = v))} /><NumField value={m.sheetWidth} disabled={ro} onChange={v => upd(m.id, x => (x.sheetWidth = v))} /></div>
        <label>Farbe</label><input type="color" value={m.color} disabled={ro} onChange={e => upd(m.id, x => (x.color = e.target.value))} />
        <label>Faser/Maserung</label><Sel value={m.grain ? 'ja' : 'nein'} disabled={ro} options={['ja', 'nein'] as const} onChange={v => upd(m.id, x => (x.grain = v === 'ja'))} />
        <label>Dichte kg/m³</label><NumField value={m.density} disabled={ro} onChange={v => upd(m.id, x => (x.density = v))} />
        <label>€ / m²</label><NumField value={m.pricePerM2} disabled={ro} onChange={v => upd(m.id, x => (x.pricePerM2 = v))} />
        <label>€ / lfm</label><NumField value={m.pricePerM} disabled={ro} onChange={v => upd(m.id, x => (x.pricePerM = v))} />
        <label>€ / Stück</label><NumField value={m.pricePerPiece} disabled={ro} onChange={v => upd(m.id, x => (x.pricePerPiece = v))} />
        <label>€ / m³</label><NumField value={m.pricePerM3} disabled={ro} onChange={v => upd(m.id, x => (x.pricePerM3 = v))} />
        <label>Oberfläche</label><TextField value={m.surface ?? ''} disabled={ro} onChange={v => upd(m.id, x => (x.surface = v))} />
        <label>Beschichtung</label><TextField value={m.coating ?? ''} disabled={ro} onChange={v => upd(m.id, x => (x.coating = v))} />
        <label>Schleifzugabe</label><NumField value={m.sandingAllowance} disabled={ro} onChange={v => upd(m.id, x => (x.sandingAllowance = v))} />
        <label>Bearb.-Zugabe</label><NumField value={m.machiningAllowance} disabled={ro} onChange={v => upd(m.id, x => (x.machiningAllowance = v))} />
        <label>Verfügbarkeit</label><TextField value={m.availability ?? ''} disabled={ro} onChange={v => upd(m.id, x => (x.availability = v))} />
        <label>Bemerkungen</label><TextField value={m.notes ?? ''} disabled={ro} onChange={v => upd(m.id, x => (x.notes = v))} />
        <label>Verifiziert</label><Sel value={m.verified ? 'ja' : 'nein'} disabled={ro} options={['nein', 'ja'] as const} onChange={v => upd(m.id, x => (x.verified = v === 'ja'))} />
      </div></div>}
    </div>)}
  </>;
}

function HardwareLib() {
  const prj = useStore(s => s.project);
  const byId = new Map(prj.parts.map(p => [p.id, p]));
  const select = useStore(s => s.select);
  return <>
    <div className="sec"><h4>Vorlagen</h4>
      {HARDWARE_TEMPLATES.map(t => <div key={t.name} style={{ padding: '4px 0', borderBottom: '1px solid var(--line)' }}><b>{t.name}</b><div className="hint">{t.description}</div></div>)}
      <p className="hint" style={{ marginTop: 8 }}>Hinzufügen: Bauteil wählen → rechts „Verb.“ → Beschläge.</p>
    </div>
    <div className="sec"><h4>Hersteller (vorbereitet)</h4>
      <div className="chips">{['Blum', 'Hettich', 'Häfele', 'Grass', 'Schachermayer', 'Lamello', 'Festool', 'Würth'].map(h => <span key={h} className="chip dim" title="Herstellerdaten noch nicht hinterlegt">{h}</span>)}</div>
      <p className="hint" style={{ marginTop: 6 }}>Keine Herstellerdaten integriert. Original-CAD-Dateien der Hersteller können als Referenzgeometrie importiert werden (Lizenzbedingungen beachten). <span className="pill desk">Datenpflege folgt</span></p>
    </div>
    <div className="sec"><h4>Im Projekt ({prj.hardware.length})</h4>
      {prj.hardware.map(h => <div key={h.id} className="tree"><div className="item" style={{ paddingLeft: 0 }} onClick={() => select([h.partId])}><span className="nm">{h.name}</span><span className="hint">{h.qty}× · Pos. {byId.get(h.partId)?.pos}</span></div></div>)}
    </div>
  </>;
}

function JointLib() {
  const prj = useStore(s => s.project);
  const byId = new Map(prj.parts.map(p => [p.id, p]));
  const select = useStore(s => s.select);
  return <>
    <div className="sec"><h4>Bibliothek</h4>
      {Object.entries(JOINT_DEFAULTS).map(([k, v]) => <div key={k} style={{ padding: '4px 0', borderBottom: '1px solid var(--line)' }}>
        <div className="row" style={{ justifyContent: 'space-between' }}><b>{k}</b>{v.generator ? <span className="pill ok">erzeugt Bearbeitung</span> : <span className="pill">nur Eintrag</span>}</div>
        <div className="hint">{v.note}</div></div>)}
    </div>
    <div className="sec"><h4>Im Projekt ({prj.joints.length})</h4>
      {prj.joints.map(j => <div key={j.id} className="tree"><div className="item" style={{ paddingLeft: 0 }} onClick={() => select([j.partA, j.partB])}><span className="nm">{j.type}</span><span className="hint">{byId.get(j.partA)?.pos} ↔ {byId.get(j.partB)?.pos}</span></div></div>)}
    </div>
  </>;
}
