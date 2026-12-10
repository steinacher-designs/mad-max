import { useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import { useStore } from '../store';
import { buildCutRows, runOptimization, runLinear, type MaterialRun } from '../core/cutlist';
import { validateSheet, type Placement, type SheetResult } from '../core/optimize';
import { buildWorkbook } from '../io/xlsx';
import { sheetSvg, cutPlanDxf, cutPlanPdf, labelsPdf } from '../io/exports';
import { download } from '../io/files';
import { uid } from '../core/geom';
import { hardwareCost } from '../core/hardware';
import { Icon, NumField, Sel, f1, f2, pct } from '../ui/common';

export function CutView() {
  const prj = useStore(s => s.project);
  const s = useStore();
  const [method, setMethod] = useState<'saw' | 'nest'>('saw');
  const [merge, setMerge] = useState(true);
  const [tab, setTab] = useState<'liste' | 'plan' | 'massiv' | 'lager'>('plan');
  const [nonce, setNonce] = useState(0);
  const rows = useMemo(() => buildCutRows(prj, merge), [prj, merge]);
  const hwCost = useMemo(() => hardwareCost(prj), [prj]);
  const baseRuns = useMemo(() => runOptimization(prj, method), [prj, method, nonce]);
  const [manual, setManual] = useState<Record<string, Placement[]>>({});
  const runs: MaterialRun[] = useMemo(() => baseRuns.map(r => ({ ...r, result: { ...r.result, sheets: r.result.sheets.map(sh => { const k = `${r.materialId}|${sh.index}`; return manual[k] ? { ...sh, placements: manual[k], cuts: [], free: [], remnants: [] } : sh; }) } })), [baseRuns, manual]);
  const linear = useMemo(() => runLinear(prj), [prj]);
  const [busy, setBusy] = useState(false);
  const ro = s.workshop || prj.locked;
  const totals = runs.reduce((a, r) => ({ sheets: a.sheets + r.result.sheetCount, cut: a.cut + r.result.cutLength, waste: a.waste + r.result.wasteM2, cost: a.cost + r.result.cost }), { sheets: 0, cut: 0, waste: 0, cost: 0 });
  const exportXlsx = async () => { setBusy(true); try { const buf = await buildWorkbook(prj, runs); download(new Blob([buf]), `${safe(prj.name)}_Zuschnittliste.xlsx`); s.notify('Excel-Zuschnittliste erstellt.'); } catch (e: any) { s.notify('Excel-Export fehlgeschlagen: ' + e.message, 'err'); } setBusy(false); };
  const exportSvg = async () => { const z = new JSZip(); for (const r of runs) for (const sh of r.result.sheets) z.file(`${safe(r.material?.name ?? r.materialId)}_Platte${sh.index}.svg`, sheetSvg(sh, prj, `${r.material?.name} – Platte ${sh.index}`)); download(await z.generateAsync({ type: 'blob' }), `${safe(prj.name)}_Zuschnittplaene_SVG.zip`); };
  const markPlanned = () => s.progress(prj.parts.filter(p => ['Nicht definiert', 'Material definiert', 'Konstruktion vollständig', 'Verbindungen definiert', 'Bearbeitungen vollständig'].includes(p.status)).map(p => p.id), 'Zuschnitt geplant');
  return <div className="page">
    <div className="row" style={{ justifyContent: 'space-between' }}>
      <div><h2>Zuschnitt</h2><div className="sub">{rows.length} Positionen · {rows.reduce((a, r) => a + r.qty, 0)} Stück · {totals.sheets} Rohplatten · Verschnitt {f2(totals.waste)} m² · Schnittlänge {f1(totals.cut / 1000)} m{totals.cost ? ` · Platten ≈ ${f2(totals.cost)} €` : ''}{hwCost ? ` · Beschläge ≈ ${f2(hwCost)} €` : ''}{totals.cost || hwCost ? ' (Ø-Preise)' : ''}</div></div>
      <div className="row">
        <button className="btn primary" disabled={busy} onClick={exportXlsx}><Icon n="export" />Excel-Zuschnittliste</button>
        <button className="btn" onClick={() => download(cutPlanPdf(runs, prj), `${safe(prj.name)}_Zuschnittplan.pdf`)}>PDF</button>
        <button className="btn" onClick={exportSvg}>SVG</button>
        <button className="btn" onClick={() => download(cutPlanDxf(runs), `${safe(prj.name)}_Zuschnittplan.dxf`, 'application/dxf')}>DXF</button>
        <button className="btn" onClick={async () => download(await labelsPdf(prj, location.href.split('#')[0]), `${safe(prj.name)}_Etiketten.pdf`)}>Etiketten (QR)</button>
      </div>
    </div>
    <div className="row" style={{ marginBottom: 12 }}>
      {(['plan', 'liste', 'massiv', 'lager'] as const).map(t => <button key={t} className={'btn sm' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>{{ plan: 'Plattenoptimierung', liste: 'Zuschnittliste', massiv: 'Massivholz / Anleimer', lager: 'Platten- & Restlager' }[t]}</button>)}
      <span className="sp" />
      {tab === 'plan' && <>
        <span className="hint">Verfahren</span>
        <Sel value={method} options={[{ v: 'saw', l: 'Plattensäge (Guillotine, Schnittfolge)' }, { v: 'nest', l: 'Freies CNC-Nesting' }] as const} onChange={v => { setMethod(v); setManual({}); }} />
        <span className="hint">Sägeblatt</span><NumField width={60} value={prj.cutSettings.kerf} disabled={ro} min={0} onChange={v => s.edit(x => (x.cutSettings.kerf = v), undefined, false)} />
        <span className="hint">Besäumung</span><NumField width={60} value={prj.cutSettings.trim} disabled={ro} min={0} onChange={v => s.edit(x => (x.cutSettings.trim = v), undefined, false)} />
        <span className="hint">Maße runden</span><Sel value={String(prj.cutSettings.roundTo ?? 0)} disabled={ro} options={[{ v: '0', l: 'exakt' }, { v: '0.5', l: 'auf 0,5 mm' }, { v: '1', l: 'auf ganze mm' }]} onChange={v => s.edit(x => (x.cutSettings.roundTo = Number(v)), 'Rundung Zuschnittmaße geändert', false)} />
        <button className="btn sm" onClick={() => { setManual({}); setNonce(n => n + 1); s.notify('Optimierung neu berechnet.'); }}>Neu optimieren</button>
        <button className="btn sm" onClick={markPlanned}>Als „Zuschnitt geplant“ markieren</button>
      </>}
      {tab === 'liste' && <><label className="row"><input type="checkbox" checked={merge} onChange={e => setMerge(e.target.checked)} /> identische Teile zusammenfassen</label>
        <span className="hint">Zuschnitt runden</span><Sel value={String(prj.cutSettings.roundTo ?? 0)} disabled={ro} options={[{ v: '0', l: 'exakt' }, { v: '0.5', l: 'auf 0,5 mm' }, { v: '1', l: 'auf ganze mm' }]} onChange={v => s.edit(x => (x.cutSettings.roundTo = Number(v)), 'Rundung Zuschnittmaße geändert', false)} /></>}
    </div>

    {tab === 'liste' && <div style={{ overflow: 'auto', maxHeight: 'calc(100vh - 250px)', background: '#fff', border: '1px solid var(--line)' }}>
      <table className="grid"><thead><tr>{['Pos.', 'Baugruppe', 'Bauteil', 'Stk.', 'Material', 'Furnier', 'Fertig L', 'B', 'S', 'Zuschnitt L', 'B', 'S', 'Roh L', 'B', 'Faser', 'Kante v', 'Kante h', 'Kante l', 'Kante r', 'Oberfläche', 'm²', 'CNC'].map((h, i) => <th key={i} className={i >= 6 && i <= 13 || i === 20 ? 'n' : ''}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className={r.partIds.some(id => s.selection.includes(id)) ? 'sel' : ''} onClick={() => s.select(r.partIds)}>
          <td>{r.pos}</td><td>{r.group}</td><td>{r.name}</td><td className="n">{r.qty}</td><td>{r.material}</td><td>{r.veneer}</td>
          <td className="n">{f1(r.fL)}</td><td className="n">{f1(r.fW)}</td><td className="n">{f1(r.fT)}</td>
          <td className="n"><b>{f1(r.cL)}</b></td><td className="n"><b>{f1(r.cW)}</b></td><td className="n">{f1(r.cT)}</td>
          <td className="n">{f1(r.rL)}</td><td className="n">{f1(r.rW)}</td><td>{r.grain}</td>
          <td>{r.edges.front}</td><td>{r.edges.back}</td><td>{r.edges.left}</td><td>{r.edges.right}</td><td>{r.surface}</td><td className="n">{r.area.toFixed(3)}</td><td className="mono">{r.cnc}</td></tr>)}</tbody></table>
    </div>}

    {tab === 'plan' && runs.map(r => <div key={r.materialId + r.thickness}>
      <h3>{r.material?.name ?? r.materialId} · {r.thickness} mm — {r.result.sheetCount} Platte(n) · Ausnutzung {pct(r.result.utilization)} · Verschnitt {f2(r.result.wasteM2)} m² · {r.result.method}</h3>
      {r.result.unplaced.length > 0 && <div className="pill err" style={{ marginBottom: 8 }}>Nicht platzierbar (zu groß oder Platten fehlen): Pos. {r.result.unplaced.map(u => u.label).join(', ')}</div>}
      <div className="legend"><span><i className="swatch" style={{ background: '#f2efe8', border: '1px solid #111' }} />Bauteil (Rohmaß)</span><span><i className="swatch" style={{ background: '#b5562b' }} />Schnitt mit Reihenfolge</span><span><i className="swatch" style={{ background: '#cfe5d7', borderStyle: 'dashed' }} />verwertbarer Rest ≥ {prj.cutSettings.minRemnant} mm</span><span>→ Faserrichtung</span><span className="hint">Teile per Ziehen verschieben – Überlappungen werden verhindert.</span></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(520px, 100%), 1fr))', gap: 14 }}>
        {r.result.sheets.map(sh => <SheetView key={sh.index} sh={sh} matKey={`${r.materialId}|${sh.index}`} onMove={(k, pl) => setManual(m => ({ ...m, [k]: pl }))} kerf={prj.cutSettings.kerf} trim={prj.cutSettings.trim} />)}
      </div>
    </div>)}

    {tab === 'massiv' && <div>
      <p className="hint">Längenzuschnitt (First-Fit-Decreasing) für Massivholzteile und Massivholzanleimer auf Bohlen/Leisten à 3000 mm, Kappzugabe 20 mm je Ende, Sägeblatt {prj.cutSettings.kerf} mm. Querschnitt-Zuschnitt (Auftrennen) ist nicht Teil der Optimierung.</p>
      <div className="sub">{linear.bars.length} Stäbe · Ausnutzung {pct(linear.utilization)}{linear.unplaced.length ? ` · zu lang: ${linear.unplaced.map(u => u.label).join(', ')}` : ''}</div>
      {linear.bars.map((b, i) => <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
        <span style={{ width: 60 }} className="hint">Stab {i + 1}</span>
        <svg viewBox={`0 0 ${b.length} 60`} style={{ flex: 1, height: 34, background: '#fff', border: '1px solid var(--line2)' }} preserveAspectRatio="none">
          {b.pieces.map((p, k) => <g key={k}><rect x={p.start} y={6} width={p.length} height={48} fill="#e9dcc6" stroke="#111" strokeWidth={3} /><text x={p.start + p.length / 2} y={38} fontSize={26} textAnchor="middle">{p.label}</text></g>)}
        </svg>
        <span style={{ width: 90 }} className="hint">Rest {f1(b.rest)} mm</span>
      </div>)}
      {!linear.bars.length && <div className="empty">Keine Massivholzteile oder Anleimer im Projekt.</div>}
    </div>}

    {tab === 'lager' && <StockEditor />}
  </div>;
}

