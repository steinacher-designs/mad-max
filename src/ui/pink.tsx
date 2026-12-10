// Pink-Modus: rein optische Darstellung (Farben, Glitzer, Blumen, Krönchen) – ändert keine Projektdaten.
import { useMemo, useSyncExternalStore } from 'react';

const KEY = 'madmax.pink';
const subs = new Set<() => void>();
let pink = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
const apply = () => { document.body.classList.toggle('pink', pink); };
if (typeof document !== 'undefined') apply();

export function setPink(v: boolean) {
  pink = v;
  try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* Speicher nicht verfügbar */ }
  apply();
  subs.forEach(f => f());
}
export function usePink(): boolean {
  return useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => pink);
}

const DECO = ['🌸', '👑', '💖', '✨', '🌷', '💗', '🦄', '🌺', '💎', '🎀', '⭐', '🩷'];

/** Schwebende Blumen, Krönchen und Glitzer am Rand – klickdurchlässig */
export function PinkDeco() {
  const on = usePink();
  const items = useMemo(() => Array.from({ length: 26 }, (_, i) => ({
    e: DECO[i % DECO.length],
    left: (i * 37 + 7) % 100,
    delay: -((i * 1.7) % 18),
    dur: 14 + ((i * 5) % 12),
    size: 14 + ((i * 7) % 16),
  })), []);
  if (!on) return null;
  return <div className="pinkdeco" aria-hidden>
    <div className="glitter" />
    {items.map((it, i) => <span key={i} style={{ left: it.left + '%', animationDelay: it.delay + 's', animationDuration: it.dur + 's', fontSize: it.size }}>{it.e}</span>)}
  </div>;
}

export function PinkToggle() {
  const on = usePink();
  return <button className={'btn pinkbtn' + (on ? ' on' : '')} onClick={() => setPink(!on)} title="Pink-Modus ein/aus (nur Optik)">
    <span style={{ fontSize: 14, lineHeight: 1 }}>{on ? '👑' : '🌸'}</span><span className="lbl">{on ? 'Pink-Modus' : 'Pink'}</span>
  </button>;
}
