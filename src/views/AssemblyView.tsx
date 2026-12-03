import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { Viewport } from '../ui/Viewport';
import { Icon } from '../ui/common';

export function AssemblyView() {
  const prj = useStore(s => s.project);
  const s = useStore();
  const step = s.assemblyStep;
  const [playing, setPlaying] = useState(false);
  const byId = new Map(prj.parts.map(p => [p.id, p]));
  const order = [...prj.assemblyOrder.filter(id => byId.has(id)), ...prj.parts.filter(p => !p.isMeshOnly && !prj.assemblyOrder.includes(p.id)).map(p => p.id)];
  useEffect(() => { if (s.assemblyStep === null) s.set({ assemblyStep: order.length - 1 }); return () => s.set({ assemblyStep: null }); }, []);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      const cur = useStore.getState().assemblyStep ?? -1;
      if (cur >= order.length - 1) { setPlaying(false); return; }
      useStore.setState({ assemblyStep: cur + 1 });
    }, 900);
    return () => clearInterval(t);
  }, [playing, order.length]);
  const move = (i: number, d: number) => s.edit(x => { const o = [...order]; const j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; x.assemblyOrder = o; }, 'Montagereihenfolge geändert', false);
  const cur = step !== null ? byId.get(order[step]) : undefined;
  const joints = cur ? prj.joints.filter(j => (j.partA === cur.id || j.partB === cur.id) && order.indexOf(j.partA === cur.id ? j.partB : j.partA) < (step ?? 0)) : [];
  return <div className="main montage" style={{ gridTemplateColumns: '300px 1fr 300px' }}>
    <div className="panel">
      <div className="sec">
        <h4>Montageablauf · Schritt {(step ?? -1) + 1} / {order.length}</h4>
        <div className="row">
          <button className="btn sm" onClick={() => { s.set({ assemblyStep: -1 }); setPlaying(true); }}><Icon n="play" />Von vorn</button>
          <button className="btn sm" onClick={() => setPlaying(p => !p)}><Icon n={playing ? 'pause' : 'play'} />{playing ? 'Pause' : 'Weiter'}</button>
          <button className="btn sm" onClick={() => s.set({ assemblyStep: Math.max(-1, (step ?? 0) - 1) })}>◀</button>
          <button className="btn sm" onClick={() => s.set({ assemblyStep: Math.min(order.length - 1, (step ?? -1) + 1) })}>▶</button>
        </div>
        <input type="range" min={-1} max={order.length - 1} value={step ?? -1} onChange={e => s.set({ assemblyStep: +e.target.value })} style={{ width: '100%', marginTop: 8, accentColor: '#111' }} />
      </div>
      <div className="pbody tree">
        {order.map((id, i) => { const p = byId.get(id)!; return <div key={id} className={'item' + (i === step ? ' sel' : '')} style={{ paddingLeft: 10, opacity: step !== null && i > step ? 0.45 : 1 }} onClick={() => s.set({ assemblyStep: i, selection: [id] })}>
          <span className="pos">{i + 1}.</span><span className="nm">{p.name}</span>
          {!s.workshop && !prj.locked && <><button className="eye" onClick={e => { e.stopPropagation(); move(i, -1); }}><Icon n="up" size={12} /></button><button className="eye" onClick={e => { e.stopPropagation(); move(i, 1); }}><Icon n="down" size={12} /></button></>}
        </div>; })}
      </div>
    </div>
    <Viewport compact />
    <div className="panel right"><div className="pbody">
      {cur ? <>
        <div className="sec" style={{ background: '#fff' }}><div className="hint">Schritt {(step ?? 0) + 1}</div><b style={{ fontSize: 15 }}>Pos. {cur.pos} · {cur.name}</b><div className="hint">{cur.group}</div></div>
        <div className="sec"><h4>Verbinden mit</h4>
          {joints.length ? joints.map(j => { const o = byId.get(j.partA === cur.id ? j.partB : j.partA); return <div key={j.id} style={{ padding: '3px 0' }}><b>{j.type}</b>{j.params.count && j.type !== 'Nut (eingeschoben)' ? ` ×${j.params.count}` : ''} → Pos. {o?.pos} {o?.name}<div className="hint">Leim: {j.params.glue}</div></div>; }) : <p className="hint">Keine Verbindung zu bereits montierten Teilen.</p>}
        </div>
        <div className="sec"><h4>Beschläge an diesem Teil</h4>{prj.hardware.filter(h => h.partId === cur.id).map(h => <div key={h.id}>{h.qty}× {h.name}</div>)}{!prj.hardware.some(h => h.partId === cur.id) && <p className="hint">—</p>}</div>
        <div className="sec"><button className="btn sm" onClick={() => s.progress([cur.id], 'Montiert')}>Als „Montiert“ markieren</button></div>
      </> : <div className="sec hint">Startpunkt – noch kein Teil montiert.</div>}
      <div className="sec hint">Die Reihenfolge ist mit ▲▼ bearbeitbar und wird im Projekt gespeichert. Explosionsansicht über den Schieberegler oben.</div>
    </div></div>
  </div>;
}
