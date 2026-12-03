import { useMemo, useState } from 'react';
import { useStore } from '../store';
import { buildAllPrograms, neutralJson, neutralDxf, neutralCsv, POSTPROCESSORS, type CamProgram, type CamSetup } from '../core/cam';
import { camZip } from '../io/exports';
import { download } from '../io/files';
import { Icon, f1 } from '../ui/common';

const COL: Record<string, string> = { 'Bohren vertikal': '#111', 'Bohren horizontal': '#1d4ed8', Nut: '#7c3aed', Tasche: '#0f766e', Kontur: '#b5562b' };

export function CncView() {
  const prj = useStore(s => s.project);
  const s = useStore();
  const progs = useMemo(() => buildAllPrograms(prj), [prj]);
  const [cur, setCur] = useState<string | null>(null);
  const prog = progs.find(p => p.partId === (cur ?? s.selection[0])) ?? progs[0];
  const missing = progs.flatMap(p => p.setups.flatMap(x => x.ops)).filter(o => o.status !== 'ok').length;
  return <div className="split" style={{ gridTemplateColumns: '280px 1fr' }}>
    <div className="panel">
      <div className="sec"><h4>CNC-Programme ({progs.length})</h4>
        <div className="pill warn">Alle Exporte sind Testexporte</div>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn sm primary" onClick={async () => { download(await camZip(prj), `${prj.name.replace(/[^\w\- ]/g, '')}_CNC_Test.zip`); s.notify('CNC-ZIP (neutral) erstellt.'); }}><Icon n="export" />ZIP (alle)</button>
          <button className="btn sm" onClick={() => download('﻿' + neutralCsv(progs), 'bearbeitungen.csv', 'text/csv')}>CSV</button>
        </div>
      </div>
      <div className="pbody tree">
        {progs.map(p => <div key={p.partId} className={'item' + (prog?.partId === p.partId ? ' sel' : '')} style={{ paddingLeft: 12 }} onClick={() => { setCur(p.partId); s.select([p.partId]); }}>
          <span className="pos">{p.pos}</span><span className="nm">{p.name}</span><span className="hint">{p.setups.reduce((a, x) => a + x.ops.length, 0)}</span>
        </div>)}
      </div>
    </div>
    <div className="page">
      {!prog ? <div className="empty">Keine Bauteile mit Bearbeitungen.</div> : <>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div><h2>Pos. {prog.pos} · {prog.name}</h2>
            <div className="sub">Werkstück {f1(prog.workpiece.length)} × {f1(prog.workpiece.width)} × {f1(prog.workpiece.thickness)} mm · Nullpunkt {prog.zeroPoint} · {prog.setups.length} Aufspannung(en) · Datei {prog.fileBase}</div></div>
          <div className="row">
            <button className="btn" onClick={() => { s.select([prog.partId]); s.set({ isolated: [prog.partId], view: '3D-Modell', showOps: true, viewPreset: { name: 'iso', n: s.viewPreset.n + 1 } }); }}>In 3D prüfen</button>
            <button className="btn" onClick={() => download(neutralJson(prog), prog.fileBase + '.json', 'application/json')}>JSON</button>
            {prog.setups.map(su => <button key={su.side} className="btn" onClick={() => download(neutralDxf(prog, su), `${prog.fileBase}_${su.side.replace(' ', '')}.dxf`)}>DXF {su.side}</button>)}
            <button className="btn" disabled={s.workshop && false} onClick={() => s.progress([prog.partId], 'CNC geprüft')}>Als „CNC geprüft“ markieren</button>
          </div>
        </div>
        {missing > 0 && <div className="pill err" style={{ marginBottom: 10 }}>{missing} Bearbeitung(en) ohne zugeordnetes Werkzeug – Maschinenprofil unter „Projekt“ mit Werkzeugen ergänzen.</div>}
        {prog.setups.map(su => <SetupView key={su.side} prog={prog} su={su} />)}
        <h3>Postprozessoren</h3>
        <div className="issues">{POSTPROCESSORS.map(p => <div key={p.id} className="issue" style={{ cursor: 'default' }}><span className="cat">{p.name}</span><span className={'pill ' + (p.available ? 'ok' : 'err')}>{p.available ? 'verfügbar' : 'nicht implementiert'}</span><span className="hint" style={{ flex: 1 }}>{p.note}</span></div>)}</div>
        <p className="hint" style={{ marginTop: 10 }}>Die Anwendung startet keine Maschine. Produktionsfreigabe erst nach Prüfung im CAM-System (z. B. CAMPUS) und Freigabe durch den Maschinenbediener.</p>
      </>}
    </div>
  </div>;
}

