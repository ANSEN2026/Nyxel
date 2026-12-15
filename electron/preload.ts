import { contextBridge, ipcRenderer, webUtils } from 'electron';

contextBridge.exposeInMainWorld('nyxel', {
  platform: process.platform,
  test: {
    noRestoreWorkspace: process.env.NYXEL_TEST_NO_RESTORE === '1'
  },
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  },
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:toggleMaximize'),
    isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
    close: () => ipcRenderer.invoke('window:close'),
    closeChoice: (choice: 'tray' | 'quit' | 'cancel', remember: boolean) =>
      ipcRenderer.invoke('window:closeChoice', choice, remember),
    onClosePrompt: (callback: () => void) => {
      const listener = (): void => callback();
      ipcRenderer.on('window:closePrompt', listener);
      return () => ipcRenderer.removeListener('window:closePrompt', listener);
    }
  },
  dialog: {
    openImage: () => ipcRenderer.invoke('dialog:openImage'),
    openModel: () => ipcRenderer.invoke('dialog:openModel'),
    openVideo: () => ipcRenderer.invoke('dialog:openVideo'),
    openAudio: () => ipcRenderer.invoke('dialog:openAudio'),
    openDirectory: () => ipcRenderer.invoke('dialog:openDirectory'),
    openExecutable: () => ipcRenderer.invoke('dialog:openExecutable')
  },
  file: {
    read: (filePath: string) => ipcRenderer.invoke('file:read', filePath),
    openProject: (filePath?: string) => ipcRenderer.invoke('file:openProject', filePath),
    nearbyMaps: (file:string)=>ipcRenderer.invoke('file:nearbyMaps',file),
    recoverPng: () => ipcRenderer.invoke('file:recoverPng'),
    savePng: (data: Uint8Array, suggestedName: string, sourceDirectory?: string) =>
      ipcRenderer.invoke('file:savePng', data, suggestedName, sourceDirectory),
    saveText: (text: string, suggestedName: string) => ipcRenderer.invoke('file:saveText', text, suggestedName),
    saveBinary: (data: Uint8Array, suggestedName: string) => ipcRenderer.invoke('file:saveBinary', data, suggestedName),
    saveProject: (data: Uint8Array, suggestedName: string) => ipcRenderer.invoke('file:saveProject', data, suggestedName),
    saveVideo: (data: Uint8Array, suggestedName: string, extension: 'mp4' | 'webm') => ipcRenderer.invoke('file:saveVideo', data, suggestedName, extension)
  },
  models: {
    official: () => ipcRenderer.invoke('models:official')
  },
  settings: {
    load: () => ipcRenderer.invoke('settings:load'),
    save: (settings: unknown) => ipcRenderer.invoke('settings:save', settings)
  },
  account: {
    status: () => ipcRenderer.invoke('account:status'),
    register: (input: { email: string; password: string; displayName?: string }) => ipcRenderer.invoke('account:register', input),
    login: (input: { email: string; password: string }) => ipcRenderer.invoke('account:login', input),
    logout: () => ipcRenderer.invoke('account:logout'),
    reset: () => ipcRenderer.invoke('account:reset')
  },
  app: {
    info: () => ipcRenderer.invoke('app:info'),
    openPath: (target: string) => ipcRenderer.invoke('app:openPath', target),
    showItemInFolder: (target: string) => ipcRenderer.invoke('app:showItemInFolder', target),
    clearCache: () => ipcRenderer.invoke('app:clearCache')
  },
  update: {
    check: () => ipcRenderer.invoke('update:check')
  },
  video: {
    status: () => ipcRenderer.invoke('video:status'),
    download: () => ipcRenderer.invoke('video:download'),
    probe: (filePath: string) => ipcRenderer.invoke('video:probe', filePath),
    compress: (options: unknown) => ipcRenderer.invoke('video:compress', options),
    cancel: () => ipcRenderer.invoke('video:cancel'),
    onProgress: (callback: (progress: unknown) => void) => {
      const listener = (_event: unknown, progress: unknown) => callback(progress);
      ipcRenderer.on('video:progress', listener);
      return () => ipcRenderer.removeListener('video:progress', listener);
    },
    rifeStatus: () => ipcRenderer.invoke('video:rifeStatus'),
    downloadRife: () => ipcRenderer.invoke('video:downloadRife'),
    interpolate: (options: unknown) => ipcRenderer.invoke('video:interpolate', options),
    cancelInterpolate: () => ipcRenderer.invoke('video:cancelInterpolate'),
    onRifeProgress: (callback: (progress: unknown) => void) => {
      const listener = (_event: unknown, progress: unknown) => callback(progress);
      ipcRenderer.on('video:rifeProgress', listener);
      return () => ipcRenderer.removeListener('video:rifeProgress', listener);
    }
  },
  download: {
    defaultDir: () => ipcRenderer.invoke('download:defaultDir'),
    start: (options: unknown) => ipcRenderer.invoke('download:start', options),
    cancel: () => ipcRenderer.invoke('download:cancel'),
    onProgress: (callback: (progress: unknown) => void) => {
      const listener = (_event: unknown, progress: unknown) => callback(progress);
      ipcRenderer.on('download:progress', listener);
      return () => ipcRenderer.removeListener('download:progress', listener);
    }
  },
  screenshot: {
    capture: () => ipcRenderer.invoke('screenshot:capture'),
    setHotkey: (accelerator: string) => ipcRenderer.invoke('screenshot:setHotkey', accelerator),
    onDone: (callback: (data: { ok: boolean; path?: string; copied?: boolean; error?: string; cancelled?: boolean }) => void) => {
      const listener = (_event: unknown, data: { ok: boolean; path?: string; copied?: boolean; error?: string; cancelled?: boolean }) => callback(data);
      ipcRenderer.on('screenshot:done', listener);
      return () => ipcRenderer.removeListener('screenshot:done', listener);
    }
  },
  reference: {
    openWindow: (filePath: string) => ipcRenderer.invoke('reference:openWindow', filePath),
    setImage: (filePath: string) => ipcRenderer.invoke('reference:setImage', filePath),
    closeWindow: () => ipcRenderer.invoke('reference:closeWindow'),
    isOpen: () => ipcRenderer.invoke('reference:isOpen'),
    mediaUrl: (filePath: string) => `nyxel-media://local/?path=${encodeURIComponent(filePath)}`,
    onImageChanged: (callback: (path: string) => void) => {
      const listener = (_event: unknown, path: string) => callback(path);
      ipcRenderer.on('reference:imageChanged', listener);
      return () => ipcRenderer.removeListener('reference:imageChanged', listener);
    }
  },
  ai: {
    status: (engine: string, model?: string) => ipcRenderer.invoke('ai:status', engine, model),
    download: (engine: string, model?: string) => ipcRenderer.invoke('ai:download', engine, model),
    upscale: (data: Uint8Array, scale: number, engine: string, model?: string) =>
      ipcRenderer.invoke('ai:upscale', data, scale, engine, model),
    cancel: () => ipcRenderer.invoke('ai:cancel'),
    onProgress: (callback: (progress: unknown) => void) => {
      const listener = (_event: unknown, progress: unknown) => callback(progress);
      ipcRenderer.on('ai:progress', listener);
      return () => ipcRenderer.removeListener('ai:progress', listener);
    }
  },
  library: {
    info: () => ipcRenderer.invoke('library:info'),
    gallery: () => ipcRenderer.invoke('library:gallery'),
    textures: (folder: string) => ipcRenderer.invoke('library:textures', folder),
    models: (folder: string) => ipcRenderer.invoke('library:models', folder),
    createFolder: (parent: string, name: string) => ipcRenderer.invoke('library:createFolder', parent, name),
    createModelFolder: (parent: string, name: string) => ipcRenderer.invoke('library:createModelFolder', parent, name),
    importTextures: (folder: string) => ipcRenderer.invoke('library:importTextures', folder),
    importModels: (folder: string) => ipcRenderer.invoke('library:importModels', folder),
    importDroppedTextures: (paths: string[], folder: string) => ipcRenderer.invoke('library:importDroppedTextures', paths, folder),
    importDroppedModels: (paths: string[], folder: string) => ipcRenderer.invoke('library:importDroppedModels', paths, folder),
    moveImage: (filePath: string, folder: string) => ipcRenderer.invoke('library:moveImage', filePath, folder),
    moveModel: (filePath: string, folder: string) => ipcRenderer.invoke('library:moveModel', filePath, folder),
    moveModelFolder: (source: string, targetParent: string) => ipcRenderer.invoke('library:moveModelFolder', source, targetParent),
    setModelFolderColor: (folder: string, color: string | null) => ipcRenderer.invoke('library:setModelFolderColor', folder, color),
    deleteModelFolder: (folder: string) => ipcRenderer.invoke('library:deleteModelFolder', folder),
    openModelFolder: (folder: string) => ipcRenderer.invoke('library:openModelFolder', folder),
    showModelFolder: (folder: string) => ipcRenderer.invoke('library:showModelFolder', folder),
    saveModel: (filePath: string, folder?: string) => ipcRenderer.invoke('library:saveModel', filePath, folder),
    getPathForFile: (file: File) => webUtils.getPathForFile(file),
    videos: () => ipcRenderer.invoke('library:videos'),
    importVideos: () => ipcRenderer.invoke('library:importVideos'),
    moveFolder: (source: string, targetParent: string) => ipcRenderer.invoke('library:moveFolder', source, targetParent),
    setFolderColor: (folder: string, color: string | null) => ipcRenderer.invoke('library:setFolderColor', folder, color),
    deleteFolder: (folder: string) => ipcRenderer.invoke('library:deleteFolder', folder),
    openFolder: (folder: string) => ipcRenderer.invoke('library:openFolder', folder),
    showFolder: (folder: string) => ipcRenderer.invoke('library:showFolder', folder),
    moveVideo: (filePath: string, destinationDir: string) => ipcRenderer.invoke('library:moveVideo', filePath, destinationDir),
    mediaUrl: (filePath: string) => `nyxel-media://local/?path=${encodeURIComponent(filePath)}`,
    delete: (target: string) => ipcRenderer.invoke('library:delete', target),
    onChanged: (callback: () => void) => {
      const listener = () => callback();
      ipcRenderer.on('library:changed', listener);
      return () => ipcRenderer.removeListener('library:changed', listener);
    }
  },
  memo: {
    list: () => ipcRenderer.invoke('memo:list'),
    create: () => ipcRenderer.invoke('memo:create'),
    read: (filePath: string) => ipcRenderer.invoke('memo:read', filePath),
    save: (filePath: string, updates: unknown) => ipcRenderer.invoke('memo:save', filePath, updates),
    delete: (filePath: string) => ipcRenderer.invoke('memo:delete', filePath),
    exportNote: (filePath: string) => ipcRenderer.invoke('memo:export', filePath),
    importNote: () => ipcRenderer.invoke('memo:import'),
    importPaths: (paths: string[]) => ipcRenderer.invoke('memo:importPaths', paths),
    openDir: () => ipcRenderer.invoke('memo:openDir')
  },
  notes: {
    list: (videoPath: string) => ipcRenderer.invoke('notes:list', videoPath),
    create: (videoPath: string) => ipcRenderer.invoke('notes:create', videoPath),
    read: (notePath: string) => ipcRenderer.invoke('notes:read', notePath),
    save: (notePath: string, updates: { text?: string; textHtml?: string; drawing?: string; image?: string; imageRect?: { x: number; y: number; width: number; height: number }; canvasWidth?: number; canvasHeight?: number }) => ipcRenderer.invoke('notes:save', notePath, updates),
    delete: (notePath: string) => ipcRenderer.invoke('notes:delete', notePath),
    openDir: () => ipcRenderer.invoke('notes:openDir')
  },
  audio: {
    source: () => ipcRenderer.invoke('audio:source'),
    exportMp3: (options: unknown) => ipcRenderer.invoke('audio:exportMp3', options)
  }
});
