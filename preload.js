const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('posAPI', {
  saveAutoBackup: (dataString) => ipcRenderer.invoke('backup:save', dataString),
  exportBackup: (dataString) => ipcRenderer.invoke('backup:export', dataString),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  exportCsv: (csvString, defaultName) => ipcRenderer.invoke('csv:export', csvString, defaultName),
  importCsv: () => ipcRenderer.invoke('csv:import'),
  getBackupsDir: () => ipcRenderer.invoke('app:getBackupsDir'),
  printReceipt: (html) => ipcRenderer.invoke('print:receipt', html),
  onAutoBackupTrigger: (callback) => ipcRenderer.on('trigger-auto-backup', callback),
});
