// madmax – Desktop-Hülle (Electron). Lädt die gebaute Oberfläche aus dist/ – vollständig offline.
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, protocol, net } = require('electron');
const { pathToFileURL } = require('node:url');

// Eigenes Protokoll app:// – ermöglicht fetch/WASM (Open CASCADE, PDF) und lokalen Speicher ohne Webserver
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
const path = require('node:path');
const fs = require('node:fs');
const DIST = path.join(__dirname, '..', 'dist');

const AUTOSAVE_DIR = () => path.join(app.getPath('userData'), 'autosave');
let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 980, minWidth: 1100, minHeight: 700, backgroundColor: '#f7f6f3', title: 'madmax',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  Menu.setApplicationMenu(null);
  const devUrl = process.env.MADMAX_DEV_URL;
  if (devUrl) win.loadURL(devUrl); else win.loadURL('app://madmax/index.html');
  if (process.env.MADMAX_SMOKE) {
    win.webContents.on('console-message', (_e, level, msg) => { if (level >= 2) console.log('[renderer]', msg); });
    win.webContents.on('did-finish-load', () => setTimeout(async () => {
      const r = await win.webContents.executeJavaScript(`(async () => { const s = window.__madmax.getState(); const m = await import('./assets/' + [...document.scripts].map(x=>x.src).find(x=>x.includes('index'))?.split('/assets/')[1]).catch(()=>null); return JSON.stringify({ title: document.title, parts: s.project.parts.length, canvas: !!document.querySelector('canvas'), desktop: !!window.madmaxDesktop, ls: (()=>{ try { localStorage.setItem('x','1'); return true } catch { return false } })() }); })()`);
      console.log('SMOKE', r);
      const wasm = await win.webContents.executeJavaScript(`fetch([...performance.getEntriesByType('resource')].map(e=>e.name).find(n=>n.endsWith('.wasm')) || 'app://madmax/index.html').then(r=>r.status).catch(e=>'ERR '+e.message)`);
      console.log('FETCH', wasm);
      app.quit();
    }, 4000));
  }
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  // Keine Navigation weg von der App
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://') && !(devUrl && url.startsWith(devUrl))) e.preventDefault(); });
}

ipcMain.handle('madmax:saveFile', async (_e, name, bytes) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: name });
  if (r.canceled || !r.filePath) return { ok: false };
  fs.writeFileSync(r.filePath, Buffer.from(bytes));
  return { ok: true, path: r.filePath };
});

ipcMain.handle('madmax:autosave', async (_e, json) => {
  const dir = AUTOSAVE_DIR();
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'autosave.json');
  // Rotierende Sicherung: letzte 10 Stände
  if (fs.existsSync(file)) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.copyFileSync(file, path.join(dir, `autosave-${stamp}.json`));
    const old = fs.readdirSync(dir).filter(f => f.startsWith('autosave-')).sort();
    for (const f of old.slice(0, Math.max(0, old.length - 10))) fs.unlinkSync(path.join(dir, f));
  }
  fs.writeFileSync(file, json);
  return { ok: true };
});

ipcMain.handle('madmax:openAutosaveFolder', () => shell.openPath(AUTOSAVE_DIR()));

app.whenReady().then(() => {
  protocol.handle('app', (req) => {
    const u = new URL(req.url);
    const file = path.normalize(path.join(DIST, decodeURIComponent(u.pathname)));
    if (!file.startsWith(DIST)) return new Response('Nicht gefunden', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  createWindow();
});
app.on('window-all-closed', () => app.quit());