const safe = (s: string) => s.replace(/[^\wäöüÄÖÜß\- ]/g, '').trim().replace(/\s+/g, '_');

function SheetView({ sh, matKey, onMove, kerf, trim }: { sh: SheetResult; matKey: string; onMove: (k: string, p: Placement[]) => void; kerf: number; trim: number }) {
  const prj = useStore(s => s.project);
  const sel = useStore(s => s.selection);
  const select = useStore(s => s.select);
  const notify = useStore(s => s.notify);
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; x: number; y: number } | null>(null);
  const byId = new Map(prj.parts.map(p => [p.id, p]));
  const toSvg = (e: React.PointerEvent) => { const pt = svgRef.current!.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const r = pt.matrixTransform(svgRef.current!.getScreenCTM()!.inverse()); return [r.x, r.y]; };
  const onUp = () => {
    if (!drag) return;
    const pl = sh.placements.map(p => p.itemId === drag.id ? { ...p, x: Math.round(drag.x), y: Math.round(drag.y) } : p);
    const errs = validateSheet({ length: sh.length, width: sh.width, placements: pl }, kerf, trim);
    if (errs.length) notify('Verschieben verhindert: ' + errs[0], 'warn'); else { onMove(matKey, pl); notify('Teil verschoben – Schnittfolge muss bei manueller Anordnung neu geplant werden.', 'warn'); }
    setDrag(null);
  };
  const fs = Math.max(sh.length, sh.width) / 60;
  return <div style={{ background: '#fff', border: '1px solid var(--line)', padding: 10 }}>
    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}><b>Platte {sh.index}{sh.isRemnant ? ' (Restplatte)' : ''}</b><span className="hint">{sh.length} × {sh.width} · {pct(sh.utilization)} · {sh.placements.length} Teile · Schnitt {f1(sh.cutLength / 1000)} m{!sh.cuts.length ? ' · manuell' : ''}</span></div>
    <svg ref={svgRef} viewBox={`-10 -10 ${sh.length + 20} ${sh.width + 20}`} style={{ width: '100%', display: 'block', touchAction: 'none' }} onPointerMove={e => { if (!drag) return; const [x, y] = toSvg(e); setDrag({ ...drag, x: x - drag.dx, y: y - drag.dy }); }} onPointerUp={onUp} onPointerLeave={onUp}>
      <defs><pattern id={'h' + sh.index} width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="30" stroke="#9cc5ad" strokeWidth="5" /></pattern></defs>
      <rect x={0} y={0} width={sh.length} height={sh.width} fill="#faf9f6" stroke="#111" strokeWidth={4} />
      {sh.remnants.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={`url(#h${sh.index})`} stroke="#2f7d4f" strokeWidth={2} strokeDasharray="12 8" />)}
      {sh.placements.map(p => {
        const d = drag?.id === p.itemId ? drag : null;
        const x = d ? d.x : p.x, y = d ? d.y : p.y;
        const part = byId.get(p.partId);
        const isSel = sel.includes(p.partId);
        return <g key={p.itemId} style={{ cursor: 'grab' }} onPointerDown={e => { (e.target as Element).setPointerCapture?.(e.pointerId); const [px, py] = toSvg(e); setDrag({ id: p.itemId, dx: px - p.x, dy: py - p.y, x: p.x, y: p.y }); select([p.partId]); }}>
          <rect x={x} y={y} width={p.w} height={p.h} fill={isSel ? '#f5c451' : '#efe9dd'} stroke="#111" strokeWidth={2.5} opacity={d ? 0.8 : 1} />
          <text x={x + p.w / 2} y={y + p.h / 2} fontSize={Math.min(fs * 1.5, p.h / 2.5, p.w / 3)} textAnchor="middle" dominantBaseline="middle" fontWeight={700}>{p.label}</text>
          {p.h > fs * 3 && p.w > fs * 6 && <text x={x + p.w / 2} y={y + p.h / 2 + fs * 1.3} fontSize={Math.min(fs * 0.9, p.w / 8)} textAnchor="middle" fill="#555">{f1(p.w)} × {f1(p.h)}</text>}
          {part && part.grain !== 'none' && (p.rotated ? <line x1={x + p.w - fs * 0.6} y1={y + p.h - fs * 0.6} x2={x + p.w - fs * 0.6} y2={y + Math.max(fs * 0.6, p.h - fs * 4)} stroke="#8a7a62" strokeWidth={3} /> : <line x1={x + fs * 0.6} y1={y + p.h - fs * 0.6} x2={x + Math.min(p.w - fs * 0.6, fs * 4)} y2={y + p.h - fs * 0.6} stroke="#8a7a62" strokeWidth={3} />)}
        </g>;
      })}
      {sh.cuts.map(c => <g key={c.order} pointerEvents="none"><line x1={c.x1} y1={c.y1} x2={c.x2} y2={c.y2} stroke="#b5562b" strokeWidth={3} /><text x={(c.x1 + c.x2) / 2 + 8} y={(c.y1 + c.y2) / 2 - 8} fontSize={fs * 0.8} fill="#b5562b">{c.order}</text></g>)}
    </svg>
  </div>;
}

