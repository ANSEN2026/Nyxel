import { contextBridge, ipcRenderer, webUtils } from 'electron';

contextBridge.exposeInMainWorld('referenceWindow', {
  onImage: (callback: (path: string) => void) => {
    const listener = (_event: unknown, path: string) => callback(path);
    ipcRenderer.on('reference:image', listener);
    return () => ipcRenderer.removeListener('reference:image', listener);
  },
  chooseImage: () => ipcRenderer.invoke('reference:chooseImage'),
  setImage: (filePath: string) => ipcRenderer.invoke('reference:setImage', filePath),
  setGlass: (enabled: boolean) => ipcRenderer.invoke('reference:setGlass', enabled),
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  getBounds: () => ipcRenderer.invoke('reference:getBounds'),
  setBounds: (bounds: { x: number; y: number; width: number; height: number }) => ipcRenderer.invoke('reference:setBounds', bounds),
  close: () => ipcRenderer.send('reference:close')
});
