import { useEffect, useMemo, useRef, useState } from 'react';
import DxfParser from 'dxf-parser';
import { useStore } from '../store';
import type { PlanDoc } from '../core/types';
import { Viewport } from '../ui/Viewport';
import { pickFile, fileToDataUrl, download } from '../io/files';
import { partDrawing, assemblyDrawing, drawingSvg, PAPERS, SCALES, type Paper, type AssemblyView } from '../io/drawings';
import { drawingPdf, drawingDxf } from '../io/exports';
import { uid } from '../core/geom';
import { Icon, Sel } from '../ui/common';

const KINDS: PlanDoc['kind'][] = ['Grundriss', 'Ansicht', 'Schnitt', 'Detail', 'Möblierungsplan', 'Werkzeichnung', 'Beschlagszeichnung', 'Montageanleitung'];

export function PlansView() {
  const [ratio, setRatio] = useState(0.45);
  const ref = useRef<HTMLDivElement>(null);
  const drag = (e: React.PointerEvent) => {
    const el = ref.current!; const r = el.getBoundingClientRect();
    const move = (ev: PointerEvent) => setRatio(Math.min(0.85, Math.max(0.15, (ev.clientX - r.left) / r.width)));
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    e.preventDefault();
  };
  return <div ref={ref} className="split" style={{ gridTemplateColumns: `${ratio}fr 5px ${1 - ratio}fr` }}>
    <Viewport compact />
    <div className="gutter" onPointerDown={drag} title="Größe anpassen" />
    <PlanPanel />
  </div>;
}

function PlanPanel() {
  const [tab, setTab] = useState<'pläne' | 'zeichnung'>('zeichnung');
  return <div className="panel right" style={{ borderLeft: 0 }}>
    <div className="ptabs"><button className={tab === 'zeichnung' ? 'active' : ''} onClick={() => setTab('zeichnung')}>Zeichnung aus Modell</button><button className={tab === 'pläne' ? 'active' : ''} onClick={() => setTab('pläne')}>Hinterlegte Werkpläne</button></div>
    {tab === 'zeichnung' ? <DrawingGen /> : <PlanDocs />}
  </div>;
}

function DrawingGen() {
  const prj = useStore(s => s.project);
  const sel = useStore(s => s.selection);
  const [kind, setKind] = useState<'Einzelteil' | AssemblyView>('Vorderansicht');
  const [paper, setPaper] = useState<Paper>('A3');
  const [scale, setScale] = useState<'auto' | number>('auto');
  const part = prj.parts.find(p => p.id === sel[0] && !p.isMeshOnly);
  const d = useMemo(() => {
    if (kind === 'Einzelteil') return part ? partDrawing(prj, part, paper, scale) : null;
    return assemblyDrawing(prj, kind, paper, scale);
  }, [prj, kind, paper, scale, part?.id]);
  const svg = d ? drawingSvg(d) : '';
  const name = d ? `${prj.name.replace(/[^\w\- ]/g, '')}_${d.title}` : '';
  return <>
    <div className="sec row">
      <Sel value={kind} options={['Vorderansicht', 'Seitenansicht', 'Draufsicht', 'Axonometrie', 'Explosionszeichnung', 'Schnitt', 'Einzelteil'] as const} onChange={setKind} />
      <Sel value={paper} options={Object.keys(PAPERS) as Paper[]} onChange={setPaper} />
      <Sel value={String(scale)} options={[{ v: 'auto', l: 'Maßstab auto' }, ...SCALES.map(s => ({ v: String(s), l: `1:${s}` }))]} onChange={v => setScale(v === 'auto' ? 'auto' : Number(v))} />
      <input className="field" style={{ width: 80 }} placeholder="1:x" title="Benutzerdefinierter Maßstab" onKeyDown={e => { if (e.key === 'Enter') { const n = Number((e.target as HTMLInputElement).value.replace('1:', '')); if (n > 0) setScale(n); } }} />
      <span className="sp" />
      {d && <><button className="btn sm" onClick={() => download(drawingPdf(d), name + '.pdf')}>PDF</button><button className="btn sm" onClick={() => download(svg, name + '.svg', 'image/svg+xml')}>SVG</button><button className="btn sm" onClick={() => download(drawingDxf(d), name + '.dxf')}>DXF</button></>}
    </div>
    <div className="planbox" style={{ background: '#e9e7e2', padding: 16 }}>
      {!d ? <div className="empty">Für eine Einzelteilzeichnung (mit Bohrbild) zuerst links ein Bauteil anklicken.</div>
        : <div style={{ background: '#fff', boxShadow: '0 2px 12px rgba(0,0,0,.08)' }} dangerouslySetInnerHTML={{ __html: svg.replace(/width="[\d.]+mm" height="[\d.]+mm"/, 'width="100%"') }} />}
    </div>
  </>;
}

