import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { PART_STATUSES } from '../core/types';
import type { MachineProfile } from '../core/types';
import { checkProject, type Issue } from '../core/checks';
import { POSTPROCESSORS } from '../core/cam';
import { IMPORT_FORMATS } from '../io/import';
import { NumField, TextField, Sel, Icon } from '../ui/common';

export function ProjectView() {
  const prj = useStore(s => s.project);
  const s = useStore();
  const issues = useMemo(() => checkProject(prj), [prj]);
  const [filter, setFilter] = useState<'alle' | Issue['severity']>('alle');
  const counts = { Fehler: issues.filter(i => i.severity === 'Fehler').length, Warnung: issues.filter(i => i.severity === 'Warnung').length, Hinweis: issues.filter(i => i.severity === 'Hinweis').length };
  const statusCounts = PART_STATUSES.map(st => ({ st, n: prj.parts.filter(p => p.status === st).length }));
  const total = prj.parts.length || 1;
  const done = PART_STATUSES.indexOf('Zur Fertigung freigegeben');
  const ro = s.workshop || prj.locked;
  const goto = (i: Issue) => { if (i.partId) { s.select([i.partId]); s.set({ view: '3D-Modell', isolated: null }); } };
  const m = prj.machines[0];
  const updM = (fn: (m: MachineProfile) => void) => s.edit(x => fn(x.machines[0]), 'Maschinenprofil geändert', false);
  return <div className="page">
    <h2>{prj.name}</h2>
    <div className="sub">{prj.client && `Kunde: ${prj.client} · `}geändert {new Date(prj.modifiedAt).toLocaleString('de-AT')}{prj.locked && ' · '}{prj.locked && <span className="pill ok"><Icon n="lock" size={11} /> zur Fertigung freigegeben</span>}</div>
    <div className="cards">
      <div className="card"><div className="lbl">Bauteile</div><div className="big">{prj.parts.reduce((a, p) => a + p.qty, 0)}</div></div>
      <div className="card"><div className="lbl">Verbindungen</div><div className="big">{prj.joints.length}</div></div>
      <div className="card"><div className="lbl">Beschläge</div><div className="big">{prj.hardware.reduce((a, h) => a + h.qty, 0)}</div></div>
      <div className="card"><div className="lbl">Bearbeitungen</div><div className="big">{prj.parts.reduce((a, p) => a + p.ops.length, 0)}</div></div>
      <div className="card"><div className="lbl">Prüfung</div><div className="big" style={{ color: counts.Fehler ? 'var(--err)' : 'var(--ok)' }}>{counts.Fehler ? `${counts.Fehler} Fehler` : 'ohne Fehler'}</div></div>
      <div className="card"><div className="lbl">Fortschritt</div><div className="big">{Math.round(prj.parts.filter(p => PART_STATUSES.indexOf(p.status) > done).length / total * 100)} %</div><div className="progress"><i style={{ width: `${prj.parts.filter(p => PART_STATUSES.indexOf(p.status) > done).length / total * 100}%` }} /></div></div>
    </div>

    <h3>Automatische Projektprüfung</h3>
    <div className="row" style={{ marginBottom: 8 }}>
      {(['alle', 'Fehler', 'Warnung', 'Hinweis'] as const).map(f => <button key={f} className={'btn sm' + (filter === f ? ' on' : '')} onClick={() => setFilter(f)}>{f === 'alle' ? `Alle (${issues.length})` : `${f} (${counts[f]})`}</button>)}
    </div>
    <div className="issues" style={{ maxHeight: 340, overflow: 'auto' }}>
      {issues.filter(i => filter === 'alle' || i.severity === filter).map((i, k) => <div key={k} className="issue" onClick={() => goto(i)}>
        <span className={'pill ' + (i.severity === 'Fehler' ? 'err' : i.severity === 'Warnung' ? 'warn' : 'info')}>{i.severity}</span>
        <span className="cat">{i.category}</span><span style={{ flex: 1 }}>{i.message}</span>{i.partId && <span className="hint">→ öffnen</span>}
      </div>)}
      {!issues.length && <div className="empty">Keine Auffälligkeiten.</div>}
    </div>

    <h3>Fertigungsstatus</h3>
    <div className="issues">
      {statusCounts.map(({ st, n }) => <div key={st} className="issue" style={{ cursor: 'default' }}>
        <span className="cat">{st}</span>
        <div className="progress" style={{ flex: 1, alignSelf: 'center' }}><i style={{ width: `${(n / total) * 100}%` }} /></div>
        <span style={{ width: 40, textAlign: 'right' }}>{n}</span>
      </div>)}
    </div>

    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(360px, 100%), 1fr))', gap: 24 }}>
      <div>
        <h3>Projektinformationen</h3>
        <div className="card"><div className="kv">
          <label>Projektname</label><TextField value={prj.name} disabled={ro} onChange={v => s.edit(x => (x.name = v), 'Projekt umbenannt', false)} />
          <label>Kunde</label><TextField value={prj.client} disabled={ro} onChange={v => s.edit(x => (x.client = v), undefined, false)} />
          <label>Bearbeiter</label><TextField value={prj.author} disabled={ro} onChange={v => s.edit(x => (x.author = v), undefined, false)} />
          <label>Sägeblatt (mm)</label><NumField value={prj.cutSettings.kerf} disabled={ro} min={0} onChange={v => s.edit(x => (x.cutSettings.kerf = v), undefined, false)} />
          <label>Besäumung (mm)</label><NumField value={prj.cutSettings.trim} disabled={ro} min={0} onChange={v => s.edit(x => (x.cutSettings.trim = v), undefined, false)} />
          <label>Mindestrest (mm)</label><NumField value={prj.cutSettings.minRemnant} disabled={ro} min={0} onChange={v => s.edit(x => (x.cutSettings.minRemnant = v), undefined, false)} />
        </div>
          <div className="row" style={{ marginTop: 12 }}>
            {!prj.locked
              ? <button className="btn" disabled={s.workshop || counts.Fehler > 0} title={counts.Fehler ? 'Zuerst alle Fehler beheben' : ''} onClick={() => { s.edit(x => { x.locked = true; for (const p of x.parts) if (PART_STATUSES.indexOf(p.status) < PART_STATUSES.indexOf('Zur Fertigung freigegeben')) p.status = 'Zur Fertigung freigegeben'; }, 'Zur Fertigung freigegeben', false); }}><Icon n="lock" />Zur Fertigung freigeben</button>
              : <button className="btn" disabled={s.workshop} onClick={() => { useStore.setState(st => ({ project: { ...st.project, locked: false } })); s.notify('Freigabe aufgehoben – Konstruktion wieder bearbeitbar.', 'warn'); }}>Freigabe aufheben</button>}
          </div>
        </div>
      </div>
      <div>
        <h3>CNC-Maschinenprofil</h3>
        <div className="card"><div className="kv">
          <label>Hersteller</label><TextField value={m.manufacturer} disabled={ro} onChange={v => updM(x => (x.manufacturer = v))} />
          <label>Modell</label><TextField value={m.model} disabled={ro} onChange={v => updM(x => (x.model = v))} />
          <label>Steuerung</label><TextField value={m.control} disabled={ro} onChange={v => updM(x => (x.control = v))} />
          <label>HOPS-Version</label><TextField value={m.hopsVersion ?? ''} disabled={ro} onChange={v => updM(x => (x.hopsVersion = v))} />
          <label>Arbeitsbereich X/Y</label><div className="row" style={{ flexWrap: 'nowrap' }}><NumField value={m.maxX} disabled={ro} onChange={v => updM(x => (x.maxX = v))} /><NumField value={m.maxY} disabled={ro} onChange={v => updM(x => (x.maxY = v))} /></div>
          <label>Nullpunkt</label><Sel value={m.zeroPoint} disabled={ro} options={['links-vorne', 'links-hinten', 'rechts-vorne', 'rechts-hinten'] as const} onChange={v => updM(x => (x.zeroPoint = v))} />
          <label>Sicherheitsabstand Z</label><NumField value={m.safetyZ} disabled={ro} onChange={v => updM(x => (x.safetyZ = v))} />
        </div>
          <h4 style={{ margin: '14px 0 6px', fontSize: 11, color: 'var(--ink3)', fontWeight: 400, letterSpacing: '.08em', textTransform: 'uppercase' }}>Werkzeuge ({m.tools.length})</h4>
          <table className="grid"><thead><tr><th>Nr. (Maschine)</th><th>Bezeichnung</th><th>Typ</th><th className="n">Ø</th><th className="n">max. Tiefe</th><th /></tr></thead>
            <tbody>{m.tools.map((t, i) => <tr key={i}><td><TextField value={t.no} disabled={ro} onChange={v => updM(x => (x.tools[i].no = v))} /></td><td><TextField value={t.name} disabled={ro} onChange={v => updM(x => (x.tools[i].name = v))} /></td>
              <td><Sel value={t.type} disabled={ro} options={['Bohrer', 'Fräser', 'Säge'] as const} onChange={v => updM(x => (x.tools[i].type = v))} /></td>
              <td><NumField value={t.diameter} disabled={ro} onChange={v => updM(x => (x.tools[i].diameter = v))} /></td><td><NumField value={t.maxDepth} disabled={ro} onChange={v => updM(x => (x.tools[i].maxDepth = v))} /></td>
              <td>{!ro && <button className="btn sm ghost" onClick={() => updM(x => x.tools.splice(i, 1))}><Icon n="trash" /></button>}</td></tr>)}</tbody></table>
          {!ro && <button className="btn sm" style={{ marginTop: 8 }} onClick={() => updM(x => x.tools.push({ no: '', name: 'Bohrer', diameter: 8, maxDepth: 35, type: 'Bohrer' }))}><Icon n="plus" />Werkzeug</button>}
          <p className="hint">Werkzeugnummern werden nicht vorgegeben – bitte exakt aus der Werkzeugliste der Maschine übernehmen.</p>
        </div>
      </div>
    </div>

    <h3>Unterstützte Formate & Postprozessoren</h3>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(360px, 100%), 1fr))', gap: 24 }}>
      <div className="issues">{IMPORT_FORMATS.map(f => <div key={f.name} className="issue" style={{ cursor: 'default' }}><span className="cat">{f.name}</span><span className={'pill ' + (f.status === 'ok' ? 'ok' : f.status === 'teilweise' ? 'warn' : 'err')}>{f.status === 'ok' ? 'Import' : f.status}</span></div>)}</div>
      <div className="issues">{POSTPROCESSORS.map(p => <div key={p.id} className="issue" style={{ cursor: 'default' }}><span className="cat">{p.name}</span><span className={'pill ' + (p.available ? 'ok' : 'err')}>{p.available ? 'verfügbar' : 'nicht implementiert'}</span><span className="hint" style={{ flex: 1 }}>{p.note}</span></div>)}</div>
    </div>

    <h3>Versionshistorie</h3>
    <div className="issues" style={{ maxHeight: 220, overflow: 'auto' }}>
      {[...prj.versions].reverse().slice(0, 100).map((v, i) => <div key={i} className="issue" style={{ cursor: 'default' }}><span className="cat">{new Date(v.at).toLocaleString('de-AT')}</span><span>{v.note}</span></div>)}
    </div>
  </div>;
}
