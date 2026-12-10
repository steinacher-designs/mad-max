// Pink-Modus: rein optische Darstellung (Farben, Glitzer, Blumen, Krönchen) – ändert keine Projektdaten.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { useStore } from '../store';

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
    // Während man im 3D-Fenster dreht/zieht: Deko pausieren, damit nichts ruckelt
    const down = (e: PointerEvent) => { if ((e.target as Element)?.closest?.('canvas')) document.body.classList.add('pink-busy'); };
    const up = () => document.body.classList.remove('pink-busy');
    window.addEventListener('pointerdown', down, { passive: true });
    window.addEventListener('pointerup', up, { passive: true });
    window.addEventListener('pointercancel', up, { passive: true });
    const move = (e: PointerEvent) => {
      if (e.buttons) return;
      const now = performance.now();
      if (now - last < 70 || !box.current || box.current.childElementCount > 60) return;
      last = now;
      const sp = document.createElement('i');
      sp.className = 'trail';
      sp.textContent = TRAIL[n++ % TRAIL.length];
      sp.style.setProperty('--x', e.clientX - 8 + 'px'); sp.style.setProperty('--y', e.clientY - 10 + 'px');
      sp.style.setProperty('--dx', (Math.random() * 40 - 20).toFixed(0) + 'px');
      box.current.appendChild(sp);
      sp.addEventListener('animationend', () => sp.remove(), { once: true });
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => { clearTimeout(t); window.removeEventListener('pointermove', move); window.removeEventListener('pointerdown', down); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); up(); };
  }, [on]);
  const stars = useMemo(() => Array.from({ length: 40 }, (_, i) => ({
    left: (i * 53 + 11) % 100, top: (i * 29 + 5) % 100, delay: -((i * 0.37) % 2.6), size: 8 + ((i * 11) % 18),
  })), []);
  const items = useMemo(() => Array.from({ length: 18 }, (_, i) => ({
    e: DECO[i % DECO.length],
    left: (i * 37 + 7) % 100,
    delay: -((i * 1.7) % 18),
    dur: 14 + ((i * 5) % 12),
    size: 14 + ((i * 7) % 16),
  })), []);
  if (!on) return null;
  return <div className="pinkdeco" aria-hidden ref={box}>
    <div className="glitter" /><div className="glitter g2" /><div className="glitter g3" /><div className="glitter g4" /><div className="glitter g5" />
    {stars.map((st, i) => <b key={'s' + i} className="star" style={{ left: st.left + '%', top: st.top + '%', width: st.size, height: st.size, animationDelay: st.delay + 's' }} />)}
    <div className="castle">🏰</div>
    {hello && <div className="hello">👑 Willkommen, Prinzessin! ✨</div>}
    {items.map((it, i) => <span key={i} style={{ left: it.left + '%', animationDelay: it.delay + 's', animationDuration: it.dur + 's', fontSize: it.size }}>{it.e}</span>)}
  </div>;
}

export function PinkToggle() {
  const on = usePink();
  return <button className={'btn pinkbtn' + (on ? ' on' : '')} onClick={() => setPink(!on)} title="Pink-Modus ein/aus (nur Optik)">
    <span style={{ fontSize: 14, lineHeight: 1 }}>{on ? '👑' : '🌸'}</span><span className="lbl">{on ? 'Prinzessin' : 'Pink'}</span>
  </button>;
}

// Motivierende Prinzessinnen-Sprüche (eigene Texte)
const QUOTES_SMALL = [
  'Krönchen richten und weiter geht’s! 👑',
  'Jeder Millimeter sitzt – wie es sich für eine Prinzessin gehört. ✨',
  'Schritt für Schritt zum Traumschloss! 🏰',
  'Du baust nicht nur Möbel, du baust ein Königreich. 💖',
  'Präzise wie ein Diamant! 💎',
  'Ein Strich, ein Schnitt, ein Lächeln. 🌸',
  'Prinzessinnen geben nicht auf – sie planen weiter! 🎀',
  'Sieht schon richtig königlich aus! 👸',
  'Holz, Herz und Glitzer – perfekte Mischung! ✨',
  'Weiter so, Majestät! 🌷',
];
const QUOTES_BIG = [
  'WOW! Das war ein Meisterstück, Prinzessin! 👑✨',
  'Applaus im ganzen Schloss – das hast du großartig gemacht! 🏰💖',
  'Eine echte Königin der Werkstatt! 👸💎',
  'Das glänzt heller als jede Krone! 👑🌟',
  'Mit so viel Können wird jedes Projekt zum Märchen! 🦄✨',
  'Die Feen sind begeistert – weiter so! 🧚💖',
  'Königlich erledigt! Zeit für ein kleines Freudentänzchen. 💃🎀',
  'Du hast gerade Magie in Holz verwandelt! 🪄🌸',
];
const COOL = /export|excel|optimier|cnc|gespeichert|angelegt|importiert|zugewiesen|erstellt|freigegeben|pdf|dxf|etikett/i;
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];

/** Zeigt im Pink-Modus Sprüche bei Aktionen; bei „coolen“ Aktionen groß mit Krönchen-Regen */
export function PrincessQuotes() {
  const on = usePink();
  const [q, setQ] = useState<{ text: string; big: boolean; id: number } | null>(null);
  useEffect(() => {
    if (!on) return;
    let lastSmall = 0, lastBig = 0, timer: ReturnType<typeof setTimeout> | undefined;
    const show = (big: boolean) => {
      const now = Date.now();
      if (big ? now - lastBig < 2500 : now - lastSmall < 9000 || now - lastBig < 4000) return;
      if (big) lastBig = now; else lastSmall = now;
      setQ({ text: pick(big ? QUOTES_BIG : QUOTES_SMALL), big, id: now });
      clearTimeout(timer);
      timer = setTimeout(() => setQ(null), big ? 3800 : 2800);
    };
    const unsub = useStore.subscribe((st, prev) => {
      if (st.toast && st.toast !== prev.toast && st.toast.kind === 'ok' && COOL.test(st.toast.text)) show(true);
      else if (st.past.length > prev.past.length && st.project !== prev.project) show(false);
    });
    return () => { unsub(); clearTimeout(timer); };
  }, [on]);
  if (!on || !q) return null;
  return <div className={'pquote' + (q.big ? ' big' : '')} key={q.id} aria-live="polite">
    {q.big && <div className="crownrain" aria-hidden>{Array.from({ length: 14 }, (_, i) => <span key={i} style={{ left: (i * 7 + 3) + '%', animationDelay: (i % 5) * 0.12 + 's' }}>{['👑', '💖', '✨', '🌸', '💎'][i % 5]}</span>)}</div>}
    <div className="ptext">{q.text}</div>
  </div>;
}