function StockEditor() {
  const prj = useStore(s => s.project);
  const edit = useStore(s => s.edit);
  const ro = useStore(s => s.workshop) || prj.locked;
  const boards = prj.materials.filter(m => m.category === 'Holzwerkstoff');
  return <div>
    <p className="hint">Rohplatten und Restplatten je Material. Restplatten werden bei der Optimierung zuerst verwendet. Ohne Eintrag wird das Rohformat aus der Materialbibliothek angenommen.</p>
    <table className="grid" style={{ background: '#fff', maxWidth: 900 }}><thead><tr><th>Material</th><th className="n">Länge</th><th className="n">Breite</th><th className="n">Stärke</th><th className="n">Anzahl</th><th>Rest</th><th /></tr></thead>
      <tbody>{prj.stock.map((st, i) => <tr key={st.id}>
        <td><Sel value={st.materialId} disabled={ro} options={boards.map(m => ({ v: m.id, l: m.name }))} onChange={v => edit(x => (x.stock[i].materialId = v), undefined, false)} /></td>
        <td><NumField value={st.length} disabled={ro} onChange={v => edit(x => (x.stock[i].length = v), undefined, false)} /></td>
        <td><NumField value={st.width} disabled={ro} onChange={v => edit(x => (x.stock[i].width = v), undefined, false)} /></td>
        <td><NumField value={st.thickness} disabled={ro} onChange={v => edit(x => (x.stock[i].thickness = v), undefined, false)} /></td>
        <td><NumField value={st.count} step={1} disabled={ro} onChange={v => edit(x => (x.stock[i].count = Math.round(v)), undefined, false)} /></td>
        <td><input type="checkbox" checked={st.isRemnant} disabled={ro} onChange={e => edit(x => (x.stock[i].isRemnant = e.target.checked), undefined, false)} /></td>
        <td>{!ro && <button className="btn sm ghost" onClick={() => edit(x => x.stock.splice(i, 1), undefined, false)}><Icon n="trash" /></button>}</td></tr>)}</tbody></table>
    {!ro && <button className="btn sm" style={{ marginTop: 8 }} onClick={() => edit(x => x.stock.push({ id: uid('st'), materialId: 'spa18', length: 2800, width: 2070, thickness: 18, count: 5, isRemnant: false }), 'Platte im Lager', false)}><Icon n="plus" />Platte / Rest</button>}
  </div>;
}
