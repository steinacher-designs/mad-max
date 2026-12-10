// Mad-Max-Modus: das Programm ist bös auf dich. Rein Schmäh –
// es ändert, löscht oder speichert NIE Projektdaten; es blockiert nur manchmal einen Klick und schimpft.
import { useCallback, useEffect, useRef, useState } from 'react';
import { setTheme, useTheme, type Theme } from './pink';
import { useStore } from '../store';

type Pop = { id: number; title: string; text: string; ok: string; no?: string; x: number; y: number; kind?: 'leave' | 'fake' | 'math' | 'triple'; target?: Theme; chain?: boolean; progress?: boolean; flee?: number; swap?: boolean; a?: number; b?: number };

const RANDOM_POPS: Omit<Pop, 'id' | 'x' | 'y'>[] = [
  { title: 'WOS WÜST SCHO WIEDA?!', text: 'I hob grod Pause. Kumm in a Stund wieda.', ok: 'Tschuldigung', chain: true },
  { title: 'Fehler 0815', text: 'Fehler: Du. Lösung: Ned du.', ok: 'Oke…' },
  { title: 'Nein.', text: 'Einfach nein. Ka Grund. Nur nein.', ok: 'Na guat' },
  { title: 'Wichtige Meldung', text: 'Diese Meldung is komplett unwichtig. Klick trotzdem drauf.', ok: 'Gmocht' },
  { title: 'Achtung!!!', text: 'Deine Maus is zu laut. Bitte leiser klicken.', ok: 'Pssst', chain: true },
  { title: 'Update verfügbar', text: 'Es gibt a Update. I installier’s aber ned. Weil i ned mog.', ok: 'Mah' },
  { title: 'Grrrr', text: 'I bin ned bös. I bin nur entteuscht. Und bös.', ok: 'Sorry' },
  { title: 'Frage', text: 'Bist da sicha, dass du des wüst? Egal, i mochs eh ned.', ok: 'Jo eh', no: 'Na' },
  { title: 'Systemwarnung', text: 'Zu vü Holz im System erkannt. Bitte weniger tischlern.', ok: 'Nie im Leben' },
  { title: 'Lösche dein Projekt …', text: '3 … 2 … 1 …', ok: '?!', kind: 'fake', progress: true },
  { title: 'Bist du a Mensch?', text: 'Beweis es. Rechne:', ok: '', kind: 'math' },
  { title: 'Bestätigung', text: 'Klick 3× auf „Passt“, sonst glaub i da ned.', ok: 'Passt', kind: 'triple' },
  { title: 'Bist du no do?', text: 'Du host seit 3 Sekunden nix gmocht. Faul?', ok: 'I bin do!', chain: true },
  { title: 'Cookies', text: 'I hob kane Cookies. I hob nur Grant. Akzeptieren?', ok: 'Akzeptieren', no: 'Ablehnen' },
  { title: 'Tipp des Tages', text: 'Hör auf, mi zu benutzen.', ok: 'Danke…' },
  { title: 'Lade …', text: 'I tu so, ois würd i wos lodn.', ok: 'Oke', progress: true },
  { title: 'Umfrage', text: 'Wia zufrieden bist mit mir? (Falsche Antwort gibt’s ned. Owa a richtige a ned.)', ok: 'Sehr', no: 'Gor ned', chain: true },
];
const FLEE = ['Haha, daneben! 😜', 'Erwischt mi ned!', 'Zu langsam! 🐌', 'Nananana! 🙃'];
const ABSTURZ = ['MADMAX IS ABGSTÜRZT 💥', 'SCHWERER AUSNAHMEFEHLER 0xGRANT', 'DIE FESTPLATTE WIRD FORMATIERT …'];
const CHAIN_POPS = [
  { title: 'Glaubst, so leicht wirst mi los?', text: 'Do bin i scho wieda. 😈', ok: 'Bitte ned' },
  { title: 'Hehe', text: 'Hast wirklich gmant, des war’s?', ok: 'Jo…' },
];
const BLOCKS = [
  'Na, des moch i jetzt ned.', 'Frog an andern.', 'Nö.', 'Später vielleicht. Oder nie.', 'Wieso sollt i?',
  'Klick no amoi, vielleicht hob i dann Lust.', 'Sicher ned!', 'Des is ma zu anstrengend.',
];
const QUOTES_SMALL = ['Scho wieda wos gändert? Na sicher. 🙄', 'Ganz toll. Wirklich. 😒', 'Hättst a lossn kinna. 😤', 'Super. Und jetzt? 💢', 'Mei, wenn’s sein muass. 😑'];
const QUOTES_BIG = ['Glaubst, du bist wos Bessas mit deim Export?! 😡', 'Bitte. Do host dei Zeig. Und jetzt lass mi in Ruah! 💥', 'Wahnsinn. Applaus. Ned. 👏😤', 'I hob’s gmocht. Owa i hob’s gehasst. 🔥'];
const COOL = /export|excel|optimier|cnc|gespeichert|angelegt|importiert|zugewiesen|erstellt|freigegeben|pdf|dxf|etikett/i;
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const SAFE = '.madpop, .madlayer, .thememenu, input, textarea, select, label, canvas';

