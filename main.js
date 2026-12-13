const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const { pathToFileURL } = require('url');

const AUDIO_EXTS = new Set(['.mp3', '.flac', '.wav', '.ogg', '.m4a', '.aac', '.opus', '.wma']);
const USER_DATA = app.getPath('userData');
const CONFIG_PATH = path.join(USER_DATA, 'config.json');
const PLAYLISTS_PATH = path.join(USER_DATA, 'playlists.json');
const ICON = path.join(__dirname, 'renderer', 'assets', 'art', process.platform === 'win32' ? 'icon.ico' : 'icon.png');

let mainWindow;

// ── Data ─────────────────────────────────────────────────────

// Carry the folder and playlists over from the old "Takumi Player" install.
function migrateOldData() {
  const oldDirs = ['takumi-player', 'Takumi Player'].map(n => path.join(app.getPath('appData'), n));
  for (const file of [CONFIG_PATH, PLAYLISTS_PATH]) {
    if (fs.existsSync(file)) continue;
    const source = oldDirs.map(d => path.join(d, path.basename(file))).find(p => fs.existsSync(p));
    if (!source) continue;
    try {
      fs.mkdirSync(USER_DATA, { recursive: true });
      fs.copyFileSync(source, file);
    } catch (e) { console.warn('Could not migrate', source, e.message); }
  }
}

async function readJson(file, fallback) {
  try { return JSON.parse(await fsp.readFile(file, 'utf8')); }
  catch { return fallback; }
}

// Writes are queued and atomic, so a crash never leaves half a file behind.
let writeChain = Promise.resolve();
function writeJson(file, data) {
  const text = JSON.stringify(data, null, 2);
  writeChain = writeChain.then(async () => {
    await fsp.mkdir(path.dirname(file), { recursive: true });
    await fsp.writeFile(file + '.tmp', text);
    await fsp.rename(file + '.tmp', file);
  }).catch(e => console.error('Save failed:', file, e.message));
  return writeChain;
}

async function getSavedMusicFolder() {
  const { musicFolder } = await readJson(CONFIG_PATH, {});
  return musicFolder && fs.existsSync(musicFolder) ? musicFolder : null;
}

async function saveMusicFolder(folderPath) {
  const cfg = await readJson(CONFIG_PATH, {});
  await writeJson(CONFIG_PATH, { ...cfg, musicFolder: folderPath });
}

// ── Library scan (async, so the window never freezes) ────────

async function scanMusicFolder(root) {
  const tracks = [];
  const pending = [root];

  async function readDir(dir) {
    let entries;
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); }
    catch { return; } // skip folders we cannot open
    const folder = path.relative(root, dir) || '/';
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { pending.push(full); continue; }
      const ext = path.extname(entry.name);
      if (!AUDIO_EXTS.has(ext.toLowerCase())) continue;
      tracks.push({
        id: Buffer.from(full).toString('base64'), // same ids as before, so old playlists still match
        title: path.basename(entry.name, ext),
        url: pathToFileURL(full).href,            // safe for names containing # ? %
        ext: ext.slice(1).toUpperCase(),
        folder,
      });
    }
  }

  while (pending.length) {
    await Promise.all(pending.splice(0, 16).map(readDir));
  }

  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  tracks.sort((a, b) => collator.compare(a.folder, b.folder) || collator.compare(a.title, b.title));
  return tracks;
}

async function library(folderPath) {
  return folderPath ? { folderPath, tracks: await scanMusicFolder(folderPath) } : null;
}

// ── Window ───────────────────────────────────────────────────

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 860,
    minHeight: 580,
    frame: false,
    show: false, // shown once painted, so there is no blank flash
    backgroundColor: '#2e2029',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
    icon: ICON,
    title: 'Puroro Player',
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

// ── IPC ──────────────────────────────────────────────────────

ipcMain.handle('load-library', async () => library(await getSavedMusicFolder()));

ipcMain.handle('choose-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Pick your music folder ♪',
    properties: ['openDirectory'],
  });
  if (result.canceled || !result.filePaths.length) return null;
  await saveMusicFolder(result.filePaths[0]);
  return library(result.filePaths[0]);
});

ipcMain.handle('get-playlists', () => readJson(PLAYLISTS_PATH, []));
ipcMain.handle('save-playlists', (_, playlists) => writeJson(PLAYLISTS_PATH, playlists));

ipcMain.on('window-minimize', () => mainWindow.minimize());
ipcMain.on('window-maximize', () => (mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize()));
ipcMain.on('window-close', () => mainWindow.close());

app.whenReady().then(() => {
  app.setAppUserModelId('com.takumihub.puroro');
  migrateOldData();
  createWindow();
});

// Let a pending save finish before quitting.
app.on('window-all-closed', async () => {
  await writeChain;
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (!BrowserWindow.getAllWindows().length) createWindow();
});
