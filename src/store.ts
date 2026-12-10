import { syncLibrary } from './core/library';
import { create } from 'zustand';
import type { Project, Part } from './core/types';
import { sampleProject, rebuildOps } from './core/project';

export type View = 'Projekt' | '3D-Modell' | 'Konstruktion' | 'Werkpläne' | 'Zuschnitt' | 'CNC' | 'Montage';
export type RenderMode = 'schattiert' | 'kanten' | 'draht' | 'material';
export type CamMode = 'perspektivisch' | 'orthogonal';
export type Tool = 'auswahl' | 'messen' | 'kante';

const AUTOSAVE_KEY = 'madmax.autosave.v1';
const HISTORY_MAX = 80;

interface State {
  project: Project;
  past: Project[];
  future: Project[];
  dirty: boolean;
  view: View;
  workshop: boolean;
  selection: string[];
  hidden: Set<string>;
  isolated: string[] | null;
  explode: number;
  explodeGroup: string | null;
  renderMode: RenderMode;
  camMode: CamMode;
  opacity: number;
  section: { on: boolean; axis: 'x' | 'y' | 'z'; pos: number };
  tool: Tool;
  showOps: boolean;
  showLabels: boolean;
  viewPreset: { name: string; n: number };
  assemblyStep: number | null;
  toast: { text: string; kind: 'ok' | 'warn' | 'err' } | null;
  cursor: string;
  measure: string;
  // Aktionen
  edit: (fn: (p: Project) => void, note?: string, rebuild?: boolean) => void;
  setProject: (p: Project, note?: string) => void;
  /** Fertigungsfortschritt – auch im Werkstattmodus / bei Freigabe erlaubt */
  progress: (ids: string[], status?: Part['status'], note?: string) => void;
  undo: () => void;
  redo: () => void;
  set: (s: Partial<State>) => void;
  select: (ids: string[], additive?: boolean) => void;
  notify: (text: string, kind?: 'ok' | 'warn' | 'err') => void;
  selectedParts: () => Part[];
}

function loadInitial(): Project {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (raw) { const p = JSON.parse(raw) as Project; if (p.format === 'madmax-project') { syncLibrary(p.materials); return p; } }
  } catch { /* Speicher nicht verfügbar */ }
  return sampleProject();
}

let autosaveTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleAutosave(p: Project) {
  if (autosaveTimer) clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    try { localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ ...p, original: p.original ? { ...p.original, dataBase64: p.original.dataBase64.length < 3e6 ? p.original.dataBase64 : '' } : undefined })); } catch { /* voll */ }
    (window as any).madmaxDesktop?.autosave?.(JSON.stringify(p));
  }, 800);
}
export function clearAutosave() { try { localStorage.removeItem(AUTOSAVE_KEY); } catch { /* */ } }

export const useStore = create<State>((set, get) => ({
  project: loadInitial(),
  past: [], future: [], dirty: false,
  view: '3D-Modell', workshop: false,
  selection: [], hidden: new Set(), isolated: null,
  explode: 0, explodeGroup: null,
  renderMode: 'material', camMode: 'perspektivisch', opacity: 1,
  section: { on: false, axis: 'x', pos: 0.5 },
  tool: 'auswahl', showOps: true, showLabels: false,
  viewPreset: { name: 'iso', n: 0 },
  assemblyStep: null, toast: null, cursor: '', measure: '',

  edit: (fn, note, rebuild = true) => {
    const s = get();
    if (s.workshop || s.project.locked) { s.notify(s.workshop ? 'Werkstattmodus: Konstruktionsdaten sind schreibgeschützt.' : 'Projekt ist freigegeben und gesperrt.', 'warn'); return; }
    const before = s.project;
    const next = structuredClone(before);
    fn(next);
    if (rebuild) rebuildOps(next);
    next.modifiedAt = new Date().toISOString();
    if (note) next.versions = [...next.versions.slice(-199), { at: next.modifiedAt, note }];
    set({ project: next, past: [...s.past.slice(-HISTORY_MAX + 1), before], future: [], dirty: true });
    scheduleAutosave(next);
  },
  setProject: (p, note) => {
    const s = get();
    if (note) p.versions = [...(p.versions ?? []), { at: new Date().toISOString(), note }];
    set({ project: p, past: [...s.past.slice(-HISTORY_MAX + 1), s.project], future: [], selection: [], hidden: new Set(), isolated: null, dirty: false });
    scheduleAutosave(p);
  },
  progress: (ids, status, note) => {
    const s = get();
    const next = structuredClone(s.project);
    for (const p of next.parts) if (ids.includes(p.id)) { if (status) p.status = status; if (note !== undefined) p.notes = note; }
    next.modifiedAt = new Date().toISOString();
    next.versions = [...next.versions.slice(-199), { at: next.modifiedAt, note: `Fortschritt: ${ids.length} Bauteil(e)${status ? ' → ' + status : ''}` }];
    set({ project: next, past: [...s.past.slice(-HISTORY_MAX + 1), s.project], future: [], dirty: true });
    scheduleAutosave(next);
  },
  undo: () => {
    const s = get();
    if (!s.past.length) return;
    const prev = s.past[s.past.length - 1];
    set({ project: prev, past: s.past.slice(0, -1), future: [s.project, ...s.future], dirty: true });
    scheduleAutosave(prev);
  },
  redo: () => {
    const s = get();
    if (!s.future.length) return;
    const next = s.future[0];
    set({ project: next, future: s.future.slice(1), past: [...s.past, s.project], dirty: true });
    scheduleAutosave(next);
  },
  set: (s) => set(s as Partial<State>),
  select: (ids, additive) => {
    const cur = get().selection;
    if (!additive) return set({ selection: ids });
    const next = new Set(cur);
    for (const id of ids) next.has(id) ? next.delete(id) : next.add(id);
    set({ selection: [...next] });
  },
  notify: (text, kind = 'ok') => {
    set({ toast: { text, kind } });
    setTimeout(() => { if (get().toast?.text === text) set({ toast: null }); }, kind === 'err' ? 7000 : 3500);
  },
  selectedParts: () => { const s = get(); const sel = new Set(s.selection); return s.project.parts.filter(p => sel.has(p.id)); },
}));