function PlanDocs() {
  const prj = useStore(s => s.project);
  const s = useStore();
  const [cur, setCur] = useState<string | null>(null);
  const plan = prj.plans.find(p => p.id === cur) ?? prj.plans[0];
  const sel = s.selection;
  const add = async () => {
    const files = await pickFile('.pdf,.png,.jpg,.jpeg,.svg,.dxf,.dwg', true);
    for (const f of files) {
      if (/\.dwg$/i.test(f.name)) { s.notify('DWG-Pläne werden nicht unterstützt – bitte als PDF oder DXF hinterlegen.', 'warn'); continue; }
      const dataUrl = await fileToDataUrl(f);
      const id = uid('plan');
      s.edit(x => { x.plans.push({ id, name: f.name, mime: f.type || (f.name.endsWith('.dxf') ? 'application/dxf' : 'application/octet-stream'), kind: 'Werkzeichnung', dataUrl, assignedTo: [] }); }, `Werkplan ${f.name} hinterlegt`, false);
      setCur(id);
    }
  };
  const filtered = sel.length ? prj.plans.filter(p => !p.assignedTo.length || p.assignedTo.some(a => sel.includes(a) || prj.parts.some(q => sel.includes(q.id) && q.group === a))) : prj.plans;
  return <>
    <div className="sec">
      <div className="row"><button className="btn sm" disabled={s.workshop || prj.locked} onClick={add}><Icon n="import" />Plan hochladen (PDF, DXF, PNG, JPG, SVG)</button>
        {sel.length > 0 && <span className="hint">gefiltert nach Auswahl</span>}</div>
      <div className="chips" style={{ marginTop: 8 }}>{filtered.map(p => <button key={p.id} className="chip" style={plan?.id === p.id ? { background: '#111', color: '#fff' } : undefined} onClick={() => setCur(p.id)}>{p.name}</button>)}</div>
      {plan && <div className="kv" style={{ marginTop: 8 }}>
        <label>Art</label><Sel value={plan.kind} disabled={s.workshop} options={KINDS} onChange={v => s.edit(x => { const q = x.plans.find(y => y.id === plan.id); if (q) q.kind = v; }, undefined, false)} />
        <label>Zugeordnet</label><span className="ro">{plan.assignedTo.length ? plan.assignedTo.map(a => prj.parts.find(p => p.id === a) ? `Pos. ${prj.parts.find(p => p.id === a)!.pos}` : a).join(', ') : 'gesamtes Projekt'}</span>
        <span /><div className="row">
          <button className="btn sm" disabled={!sel.length || s.workshop} onClick={() => s.edit(x => { const q = x.plans.find(y => y.id === plan.id); if (q) q.assignedTo = [...new Set([...q.assignedTo, ...sel])]; }, 'Plan zugeordnet', false)}>Auswahl zuordnen</button>
          <button className="btn sm" disabled={!sel.length || s.workshop} onClick={() => { const g = prj.parts.find(p => p.id === sel[0])?.group; if (g) s.edit(x => { const q = x.plans.find(y => y.id === plan.id); if (q) q.assignedTo = [...new Set([...q.assignedTo, g])]; }, 'Plan Baugruppe zugeordnet', false); }}>Baugruppe zuordnen</button>
          <button className="btn sm" disabled={s.workshop} onClick={() => s.edit(x => { const q = x.plans.find(y => y.id === plan.id); if (q) q.assignedTo = []; }, undefined, false)}>Zuordnung lösen</button>
          <button className="btn sm ghost danger" disabled={s.workshop || prj.locked} onClick={() => { s.edit(x => { x.plans = x.plans.filter(y => y.id !== plan.id); }, 'Plan entfernt', false); setCur(null); }}><Icon n="trash" /></button>
        </div>
      </div>}
    </div>
    <div className="planbox" style={{ background: '#e9e7e2' }}>
      {!plan ? <div className="empty">Noch keine Werkpläne hinterlegt.</div> : <PlanRender plan={plan} />}
    </div>
  </>;
}

