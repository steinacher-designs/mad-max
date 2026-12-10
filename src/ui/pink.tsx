// Pink-Modus: rein optische Darstellung (Farben, Glitzer, Blumen, Krönchen) – ändert keine Projektdaten.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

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

const DECO = ['🌸', '👑', '💖', '✨', '🌷', '💗', '🦄', '🌺', '💎', '🎀', '⭐', '🩷', '👸', '🏰', '🪄', '💍', '🧚', '🌟', '🦢', '🫧'];
const TRAIL = ['✨', '💖', '⭐', '✦', '🌸', '💎', '✧'];

/** Schwebende Blumen, Krönchen und Glitzer am Rand – klickdurchlässig */
export function PinkDeco() {
  const on = usePink();
  const box = useRef<HTMLDivElement>(null);
  const [hello, setHello] = useState(false);
  // Glitzerspur hinter Maus/Finger
  useEffect(() => {
    if (!on) return;
    setHello(true);
    const t = setTimeout(() => setHello(false), 2600);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return () => clearTimeout(t);
    let last = 0, n = 0;
    const move = (e: PointerEvent) => {
      const now = performance.now();
      if (now - last < 35 || !box.current) return;
      last = now;
      const sp = document.createElement('i');
      sp.className = 'trail';
      sp.textContent = TRAIL[n++ % TRAIL.length];
      sp.style.left = e.clientX + 'px'; sp.style.top = e.clientY + 'px';
      sp.style.setProperty('--dx', (Math.random() * 40 - 20).toFixed(0) + 'px');
      box.current.appendChild(sp);
      setTimeout(() => sp.remove(), 1000);
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => { clearTimeout(t); window.removeEventListener('pointermove', move); };
  }, [on]);
  const stars = useMemo(() => Array.from({ length: 34 }, (_, i) => ({
    left: (i * 53 + 11) % 100, top: (i * 29 + 5) % 100, delay: -((i * 0.37) % 2.6), size: 8 + ((i * 11) % 18),
  })), []);
  const items = useMemo(() => Array.from({ length: 40 }, (_, i) => ({
    e: DECO[i % DECO.length],
    left: (i * 37 + 7) % 100,
    delay: -((i * 1.7) % 18),
    dur: 14 + ((i * 5) % 12),
    size: 14 + ((i * 7) % 16),
  })), []);
  if (!on) return null;
  return <div className="pinkdeco" aria-hidden ref={box}>
    <div className="glitter" /><div className="glitter g2" /><div className="shimmer" />
    {stars.map((st, i) => <b key={'s' + i} className="star" style={{ left: st.left + '%', top: st.top + '%', width: st.size, height: st.size, animationDelay: st.delay + 's' }} />)}
    <div className="castle">🏰</div>
    {hello && <div className="hello">👑 Willkommen, Prinzessin! 👑</div>}
    {items.map((it, i) => <span key={i} style={{ left: it.left + '%', animationDelay: it.delay + 's', animationDuration: it.dur + 's', fontSize: it.size }}>{it.e}</span>)}
  </div>;
}

export function PinkToggle() {
  const on = usePink();
  return <button className={'btn pinkbtn' + (on ? ' on' : '')} onClick={() => setPink(!on)} title="Pink-Modus ein/aus (nur Optik)">
    <span style={{ fontSize: 14, lineHeight: 1 }}>{on ? '👑' : '🌸'}</span><span className="lbl">{on ? 'Pink-Modus' : 'Pink'}</span>
  </button>;
}