function SetupView({ prog, su }: { prog: CamProgram; su: CamSetup }) {
  const { length: L, width: W } = prog.workpiece;
  const fs = Math.max(L, W) / 55;
  const [hl, setHl] = useState<number | null>(null);
  return <div style={{ marginBottom: 18 }}>
    <h3>{su.name}</h3>
    <div className="setupgrid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
      <div style={{ background: '#fff', border: '1px solid var(--line)', padding: 10 }}>
        <svg viewBox={`${-fs * 3} ${-fs * 3} ${L + fs * 6} ${W + fs * 6}`} style={{ width: '100%' }}>
          <g transform={`translate(0 ${W}) scale(1 -1)`}>
            <rect x={0} y={0} width={L} height={W} fill="#f6f2ea" stroke="#111" strokeWidth={fs / 6} />
            <circle cx={0} cy={0} r={fs / 2.5} fill="#b5562b" />
            {su.ops.map(o => {
              const c = hl === o.n ? '#e11d48' : COL[o.type];
              if (o.type === 'Bohren vertikal') return <circle key={o.n} cx={o.x} cy={o.y} r={Math.max(o.diameter / 2, fs / 5)} fill={o.through ? 'none' : c} stroke={c} strokeWidth={fs / 8} />;
              if (o.type === 'Bohren horizontal') return <g key={o.n}><line x1={o.x} y1={o.y} x2={o.x + o.dir[0] * o.depth} y2={o.y + o.dir[1] * o.depth} stroke={c} strokeWidth={Math.max(o.diameter, fs / 4)} opacity={0.7} /></g>;
              if (o.type === 'Nut') { const horiz = Math.abs((o.x2 ?? o.x) - o.x) > Math.abs((o.y2 ?? o.y) - o.y); return <rect key={o.n} x={horiz ? Math.min(o.x, o.x2!) : o.x - o.width! / 2} y={horiz ? o.y - o.width! / 2 : Math.min(o.y, o.y2!)} width={horiz ? Math.abs(o.x2! - o.x) : o.width!} height={horiz ? o.width! : Math.abs(o.y2! - o.y)} fill={c} opacity={0.5} />; }
              if (o.type === 'Kontur' && o.path) return <polygon key={o.n} points={o.path.map(q => q.join(',')).join(' ')} fill="none" stroke={c} strokeWidth={fs / 6} strokeDasharray={o.purpose.startsWith('Innen') ? `${fs / 2} ${fs / 4}` : undefined} />;
              return <rect key={o.n} x={o.x - (o.length ?? 10) / 2} y={o.y - (o.width ?? 4) / 2} width={o.length ?? 10} height={o.width ?? 4} fill={c} opacity={0.6} />;
            })}
          </g>
          {su.ops.map(o => <text key={'t' + o.n} x={o.x + fs * 0.5} y={W - o.y - fs * 0.5} fontSize={fs * 0.75} fill="#555">{o.n}</text>)}
          <text x={0} y={W + fs * 2} fontSize={fs}>X → {f1(L)}</text>
          <text x={-fs * 2.5} y={W / 2} fontSize={fs} transform={`rotate(-90 ${-fs * 2.5} ${W / 2})`} textAnchor="middle">Y → {f1(W)}</text>
        </svg>
        <div className="legend">{Object.entries(COL).map(([k, v]) => <span key={k}><i className="swatch" style={{ background: v }} />{k}</span>)}<span><i className="swatch" style={{ background: '#b5562b', borderRadius: '50%' }} />Nullpunkt</span></div>
      </div>
      <div style={{ maxHeight: 520, overflow: 'auto', background: '#fff', border: '1px solid var(--line)' }}>
        <table className="grid"><thead><tr><th>Nr</th><th>Bearbeitung</th><th className="n">X</th><th className="n">Y</th><th className="n">Z</th><th className="n">Ø/B</th><th className="n">Tiefe</th><th>Werkzeug</th></tr></thead>
          <tbody>{su.ops.map(o => <tr key={o.n} onMouseEnter={() => setHl(o.n)} onMouseLeave={() => setHl(null)}>
            <td>{o.n}</td><td>{o.type}<div className="hint">{o.purpose}{o.type === 'Bohren horizontal' ? ` · Richtung ${o.dir.join('/')}` : ''}</div></td>
            <td className="n">{f1(o.x)}</td><td className="n">{f1(o.y)}</td><td className="n">{f1(o.z)}</td><td className="n">{o.type === 'Kontur' ? `${f1(o.length ?? 0)} lfd.` : f1(o.width ?? o.diameter)}</td><td className="n">{o.through ? 'durch' : f1(o.depth)}</td>
            <td>{o.tool.no ? <span className="pill ok">T{o.tool.no}</span> : <span className="pill err" title={o.tool.hint}>fehlt</span>}</td></tr>)}</tbody></table>
      </div>
    </div>
  </div>;
}
