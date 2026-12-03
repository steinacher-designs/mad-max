import { useEffect, useState, type ReactNode } from 'react';

const P: Record<string, ReactNode> = {
  save: <><path d="M4 4h12l4 4v12H4z" /><path d="M8 4v5h8V4M8 20v-6h8v6" /></>,
  undo: <><path d="M9 14 4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></>,
  redo: <><path d="m15 14 5-5-5-5" /><path d="M20 9H9a5 5 0 0 0 0 10h3" /></>,
  import: <><path d="M12 3v12M7 10l5 5 5-5" /><path d="M4 17v3h16v-3" /></>,
  export: <><path d="M12 15V3M7 8l5-5 5 5" /><path d="M4 17v3h16v-3" /></>,
  eye: <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeoff: <><path d="M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.8M6.6 6.6C3.8 8.4 2 12 2 12s4 7 10 7c1.6 0 3-.4 4.2-1" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  trash: <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></>,
  ruler: <><path d="M3 17 17 3l4 4L7 21z" /><path d="m7 13 2 2M10 10l2 2M13 7l2 2" /></>,
  cursor: <><path d="m5 3 14 8-6 2-2 6z" /></>,
  edge: <><rect x="4" y="6" width="16" height="12" /><path d="M4 18h16" strokeWidth="3" /></>,
  folder: <><path d="M3 6h7l2 2h9v11H3z" /></>,
  wrench: <><path d="M14 6a4 4 0 0 0 5 5l-9 9-3-3 9-9a4 4 0 0 1-2-2z" /></>,
  play: <><path d="M7 4v16l13-8z" /></>,
  pause: <><path d="M7 4h4v16H7zM14 4h4v16h-4z" /></>,
  check: <><path d="m4 12 5 5L20 6" /></>,
  file: <><path d="M6 2h9l5 5v15H6z" /><path d="M15 2v5h5" /></>,
  cut: <><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M8.5 7.5 20 19M8.5 16.5 20 5" /></>,
  lock: <><rect x="5" y="11" width="14" height="10" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  box: <><path d="M12 2 3 7v10l9 5 9-5V7z" /><path d="M3 7l9 5 9-5M12 12v10" /></>,
  camera: <><path d="M4 7h4l2-3h4l2 3h4v13H4z" /><circle cx="12" cy="13" r="4" /></>,
  up: <><path d="m6 15 6-6 6 6" /></>,
  down: <><path d="m6 9 6 6 6-6" /></>,
};
export function Icon({ n, size = 15 }: { n: keyof typeof P | string; size?: number }) {
  return <svg className="icon" viewBox="0 0 24 24" width={size} height={size} strokeLinecap="round" strokeLinejoin="round">{P[n]}</svg>;
}

export function NumField({ value, onChange, step = 0.1, min, max, disabled, width }: { value: number | undefined; onChange: (v: number) => void; step?: number; min?: number; max?: number; disabled?: boolean; width?: number }) {
  const [v, setV] = useState(value === undefined ? '' : String(value));
  useEffect(() => setV(value === undefined ? '' : String(value)), [value]);
  const commit = () => {
    const n = Number(v.replace(',', '.'));
    if (v.trim() === '' || !Number.isFinite(n)) { setV(value === undefined ? '' : String(value)); return; }
    let c = n; if (min !== undefined) c = Math.max(min, c); if (max !== undefined) c = Math.min(max, c);
    if (c !== value) onChange(c); else setV(String(value));
  };
  return <input className="field" style={width ? { width } : undefined} value={v} disabled={disabled} inputMode="decimal" step={step}
    onChange={e => setV(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setV(String(value ?? '')); }} />;
}

export function TextField({ value, onChange, disabled, placeholder }: { value: string; onChange: (v: string) => void; disabled?: boolean; placeholder?: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <input className="field" value={v} disabled={disabled} placeholder={placeholder} onChange={e => setV(e.target.value)} onBlur={() => v !== value && onChange(v)} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />;
}

export function Sel<T extends string>({ value, options, onChange, disabled }: { value: T; options: readonly (T | { v: T; l: string })[]; onChange: (v: T) => void; disabled?: boolean }) {
  return <select className="field" value={value} disabled={disabled} onChange={e => onChange(e.target.value as T)}>
    {options.map(o => typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.v} value={o.v}>{o.l}</option>)}
  </select>;
}

export const f1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('de-AT', { minimumFractionDigits: 0, maximumFractionDigits: 1 });
export const f2 = (v: number) => v.toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const pct = (v: number) => (v * 100).toLocaleString('de-AT', { maximumFractionDigits: 1 }) + ' %';