function PlanRender({ plan }: { plan: PlanDoc }) {
  if (plan.mime === 'application/pdf' || plan.name.toLowerCase().endsWith('.pdf')) return <PdfView url={plan.dataUrl} />;
  if (plan.name.toLowerCase().endsWith('.dxf')) return <DxfView dataUrl={plan.dataUrl} />;
  return <div style={{ padding: 16 }}><img src={plan.dataUrl} style={{ maxWidth: '100%', background: '#fff' }} alt={plan.name} /></div>;
}

function PdfView({ url }: { url: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1.3);
  const [err, setErr] = useState('');
  useEffect(() => {
    let cancel = false;
    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        const worker = (await import('pdfjs-dist/build/pdf.worker.min.js?url')).default;
        pdfjs.GlobalWorkerOptions.workerSrc = worker;
        const bin = atob(url.split(',')[1]); const data = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
        const doc = await pdfjs.getDocument({ data }).promise;
        if (cancel || !host.current) return;
        host.current.innerHTML = '';
        for (let i = 1; i <= Math.min(doc.numPages, 30); i++) {
          const page = await doc.getPage(i);
          const vp = page.getViewport({ scale: zoom * 1.5 });
          const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; c.style.width = vp.width / 1.5 + 'px'; c.style.display = 'block'; c.style.margin = '0 auto 12px'; c.style.background = '#fff';
          host.current.appendChild(c);
          await page.render({ canvasContext: c.getContext('2d')!, viewport: vp }).promise;
        }
      } catch (e: any) { setErr('PDF konnte nicht angezeigt werden: ' + e.message); }
    })();
    return () => { cancel = true; };
  }, [url, zoom]);
  return <div style={{ padding: 12 }}>
    <div className="row" style={{ marginBottom: 8 }}><button className="btn sm" onClick={() => setZoom(z => z / 1.25)}>−</button><span className="hint">{Math.round(zoom * 100)} %</span><button className="btn sm" onClick={() => setZoom(z => z * 1.25)}>+</button></div>
    {err && <div className="pill err">{err}</div>}
    <div ref={host} />
  </div>;
}

