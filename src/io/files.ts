import { syncLibrary } from '../core/library';
import { HARDWARE_TEMPLATES } from '../core/hardware';
import JSZip from 'jszip';
import type { Project } from '../core/types';

export function download(data: Blob | string | ArrayBuffer, name: string, mime = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const desk = (window as any).madmaxDesktop;
  if (desk?.saveFile) { blob.arrayBuffer().then(b => desk.saveFile(name, new Uint8Array(b))); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export function pickFile(accept: string, multiple = false): Promise<File[]> {
  return new Promise(res => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.multiple = multiple;
    i.onchange = () => res(i.files ? [...i.files] : []);
    i.click();
  });
}

export const b64FromBuffer = (buf: ArrayBuffer) => {
  let s = ''; const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};
export const bufferFromB64 = (b64: string) => { const s = atob(b64); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };

/** .madmax = ZIP: project.json, original/<Datei>, plans/<id>.<ext>, history.json */
export async function saveProjectFile(p: Project): Promise<Blob> {
  const zip = new JSZip();
  const slim: Project = structuredClone(p);
  if (slim.original) { zip.file(`original/${slim.original.fileName}`, bufferFromB64(slim.original.dataBase64)); slim.original.dataBase64 = `@original/${slim.original.fileName}`; }
  for (const pl of slim.plans) {
    const m = /^data:([^;]+);base64,(.*)$/.exec(pl.dataUrl);
    if (m) { const path = `plans/${pl.id}_${pl.name.replace(/[^\w.\-]/g, '_')}`; zip.file(path, bufferFromB64(m[2])); pl.dataUrl = `@${path}|${m[1]}`; }
  }
  zip.file('project.json', JSON.stringify(slim, null, 1));
  zip.file('LIESMICH.txt', 'madmax Projektdatei (ZIP). project.json enthält Bauteile, Materialien, Verbindungen, Beschläge, CNC-Daten und Versionshistorie.\n');
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export async function loadProjectFile(file: Blob): Promise<Project> {
  const zip = await JSZip.loadAsync(file);
  const json = await zip.file('project.json')?.async('string');
  if (!json) throw new Error('Keine project.json in der Datei.');
  const p = JSON.parse(json) as Project;
  if (p.format !== 'madmax-project') throw new Error('Unbekanntes Projektformat.');
  syncLibrary(p.materials);
  p.hardware.forEach(h => { if (h.pricePerPiece === undefined) h.pricePerPiece = HARDWARE_TEMPLATES.find(t => t.type === h.type)?.price; });
  if (p.original?.dataBase64.startsWith('@')) {
    const f = zip.file(p.original.dataBase64.slice(1));
    p.original.dataBase64 = f ? b64FromBuffer(await f.async('arraybuffer')) : '';
  }
  for (const pl of p.plans) if (pl.dataUrl.startsWith('@')) {
    const [path, mime] = pl.dataUrl.slice(1).split('|');
    const f = zip.file(path);
    pl.dataUrl = f ? `data:${mime};base64,${b64FromBuffer(await f.async('arraybuffer'))}` : '';
  }
  return p;
}

export function fileToDataUrl(f: File): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = rej; r.readAsDataURL(f); });
}