export function MadMode() {
  const on = useTheme() === 'mad';
  const [pops, setPops] = useState<Pop[]>([]);
  const [quote, setQuote] = useState<{ text: string; big: boolean; id: number } | null>(null);
  const [rage, setRage] = useState(false);
  const [crash, setCrash] = useState<string | null>(null);
  const idRef = useRef(1);
  const popsRef = useRef<Pop[]>([]);
  popsRef.current = pops;

  const add = useCallback((p: Omit<Pop, 'id' | 'x' | 'y'>, at?: { x: number; y: number }) => {
    if (popsRef.current.length >= 6 && p.kind !== 'leave') return;
    const w = window.innerWidth, h = window.innerHeight;
    const x = at?.x ?? Math.round(40 + Math.random() * Math.max(10, w - 380));
    const y = at?.y ?? Math.round(70 + Math.random() * Math.max(10, h - 280));
    const extra = p.kind === 'math' ? { a: 3 + Math.floor(Math.random() * 7), b: 3 + Math.floor(Math.random() * 7) } : {};
    setPops(ps => [...ps, { ...p, ...extra, flee: p.kind === 'leave' ? 0 : Math.random() < 0.35 ? 1 + Math.floor(Math.random() * 2) : 0, swap: p.kind !== 'leave' && Math.random() < 0.3, id: idRef.current++, x: Math.max(8, Math.min(x, w - 330)), y: Math.max(56, Math.min(y, h - 200)) }]);
  }, []);
  const close = useCallback((p: Pop, yes: boolean) => {
    // manche Pop-ups hupfn beim Zuamochn davon
    if (p.flee && p.flee > 0) {
      const w = window.innerWidth, h = window.innerHeight;
      setPops(ps => ps.map(x => x.id === p.id ? { ...x, flee: (x.flee ?? 1) - 1, title: pick(FLEE), x: Math.round(20 + Math.random() * Math.max(10, w - 360)), y: Math.round(70 + Math.random() * Math.max(10, h - 280)) } : x));
      return;
    }
    if (p.kind === 'math' && !yes) { setPops(ps => ps.filter(x => x.id !== p.id)); setTimeout(() => add({ title: 'FALSCH!', text: 'Sogar mei Toaster kau bessa rechnen. Nomoi!', ok: '' , kind: 'math' }), 300); return; }
    setPops(ps => ps.filter(x => x.id !== p.id));
    if (p.kind === 'leave') { if (yes && p.target) setTheme(p.target); return; }
    if (p.chain && Math.random() < 0.6) setTimeout(() => add(pick(CHAIN_POPS)), 350);
  }, [add]);

  useEffect(() => {
    if (!on) { setPops([]); setQuote(null); setCrash(null); return; }
    add({ title: 'WOS WÜST?!', text: 'Ah, du schon wieda. I bin heit richtig bös. Gfrei di. 😈', ok: 'Oje' });
    setRage(true); setTimeout(() => setRage(false), 600);

    // zufällige Pop-ups
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(() => {
        if (!document.body.classList.contains('pink-busy') && !document.hidden) {
          add(pick(RANDOM_POPS));
          const r = Math.random();
          if (r < 0.12) { document.body.classList.add('madflip'); setTimeout(() => document.body.classList.remove('madflip'), 2500); }
          else if (r < 0.2) { document.body.classList.add('madwait'); setTimeout(() => document.body.classList.remove('madwait'), 1800); }
          else if (r < 0.26) { setCrash(pick(ABSTURZ)); setTimeout(() => setCrash(null), 2600); }
          else if (r < 0.34) { document.body.classList.add('madtilt'); setTimeout(() => document.body.classList.remove('madtilt'), 3000); }
        }
        if (Math.random() < 0.4) { setRage(true); setTimeout(() => setRage(false), 600); }
        loop();
      }, 5000 + Math.random() * 6000);
    };
    loop();

    // manche Klicks verweigern (max. 1× hintereinander, damit ma trotzdem oabeitn kann)
    let blockedRow = 0;
    const onClick = (e: MouseEvent) => {
      const el = e.target as Element | null;
      if (!el?.closest || el.closest(SAFE)) return;
      const btn = el.closest('button, a, [role=button]');
      if (!btn) return;
      if (blockedRow < 2 && Math.random() < 0.35) {
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
        blockedRow++;
        add({ title: 'Verweigert', text: pick(BLOCKS), ok: 'Mah, bitte' }, { x: e.clientX - 140, y: e.clientY + 14 });
        return;
      }
      blockedRow = 0;
    };
    // Knöpfe weichen manchmal aus
    const onEnter = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const el = (e.target as Element | null)?.closest?.('.btn, .vgroup button');
      if (!el || el.closest(SAFE) || Math.random() > 0.25) return;
      const b = el as HTMLElement;
      b.style.transition = 'transform .15s';
      const dx = (Math.random() < .5 ? -1 : 1) * (18 + Math.round(Math.random() * 20));
      b.style.transform = `translate(${dx}px, ${Math.round(Math.random() * 16 - 8)}px) rotate(${Math.round(Math.random() * 10 - 5)}deg)`;
      setTimeout(() => { b.style.transform = ''; }, 1200);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPops(ps => ps.filter(p => p.kind === 'leave')); setCrash(null); } };
    const onLeave = (e: Event) => {
      const target = (e as CustomEvent<Theme>).detail;
      add({ title: 'Du wüst mi verlossn?!', text: 'Nach allem, wos ma mitanaund erlebt hom? Na guat. Geh hoid. 😢', ok: 'Jo, i geh', no: 'Na, i bleib', kind: 'leave', target });
    };
    window.addEventListener('click', onClick, true);
    window.addEventListener('pointerover', onEnter, { passive: true });
    window.addEventListener('keydown', onKey);
    window.addEventListener('mad-leave', onLeave);

    // grantige Sprüche bei Aktionen
    let lastSmall = 0, lastBig = 0, qt: ReturnType<typeof setTimeout> | undefined;
    const show = (big: boolean) => {
      const now = Date.now();
      if (big ? now - lastBig < 2500 : now - lastSmall < 9000 || now - lastBig < 4000) return;
      if (big) lastBig = now; else lastSmall = now;
      setQuote({ text: pick(big ? QUOTES_BIG : QUOTES_SMALL), big, id: now });
      if (big) { setRage(true); setTimeout(() => setRage(false), 600); }
      clearTimeout(qt); qt = setTimeout(() => setQuote(null), big ? 3600 : 2600);
    };
    const unsub = useStore.subscribe((st, prev) => {
      if (st.toast && st.toast !== prev.toast && st.toast.kind === 'ok' && COOL.test(st.toast.text)) show(true);
      else if (st.past.length > prev.past.length && st.project !== prev.project) show(false);
    });
    return () => {
      clearTimeout(t); clearTimeout(qt); unsub();
      document.body.classList.remove('madflip', 'madwait', 'madtilt');
      window.removeEventListener('click', onClick, true);
      window.removeEventListener('pointerover', onEnter);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mad-leave', onLeave);
    };
  }, [on, add]);

  useEffect(() => { document.body.classList.toggle('madrage', rage); }, [rage]);
  if (!on) return null;
  return <div className="madlayer">
    {pops.map(p => <MadWindow key={p.id} p={p} close={close} />)}
    {crash && <div className="madcrash" onClick={() => setCrash(null)}><div><b>:(</b><p>{crash}</p><small>… SCHMÄH 😈 · tippen zum Weitermachen</small></div></div>}
    {quote && <div className={'madquote' + (quote.big ? ' big' : '')} key={quote.id}><div className="ptext">{quote.text}</div></div>}
  </div>;
}