function DxfView({ dataUrl }: { dataUrl: string }) {
  const svg = useMemo(() => {
    try {
      const bin = atob(dataUrl.split(',')[1]); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      let text = new TextDecoder('utf-8').decode(bytes);
      if (text.includes('�')) text = new TextDecoder('windows-1252').decode(bytes);
      const dxf = new (DxfParser as any)().parseSync(text);
      const blocks = dxf.blocks ?? {};
      const els: string[] = [];
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      const draw = (e: any, ox = 0, oy = 0, sx = 1, sy = 1, rot = 0, depth = 0) => {
        const c = Math.cos(rot * Math.PI / 180), sn = Math.sin(rot * Math.PI / 180);
        const T = (x: number, y: number) => { const X = x * sx, Y = y * sy; const a = ox + X * c - Y * sn, b = oy + X * sn + Y * c; minX = Math.min(minX, a); maxX = Math.max(maxX, a); minY = Math.min(minY, b); maxY = Math.max(maxY, b); return [a, -b]; };
        const pt = (p: any) => T(p.x, p.y).map(v => v.toFixed(2)).join(',');
        if (e.type === 'LINE') els.push(`<polyline points="${pt(e.vertices[0])} ${pt(e.vertices[1])}"/>`);
        else if ((e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') && e.vertices?.length) els.push(`<polyline points="${e.vertices.map(pt).join(' ')}${e.shape ? ' ' + pt(e.vertices[0]) : ''}"/>`);
        else if (e.type === 'CIRCLE') { const [a, b] = T(e.center.x, e.center.y); els.push(`<circle cx="${a}" cy="${b}" r="${e.radius * Math.abs(sx)}"/>`); }
        else if (e.type === 'ARC') { let a0 = e.startAngle, a1 = e.endAngle; if (a1 < a0) a1 += 2 * Math.PI; const pts: string[] = []; for (let i = 0; i <= 16; i++) { const a = a0 + (a1 - a0) * i / 16; pts.push(pt({ x: e.center.x + e.radius * Math.cos(a), y: e.center.y + e.radius * Math.sin(a) })); } els.push(`<polyline points="${pts.join(' ')}"/>`); }
        else if ((e.type === 'TEXT' || e.type === 'MTEXT') && (e.startPoint || e.position)) { const p0 = e.startPoint || e.position; const [a, b] = T(p0.x, p0.y); const tx = String(e.text ?? '').replace(/\\P/g, ' ').replace(/\{|\}|\\[A-Za-z][^;]*;/g, '').replace(/[<&]/g, ''); els.push(`<text x="${a}" y="${b}" font-size="${(e.textHeight ?? e.height ?? 2.5) * Math.abs(sy)}" fill="#b5562b" stroke="none">${tx}</text>`); }
        else if (e.type === 'INSERT' && blocks[e.name] && depth < 5) { const [a, b] = [ox + (e.position.x * sx) * c - (e.position.y * sy) * sn, oy + (e.position.x * sx) * sn + (e.position.y * sy) * c]; for (const be of blocks[e.name].entities ?? []) draw(be, a, b, (e.xScale ?? 1) * sx, (e.yScale ?? 1) * sy, (e.rotation ?? 0) + rot, depth + 1); }
        else if (e.type === 'DIMENSION' && blocks[e.block] && depth < 2) for (const be of blocks[e.block].entities ?? []) draw(be, ox, oy, sx, sy, rot, depth + 1);
      };
      for (const e of dxf.entities ?? []) draw(e);
      if (!els.length) return '<p style="padding:20px">Keine darstellbaren 2D-Elemente gefunden.</p>';
      const w = maxX - minX, h = maxY - minY, pad = Math.max(w, h) * 0.02;
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX - pad} ${-maxY - pad} ${w + 2 * pad} ${h + 2 * pad}" style="width:100%;background:#fff"><g fill="none" stroke="#111" stroke-width="1" vector-effect="non-scaling-stroke" style="vector-effect:non-scaling-stroke">${els.join('').replace(/<(polyline|circle)/g, '<$1 vector-effect="non-scaling-stroke"')}</g></svg>`;
    } catch (e: any) { return `<p style="padding:20px">DXF konnte nicht gelesen werden: ${e.message}</p>`; }
  }, [dataUrl]);
  const [zoom, setZoom] = useState(1);
  return <div style={{ padding: 12 }}>
    <div className="row" style={{ marginBottom: 8 }}><button className="btn sm" onClick={() => setZoom(z => Math.max(1, z / 1.5))}>−</button><span className="hint">{Math.round(zoom * 100)} %</span><button className="btn sm" onClick={() => setZoom(z => z * 1.5)}>+</button><span className="hint">Ziehen/Scrollen zum Navigieren</span></div>
    <div style={{ width: `${zoom * 100}%` }} dangerouslySetInnerHTML={{ __html: svg }} />
  </div>;
}
