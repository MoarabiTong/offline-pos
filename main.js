const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const BACKUPS_DIR = path.join(app.getPath('userData'), 'backups');
const SESSION_FILE = path.join(app.getPath('userData'), 'session.json');

let mainWindow;
let backupTimer = null;

function readSessionFlag() {
  try {
    const raw = fs.readFileSync(SESSION_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (e) {
    return { wasActive: false };
  }
}

function writeSessionFlag(wasActive) {
  try {
    fs.writeFileSync(SESSION_FILE, JSON.stringify({ wasActive }), 'utf-8');
  } catch (e) {
    // ignore
  }
}

function createWindow() {
  const prevSession = readSessionFlag();

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    show: !prevSession.wasActive,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  Menu.setApplicationMenu(null);

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    writeSessionFlag(true);
    if (prevSession.wasActive) {
      mainWindow.minimize();
      mainWindow.show();
    } else {
      mainWindow.show();
    }
  });

  mainWindow.on('close', () => {
    writeSessionFlag(false);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function ensureBackupsDir() {
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
}

function pruneOldBackups(keepDays = 30) {
  ensureBackupsDir();
  const files = fs.readdirSync(BACKUPS_DIR).filter((f) => f.endsWith('.json'));
  const cutoff = Date.now() - keepDays * 24 * 60 * 60 * 1000;
  for (const f of files) {
    const full = path.join(BACKUPS_DIR, f);
    const stat = fs.statSync(full);
    if (stat.mtimeMs < cutoff) {
      fs.unlinkSync(full);
    }
  }
}

function scheduleAutoBackup() {
  if (backupTimer) clearTimeout(backupTimer);

  const now = new Date();
  const next2am = new Date(now);
  next2am.setHours(2, 0, 0, 0);
  if (next2am <= now) {
    next2am.setDate(next2am.getDate() + 1);
  }
  const msUntil = next2am.getTime() - now.getTime();

  backupTimer = setTimeout(async () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('trigger-auto-backup');
    }
    scheduleAutoBackup();
  }, msUntil);
}

app.whenReady().then(() => {
  ensureBackupsDir();
  createWindow();
  scheduleAutoBackup();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  writeSessionFlag(false);
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  writeSessionFlag(false);
});

// IPC: save a backup JSON payload to disk (auto or manual with default name)
ipcMain.handle('backup:save', async (event, dataString) => {
  ensureBackupsDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filePath = path.join(BACKUPS_DIR, `backup-${stamp}.json`);
  fs.writeFileSync(filePath, dataString, 'utf-8');
  pruneOldBackups(30);
  return filePath;
});

// IPC: manual export to a user-chosen location
ipcMain.handle('backup:export', async (event, dataString) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export Backup',
    defaultPath: `pos-backup-${new Date().toISOString().slice(0, 10)}.json`,
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (result.canceled || !result.filePath) return null;
  fs.writeFileSync(result.filePath, dataString, 'utf-8');
  return result.filePath;
});

// IPC: import/restore from a user-chosen file
ipcMain.handle('backup:import', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Restore Backup',
    filters: [{ name: 'JSON', extensions: ['json'] }],
    properties: ['openFile'],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const content = fs.readFileSync(result.filePaths[0], 'utf-8');
  return content;
});

// IPC: CSV export (products)
ipcMain.handle('csv:export', async (event, csvString, defaultName) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export CSV',
    defaultPath: defaultName || 'products.csv',
    filters: [{ name: 'CSV', extensions: ['csv'] }],
  });
  if (result.canceled || !result.filePath) return null;
  fs.writeFileSync(result.filePath, csvString, 'utf-8');
  return result.filePath;
});

// IPC: CSV import (products)
ipcMain.handle('csv:import', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import CSV',
    filters: [{ name: 'CSV', extensions: ['csv'] }],
    properties: ['openFile'],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const content = fs.readFileSync(result.filePaths[0], 'utf-8');
  return content;
});

ipcMain.handle('app:getBackupsDir', () => BACKUPS_DIR);

ipcMain.handle('print:receipt', async (event, html) => {
  const printWin = new BrowserWindow({
    show: false,
    webPreferences: { contextIsolation: true },
  });
  const encoded = encodeURIComponent(html);
  await printWin.loadURL(`data:text/html;charset=utf-8,${encoded}`);
  printWin.webContents.print({ silent: false, printBackground: true }, () => {
    printWin.close();
  });
  return true;
});
