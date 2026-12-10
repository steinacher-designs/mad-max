import { Fragment, useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import type { Part, EdgeKey, Layer, LayerRole, Joint, JointType, PartKind, Face, Operation, Hardware } from '../core/types';
import { PART_STATUSES } from '../core/types';
import { computeMeasures, layerMismatch, partWeightKg, materialNeeds } from '../core/measures';
import { findContact, findPenetration, suggestJoints, JOINT_DEFAULTS } from '../core/joints';
import { addJoint, addHardware } from '../core/project';
import { HARDWARE_TEMPLATES } from '../core/hardware';
import { EDGE_TYPES } from '../core/library';
import { uid } from '../core/geom';
import { meshPartToBox } from '../io/import';
import { Icon, NumField, TextField, Sel, f1, f2 } from './common';

const KINDS: PartKind[] = ['Seitenwand', 'Boden', 'Deckel', 'Fachboden', 'Rückwand', 'Front', 'Tür', 'Ladenfront', 'Ladenseite', 'Ladenrückwand', 'Ladenboden', 'Sockel', 'Rahmen', 'Massivholzteil', 'Metallteil', 'Beschlag', 'Platte', 'Unbekannt'];
const EDGE_NAMES: Record<EdgeKey, string> = { front: 'vorne', back: 'hinten', left: 'links', right: 'rechts' };
type Tab = 'Eigenschaften' | 'Material' | 'Kanten' | 'Verbindungen' | 'Bearbeitungen';

export function Inspector() {
  const sel = useStore(s => s.selection);
  const prj = useStore(s => s.project);
  const ws = useStore(s => s.workshop);
  const [tab, setTab] = useState<Tab>('Eigenschaften');
  const [edgeSel, setEdgeSel] = useState<EdgeKey>('front');
  useEffect(() => {
    const h = (e: Event) => { const d = (e as CustomEvent).detail; if (d.edge) { setEdgeSel(d.edge); setTab('Kanten'); } else setTab('Bearbeitungen'); };
    window.addEventListener('madmax-edge', h);
    return () => window.removeEventListener('madmax-edge', h);
  }, []);
  const parts = prj.parts.filter(p => sel.includes(p.id));
  if (!parts.length) return <ProjectSummary />;
  if (parts.length > 1) return <MultiSelection parts={parts} />;
  const p = parts[0];
  const tabs: Tab[] = ['Eigenschaften', 'Material', 'Kanten', 'Verbindungen', 'Bearbeitungen'];
  return <>
    <div className="ptabs">{tabs.map(t => <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{t === 'Eigenschaften' ? 'Teil' : t === 'Bearbeitungen' ? 'Bearb.' : t === 'Verbindungen' ? 'Verb.' : t}</button>)}</div>
    <div className="pbody">
      <div className="sec" style={{ background: '#fff' }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div><span style={{ color: 'var(--ink3)' }}>Pos. {p.pos}</span> <b style={{ fontSize: 14 }}>{p.name}</b></div>
          {p.isMeshOnly ? <span className="pill warn">Netz</span> : !p.kindConfirmed ? <span className="pill warn">unbestätigt</span> : <span className="pill">{p.kind}</span>}
        </div>
        <div className="hint" style={{ marginTop: 3 }}>{p.group} · {p.status}{ws ? ' · Werkstatt (schreibgeschützt)' : ''}</div>
      </div>
      {p.isMeshOnly ? <MeshPart p={p} /> : <>
        {tab === 'Eigenschaften' && <PartProps p={p} />}
        {tab === 'Material' && <LayersEditor p={p} />}
        {tab === 'Kanten' && <EdgeEditor p={p} edge={edgeSel} setEdge={setEdgeSel} />}
        {tab === 'Verbindungen' && <><JointsOfPart p={p} /><HardwareOfPart p={p} /></>}
        {tab === 'Bearbeitungen' && <OpsEditor p={p} />}
      </>}
    </div>
  </>;
}

function useEdit() { return useStore(s => s.edit); }
function usePartEdit(p: Part) {
  const edit = useEdit();
  return (fn: (x: Part) => void, note?: string) => edit(prj => { const x = prj.parts.find(q => q.id === p.id); if (x) fn(x); }, note ?? `Pos. ${p.pos} geändert`);
}

function PartProps({ p }: { p: Part }) {
  const upd = usePartEdit(p);
  const ws = useStore(s => s.workshop);
  const progress = useStore(s => s.progress);
  const prj = useStore(s => s.project);
  const mats = useMemo(() => new Map(prj.materials.map(m => [m.id, m])), [prj.materials]);
  const m = computeMeasures(p, prj.cutSettings.roundTo ?? 0);
  const ro = ws || prj.locked;
  const cost = materialNeeds([p], mats).reduce((s, n) => s + n.cost, 0);
  return <>
    <div className="sec"><h4>Bauteil</h4>
      <div className="kv">
        <label>Bezeichnung</label><TextField value={p.name} disabled={ro} onChange={v => upd(x => (x.name = v))} />
        <label>Baugruppe</label><TextField value={p.group} disabled={ro} onChange={v => upd(x => (x.group = v))} />
        <label>Typ</label><div className="row" style={{ flexWrap: 'nowrap' }}><Sel value={p.kind} options={KINDS} disabled={ro} onChange={v => upd(x => { x.kind = v; x.kindConfirmed = true; })} />
          {!p.kindConfirmed && !ro && <button className="btn sm" title="Erkennung bestätigen" onClick={() => upd(x => (x.kindConfirmed = true), 'Bauteiltyp bestätigt')}><Icon n="check" /></button>}</div>
        <label>Stückzahl</label><NumField value={p.qty} step={1} min={1} disabled={ro} onChange={v => upd(x => (x.qty = Math.round(v)))} />
        <label>ID</label><span className="ro mono">{p.id}</span>
      </div>
    </div>
    <div className="sec"><h4>Abmessungen (mm)</h4>
      <div className="kv">
        <label>Länge (X)</label><NumField value={p.length} min={0.1} disabled={ro} onChange={v => upd(x => (x.length = v))} />
        <label>Breite (Y)</label><NumField value={p.width} min={0.1} disabled={ro} onChange={v => upd(x => (x.width = v))} />
        <label>Stärke (Z)</label><NumField value={p.thickness} min={0.1} disabled={ro} onChange={v => upd(x => (x.thickness = v))} />
        <label>Position X/Y/Z</label><span className="ro mono">{p.frame.origin.map(f1).join(' / ')}</span>
      </div>
      <table className="grid" style={{ marginTop: 10 }}>
        <thead><tr><th>Maß</th><th className="n">L</th><th className="n">B</th><th className="n">S</th></tr></thead>
        <tbody>
          {([['Rohmaß', m.raw], ['Zuschnittmaß', m.cut], ['Bearbeitungsmaß', m.machining], ['Fertigmaß', m.finish]] as const).map(([n, d]) =>
            <tr key={n}><td>{n}</td><td className="n">{f1(d.length)}</td><td className="n">{f1(d.width)}</td><td className="n">{f1(d.thickness)}</td></tr>)}
        </tbody>
      </table>
      <div className="hint" style={{ marginTop: 6 }}>Bearbeitung = Fertig − Kantenstärken · Zuschnitt = Bearbeitung + Kantenzugaben · Roh = Zuschnitt + 2 × Rohzugabe ({p.rawAllowance} mm)</div>
    </div>
    {(p.outline || p.freeformMeshId) && <div className="sec"><h4>{p.outline ? 'Konturplatte' : '3D-Freiform'}</h4>
      <div className="kv">
        {p.outline && <><label>Konturpunkte</label><span className="ro">{p.outline.length}{p.holes?.length ? ` · ${p.holes.length} Ausschnitt(e)` : ''}</span></>}
        <label>Volumen</label><span className="ro">{p.volume ? f2(p.volume / 1e6) + ' dm³' : '—'}</span>
        <label>Rohling</label><span className="ro">{f1(p.length)} × {f1(p.width)} × {f1(p.thickness)} mm (Hüllquader)</span>
      </div>
      <p className="hint">{p.outline ? 'Die Kontur wird im CNC-Export als Außen-/Innenkontur gefräst. Zuschnitt und Nesting rechnen mit dem Hüllrechteck.' : 'Freiform aus dem Import, Form unverändert. Für Zuschnitt und Material zählt der Rohling. 3D-Fräsbahnen erzeugt madmax nicht.'}</p>
    </div>}
    <div className="sec"><h4>Kennwerte</h4>
      <div className="kv">
        <label>Gewicht</label><span className="ro">{f2(partWeightKg(p, mats))} kg / Stk.</span>
        <label>Materialkosten</label><span className="ro">{cost > 0 ? f2(cost) + ' €' : 'Preise nicht hinterlegt'}</span>
        <label>Bearbeitungen</label><span className="ro">{p.ops.length}</span>
      </div>
    </div>
    <div className="sec"><h4>Fertigung</h4>
      <div className="kv">
        <label>Status</label><Sel value={p.status} options={PART_STATUSES} onChange={v => progress([p.id], v)} />
        <label>Anmerkungen</label><TextField value={p.notes} onChange={v => progress([p.id], undefined, v)} />
      </div>
    </div>
  </>;
}

function MeshPart({ p }: { p: Part }) {
  const edit = useEdit();
  const prj = useStore(s => s.project);
  const [mat, setMat] = useState('spa18');
  return <div className="sec"><h4>Importierte Netzgeometrie</h4>
    <p className="hint">{p.notes}</p>
    <div className="kv"><label>Hüllquader</label><span className="ro">{f1(p.length)} × {f1(p.width)} × {f1(p.thickness)} mm</span>
      <label>Material</label><Sel value={mat} options={prj.materials.filter(m => m.category === 'Holzwerkstoff' || m.category === 'Massivholz' || m.category === 'Metall').map(m => ({ v: m.id, l: m.name }))} onChange={setMat} /></div>
    <div className="row" style={{ marginTop: 10 }}>
      <button className="btn" onClick={() => edit(x => { const i = x.parts.findIndex(q => q.id === p.id); x.parts[i] = meshPartToBox(x.parts[i], mat); x.parts[i].status = 'Material definiert'; }, 'Netz als Plattenbauteil übernommen')}>Als Bauteil (Hüllquader) übernehmen</button>
    </div>
    <p className="hint">Achtung: Der Hüllquader ersetzt die Netzform. Nur verwenden, wenn das Teil tatsächlich quaderförmig gefertigt wird. Das Original bleibt in der Projektdatei erhalten.</p>
  </div>;
}

function LayersEditor({ p }: { p: Part }) {
  const upd = usePartEdit(p);
  const prj = useStore(s => s.project);
  const ro = useStore(s => s.workshop) || prj.locked;
  const mm = layerMismatch(p);
  const roles: LayerRole[] = ['Träger', 'Deckfurnier', 'Gegenzug', 'Beschichtung', 'Oberfläche'];
  const catFor = (r: LayerRole) => r === 'Träger' ? ['Holzwerkstoff', 'Massivholz', 'Metall', 'Glas', 'Kunststoff', 'Stein/Keramik'] : r === 'Oberfläche' ? ['Oberfläche'] : ['Furnier', 'Holzwerkstoff', 'Kunststoff', 'Sonstiges'];
  return <>
    <div className="sec"><h4>Schichtaufbau <span className="sp" />{!ro && <button className="btn sm" onClick={() => upd(x => x.layers.push({ id: uid('ly'), role: x.layers.length ? 'Deckfurnier' : 'Träger', materialId: x.layers.length ? 'f_eiche' : 'spa18', thickness: x.layers.length ? 0.6 : x.thickness, side: x.layers.length ? 'top' : 'core' }), 'Schicht hinzugefügt')}><Icon n="plus" />Schicht</button>}</h4>
      {p.layers.length === 0 && <p className="hint">Kein Material definiert.</p>}
      {p.layers.map((l, i) => <div key={l.id} style={{ border: '1px solid var(--line)', background: '#fff', padding: 8, marginBottom: 6 }}>
        <div className="kv">
          <label>Rolle</label><Sel value={l.role} options={roles} disabled={ro} onChange={v => upd(x => (x.layers[i].role = v))} />
          <label>Material</label><Sel value={l.materialId} disabled={ro} options={prj.materials.filter(m => catFor(l.role).includes(m.category)).map(m => ({ v: m.id, l: m.name + (m.verified ? '' : ' ·') }))} onChange={v => upd(x => (x.layers[i].materialId = v))} />
          <label>Stärke</label><NumField value={l.thickness} min={0} disabled={ro} onChange={v => upd(x => (x.layers[i].thickness = v))} />
          <label>Seite</label><Sel value={l.side} disabled={ro} options={[{ v: 'core', l: 'Kern' }, { v: 'top', l: 'Seite 1' }, { v: 'bottom', l: 'Seite 2' }, { v: 'both', l: 'beidseitig' }] as const} onChange={v => upd(x => (x.layers[i].side = v as Layer['side']))} />
          {(l.role === 'Deckfurnier' || l.role === 'Gegenzug') && <><label>Furnierbild</label><Sel value={l.veneerPattern ?? 'geschoben'} disabled={ro} options={['gestürzt', 'geschoben', 'Buchbild', 'Streifenfurnier', 'Maserfurnier', 'durchlaufend'] as const} onChange={v => upd(x => (x.layers[i].veneerPattern = v))} /></>}
        </div>
        {!ro && <div className="row" style={{ marginTop: 6, justifyContent: 'flex-end' }}><button className="btn sm ghost danger" onClick={() => upd(x => x.layers.splice(i, 1), 'Schicht entfernt')}><Icon n="trash" />entfernen</button></div>}
      </div>)}
      {Math.abs(mm) > 0.05 && <div className="pill warn" style={{ marginTop: 4 }}>Schichtsumme weicht um {f1(mm)} mm von der Fertigstärke ab {!ro && <button className="btn sm" onClick={() => upd(x => { x.thickness = x.layers.reduce((s, l) => s + (l.side === 'both' ? 2 : 1) * l.thickness, 0); })}>Stärke übernehmen</button>}</div>}
    </div>
    <div className="sec"><h4>Faser & Zugaben</h4>
      <div className="kv">
        <label>Faserrichtung</label><Sel value={p.grain} disabled={ro} options={[{ v: 'length', l: 'entlang Länge' }, { v: 'width', l: 'entlang Breite' }, { v: 'none', l: 'keine / drehbar' }] as const} onChange={v => upd(x => (x.grain = v))} />
        <label>Rohzugabe je Seite</label><NumField value={p.rawAllowance} min={0} disabled={ro} onChange={v => upd(x => (x.rawAllowance = v))} />
      </div>
    </div>
  </>;
}

function EdgeEditor({ p, edge, setEdge }: { p: Part; edge: EdgeKey; setEdge: (e: EdgeKey) => void }) {
  const upd = usePartEdit(p);
  const prj = useStore(s => s.project);
  const ro = useStore(s => s.workshop) || prj.locked;
  const e = p.edges[edge];
  const edgeMats = prj.materials.filter(m => m.category === 'Kante');
  const btn = (k: EdgeKey) => <button className={k === edge ? 'on' : ''} onClick={() => setEdge(k)}>{EDGE_NAMES[k]}{p.edges[k].type !== 'keine' ? ' ●' : ''}</button>;
  const setE = (fn: (x: Part) => void) => upd(fn, `Kante ${EDGE_NAMES[edge]} Pos. ${p.pos}`);
  return <>
    <div className="sec"><h4>Kante wählen</h4>
      <div className="edgebox">
        <span /> {btn('back')} <span />
        {btn('left')}<div className="plate" />{btn('right')}
        <span /> {btn('front')} <span />
      </div>
      <p className="hint">{p.outline ? 'Konturplatte: „Kante vorne“ gilt als umlaufende Kante entlang der ganzen Kontur.' : 'Tipp: Werkzeug „Kante“ in der 3D-Ansicht aktivieren und die Stirnfläche direkt anklicken.'}</p>
    </div>
    <div className="sec"><h4>Kante {EDGE_NAMES[edge]} · {f1(edge === 'front' || edge === 'back' ? p.length : p.width)} mm</h4>
      <div className="kv">
        <label>Art</label><Sel value={e.type} disabled={ro} options={EDGE_TYPES} onChange={v => setE(x => { const ed = x.edges[edge]; ed.type = v; if (v === 'keine') { ed.thickness = 0; ed.allowance = 0; ed.materialId = undefined; } else if (!ed.materialId) { const m = edgeMats.find(mm => (v === 'Massivholzanleimer' ? mm.id.startsWith('k_anl') : v === 'Furnier' ? mm.id.startsWith('k_fu') : v === 'HPL' ? mm.id === 'k_hpl' : mm.id.startsWith('k_abs'))); ed.materialId = m?.id; ed.thickness = m?.thickness ?? 1; ed.allowance = v === 'Massivholzanleimer' ? 0 : 1; ed.visible = true; } })} />
        {e.type !== 'keine' && <>
          <label>Material</label><Sel value={e.materialId ?? ''} disabled={ro} options={[{ v: '', l: '—' }, ...edgeMats.map(m => ({ v: m.id, l: m.name }))]} onChange={v => setE(x => { x.edges[edge].materialId = v || undefined; const m = edgeMats.find(mm => mm.id === v); if (m?.thickness) x.edges[edge].thickness = m.thickness; })} />
          <label>Stärke</label><NumField value={e.thickness} min={0} disabled={ro} onChange={v => setE(x => (x.edges[edge].thickness = v))} />
          <label>Höhe (Rohkante)</label><NumField value={e.height ?? p.thickness + 4} min={0} disabled={ro} onChange={v => setE(x => (x.edges[edge].height = v))} />
          <label>Überstand</label><NumField value={e.overhang ?? 0} min={0} disabled={ro} onChange={v => setE(x => (x.edges[edge].overhang = v))} />
          <label>Bearb.-Zugabe</label><NumField value={e.allowance} min={0} disabled={ro} onChange={v => setE(x => (x.edges[edge].allowance = v))} />
          {(e.type === 'Rundung' || e.type === 'Profil') && <><label>Radius</label><NumField value={e.radius ?? 2} min={0} disabled={ro} onChange={v => setE(x => (x.edges[edge].radius = v))} /></>}
          {(e.type === 'Fase' || e.type === 'Gehrung') && <><label>Winkel °</label><NumField value={e.chamferAngle ?? 45} min={0} max={90} disabled={ro} onChange={v => setE(x => (x.edges[edge].chamferAngle = v))} /></>}
          <label>Sichtkante</label><Sel value={e.visible ? 'ja' : 'nein'} disabled={ro} options={['ja', 'nein'] as const} onChange={v => setE(x => (x.edges[edge].visible = v === 'ja'))} />
          <label>Verfahren</label><TextField value={e.process ?? ''} disabled={ro} placeholder="z. B. Kantenanleimmaschine" onChange={v => setE(x => (x.edges[edge].process = v))} />
        </>}
      </div>
      {!ro && <div className="row" style={{ marginTop: 10 }}>
        <button className="btn sm" onClick={() => upd(x => { for (const k of ['front', 'back', 'left', 'right'] as EdgeKey[]) x.edges[k] = structuredClone(x.edges[edge]); }, 'Kante auf alle übertragen')}>Auf alle 4 Kanten</button>
        <button className="btn sm" onClick={() => upd(x => { for (const k of ['front', 'back', 'left', 'right'] as EdgeKey[]) x.edges[k] = { type: 'keine', thickness: 0, allowance: 0, visible: false }; }, 'Kanten entfernt')}>Alle entfernen</button>
      </div>}
      {(e.type === 'Gehrung' || e.type === 'Fase' || e.type === 'Rundung' || e.type === 'Profil') && <p className="hint">Form wird als Kanteninformation gespeichert; die 3D-Geometrie zeigt die Grundform (Formfräsung noch nicht als Volumenmodell implementiert).</p>}
    </div>
  </>;
}

function JointParamsEditor({ j, ro }: { j: Joint; ro: boolean }) {
  const edit = useEdit();
  const upd = (fn: (x: Joint) => void) => edit(prj => { const x = prj.joints.find(q => q.id === j.id); if (x) fn(x); }, `${j.type} geändert`);
  const def = JOINT_DEFAULTS[j.type];
  const showDowel = ['Holzdübel', 'Confirmat', 'Festool Domino', 'Lamello Classic', 'Minifix'].includes(j.type);
  return <div className="kv" style={{ marginTop: 6 }}>
    {showDowel && <>
      <label>Anzahl</label><NumField value={j.params.count} step={1} min={0} disabled={ro} onChange={v => upd(x => (x.params.count = Math.round(v)))} />
      <label>{j.type === 'Lamello Classic' ? 'Nutbreite' : 'Durchmesser'}</label><NumField value={j.params.diameter} min={0} disabled={ro} onChange={v => upd(x => (x.params.diameter = v))} />
      <label>Länge</label><NumField value={j.params.length} min={0} disabled={ro} onChange={v => upd(x => (x.params.length = v))} />
      <label>Randabstand</label><NumField value={j.params.edgeDistance} min={0} disabled={ro} onChange={v => upd(x => (x.params.edgeDistance = v))} />
      <label>Fixabstand</label><NumField value={j.params.spacing ?? 0} min={0} disabled={ro} onChange={v => upd(x => (x.params.spacing = v || undefined))} />
      <label>Tiefe Fläche (A)</label><NumField value={j.params.depthA} min={0} disabled={ro} onChange={v => upd(x => (x.params.depthA = v))} />
      <label>Tiefe Kante (B)</label><NumField value={j.params.depthB} min={0} disabled={ro} onChange={v => upd(x => (x.params.depthB = v))} />
      <label>Indiv. Positionen</label><TextField value={(j.params.positions ?? []).join('; ')} disabled={ro} placeholder="z. B. 40; 200; 410" onChange={v => upd(x => { const a = v.split(/[;\s]+/).map(Number).filter(n => Number.isFinite(n) && n > 0); x.params.positions = a.length ? a : undefined; })} />
    </>}
    <label>{j.type === 'Nut (eingeschoben)' ? 'Spiel' : 'Versatz quer'}</label><NumField value={j.params.offset} disabled={ro} onChange={v => upd(x => (x.params.offset = v))} />
    <label>Klebstoff</label><TextField value={j.params.glue} disabled={ro} onChange={v => upd(x => (x.params.glue = v))} />
    <label>Produktionsfähig</label><div className="row"><Sel value={j.productionReady ? 'ja' : 'nein'} disabled={ro || !j.verifiedSource} options={['nein', 'ja'] as const} onChange={v => upd(x => (x.productionReady = v === 'ja'))} /></div>
    <label>Datenquelle</label><TextField value={j.verifiedSource ?? ''} disabled={ro} placeholder="verifizierte Herstellerangabe" onChange={v => upd(x => (x.verifiedSource = v || undefined))} />
    <span /><span className="hint">{def.note}</span>
  </div>;
}

function JointsOfPart({ p }: { p: Part }) {
  const prj = useStore(s => s.project);
  const edit = useEdit();
  const select = useStore(s => s.select);
  const ro = useStore(s => s.workshop) || prj.locked;
  const js = prj.joints.filter(j => j.partA === p.id || j.partB === p.id);
  const byId = new Map(prj.parts.map(x => [x.id, x]));
  const [open, setOpen] = useState<string | null>(null);
  return <div className="sec"><h4>Verbindungen ({js.length})</h4>
    {!js.length && <p className="hint">Keine. Zwei Bauteile mit Strg/Umschalt auswählen, um eine Verbindung anzulegen.</p>}
    {js.map(j => {
      const other = byId.get(j.partA === p.id ? j.partB : j.partA);
      return <div key={j.id} style={{ borderTop: '1px solid var(--line)', padding: '6px 0' }}>
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <span style={{ cursor: 'pointer' }} onClick={() => setOpen(open === j.id ? null : j.id)}><b>{j.type}</b>{j.params.count > 0 && JOINT_DEFAULTS[j.type].generator && j.type !== 'Nut (eingeschoben)' ? ` ×${j.params.count}` : ''} → <a onClick={(e) => { e.stopPropagation(); if (other) select([other.id]); }} style={{ textDecoration: 'underline' }}>{other?.pos}. {other?.name}</a></span>
          <span className="row" style={{ flexWrap: 'nowrap' }}>{!JOINT_DEFAULTS[j.type].generator ? <span className="pill err">ohne Daten</span> : j.productionReady ? <span className="pill ok">freigegeben</span> : <span className="pill">Vorlage</span>}
            {!ro && <button className="btn sm ghost" title="Löschen" onClick={() => edit(x => { x.joints = x.joints.filter(q => q.id !== j.id); }, `${j.type} gelöscht`)}><Icon n="trash" /></button>}</span>
        </div>
        {open === j.id && <JointParamsEditor j={j} ro={ro} />}
      </div>;
    })}
  </div>;
}

function HardwareOfPart({ p }: { p: Part }) {
  const prj = useStore(s => s.project);
  const edit = useEdit();
  const ro = useStore(s => s.workshop) || prj.locked;
  const hs = prj.hardware.filter(h => h.partId === p.id);
  const [tpl, setTpl] = useState(HARDWARE_TEMPLATES[0].type);
  const updH = (h: Hardware, k: string, v: number | string) => edit(x => { const q = x.hardware.find(y => y.id === h.id); if (q) q.params[k] = v; }, `${h.name} geändert`);
  return <div className="sec"><h4>Beschläge ({hs.length})</h4>
    {hs.map(h => <details key={h.id} style={{ borderTop: '1px solid var(--line)', padding: '6px 0' }}>
      <summary style={{ cursor: 'pointer' }}><b>{h.name}</b> · {h.qty} Stk. · {h.opIds.length} Bohrungen {h.verified ? <span className="pill ok">verifiziert</span> : <span className="pill">Vorlage</span>}</summary>
      <div className="kv" style={{ marginTop: 6 }}>
        <label>Stückzahl</label><NumField value={h.qty} step={1} min={1} disabled={ro} onChange={v => edit(x => { const q = x.hardware.find(y => y.id === h.id); if (q) q.qty = Math.round(v); })} />
        <label>Hersteller</label><TextField value={h.manufacturer ?? ''} disabled={ro} onChange={v => edit(x => { const q = x.hardware.find(y => y.id === h.id); if (q) q.manufacturer = v; })} />
        <label>Art.-Nr.</label><TextField value={h.articleNo ?? ''} disabled={ro} placeholder="vom Hersteller übernehmen" onChange={v => edit(x => { const q = x.hardware.find(y => y.id === h.id); if (q) q.articleNo = v; })} />
        {Object.entries(h.params).map(([k, v]) => <Fragment key={k}><label>{k}</label>{typeof v === 'number' ? <NumField value={v} disabled={ro} onChange={n => updH(h, k, n)} /> : <TextField value={String(v)} disabled={ro} onChange={s => updH(h, k, s)} />}</Fragment>)}
      </div>
      {!ro && <div className="row" style={{ marginTop: 6, justifyContent: 'flex-end' }}><button className="btn sm ghost danger" onClick={() => edit(x => { x.hardware = x.hardware.filter(q => q.id !== h.id); }, `${h.name} entfernt`)}><Icon n="trash" />entfernen</button></div>}
    </details>)}
    {!ro && <div className="row" style={{ marginTop: 8, flexWrap: 'nowrap' }}>
      <Sel value={tpl} options={HARDWARE_TEMPLATES.map(t => ({ v: t.type, l: t.name }))} onChange={setTpl} />
      <button className="btn sm" onClick={() => edit(x => { addHardware(x, tpl, p.id, tpl === 'Griff' ? { centerU: p.length / 2, centerV: p.width / 2 } : {}); }, 'Beschlag hinzugefügt')}><Icon n="plus" /></button>
    </div>}
    <p className="hint">{HARDWARE_TEMPLATES.find(t => t.type === tpl)?.description} Herstellerdaten (Bohrbilder, Artikelnummern) werden nicht erfunden – Vorlagen sind als solche gekennzeichnet.</p>
  </div>;
}

function OpsEditor({ p }: { p: Part }) {
  const upd = usePartEdit(p);
  const ro = useStore(s => s.workshop) || useStore.getState().project.locked;
  const [nf, setNf] = useState<{ face: Face; x: number; y: number; d: number; t: number }>({ face: 'top', x: 50, y: 50, d: 8, t: 12 });
  const label = (o: Operation) => o.kind === 'drill' ? `Bohrung Ø${o.diameter} × ${o.through ? 'durch' : o.depth}` : o.kind === 'groove' ? `Nut ${o.width} × ${o.depth}` : `Tasche ${o.length}×${o.width}×${o.depth}`;
  const pos = (o: Operation) => o.kind === 'drill' ? o.at : o.kind === 'groove' ? o.from : o.center;
  const faceL: Record<Face, string> = { top: 'S1', bottom: 'S2', front: 'K vorne', back: 'K hinten', left: 'K links', right: 'K rechts' };
  return <>
    <div className="sec"><h4>Bearbeitungen ({p.ops.length})</h4>
      <table className="grid"><thead><tr><th>Art</th><th>Fl.</th><th className="n">X/Y/Z</th><th>Quelle</th><th /></tr></thead>
        <tbody>{p.ops.map(o => <tr key={o.id}><td>{label(o)}<div className="hint">{o.purpose}</div></td><td>{faceL[o.face]}</td><td className="n mono">{pos(o).map(f1).join('/')}</td>
          <td>{o.jointId ? 'Verbindung' : 'hardwareId' in o && o.hardwareId ? 'Beschlag' : 'manuell'}</td>
          <td>{!ro && !o.jointId && !('hardwareId' in o && o.hardwareId) && <button className="btn sm ghost" onClick={() => upd(x => { x.ops = x.ops.filter(q => q.id !== o.id); }, 'Bearbeitung gelöscht')}><Icon n="trash" /></button>}</td></tr>)}</tbody></table>
      <p className="hint">Generierte Bearbeitungen werden aus Verbindungen und Beschlägen automatisch aktualisiert.</p>
    </div>
    {!ro && <div className="sec"><h4>Manuelle Bohrung</h4>
      <div className="kv">
        <label>Fläche</label><Sel value={nf.face} options={[{ v: 'top', l: 'Seite 1' }, { v: 'bottom', l: 'Seite 2' }, { v: 'front', l: 'Kante vorne' }, { v: 'back', l: 'Kante hinten' }, { v: 'left', l: 'Kante links' }, { v: 'right', l: 'Kante rechts' }] as { v: Face; l: string }[]} onChange={v => setNf({ ...nf, face: v })} />
        <label>u / v (mm)</label><div className="row" style={{ flexWrap: 'nowrap' }}><NumField value={nf.x} onChange={v => setNf({ ...nf, x: v })} /><NumField value={nf.y} onChange={v => setNf({ ...nf, y: v })} /></div>
        <label>Ø / Tiefe</label><div className="row" style={{ flexWrap: 'nowrap' }}><NumField value={nf.d} min={0.5} onChange={v => setNf({ ...nf, d: v })} /><NumField value={nf.t} min={0.1} onChange={v => setNf({ ...nf, t: v })} /></div>
      </div>
      <div className="row" style={{ marginTop: 8 }}><button className="btn sm" onClick={() => upd(x => {
        const f = nf.face;
        const at: [number, number, number] = f === 'top' ? [nf.x, nf.y, x.thickness] : f === 'bottom' ? [nf.x, nf.y, 0] : f === 'front' ? [nf.x, 0, nf.y] : f === 'back' ? [nf.x, x.width, nf.y] : f === 'left' ? [0, nf.x, nf.y] : [x.length, nf.x, nf.y];
        x.ops.push({ kind: 'drill', id: uid('op'), at, face: f, diameter: nf.d, depth: nf.t, through: false, purpose: 'manuelle Bohrung' });
      }, 'Bohrung hinzugefügt')}><Icon n="plus" />Bohrung anlegen</button></div>
      <p className="hint">u/v: Fläche S1/S2 → u = X, v = Y. Kante vorne/hinten → u = X, v = Z. Kante links/rechts → u = Y, v = Z.</p>
    </div>}
  </>;
}

function MultiSelection({ parts }: { parts: Part[] }) {
  const edit = useEdit();
  const s = useStore();
  const [a, b] = parts;
  const contact = parts.length === 2 ? findContact(a, b) : null;
  const pen = parts.length === 2 ? findPenetration(a, b) : null;
  const sug = parts.length === 2 ? suggestJoints(a, b) : [];
  const [group, setGroup] = useState('');
  const ro = s.workshop || s.project.locked;
  return <div className="pbody">
    <div className="sec" style={{ background: '#fff' }}><b>{parts.length} Bauteile ausgewählt</b><div className="hint">{parts.map(p => p.pos).join(', ')}</div></div>
    {parts.length === 2 && <div className="sec"><h4>Verbindung konstruieren</h4>
      <p className="hint">{contact ? `Flächige Berührung erkannt (Kontaktfläche ${f1(contact.rect.hi[0] - contact.rect.lo[0])} × ${f1(contact.rect.hi[1] - contact.rect.lo[1])} mm).` : pen ? 'Durchdringung erkannt – eingeschobenes Teil (Nut).' : 'Keine Berührung – Teile müssen sich flächig berühren.'}</p>
      <div className="chips">{sug.map(t => <button key={t} className={'chip' + (JOINT_DEFAULTS[t].generator ? '' : ' dim')} disabled={ro} title={JOINT_DEFAULTS[t].note}
        onClick={() => { edit(x => { addJoint(x, t as JointType, a.id, b.id); }, `${t} angelegt`); s.notify(JOINT_DEFAULTS[t].generator ? `${t} angelegt – Bohrungen erzeugt.` : `${t} angelegt – Herstellerdaten fehlen, keine Bearbeitung erzeugt.`, JOINT_DEFAULTS[t].generator ? 'ok' : 'warn'); }}>{t}</button>)}</div>
    </div>}
    <div className="sec"><h4>Auswahl</h4>
      <div className="row">
        <button className="btn sm" onClick={() => s.set({ isolated: parts.map(p => p.id) })}>Isolieren</button>
        <button className="btn sm" onClick={() => s.set({ hidden: new Set([...s.hidden, ...parts.map(p => p.id)]), selection: [] })}>Ausblenden</button>
      </div>
      {!ro && <div className="row" style={{ marginTop: 8, flexWrap: 'nowrap' }}><input className="field" placeholder="Baugruppe" value={group} onChange={e => setGroup(e.target.value)} /><button className="btn sm" disabled={!group} onClick={() => edit(x => { for (const p of x.parts) if (parts.some(q => q.id === p.id)) p.group = group; }, 'Gruppiert')}>Gruppieren</button></div>}
      <div className="row" style={{ marginTop: 8 }}><Sel value={'' as any} options={[{ v: '' as any, l: 'Status setzen …' }, ...PART_STATUSES.map(v => ({ v, l: v }))]} onChange={v => v && s.progress(parts.map(p => p.id), v)} /></div>
      {!ro && <div className="row" style={{ marginTop: 8 }}><Sel value={'' as any} options={[{ v: '' as any, l: 'Trägermaterial zuweisen …' }, ...s.project.materials.filter(m => m.category === 'Holzwerkstoff' || m.category === 'Massivholz').map(m => ({ v: m.id as any, l: m.name }))]} onChange={v => { if (!v) return; edit(x => { for (const p of x.parts) if (parts.some(q => q.id === p.id)) { p.layers = [{ id: uid('ly'), role: 'Träger', materialId: v as string, thickness: p.thickness, side: 'core' }]; if (p.status === 'Nicht definiert') p.status = 'Material definiert'; } }, 'Material zugewiesen'); s.notify(`Material für ${parts.length} Teile zugewiesen.`); }} /></div>}
    </div>
  </div>;
}

function ProjectSummary() {
  const prj = useStore(s => s.project);
  const mats = useMemo(() => new Map(prj.materials.map(m => [m.id, m])), [prj.materials]);
  const needs = useMemo(() => materialNeeds(prj.parts, mats), [prj.parts, mats]);
  return <div className="pbody">
    <div className="sec"><h4>Projekt</h4>
      <div className="kv"><label>Bauteile</label><span className="ro">{prj.parts.reduce((s, p) => s + p.qty, 0)}</span>
        <label>Verbindungen</label><span className="ro">{prj.joints.length}</span>
        <label>Beschläge</label><span className="ro">{prj.hardware.reduce((s, h) => s + h.qty, 0) + prj.parts.filter(p => p.kind === 'Beschlag').reduce((s, p) => s + p.qty, 0)}</span>
        <label>Bearbeitungen</label><span className="ro">{prj.parts.reduce((s, p) => s + p.ops.length, 0)}</span></div>
    </div>
    <div className="sec"><h4>Materialbedarf (inkl. Zugaben, ohne Verschnitt)</h4>
      <table className="grid"><tbody>{needs.map(n => <tr key={n.materialId + n.kind}><td>{mats.get(n.materialId)?.name}</td><td className="n">{n.kind === 'Kante' ? f2(n.lengthM) + ' lfm' : f2(n.areaM2) + ' m²'}</td></tr>)}</tbody></table>
    </div>
    <div className="sec hint">Bauteil anklicken, um Eigenschaften zu sehen. Strg/Umschalt + Klick für Mehrfachauswahl (Verbindungen anlegen).</div>
  </div>;
}