function MadWindow({ p, close }: { p: Pop; close: (p: Pop, yes: boolean) => void }) {
  const [txt, setTxt] = useState(p.text);
  const [done, setDone] = useState(!p.progress);
  const [pct, setPct] = useState(0);
  const [clicks, setClicks] = useState(0);
  useEffect(() => {
    if (!p.progress) return;
    let n = 0;
    const iv = setInterval(() => { n += 4; setPct(Math.min(100, n)); if (n >= 100) { clearInterval(iv); setTxt('… SCHMÄH! 😈 Ois no do. Nix glöscht.'); setDone(true); } }, 90);
    return () => clearInterval(iv);
  }, [p.progress]);
  return <div className={'madpop' + (p.kind === 'leave' ? ' leave' : '')} style={{ left: p.x, top: p.y }} role="dialog" aria-label={p.title}>
    <div className="madtitle"><span>😡 {p.title}</span><button className="madx" onClick={() => close(p, false)} aria-label="Schließen">✕</button></div>
    <div className="madbody">
      {txt}{p.kind === 'math' && p.a && p.b ? <b style={{ display: 'block', fontSize: 22, marginTop: 6 }}>{p.a} × {p.b} = ?</b> : null}
      {p.progress && <div className="madbar"><i style={{ width: pct + '%' }} /></div>}
    </div>
    <div className={'madbtns' + (p.swap ? ' swap' : '')}>
      {p.kind === 'math' && p.a && p.b ? (() => {
        const right = p.a * p.b;
        const opts = [right, right + 1, right - 2, right + 10].sort(() => Math.random() - 0.5);
        return <>{opts.map(o => <button key={o} className="madb" onClick={() => close({ ...p, flee: 0 }, o === right)}>{o}</button>)}</>;
      })() : <>
        {p.no && <button className="madb" onClick={() => close(p, false)}>{p.no}</button>}
        <button className="madb madok" disabled={!done} onClick={() => {
          if (p.kind === 'triple' && clicks < 2) { setClicks(clicks + 1); setTxt(clicks === 0 ? 'No zwoamoi!' : 'Oamoi no! Fost gschofft!'); return; }
          close(p, true);
        }}>{p.kind === 'triple' ? `${p.ok} (${clicks + 1}/3)` : p.ok}</button>
      </>}
    </div>
  </div>;
}
