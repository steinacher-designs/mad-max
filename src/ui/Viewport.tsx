import { Suspense, lazy } from 'react';
import { useStore, type RenderMode } from '../store';
import { Icon } from './common';

const Viewer3D = lazy(() => import('./Viewer3D').then(m => ({ default: m.Viewer3D })));

export function Viewport({ compact = false }: { compact?: boolean }) {
  const s = useStore();
  const presets: [string, string][] = [['iso', 'Iso'], ['vorne', 'Vorne'], ['links', 'Links'], ['rechts', 'Rechts'], ['oben', 'Oben'], ['unten', 'Unten'], ['hinten', 'Hinten']];
  const modes: [RenderMode, string][] = [['material', 'Material'], ['schattiert', 'Schattiert'], ['kanten', 'Kanten'], ['draht', 'Draht']];
  const shot = () => {
    const c = document.querySelector('.viewport canvas') as HTMLCanvasElement | null;
    if (!c) return;
    const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = `${s.project.name.replace(/[^\w\- ]/g, '')}_3D.png`; a.click();
  };
  return <div className="viewport">
    <div className="vtool">
      <div className="vgroup">{presets.map(([k, l]) => <button key={k} className={s.viewPreset.name === k ? 'on' : ''} onClick={() => s.set({ viewPreset: { name: k, n: s.viewPreset.n + 1 } })}>{l}</button>)}</div>
      <div className="vgroup"><button className={s.camMode === 'perspektivisch' ? 'on' : ''} onClick={() => s.set({ camMode: 'perspektivisch' })}>Persp.</button><button className={s.camMode === 'orthogonal' ? 'on' : ''} onClick={() => s.set({ camMode: 'orthogonal' })}>Ortho</button></div>
      {!compact && <div className="vgroup">{modes.map(([k, l]) => <button key={k} className={s.renderMode === k ? 'on' : ''} onClick={() => s.set({ renderMode: k })}>{l}</button>)}</div>}
      <div className="vgroup">
        <button className={s.tool === 'auswahl' ? 'on' : ''} title="Auswählen" onClick={() => s.set({ tool: 'auswahl' })}><Icon n="cursor" size={13} /></button>
        <button className={s.tool === 'messen' ? 'on' : ''} title="Messen: 2 Punkte = Abstand, 3. Punkt = Winkel" onClick={() => s.set({ tool: 'messen' })}><Icon n="ruler" size={13} /></button>
        <button className={s.tool === 'kante' ? 'on' : ''} title="Kante/Fläche anklicken" onClick={() => s.set({ tool: 'kante' })}><Icon n="edge" size={13} /></button>
      </div>
      <div className="vgroup"><label>Explosion <input type="range" min={0} max={1.5} step={0.01} value={s.explode} onChange={e => s.set({ explode: +e.target.value })} /></label>{(s.explode > 0 || s.explodeGroup) && <button onClick={() => s.set({ explode: 0, explodeGroup: null })}>Zurück</button>}</div>
      {!compact && <>
        <div className="vgroup"><label>Transparenz <input type="range" min={0.15} max={1} step={0.01} value={s.opacity} onChange={e => s.set({ opacity: +e.target.value })} /></label></div>
        <div className="vgroup">
          <button className={s.section.on ? 'on' : ''} onClick={() => s.set({ section: { ...s.section, on: !s.section.on } })}>Schnitt</button>
          {s.section.on && <>{(['x', 'y', 'z'] as const).map(a => <button key={a} className={s.section.axis === a ? 'on' : ''} onClick={() => s.set({ section: { ...s.section, axis: a } })}>{a.toUpperCase()}</button>)}
            <label><input type="range" min={0} max={1} step={0.005} value={s.section.pos} onChange={e => s.set({ section: { ...s.section, pos: +e.target.value } })} /></label></>}
        </div>
        <div className="vgroup">
          <button className={s.showOps ? 'on' : ''} title="Bohrungen/Fräsungen anzeigen" onClick={() => s.set({ showOps: !s.showOps })}>Bearb.</button>
          <button className={s.showLabels ? 'on' : ''} title="Positionsnummern" onClick={() => s.set({ showLabels: !s.showLabels })}>Pos.</button>
          <button title="Bild speichern" onClick={shot}><Icon n="camera" size={13} /></button>
        </div>
      </>}
    </div>
    <Suspense fallback={<div className="empty">3D-Ansicht wird geladen …</div>}><Viewer3D /></Suspense>
    {(s.measure || s.tool !== 'auswahl' || s.explodeGroup) && <div className="vfoot">
      {s.tool === 'messen' && (s.measure || 'Messen: ersten Punkt auf einem Bauteil anklicken')}
      {s.tool === 'kante' && 'Kanten: Stirnfläche eines Bauteils anklicken → Kanteneditor rechts'}
      {s.explodeGroup && s.tool === 'auswahl' && `Explosion nur Baugruppe „${s.explodeGroup}“`}
    </div>}
  </div>;
}
