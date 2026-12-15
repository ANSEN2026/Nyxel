import type { LibraryFile, LibraryFolder, ViewCallbacks } from '../types';
import { formatBytes, formatTime } from '../utils';
import { VideoNotebook } from './video-notebook';

type FilesMode = 'gallery' | 'textures' | 'models' | 'videos';

const FOLDER_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
const CALENDAR_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>';
const PLAY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5z"/></svg>';
const MODEL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/></svg>';
const IMAGE_VIEWER_HTML = `
  <div class="image-viewer hidden">
    <div class="image-viewer-card">
      <header class="image-viewer-head">
        <div class="image-viewer-title">
          <strong class="image-viewer-name"></strong>
          <span class="image-viewer-meta"></span>
        </div>
        <div class="image-viewer-actions">
          <button type="button" data-image-open>打开贴图</button>
          <button type="button" data-image-show>在文件夹中显示</button>
          <button type="button" class="image-viewer-close" data-image-close title="关闭">×</button>
        </div>
      </header>
      <div class="image-viewer-stage">
        <img class="image-viewer-img" alt="" draggable="false">
        <div class="image-viewer-zoom">
          <button type="button" data-image-zoom="out" title="缩小">−</button>
          <span class="image-viewer-zoom-label">适应</span>
          <button type="button" data-image-zoom="in" title="放大">＋</button>
          <button type="button" data-image-zoom="fit">适应</button>
          <button type="button" data-image-zoom="native">1:1</button>
        </div>
      </div>
    </div>
  </div>
`;
const FOLDER_COLORS = ['#a6d0b5', '#7dd3fc', '#a78bfa', '#fbbf24', '#fb7185', '#f97316', '#5eead4', '#cbd5e1'];
const ZOOM_KEY = 'nyxel.files.thumbHeight';
const COLLAPSED_KEY = 'nyxel.files.collapsedFolders';
const MIN_THUMB = 64;
const MAX_THUMB = 320;

export class FilesView {
  readonly element: HTMLElement;

  private mode: FilesMode;
  private callbacks: ViewCallbacks;
  private active = false;
  private currentFolder = '';
  private currentFiles: LibraryFile[] = [];
  private allFolders: LibraryFolder[] = [];
  private folderCount = 0;
  private folderTotal = 0;
  private collapsedFolders = new Set<string>();
  private marks = new Map<string,string>(JSON.parse(localStorage.getItem('assetMarks.v1') || '[]'));
  private searchQuery = '';
  private layoutQueued = false;
  private thumbHeight = Number(localStorage.getItem(ZOOM_KEY)) || 142;
  private info: { root: string; galleryDir: string; texturesDir: string; modelsDir?: string; videosDir?: string } | null = null;
  private grid: HTMLElement;
  private empty: HTMLElement;
  private count: HTMLElement;
  private folderPath: HTMLElement | null;
  private folderList: HTMLElement | null;
  private modal: HTMLElement | null;
  private folderInput: HTMLInputElement | null;
  private modalError: HTMLElement | null;
  private colorPop: HTMLElement | null = null;
  private colorFolder = '';
  private dragFolder = '';
  private player: HTMLElement | null = null;
  private playerVideo: HTMLVideoElement | null = null;
  private playerTitle: HTMLElement | null = null;
  private playerMeta: HTMLElement | null = null;
  private playerStage: HTMLElement | null = null;
  private playerResolution: HTMLElement | null = null;
  private playerZoomLabel: HTMLElement | null = null;
  private playerSeek: HTMLInputElement | null = null;
  private playerCurrentTime: HTMLElement | null = null;
  private playerDurationTime: HTMLElement | null = null;
  private playerPlayButton: HTMLButtonElement | null = null;
  private playerMuteButton: HTMLButtonElement | null = null;
  private playerSeeking = false;
  private playerSeekFrame = 0;
  private notebook: VideoNotebook | null = null;
  private playerPath = '';
  private playerZoom = 1;
  private playerOffsetX = 0;
  private playerOffsetY = 0;
  private playerPanning = false;
  private playerPanStart = { x: 0, y: 0, ox: 0, oy: 0 };
  private contextMenu!: HTMLElement;
  private contextActions = new Map<string, () => void>();
  private imageViewer: HTMLElement | null = null;
  private imageViewerImg: HTMLImageElement | null = null;
  private imageViewerStage: HTMLElement | null = null;
  private imageViewerName: HTMLElement | null = null;
  private imageViewerMeta: HTMLElement | null = null;
  private imageViewerZoomLabel: HTMLElement | null = null;
  private imageViewerPath = '';
  private imageZoom = 1;
  private imageFitZoom = 1;
  private imageOffsetX = 0;
  private imageOffsetY = 0;
  private imagePanning = false;
  private imagePanStart = { x: 0, y: 0, ox: 0, oy: 0 };
  private moveModal: HTMLElement | null = null;
  private moveTarget: HTMLSelectElement | null = null;
  private moveError: HTMLElement | null = null;
  private moveSource = '';
  private moveImagePaths: string[] = [];
  private selectedPaths = new Set<string>();
  private marqueeTimer: number | null = null;
  private marquee: HTMLElement | null = null;
  private marqueeActive = false;
  private marqueeStart = { x: 0, y: 0 };
  private marqueeCurrent = { x: 0, y: 0 };
  private marqueeAdditive = false;
  private marqueeBaseSelection = new Set<string>();
  private marqueePointerId = 0;
  private suppressFileClick = false;
  private externalDropTarget: HTMLElement | null = null;

  constructor(mode: FilesMode, callbacks: ViewCallbacks) {
    this.mode = mode;
    this.callbacks = callbacks;
    try {
      const saved = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]');
      if (Array.isArray(saved)) {
        this.collapsedFolders = new Set(saved.filter((item): item is string => typeof item === 'string'));
      }
    } catch {
      // ignore malformed state
    }
    const isModels = mode === 'models';
    this.element = document.createElement('div');
    this.element.className = `view files-view ${
      mode === 'gallery'
        ? 'gallery-view'
        : isModels
          ? 'textures-view models-view'
          : mode === 'textures'
            ? 'textures-view'
            : 'videos-view'
    }`;

    if (mode === 'gallery') {
      this.element.innerHTML = `
        <div class="view-toolbar files-toolbar">
          <div class="files-heading">
            <strong class="files-title">图库</strong>
            <span class="files-sub" id="files-count">0 张截图</span>
          </div>
          <div class="files-search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
            <input id="files-search" type="search" placeholder="搜索截图" spellcheck="false">
          </div>
          <span class="zoom-hint" data-zoom-hint>Ctrl + 滚轮缩放</span>
          <span class="spacer"></span>
          <button data-action="refresh">刷新</button>
          <button data-action="open-root">打开图库文件夹</button>
        </div>
        <div class="view-body files-body">
          <div class="files-empty hidden"></div>
          <div class="asset-grid" id="files-grid"></div>
        </div>
      `;
    } else if (mode === 'textures' || isModels) {
      this.element.innerHTML = `
        <div class="view-toolbar files-toolbar">
          <div class="files-heading">
            <strong class="files-title">${isModels ? '模型记录' : '贴图资源'}</strong>
            <span class="files-sub" id="files-count">0 ${isModels ? '个模型' : '张贴图'}</span>
          </div>
          <div class="files-search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
            <input id="files-search" type="search" placeholder="${isModels ? '搜索模型' : '搜索素材'}" spellcheck="false">
          </div>
          <span class="zoom-hint" data-zoom-hint>Ctrl + 滚轮缩放</span>
          <span class="zoom-hint">${isModels ? '单击选择 · 双击打开模型 · 右键操作' : '单击选择 · 双击预览 · 长按框选 · 右键操作'}</span>
          <span class="spacer"></span>
          <button class="primary" data-action="import">${isModels ? '导入模型' : '导入贴图'}</button>
          <button data-action="refresh">刷新</button>
          <button data-action="open-root">${isModels ? '打开模型库' : '打开资源库'}</button>
        </div>
        <div class="view-body files-body textures-body">
          <aside class="folder-pane">
            <div class="folder-pane-head">
              <div class="folder-pane-title">
                <button class="folder-up" data-action="up" type="button" title="上一级文件夹" disabled>▴</button>
                <span>文件夹</span>
              </div>
              <button data-action="new-folder" type="button" title="新建文件夹">+</button>
            </div>
            <div class="folder-row folder-row-root active" data-folder="" role="button" tabindex="0">
              <span class="folder-icon">${FOLDER_ICON}</span>
              <span class="folder-label">${isModels ? '全部模型' : '全部贴图'}</span>
              <span class="folder-count" id="all-count"></span>
            </div>
            <div id="folder-list" class="folder-tree"></div>
          </aside>
          <section class="texture-pane">
            <div class="folder-path" id="folder-path">
              <button class="path-up" data-action="up" type="button" title="上一级" disabled>▴</button>
              <span class="folder-path-crumbs"></span>
            </div>
            <div class="texture-scroll">
              <div class="files-empty hidden"></div>
              <div class="asset-grid" id="files-grid"></div>
            </div>
          </section>
        </div>
        <div class="files-modal hidden">
          <div class="files-modal-card">
            <h3>新建文件夹</h3>
            <input id="folder-name" type="text" maxlength="64" spellcheck="false" placeholder="${isModels ? '例如：角色、道具、官方模型' : '例如：石材、金属、角色贴图'}">
            <div class="files-modal-error" id="folder-error"></div>
            <div class="files-modal-actions">
              <button data-modal="cancel" type="button">取消</button>
              <button class="primary" data-modal="confirm" type="button">创建</button>
            </div>
          </div>
        </div>
        <div class="folder-color-pop hidden" id="folder-color-pop">
          <div class="folder-color-head">文件夹图标颜色</div>
          <div class="folder-color-grid">
            ${FOLDER_COLORS.map((color) => `<button type="button" class="folder-color-swatch" data-color="${color}" style="--swatch:${color}" title="${color}"></button>`).join('')}
          </div>
          <button type="button" class="folder-color-reset" data-color="reset">恢复默认颜色</button>
        </div>
        <div class="files-modal hidden" id="move-modal">
          <div class="files-modal-card move-modal-card">
            <h3>迁移文件夹</h3>
            <p class="move-desc" id="move-desc"></p>
            <select id="move-target"></select>
            <div class="files-modal-error" id="move-error"></div>
            <div class="files-modal-actions">
              <button data-move="cancel" type="button">取消</button>
              <button class="primary" data-move="confirm" type="button">迁移</button>
            </div>
          </div>
        </div>
      `;
    } else {
      this.element.innerHTML = `
        <div class="view-toolbar files-toolbar">
          <div class="files-heading">
            <strong class="files-title">视频作品</strong>
            <span class="files-sub" id="files-count">0 个视频</span>
          </div>
          <div class="files-search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>
            <input id="files-search" type="search" placeholder="搜索视频作品" spellcheck="false">
          </div>
          <span class="spacer"></span>
          <button class="primary" data-action="import-video">上传视频</button>
          <button data-action="refresh">刷新</button>
          <button data-action="open-root">打开作品文件夹</button>
        </div>
        <div class="view-body files-body videos-body">
          <div class="files-empty hidden"></div>
          <div class="video-grid" id="files-grid"></div>
        </div>
        <div class="video-player hidden" id="video-player">
          <div class="video-player-card video-review-card">
            <header class="video-player-head">
              <div class="video-player-title">
                <strong id="video-player-title"></strong>
                <span id="video-player-meta"></span>
              </div>
              <button type="button" data-player-close title="关闭">×</button>
            </header>
            <div class="video-review-body">
              <div class="video-review-main">
                <div class="video-player-stage" id="video-player-stage">
                  <video id="video-player-el" playsinline preload="auto" crossorigin="anonymous"></video>
                  <div class="video-zoom-bar">
                    <button type="button" data-video-zoom="out" title="缩小">−</button>
                    <span id="video-zoom-label">适应</span>
                    <button type="button" data-video-zoom="in" title="放大">＋</button>
                    <button type="button" data-video-zoom="fit">适应</button>
                    <button type="button" data-video-zoom="native">1:1</button>
                  </div>
                  <div class="video-resolution" id="video-player-resolution"></div>
                </div>
                <div class="video-player-controls">
                  <button type="button" data-player-play title="播放 / 暂停">▶</button>
                  <span id="video-current-time">0:00</span>
                  <input id="video-seek" type="range" min="0" max="1000" step="1" value="0">
                  <span id="video-duration-time">0:00</span>
                  <button type="button" data-player-mute title="静音">静音</button>
                  <button type="button" data-player-fullscreen title="全屏">全屏</button>
                </div>
                <footer class="video-player-foot">
                  <span id="video-player-note"></span>
                  <span class="video-zoom-hint">滚轮缩放 · 拖动平移 · 双击适应</span>
                  <span class="spacer"></span>
                  <button type="button" data-player-show>在文件夹中显示</button>
                </footer>
              </div>
              <aside class="video-notebook" id="video-notebook"></aside>
            </div>
          </div>
        </div>
      `;
    }

    if (mode === 'gallery' || mode === 'textures') {
      this.element.insertAdjacentHTML('beforeend', IMAGE_VIEWER_HTML);
    }

    this.grid = this.element.querySelector('#files-grid') as HTMLElement;
    this.empty = this.element.querySelector('.files-empty') as HTMLElement;
    this.count = this.element.querySelector('#files-count') as HTMLElement;
    this.folderPath = this.element.querySelector('#folder-path');
    this.folderList = this.element.querySelector('#folder-list');
    this.modal = this.element.querySelector('.files-modal');
    this.folderInput = this.element.querySelector('#folder-name');
    this.modalError = this.element.querySelector('#folder-error');
    this.colorPop = this.element.querySelector('#folder-color-pop');
    this.player = this.element.querySelector('#video-player');
    this.playerVideo = this.element.querySelector('#video-player-el');
    this.playerTitle = this.element.querySelector('#video-player-title');
    this.playerMeta = this.element.querySelector('#video-player-meta');
    this.playerStage = this.element.querySelector('#video-player-stage');
    this.playerResolution = this.element.querySelector('#video-player-resolution');
    this.playerZoomLabel = this.element.querySelector('#video-zoom-label');
    this.playerSeek = this.element.querySelector('#video-seek');
    this.playerCurrentTime = this.element.querySelector('#video-current-time');
    this.playerDurationTime = this.element.querySelector('#video-duration-time');
    this.playerPlayButton = this.element.querySelector('[data-player-play]');
    this.playerMuteButton = this.element.querySelector('[data-player-mute]');
    this.imageViewer = this.element.querySelector('.image-viewer');
    this.imageViewerImg = this.element.querySelector('.image-viewer-img');
    this.imageViewerStage = this.element.querySelector('.image-viewer-stage');
    this.imageViewerName = this.element.querySelector('.image-viewer-name');
    this.imageViewerMeta = this.element.querySelector('.image-viewer-meta');
    this.imageViewerZoomLabel = this.element.querySelector('.image-viewer-zoom-label');
    const notebookElement = this.element.querySelector('#video-notebook');
    if (notebookElement) {
      this.notebook = new VideoNotebook(
        notebookElement as HTMLElement,
        callbacks,
        () => this.playerVideo?.currentTime ?? 0,
        () => this.playerVideo
      );
    }
    this.moveModal = this.element.querySelector('#move-modal');
    this.moveTarget = this.element.querySelector('#move-target');
    this.moveError = this.element.querySelector('#move-error');

    this.contextMenu = document.createElement('div');
    this.contextMenu.className = 'context-menu hidden';
    document.body.append(this.contextMenu);
    this.contextMenu.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-context-action]');
      if (!button) return;
      const action = this.contextActions.get(button.dataset.contextAction ?? '');
      this.hideContextMenu();
      action?.();
    });

    this.updateZoomHint();
    this.bindEvents();
    window.addEventListener('resize', () => {
      this.scheduleLayout();
      this.hideContextMenu();
    });
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (this.player && !this.player.classList.contains('hidden')) this.closePlayer();
        this.hideColorPop();
        this.hideContextMenu();
        this.closeMoveModal();
      }
    });
    document.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      if (this.colorPop && !this.colorPop.classList.contains('hidden')) {
        if (
          !this.colorPop.contains(target) &&
          !target.closest('[data-folder-color]') &&
          !target.closest('[data-context-action]')
        ) {
          this.hideColorPop();
        }
      }
      if (!this.contextMenu.contains(target)) this.hideContextMenu();
    });
    window.nyxel.library.onChanged(() => {
      if (this.active) void this.load();
    });
  }

  private bindEvents(): void {
    this.element.addEventListener('scroll', () => this.hideContextMenu(), true);
    if (this.mode !== 'videos') this.bindFileInteractions();
    this.element.addEventListener('contextmenu', (event) => {
      const target = event.target as HTMLElement;
      if (target.closest('input, select, textarea')) return;
      const folderRow = target.closest<HTMLElement>('.folder-row[data-folder]');
      const videoCard = target.closest<HTMLElement>('[data-video-path]');
      const fileCard = target.closest<HTMLElement>('[data-file-path]');
      if (!folderRow && !videoCard && !fileCard) return;
      event.preventDefault();
      event.stopPropagation();
      if (folderRow) {
        this.showFolderContext(folderRow, event.clientX, event.clientY);
      } else if (videoCard) {
        this.showVideoContext(videoCard, event.clientX, event.clientY);
      } else if (fileCard) {
        const filePath = fileCard.dataset.filePath ?? '';
        if (filePath && !this.selectedPaths.has(filePath)) {
          this.applySelection(new Set([filePath]));
        }
        this.showFileContext(fileCard, event.clientX, event.clientY);
      }
    });

    this.element.addEventListener('click', (event) => {
      if (this.suppressFileClick) {
        this.suppressFileClick = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const target = event.target as HTMLElement;
      const actionButton = target.closest<HTMLElement>('[data-file-action]');
      const card = target.closest<HTMLElement>('[data-file-path]');
      if (actionButton && card) {
        event.stopPropagation();
        const action = actionButton.dataset.fileAction;
        const filePath = card.dataset.filePath ?? '';
        if (action === 'open') {
          if (this.mode === 'models') void this.callbacks.openModelPath(filePath);
          else void this.callbacks.openTexturePath(filePath);
        }
        if (action === 'show') void window.nyxel.app.showItemInFolder(filePath);
        if (action === 'delete') void this.deleteFile(filePath);
        return;
      }
      if (card && !target.closest('button')) {
        const filePath = card.dataset.filePath ?? '';
        if (filePath) {
          this.selectSingleFile(filePath, event.ctrlKey || event.metaKey || event.shiftKey);
        }
      } else if (this.grid.contains(target) && !target.closest('.asset-card')) {
        this.applySelection(new Set());
      }
    });

    this.bindZoom();

    const search = this.element.querySelector('#files-search') as HTMLInputElement | null;
    if(search && (this.mode==='textures'||this.mode==='models')){
      search.placeholder='搜名称、标签、★';
      const manage=document.createElement('button');
      manage.textContent='整理';
      manage.title='批量收藏、标签、重复检测';
      search.parentElement!.after(manage);
      manage.onclick=async()=>{
        const {panel}=await import('../lib/studio');
        const d=panel('整理当前目录', '<section><button id="fav">★ 收藏</button><button id="unfav">取消收藏</button><input placeholder="输入标签，以空格分开"><button id="tag">设置标签</button><button id="dupe">检查重复</button></section><p></p><div></div>');
        const rows=d.querySelector('div')!,files=this.currentFiles;
        const selection=new Set(this.selectedPaths);
        const status=d.querySelector('output')!;
        d.querySelector('p')!.textContent='勾选文件后批量处理。搜索 ★ 可查看收藏，设置标签将替换原标签。';
        function change(fn:(v:string)=>string){
          for(const f of files)if(selection.has(f.path)){
            const value=fn(marks.get(f.path)||'').trim();
            if(value)marks.set(f.path,value);else marks.delete(f.path);
          }
          localStorage.setItem('assetMarks.v1',JSON.stringify([...marks]));
          render(files);refresh();
        }
        const marks=this.marks,refresh=()=>this.renderFiles(this.currentFiles);
        function render(list:LibraryFile[]){
          rows.replaceChildren();
          for(const f of list){
            const row=document.createElement('section'),label=document.createElement('label'),box=document.createElement('input'),locate=document.createElement('button');
            box.type='checkbox';box.checked=selection.has(f.path);
            box.onchange=()=>{if(box.checked)selection.add(f.path);else selection.delete(f.path)};
            label.append(box,f.name+'  '+(marks.get(f.path)||''));
            locate.textContent='定位';locate.onclick=()=>void window.nyxel.app.showItemInFolder(f.path);
            row.append(label,locate);rows.append(row);
          }
        }
        render(files);
        d.querySelector<HTMLButtonElement>('#fav')!.onclick=()=>change(v=>'★ '+v.replace('★','').trim());
        d.querySelector<HTMLButtonElement>('#unfav')!.onclick=()=>change(v=>v.replace('★',''));
        d.querySelector<HTMLButtonElement>('#tag')!.onclick=()=>change(v=>(v.includes('★')?'★ ':'')+d.querySelector('input')!.value.replaceAll('★',''));
        d.querySelector<HTMLButtonElement>('#dupe')!.onclick=async()=>{
          const counts=new Map<number,number>(),groups=new Map<string,LibraryFile[]>();
          files.forEach(f=>counts.set(f.size,(counts.get(f.size)||0)+1));
          let skipped=0;
          for(const f of files){
            if(!d.open)return;
            if(counts.get(f.size)===1)continue;
            if(f.size>128*1024*1024){skipped++;continue}
            status.textContent='检查 '+f.name;
            try{
              const hash=await crypto.subtle.digest('SHA-256',new Uint8Array(await window.nyxel.file.read(f.path)));
              const key=Array.from(new Uint8Array(hash)).join(',');
              groups.set(key,[...(groups.get(key)||[]),f]);
            }catch{skipped++}
          }
          const duplicates=[...groups.values()].filter(g=>g.length>1);
          selection.clear();render(duplicates.flat());
          status.textContent=duplicates.length+' 组相同文件，跳过 '+skipped+' 个不可读或超过 128 MB 的文件';
        };
      };
    }
    search?.addEventListener('input', () => {
      this.searchQuery = search.value;
      this.renderFiles(this.currentFiles);
    });
    this.element.querySelector('[data-action="refresh"]')?.addEventListener('click', () => void this.load());
    this.element.querySelector('[data-action="open-root"]')?.addEventListener('click', () => void this.openRoot());

    if (this.mode === 'textures' || this.mode === 'models') {
      this.element.querySelector('[data-action="import"]')?.addEventListener('click', () => void this.importFiles());
      this.element.querySelector('[data-action="new-folder"]')?.addEventListener('click', () => this.openFolderModal());
      this.element.querySelectorAll('[data-action="up"]').forEach((button) => {
        button.addEventListener('click', () => void this.navigateUp());
      });
      this.folderList?.addEventListener('click', (event) => {
        const target = event.target as HTMLElement;
        const toggle = target.closest<HTMLElement>('[data-folder-toggle]');
        if (toggle) {
          event.stopPropagation();
          this.toggleFolder(toggle.dataset.folderToggle ?? '');
          return;
        }
        const row = target.closest<HTMLElement>('[data-folder]');
        if (!row) return;
        if (target.closest('[data-folder-color]')) return;
        this.currentFolder = row.dataset.folder ?? '';
        this.updateFolderActive();
        void this.load();
      });
      const rootRow = this.element.querySelector<HTMLElement>('.folder-row-root');
      rootRow?.addEventListener('click', (event) => {
        if ((event.target as HTMLElement).closest('[data-folder-color]')) return;
        this.currentFolder = '';
        this.updateFolderActive();
        void this.load();
      });
      rootRow?.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          this.currentFolder = '';
          this.updateFolderActive();
          void this.load();
        }
      });
      if (rootRow) this.bindFolderDragTarget(rootRow);
      this.folderPath?.addEventListener('click', (event) => {
        const button = (event.target as HTMLElement).closest<HTMLElement>('[data-crumb]');
        if (!button) return;
        this.currentFolder = button.dataset.crumb ?? '';
        this.updateFolderActive();
        void this.load();
      });
      this.modal?.addEventListener('click', (event) => {
        if (event.target === this.modal) this.closeFolderModal();
      });
      this.element.querySelector('[data-modal="cancel"]')?.addEventListener('click', () => this.closeFolderModal());
      this.element.querySelector('[data-modal="confirm"]')?.addEventListener('click', () => void this.createFolder());
      this.folderInput?.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          void this.createFolder();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          this.closeFolderModal();
        }
      });
      this.colorPop?.addEventListener('click', (event) => {
        const button = (event.target as HTMLElement).closest<HTMLElement>('[data-color]');
        if (!button) return;
        const value = button.dataset.color === 'reset' ? null : button.dataset.color ?? null;
        void this.saveFolderColor(value);
      });
      this.moveModal?.addEventListener('click', (event) => {
        if (event.target === this.moveModal) this.closeMoveModal();
      });
      this.element.querySelector('[data-move="cancel"]')?.addEventListener('click', () => this.closeMoveModal());
      this.element.querySelector('[data-move="confirm"]')?.addEventListener('click', () => void this.confirmMoveFolder());
    }

    if (this.mode === 'videos') {
      this.element.querySelector('[data-action="import-video"]')?.addEventListener('click', () => void this.importVideos());
      this.player?.addEventListener('click', (event) => {
        if (event.target === this.player) this.closePlayer();
      });
      this.player?.querySelectorAll<HTMLElement>('[data-video-zoom]').forEach((button) => {
        button.addEventListener('click', () => {
          const action = button.dataset.videoZoom;
          if (action === 'in') this.zoomPlayer(1.25);
          else if (action === 'out') this.zoomPlayer(0.8);
          else if (action === 'native') this.zoomPlayerToNative();
          else this.resetPlayerZoom();
        });
      });
      this.playerStage?.addEventListener('wheel', (event) => {
        if (!this.player || this.player.classList.contains('hidden')) return;
        event.preventDefault();
        this.zoomPlayer(event.deltaY < 0 ? 1.18 : 1 / 1.18);
      }, { passive: false });
      this.playerVideo?.addEventListener('loadedmetadata', () => {
        if (!this.playerVideo) return;
        const width = this.playerVideo.videoWidth;
        const height = this.playerVideo.videoHeight;
        if (this.playerResolution) {
          this.playerResolution.textContent = width && height ? `原始 ${width} × ${height}` : '';
        }
        this.syncPlayerTimeline();
        this.resetPlayerZoom();
      });
      this.playerVideo?.addEventListener('dblclick', () => this.resetPlayerZoom());
      this.playerVideo?.addEventListener('pointerdown', (event) => {
        if (!this.playerVideo || this.playerZoom <= 1.01 || event.button !== 0) return;
        const rect = this.playerVideo.getBoundingClientRect();
        if (event.clientY > rect.bottom - 42) return;
        this.playerPanning = true;
        this.playerPanStart = {
          x: event.clientX,
          y: event.clientY,
          ox: this.playerOffsetX,
          oy: this.playerOffsetY
        };
        this.playerVideo.setPointerCapture(event.pointerId);
        this.applyPlayerZoom();
        event.preventDefault();
      });
      this.playerVideo?.addEventListener('pointermove', (event) => {
        if (!this.playerPanning) return;
        this.playerOffsetX = this.playerPanStart.ox + (event.clientX - this.playerPanStart.x);
        this.playerOffsetY = this.playerPanStart.oy + (event.clientY - this.playerPanStart.y);
        this.applyPlayerZoom();
      });
      const endPan = () => {
        this.playerPanning = false;
        this.applyPlayerZoom();
      };
      this.playerVideo?.addEventListener('pointerup', endPan);
      this.playerVideo?.addEventListener('pointercancel', endPan);
      this.player?.querySelector('[data-player-close]')?.addEventListener('click', () => this.closePlayer());
      this.player?.querySelector('[data-player-show]')?.addEventListener('click', () => {
        if (this.playerPath) void window.nyxel.app.showItemInFolder(this.playerPath);
      });
      this.player?.querySelector('[data-player-play]')?.addEventListener('click', () => {
        if (!this.playerVideo) return;
        if (this.playerVideo.paused) {
          if (this.playerVideo.ended) this.playerVideo.currentTime = 0;
          void this.playerVideo.play().catch(() => {});
        } else {
          this.playerVideo.pause();
        }
      });
      this.player?.querySelector('[data-player-mute]')?.addEventListener('click', () => {
        if (!this.playerVideo || !this.playerMuteButton) return;
        this.playerVideo.muted = !this.playerVideo.muted;
        this.playerMuteButton.textContent = this.playerVideo.muted ? '取消静音' : '静音';
      });
      this.player?.querySelector('[data-player-fullscreen]')?.addEventListener('click', () => {
        const card = this.player?.querySelector('.video-player-card') as HTMLElement | null;
        void card?.requestFullscreen?.().catch(() => {});
      });
      this.playerSeek?.addEventListener('input', () => {
        if (!this.playerVideo || !this.playerSeek) return;
        this.playerSeeking = true;
        const duration = this.playerVideo.duration || 0;
        const target = (Number(this.playerSeek.value) / 1000) * duration;
        if (this.playerCurrentTime) this.playerCurrentTime.textContent = this.formatMediaTime(target);
        if (this.playerSeekFrame) cancelAnimationFrame(this.playerSeekFrame);
        this.playerSeekFrame = requestAnimationFrame(() => {
          this.playerSeekFrame = 0;
          if (this.playerVideo && Number.isFinite(duration) && duration > 0) {
            this.playerVideo.currentTime = target;
          }
        });
      });
      this.playerSeek?.addEventListener('change', () => {
        if (!this.playerVideo || !this.playerSeek) return;
        const duration = this.playerVideo.duration;
        if (Number.isFinite(duration) && duration > 0) {
          this.playerVideo.currentTime = (Number(this.playerSeek.value) / 1000) * duration;
        }
        this.playerSeeking = false;
      });
      this.playerVideo?.addEventListener('timeupdate', () => this.syncPlayerTimeline());
      this.playerVideo?.addEventListener('durationchange', () => this.syncPlayerTimeline());
      this.playerVideo?.addEventListener('seeked', () => this.syncPlayerTimeline());
      this.playerVideo?.addEventListener('play', () => {
        if (this.playerPlayButton) this.playerPlayButton.textContent = '❚❚';
      });
      this.playerVideo?.addEventListener('pause', () => {
        if (this.playerPlayButton) this.playerPlayButton.textContent = '▶';
      });
      this.playerVideo?.addEventListener('ended', () => {
        if (this.playerPlayButton) this.playerPlayButton.textContent = '▶';
      });
      this.grid.addEventListener('click', (event) => {
        const target = event.target as HTMLElement;
        const card = target.closest<HTMLElement>('[data-video-path]');
        if (!card) return;
        const action = target.closest<HTMLElement>('[data-video-action]')?.dataset.videoAction;
        const filePath = card.dataset.videoPath ?? '';
        if (action === 'show') {
          event.stopPropagation();
          void window.nyxel.app.showItemInFolder(filePath);
          return;
        }
        if (action === 'delete') {
          event.stopPropagation();
          void this.deleteFile(filePath);
          return;
        }
        if (action === 'play' || !target.closest('button')) {
          this.openPlayer(card);
        }
      });
    }

    if (this.mode === 'gallery' || this.mode === 'textures') this.bindImageViewer();
  }

  private bindImageViewer(): void {
    if (!this.imageViewer || !this.imageViewerImg || !this.imageViewerStage) return;
    this.imageViewer.addEventListener('click', (event) => {
      if (event.target === this.imageViewer) this.closeImageViewer();
    });
    this.imageViewer.querySelector('[data-image-close]')?.addEventListener('click', () => this.closeImageViewer());
    this.imageViewer.querySelector('[data-image-open]')?.addEventListener('click', () => {
      if (this.imageViewerPath) void this.callbacks.openTexturePath(this.imageViewerPath);
    });
    this.imageViewer.querySelector('[data-image-show]')?.addEventListener('click', () => {
      if (this.imageViewerPath) void window.nyxel.app.showItemInFolder(this.imageViewerPath);
    });
    this.imageViewer.querySelectorAll<HTMLElement>('[data-image-zoom]').forEach((button) => {
      button.addEventListener('click', () => {
        const action = button.dataset.imageZoom;
        if (action === 'in') this.zoomImageViewer(1.25);
        else if (action === 'out') this.zoomImageViewer(0.8);
        else if (action === 'native') this.setImageViewerZoom(1, true);
        else this.resetImageViewerZoom();
      });
    });
    this.imageViewerStage.addEventListener('wheel', (event) => {
      if (this.imageViewer?.classList.contains('hidden')) return;
      event.preventDefault();
      this.zoomImageViewer(event.deltaY < 0 ? 1.18 : 1 / 1.18);
    }, { passive: false });
    this.imageViewerImg.addEventListener('dblclick', () => this.resetImageViewerZoom());
    this.imageViewerStage.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || !this.imageViewerImg) return;
      if (this.imageZoom <= this.imageFitZoom * 1.01) return;
      if ((event.target as HTMLElement).closest('button')) return;
      this.imagePanning = true;
      this.imagePanStart = {
        x: event.clientX,
        y: event.clientY,
        ox: this.imageOffsetX,
        oy: this.imageOffsetY
      };
      this.imageViewerStage?.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    this.imageViewerStage.addEventListener('pointermove', (event) => {
      if (!this.imagePanning) return;
      this.imageOffsetX = this.imagePanStart.ox + (event.clientX - this.imagePanStart.x);
      this.imageOffsetY = this.imagePanStart.oy + (event.clientY - this.imagePanStart.y);
      this.applyImageViewerTransform();
    });
    const endPan = () => {
      this.imagePanning = false;
    };
    this.imageViewerStage.addEventListener('pointerup', endPan);
    this.imageViewerStage.addEventListener('pointercancel', endPan);
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.imageViewer && !this.imageViewer.classList.contains('hidden')) {
        event.preventDefault();
        this.closeImageViewer();
      }
    });
  }

  private openImageViewer(filePath: string): void {
    if (!this.imageViewer || !this.imageViewerImg) return;
    const file = this.currentFiles.find((item) => item.path === filePath);
    this.imageViewerPath = filePath;
    if (this.imageViewerName) this.imageViewerName.textContent = file?.name ?? filePath.split(/[\\/]/).pop() ?? '';
    if (this.imageViewerMeta) {
      this.imageViewerMeta.textContent = file
        ? `${formatBytes(file.size)} · ${formatTime(file.mtime)}`
        : '';
    }
    this.imageViewer.classList.remove('hidden');
    this.imageViewerImg.src = `${window.nyxel.library.mediaUrl(filePath)}&v=${Date.now()}`;
    const fit = () => {
      this.resetImageViewerZoom();
      if (this.imageViewerMeta && this.imageViewerImg) {
        const width = this.imageViewerImg.naturalWidth;
        const height = this.imageViewerImg.naturalHeight;
        if (width && height) {
          this.imageViewerMeta.textContent = file
            ? `${width} × ${height} · ${formatBytes(file.size)} · ${formatTime(file.mtime)}`
            : `${width} × ${height}`;
        }
      }
    };
    if (this.imageViewerImg.complete && this.imageViewerImg.naturalWidth > 0) {
      requestAnimationFrame(fit);
    } else {
      this.imageViewerImg.onload = () => requestAnimationFrame(fit);
    }
  }

  private closeImageViewer(): void {
    if (!this.imageViewer) return;
    this.imageViewer.classList.add('hidden');
    this.imageViewerPath = '';
    this.imagePanning = false;
    if (this.imageViewerImg) this.imageViewerImg.removeAttribute('src');
  }

  private resetImageViewerZoom(): void {
    if (!this.imageViewerImg || !this.imageViewerStage) return;
    const width = this.imageViewerImg.naturalWidth;
    const height = this.imageViewerImg.naturalHeight;
    const stageWidth = this.imageViewerStage.clientWidth;
    const stageHeight = this.imageViewerStage.clientHeight;
    if (!width || !height || !stageWidth || !stageHeight) return;
    const fit = Math.max(0.01, Math.min(stageWidth / width, stageHeight / height));
    this.imageFitZoom = fit;
    this.imageZoom = fit;
    this.imageOffsetX = 0;
    this.imageOffsetY = 0;
    if (this.imageViewerZoomLabel) this.imageViewerZoomLabel.textContent = '适应';
    this.applyImageViewerTransform();
  }

  private zoomImageViewer(factor: number): void {
    const target = Math.max(this.imageFitZoom * 0.15, Math.min(12, this.imageZoom * factor));
    this.setImageViewerZoom(target, false);
  }

  private setImageViewerZoom(value: number, native: boolean): void {
    if (!this.imageViewerImg || !this.imageViewerStage) return;
    const min = this.imageFitZoom * 0.15;
    this.imageZoom = Math.max(min, Math.min(12, value));
    if (native) {
      this.imageZoom = 1;
      this.imageOffsetX = 0;
      this.imageOffsetY = 0;
    }
    if (!native && this.imageZoom <= this.imageFitZoom * 1.01) {
      this.imageOffsetX = 0;
      this.imageOffsetY = 0;
    }
    if (this.imageViewerZoomLabel) {
      this.imageViewerZoomLabel.textContent = `${Math.round(this.imageZoom * 100)}%`;
    }
    this.applyImageViewerTransform();
  }

  private applyImageViewerTransform(): void {
    if (!this.imageViewerImg) return;
    this.imageViewerImg.style.transform =
      `translate(-50%, -50%) translate(${this.imageOffsetX}px, ${this.imageOffsetY}px) scale(${this.imageZoom})`;
  }

  private bindFileInteractions(): void {
    this.element.addEventListener('pointerdown', (event) => this.startMarquee(event));
    window.addEventListener('pointermove', (event) => this.moveMarquee(event), { passive: false });
    window.addEventListener('pointerup', (event) => this.finishMarquee(event));
    window.addEventListener('pointercancel', () => this.cancelMarquee());
    window.addEventListener('blur', () => this.cancelMarquee());
    this.grid.addEventListener('dblclick', (event) => {
      const target = event.target as HTMLElement;
      if (target.closest('button')) return;
      const card = target.closest<HTMLElement>('[data-file-path]');
      const filePath = card?.dataset.filePath ?? '';
      if (filePath) {
        if (this.mode === 'models') void this.callbacks.openModelPath(filePath);
        else this.openImageViewer(filePath);
      }
    });
    if (this.mode === 'textures' || this.mode === 'models') {
      this.element.addEventListener('dragenter', (event) => this.onExternalFileDrag(event));
      this.element.addEventListener('dragover', (event) => this.onExternalFileDrag(event));
      this.element.addEventListener('dragleave', (event) => {
        if (!this.element.contains(event.relatedTarget as Node | null)) this.clearExternalDrop();
      });
      this.element.addEventListener('drop', (event) => void this.onExternalFileDrop(event));
    }
  }

  private startMarquee(event: PointerEvent): void {
    if (event.button !== 0 || this.dragFolder) return;
    if (this.imageViewer && !this.imageViewer.classList.contains('hidden')) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, a, input, select, textarea')) return;
    if (!this.grid.contains(target)) return;
    this.cancelMarquee();
    this.marqueeStart = { x: event.clientX, y: event.clientY };
    this.marqueeCurrent = { x: event.clientX, y: event.clientY };
    this.marqueeAdditive = event.ctrlKey || event.metaKey || event.shiftKey;
    this.marqueeBaseSelection = new Set(this.selectedPaths);
    this.marqueePointerId = event.pointerId;
    this.marqueeTimer = window.setTimeout(() => {
      this.marqueeTimer = null;
      this.activateMarquee();
    }, 280);
  }

  private activateMarquee(): void {
    if (this.marqueeActive) return;
    this.marqueeActive = true;
    this.suppressFileClick = true;
    this.element.classList.add('marquee-selecting');
    if (!this.marqueeAdditive) this.applySelection(new Set());
    const box = document.createElement('div');
    box.className = 'file-marquee';
    document.body.append(box);
    this.marquee = box;
    this.updateMarqueeBox();
  }

  private moveMarquee(event: PointerEvent): void {
    if (event.pointerId !== this.marqueePointerId && this.marqueeActive) return;
    if (this.marqueeTimer !== null && !this.marqueeActive) {
      if (Math.hypot(event.clientX - this.marqueeStart.x, event.clientY - this.marqueeStart.y) > 8) {
        this.cancelMarquee();
      }
      return;
    }
    if (!this.marqueeActive) return;
    event.preventDefault();
    this.marqueeCurrent = { x: event.clientX, y: event.clientY };
    this.updateMarqueeBox();
    this.updateMarqueeSelection();
  }

  private finishMarquee(event: PointerEvent): void {
    if (event.pointerId !== this.marqueePointerId && this.marqueeActive) return;
    if (this.marqueeTimer !== null) {
      window.clearTimeout(this.marqueeTimer);
      this.marqueeTimer = null;
    }
    if (!this.marqueeActive) return;
    this.updateMarqueeSelection();
    this.finishMarqueeVisual();
    window.setTimeout(() => { this.suppressFileClick = false; }, 400);
  }

  private cancelMarquee(): void {
    if (this.marqueeTimer !== null) {
      window.clearTimeout(this.marqueeTimer);
      this.marqueeTimer = null;
    }
    this.finishMarqueeVisual();
    this.suppressFileClick = false;
  }

  private finishMarqueeVisual(): void {
    this.marquee?.remove();
    this.marquee = null;
    this.marqueeActive = false;
    this.element.classList.remove('marquee-selecting');
  }

  private updateMarqueeBox(): void {
    if (!this.marquee) return;
    const left = Math.min(this.marqueeStart.x, this.marqueeCurrent.x);
    const top = Math.min(this.marqueeStart.y, this.marqueeCurrent.y);
    const width = Math.abs(this.marqueeCurrent.x - this.marqueeStart.x);
    const height = Math.abs(this.marqueeCurrent.y - this.marqueeStart.y);
    this.marquee.style.left = `${left}px`;
    this.marquee.style.top = `${top}px`;
    this.marquee.style.width = `${width}px`;
    this.marquee.style.height = `${height}px`;
  }

  private updateMarqueeSelection(): void {
    if (!this.marqueeActive) return;
    const left = Math.min(this.marqueeStart.x, this.marqueeCurrent.x);
    const top = Math.min(this.marqueeStart.y, this.marqueeCurrent.y);
    const right = Math.max(this.marqueeStart.x, this.marqueeCurrent.x);
    const bottom = Math.max(this.marqueeStart.y, this.marqueeCurrent.y);
    const next = new Set(this.marqueeAdditive ? this.marqueeBaseSelection : []);
    this.grid.querySelectorAll<HTMLElement>('.asset-card[data-file-path]').forEach((card) => {
      const rect = card.getBoundingClientRect();
      if (rect.right < left || rect.left > right || rect.bottom < top || rect.top > bottom) return;
      const filePath = card.dataset.filePath ?? '';
      if (filePath) next.add(filePath);
    });
    this.applySelection(next);
  }

  private applySelection(paths: Set<string>): void {
    this.selectedPaths = new Set(paths);
    this.grid.querySelectorAll<HTMLElement>('.asset-card[data-file-path]').forEach((card) => {
      card.classList.toggle('selected', this.selectedPaths.has(card.dataset.filePath ?? ''));
    });
    const count = this.selectedPaths.size;
    this.callbacks.status.set(undefined, count ? `已选择 ${count} 张图片` : '', undefined);
  }

  private selectSingleFile(filePath: string, additive: boolean): void {
    const next = new Set(additive ? this.selectedPaths : []);
    if (additive && next.has(filePath)) next.delete(filePath);
    else next.add(filePath);
    this.applySelection(next);
  }

  private clearSelection(): void {
    this.applySelection(new Set());
  }

  private isExternalFileDrag(event: DragEvent): boolean {
    if (this.dragFolder) return false;
    const types = event.dataTransfer?.types;
    return Boolean(types && Array.from(types).includes('Files'));
  }

  private onExternalFileDrag(event: DragEvent): void {
    if (!this.isExternalFileDrag(event)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    this.element.classList.add('file-drop-active');
    const target = event.target as HTMLElement;
    const row = target.closest<HTMLElement>('.folder-row[data-folder]') ?? null;
    const next = row && this.element.contains(row) ? row : null;
    if (next !== this.externalDropTarget) {
      this.externalDropTarget?.classList.remove('folder-drop-target');
      this.externalDropTarget = next;
      this.externalDropTarget?.classList.add('folder-drop-target');
    }
  }

  private clearExternalDrop(): void {
    this.element.classList.remove('file-drop-active');
    this.externalDropTarget?.classList.remove('folder-drop-target');
    this.externalDropTarget = null;
  }

  private async onExternalFileDrop(event: DragEvent): Promise<void> {
    if (!this.isExternalFileDrag(event)) return;
    event.preventDefault();
    event.stopPropagation();
    const target = event.target as HTMLElement;
    const row = target.closest<HTMLElement>('.folder-row[data-folder]') ?? this.externalDropTarget;
    const targetFolder = row && this.element.contains(row)
      ? row.dataset.folder ?? this.currentFolder
      : this.currentFolder;
    const files = Array.from(event.dataTransfer?.files ?? []);
    this.clearExternalDrop();
    if (!files.length) return;
    const paths = files.map((file) => {
      try { return window.nyxel.library.getPathForFile(file); } catch { return ''; }
    }).filter(Boolean);
    if (!paths.length) {
      this.callbacks.toast('无法读取拖入的文件路径', 'error');
      return;
    }
    try {
      const result = this.mode === 'models'
        ? await window.nyxel.library.importDroppedModels(paths, targetFolder)
        : await window.nyxel.library.importDroppedTextures(paths, targetFolder);
      if (!result.ok) {
        this.callbacks.toast(`导入失败：${result.error ?? '未知错误'}`, 'error');
        return;
      }
      const folderText = result.folders ? `，${result.folders} 个文件夹` : '';
      this.callbacks.toast(
        this.mode === 'models'
          ? `已导入 ${result.imported ?? 0} 个模型${folderText}`
          : `已导入 ${result.imported ?? 0} 张图片${folderText}`,
        'success'
      );
      this.currentFolder = targetFolder;
      await this.load();
    } catch (error) {
      this.callbacks.toast(`导入失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private bindZoom(): void {
    if (this.mode === 'videos') return;
    this.element.addEventListener('wheel', (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const factor = event.deltaY < 0 ? 1.22 : 1 / 1.22;
      const next = Math.round(
        Math.max(MIN_THUMB, Math.min(MAX_THUMB, this.thumbHeight * factor)) / 2
      ) * 2;
      if (next === this.thumbHeight) return;
      this.thumbHeight = next;
      localStorage.setItem(ZOOM_KEY, String(next));
      this.updateZoomHint();
      this.scheduleLayout();
    }, { passive: false });
  }

  private updateZoomHint(): void {
    this.element.querySelectorAll<HTMLElement>('[data-zoom-hint]').forEach((hint) => {
      hint.textContent = `Ctrl + 滚轮缩放 · ${Math.round(this.thumbHeight)}px`;
    });
  }

  async activate(): Promise<void> {
    this.active = true;
    await this.load();
  }

  deactivate(): void {
    this.active = false;
    this.closePlayer();
    this.hideColorPop();
    this.hideContextMenu();
    this.closeMoveModal();
  }

  private async load(): Promise<void> {
    this.applySelection(new Set());
    if (this.mode === 'gallery') {
      await this.loadGallery();
    } else if (this.mode === 'textures') {
      await this.loadTextures();
    } else if (this.mode === 'models') {
      await this.loadModels();
    } else {
      await this.loadVideos();
    }
  }

  private async loadGallery(): Promise<void> {
    try {
      const result = await window.nyxel.library.gallery();
      this.info = {
        root: result.root,
        galleryDir: result.root,
        texturesDir: ''
      };
      this.renderFiles(result.files);
      this.callbacks.status.set('图库', `${result.files.length} 张截图`, '');
    } catch (error) {
      this.callbacks.toast(`读取图库失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private async loadTextures(): Promise<void> {
    try {
      const result = await window.nyxel.library.textures(this.currentFolder);
      this.info = {
        root: result.root,
        galleryDir: '',
        texturesDir: result.root
      };
      this.currentFolder = result.current;
      this.folderCount = result.folders.length;
      this.folderTotal = result.total;
      this.allFolders = result.folders;
      this.renderFolders(result.folders, result.total);
      this.renderFiles(result.files);
      this.renderFolderPath();
      this.updateFolderActive();
      this.callbacks.status.set('贴图资源', `${result.files.length} 张贴图`, result.current || '全部贴图');
    } catch (error) {
      if (this.currentFolder) {
        this.currentFolder = '';
        await this.loadTextures();
        return;
      }
      this.callbacks.toast(`读取贴图资源失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private async loadModels(): Promise<void> {
    try {
      const result = await window.nyxel.library.models(this.currentFolder);
      this.info = {
        root: result.root,
        galleryDir: '',
        texturesDir: '',
        modelsDir: result.root
      };
      this.currentFolder = result.current;
      this.folderCount = result.folders.length;
      this.folderTotal = result.total;
      this.allFolders = result.folders;
      this.renderFolders(result.folders, result.total);
      this.renderFiles(result.files);
      this.renderFolderPath();
      this.updateFolderActive();
      this.callbacks.status.set('模型记录', `${result.files.length} 个模型`, result.current || '全部模型');
    } catch (error) {
      if (this.currentFolder) {
        this.currentFolder = '';
        await this.loadModels();
        return;
      }
      this.callbacks.toast(`读取模型记录失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private async loadVideos(): Promise<void> {
    try {
      const result = await window.nyxel.library.videos();
      this.info = {
        root: result.root,
        galleryDir: '',
        texturesDir: '',
        videosDir: result.root
      };
      this.renderFiles(result.files);
      this.callbacks.status.set('视频作品', `${result.files.length} 个视频`, '');
    } catch (error) {
      this.callbacks.toast(`读取视频作品失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private renderFiles(files: LibraryFile[]): void {
    this.currentFiles = files;
    const query = this.searchQuery.trim().toLowerCase();
    const filtered = query
      ? files.filter((file) => file.name.toLowerCase().includes(query) || file.relative.toLowerCase().includes(query) || this.marks.get(file.path)?.toLowerCase().includes(query))
      : files;

    this.grid.innerHTML = '';
    this.empty.classList.toggle('hidden', filtered.length > 0);
    this.empty.textContent = query
      ? '没有匹配的内容'
      : this.mode === 'gallery'
        ? '还没有截图记录。完成一次截图后会自动出现在这里。'
        : this.mode === 'textures'
          ? '还没有贴图。点「导入贴图」，或直接把图片 / 整个文件夹拖进这里。'
          : this.mode === 'models'
            ? '还没有模型记录。点「导入模型」，或把 FBX / 整个文件夹拖进这里。'
            : '还没有视频作品。点「上传视频」把视频放进作品区。';
    if (this.mode === 'videos') {
      for (const file of filtered) {
        this.grid.append(this.createVideoCard(file));
      }
    } else if (this.mode === 'models') {
      for (const file of filtered) {
        this.grid.append(this.createModelCard(file));
      }
    } else {
      for (const file of filtered) {
        this.grid.append(this.createFileCard(file));
      }
    }
    this.grid.querySelectorAll<HTMLElement>('[data-file-path]').forEach(card=>{
      const mark=this.marks.get(card.dataset.filePath!);
      if(mark){card.title+=' · '+mark;const badge=card.querySelector('.asset-badge');if(badge&&mark.includes('★'))badge.prepend('★ ')}
    });
    this.updateCount(filtered.length, files.length, Boolean(query));
    this.scheduleLayout();
  }

  private updateCount(filtered: number, total: number, searching: boolean): void {
    const unit = this.mode === 'gallery' ? '张截图' : this.mode === 'videos' ? '个视频' : this.mode === 'models' ? '个模型' : '张贴图';
    if (searching) {
      this.count.textContent = `${filtered} / ${total} ${unit}`;
    } else if (this.mode === 'gallery' || this.mode === 'videos') {
      this.count.textContent = `${total} ${unit}`;
    } else {
      this.count.textContent = `${total} ${unit} · ${this.folderCount} 个文件夹`;
    }
  }

  private createFileCard(file: LibraryFile): HTMLElement {
    const card = document.createElement('article');
    card.className = 'asset-card';
    card.dataset.filePath = file.path;
    card.dataset.aspect = '1.6';
    card.title = this.mode === 'textures'
      ? '单击选择；双击放大预览；长按左键框选；右键编辑 / 删除 / 迁移'
      : '单击选择；双击放大预览；长按左键框选；右键编辑 / 删除';

    const thumb = document.createElement('div');
    thumb.className = 'asset-thumb';

    const ext = file.name.split('.').pop()?.toUpperCase() ?? 'IMG';
    const badge = document.createElement('span');
    badge.className = 'asset-badge';
    badge.textContent = ext;
    thumb.append(badge);

    if (file.thumbnail) {
      const image = document.createElement('img');
      image.src = file.thumbnail;
      image.alt = file.name;
      image.draggable = false;
      image.loading = 'lazy';
      image.addEventListener('load', () => {
        if (image.naturalWidth > 0 && image.naturalHeight > 0) {
          card.dataset.aspect = String(image.naturalWidth / image.naturalHeight);
          this.scheduleLayout();
        }
      });
      thumb.append(image);
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'asset-placeholder';
      placeholder.textContent = ext;
      thumb.append(placeholder);
    }

    const actions = document.createElement('div');
    actions.className = 'asset-actions';
    for (const [action, label] of [['open', '打开'], ['show', '定位'], ['delete', '删除']] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.fileAction = action;
      button.textContent = label;
      if (action === 'delete') button.className = 'danger';
      actions.append(button);
    }
    thumb.append(actions);

    const name = document.createElement('div');
    name.className = 'asset-name';
    name.textContent = file.name;
    name.title = `${file.relative} · ${formatTime(file.mtime)} · ${formatBytes(file.size)}`;

    card.append(thumb, name);
    return card;
  }

  private createModelCard(file: LibraryFile): HTMLElement {
    const card = document.createElement('article');
    card.className = 'asset-card model-card';
    card.dataset.filePath = file.path;
    card.dataset.aspect = '1.5';
    card.title = '单击选择；双击打开模型；右键迁移 / 删除';

    const thumb = document.createElement('div');
    thumb.className = 'asset-thumb model-thumb';

    const badge = document.createElement('span');
    badge.className = 'asset-badge';
    badge.textContent = 'FBX';
    thumb.append(badge);

    const placeholder = document.createElement('div');
    placeholder.className = 'asset-placeholder model-placeholder';
    placeholder.innerHTML = MODEL_ICON;
    thumb.append(placeholder);

    const actions = document.createElement('div');
    actions.className = 'asset-actions';
    for (const [action, label] of [['open', '打开'], ['show', '定位'], ['delete', '删除']] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.fileAction = action;
      button.textContent = label;
      if (action === 'delete') button.className = 'danger';
      actions.append(button);
    }
    thumb.append(actions);

    const name = document.createElement('div');
    name.className = 'asset-name';
    name.textContent = file.name;
    name.title = `${file.relative} · ${formatTime(file.mtime)} · ${formatBytes(file.size)}`;

    const meta = document.createElement('div');
    meta.className = 'model-card-meta';
    meta.textContent = `${formatBytes(file.size)} · ${formatTime(file.mtime)}`;

    card.append(thumb, name, meta);
    return card;
  }

  private createVideoCard(file: LibraryFile): HTMLElement {
    const card = document.createElement('article');
    card.className = 'video-card';
    card.dataset.videoPath = file.path;

    const thumb = document.createElement('div');
    thumb.className = 'video-card-thumb';

    const preview = document.createElement('video');
    preview.src = `${window.nyxel.library.mediaUrl(file.path)}#t=0.5`;
    preview.preload = 'metadata';
    preview.muted = true;
    preview.playsInline = true;
    preview.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(preview.duration) && preview.duration > 0.8) {
        preview.currentTime = Math.min(0.8, preview.duration / 3);
      }
    });
    thumb.append(preview);

    const date = document.createElement('span');
    date.className = 'video-date-badge';
    const dateText = new Date(file.mtime);
    const pad = (value: number) => String(value).padStart(2, '0');
    date.innerHTML = CALENDAR_ICON;
    date.append(document.createTextNode(`${dateText.getFullYear()}-${pad(dateText.getMonth() + 1)}-${pad(dateText.getDate())}`));
    date.title = `上传于 ${formatTime(file.mtime)}`;
    thumb.append(date);

    const play = document.createElement('span');
    play.className = 'video-play-badge';
    play.innerHTML = PLAY_ICON;
    thumb.append(play);

    const actions = document.createElement('div');
    actions.className = 'asset-actions video-actions';
    for (const [action, label] of [['play', '播放'], ['show', '定位'], ['delete', '删除']] as const) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.videoAction = action;
      button.textContent = label;
      if (action === 'delete') button.className = 'danger';
      actions.append(button);
    }
    thumb.append(actions);

    const name = document.createElement('div');
    name.className = 'asset-name video-name';
    name.textContent = file.name;
    name.title = file.relative;

    const meta = document.createElement('div');
    meta.className = 'video-card-meta';
    const ext = file.name.split('.').pop()?.toUpperCase() ?? 'VIDEO';
    meta.textContent = `${ext} · ${formatBytes(file.size)} · 上传于 ${formatTime(file.mtime)}`;

    card.append(thumb, name, meta);
    return card;
  }

  private scheduleLayout(): void {
    if (this.mode === 'videos' || this.layoutQueued) return;
    this.layoutQueued = true;
    requestAnimationFrame(() => {
      this.layoutQueued = false;
      this.layoutAssets();
    });
  }

  private layoutAssets(): void {
    const cards = Array.from(this.grid.querySelectorAll<HTMLElement>('.asset-card'));
    if (!cards.length) return;
    const width = this.grid.clientWidth;
    if (width < 80) return;

    const gap = 8;
    const targetHeight = this.thumbHeight;
    const rows: HTMLElement[][] = [];
    let row: HTMLElement[] = [];
    let ratioSum = 0;

    for (const card of cards) {
      const ratio = Math.max(0.2, Number(card.dataset.aspect) || 1.6);
      if (row.length && (ratioSum + ratio) * targetHeight + row.length * gap > width) {
        rows.push(row);
        row = [];
        ratioSum = 0;
      }
      row.push(card);
      ratioSum += ratio;
    }
    if (row.length) rows.push(row);

    this.grid.innerHTML = '';
    rows.forEach((items, rowIndex) => {
      const sum = items.reduce((total, card) => total + Math.max(0.2, Number(card.dataset.aspect) || 1.6), 0);
      const available = Math.max(40, width - (items.length - 1) * gap);
      const isLast = rowIndex === rows.length - 1;
      let height = available / Math.max(0.2, sum);
      if (isLast) height = Math.min(height, targetHeight);
      const maxHeight = Math.max(180, Math.min(420, targetHeight * 2.2));
      height = Math.max(Math.min(62, targetHeight), Math.min(height, maxHeight));

      const rowElement = document.createElement('div');
      rowElement.className = 'asset-row';
      for (const card of items) {
        const ratio = Math.max(0.2, Number(card.dataset.aspect) || 1.6);
        card.style.width = `${Math.max(42, Math.round(ratio * height))}px`;
        card.style.setProperty('--thumb-h', `${Math.round(height)}px`);
        rowElement.append(card);
      }
      this.grid.append(rowElement);
    });
  }

  private renderFolders(folders: LibraryFolder[], total: number): void {
    if (!this.folderList) return;
    this.folderList.innerHTML = '';
    const visibleFolders = folders.filter((folder) => {
      const parts = folder.relative.split('/').filter(Boolean);
      for (let index = 1; index < parts.length; index += 1) {
        if (this.collapsedFolders.has(parts.slice(0, index).join('/'))) return false;
      }
      return true;
    });
    for (const folder of visibleFolders) {
      const row = document.createElement('div');
      row.className = 'folder-row folder-tree-row';
      row.dataset.folder = folder.relative;
      row.dataset.depth = String(folder.depth);
      row.setAttribute('role', 'button');
      row.tabIndex = 0;
      row.draggable = true;

      for (let index = 0; index < folder.depth; index += 1) {
        const guide = document.createElement('span');
        guide.className = 'folder-guide';
        if (index === folder.depth - 1) guide.classList.add('elbow');
        row.append(guide);
      }

      const hasChildren = folders.some((item) => item.relative.startsWith(`${folder.relative}/`));
      if (hasChildren) {
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'folder-toggle';
        toggle.dataset.folderToggle = folder.relative;
        toggle.title = this.collapsedFolders.has(folder.relative) ? '展开子文件夹' : '收缩子文件夹';
        toggle.textContent = this.collapsedFolders.has(folder.relative) ? '▸' : '▾';
        row.append(toggle);
      } else {
        const spacer = document.createElement('span');
        spacer.className = 'folder-toggle folder-toggle-empty';
        row.append(spacer);
      }

      const icon = document.createElement('span');
      icon.className = 'folder-icon';
      if (folder.color) {
        icon.classList.add('colored');
        icon.style.color = folder.color;
      }
      icon.innerHTML = FOLDER_ICON;

      const label = document.createElement('span');
      label.className = 'folder-label';
      label.textContent = folder.name;
      label.title = folder.relative;

      const count = document.createElement('span');
      count.className = 'folder-count';
      count.textContent = String(folder.count);

      const colorButton = document.createElement('button');
      colorButton.type = 'button';
      colorButton.className = 'folder-color-button';
      colorButton.dataset.folderColor = folder.relative;
      colorButton.title = '文件夹图标颜色';
      colorButton.innerHTML = '<span></span>';

      row.append(icon, label, count, colorButton);
      this.bindFolderRow(row, folder.relative);
      this.bindFolderDragTarget(row);
      this.folderList.append(row);
    }
    const allCount = this.element.querySelector('#all-count') as HTMLElement | null;
    if (allCount) allCount.textContent = String(total);
  }

  private bindFolderRow(row: HTMLElement, relative: string): void {
    row.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      if (target.closest('[data-folder-color]')) return;
      this.currentFolder = relative;
      this.updateFolderActive();
      void this.load();
    });
    row.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        this.currentFolder = relative;
        this.updateFolderActive();
        void this.load();
      }
    });
    row.addEventListener('dragstart', (event) => {
      this.dragFolder = relative;
      row.classList.add('dragging');
      event.dataTransfer?.setData('text/plain', relative);
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
    });
    row.addEventListener('dragend', () => {
      this.dragFolder = '';
      row.classList.remove('dragging');
      this.element.querySelectorAll('.folder-drop-target').forEach((node) => node.classList.remove('folder-drop-target'));
    });
    const colorButton = row.querySelector<HTMLElement>('[data-folder-color]');
    colorButton?.addEventListener('click', (event) => {
      event.stopPropagation();
      event.preventDefault();
      this.openColorPop(colorButton.dataset.folderColor ?? '', colorButton);
    });
  }

  private bindFolderDragTarget(row: HTMLElement): void {
    row.addEventListener('dragover', (event) => {
      if (!this.dragFolder) return;
      const target = row.dataset.folder ?? '';
      if (target === this.dragFolder) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      row.classList.add('folder-drop-target');
    });
    row.addEventListener('dragleave', (event) => {
      if (row.contains(event.relatedTarget as Node | null)) return;
      row.classList.remove('folder-drop-target');
    });
    row.addEventListener('drop', (event) => {
      if (!this.dragFolder) return;
      event.preventDefault();
      event.stopPropagation();
      row.classList.remove('folder-drop-target');
      const source = this.dragFolder || event.dataTransfer?.getData('text/plain') || '';
      const target = row.dataset.folder ?? '';
      if (!source || source === target) return;
      void this.moveFolder(source, target);
    });
  }

  private async moveFolder(source: string, targetParent: string): Promise<void> {
    try {
      const result = this.mode === 'models'
        ? await window.nyxel.library.moveModelFolder(source, targetParent)
        : await window.nyxel.library.moveFolder(source, targetParent);
      if (!result.ok) {
        this.callbacks.toast(`移动失败：${result.error ?? '未知错误'}`, 'error');
        return;
      }
      this.callbacks.toast('文件夹已移动', 'success');
      if (this.currentFolder === source) {
        this.currentFolder = result.path ?? targetParent;
      } else if (this.currentFolder.startsWith(`${source}/`)) {
        this.currentFolder = `${result.path ?? targetParent}${this.currentFolder.slice(source.length)}`;
      }
      await this.load();
    } catch (error) {
      this.callbacks.toast(`移动失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private showFolderContext(row: HTMLElement, x: number, y: number): void {
    const folder = row.dataset.folder ?? '';
    const items: Array<{ label: string; danger?: boolean; action: () => void }> = [];
    if (folder) {
      items.push(
        { label: '打开', action: () => { this.currentFolder = folder; this.updateFolderActive(); void this.load(); } },
        { label: '迁移到…', action: () => this.openMoveFolderModal(folder) },
        { label: '图标颜色', action: () => this.openColorPopAt(folder, x, y) },
        { label: this.mode === 'models' ? '打开模型库' : '打开本地资源库', action: () => void this.openRoot() },
        {
          label: '在资源管理器中显示',
          action: () => {
            if (this.mode === 'models') void window.nyxel.library.showModelFolder(folder);
            else void window.nyxel.library.showFolder(folder);
          }
        },
        { label: '删除文件夹', danger: true, action: () => void this.deleteFolder(folder) }
      );
    } else {
      items.push({ label: this.mode === 'models' ? '打开模型库' : '打开本地资源库', action: () => void this.openRoot() });
    }
    this.openContextMenu(x, y, items);
  }

  private showVideoContext(card: HTMLElement, x: number, y: number): void {
    const filePath = card.dataset.videoPath ?? '';
    if (!filePath) return;
    this.openContextMenu(x, y, [
      { label: '播放', action: () => this.openPlayer(card) },
      { label: '迁移到文件夹…', action: () => void this.migrateVideo(filePath) },
      { label: '在文件夹中显示', action: () => void window.nyxel.app.showItemInFolder(filePath) },
      { label: '打开本地资源库', action: () => void this.openRoot() },
      { label: '删除视频', danger: true, action: () => void this.deleteFile(filePath) }
    ]);
  }

  private showFileContext(card: HTMLElement, x: number, y: number): void {
    const filePath = card.dataset.filePath ?? '';
    if (!filePath) return;
    const paths = this.selectedPaths.has(filePath) && this.selectedPaths.size
      ? [...this.selectedPaths]
      : [filePath];
    const multiple = paths.length > 1;
    const isModels = this.mode === 'models';
    const items: Array<{ label: string; danger?: boolean; action: () => void }> = [
      {
        label: isModels ? (multiple ? '打开第一个模型' : '打开模型') : (multiple ? '编辑第一张' : '编辑'),
        action: () => {
          if (isModels) void this.callbacks.openModelPath(paths[0]);
          else void this.callbacks.openTexturePath(paths[0]);
        }
      }
    ];
    if (!multiple) {
      items.push({
        label: '在文件夹中显示',
        action: () => void window.nyxel.app.showItemInFolder(paths[0])
      });
    }
    if (this.mode === 'textures' || isModels) {
      items.push({
        label: '迁移到文件夹…',
        action: () => this.openImageMoveModal(paths)
      });
    }
    items.push({
      label: multiple ? `删除选中（${paths.length}）` : (isModels ? '删除模型' : '删除文件'),
      danger: true,
      action: () => void this.deleteSelected(paths)
    });
    items.push({ label: isModels ? '打开模型库' : '打开本地资源库', action: () => void this.openRoot() });
    if (this.selectedPaths.size) {
      items.push({ label: '取消选择', action: () => this.applySelection(new Set()) });
    }
    this.openContextMenu(x, y, items);
  }

  private async deleteSelected(paths: string[]): Promise<void> {
    const unique = [...new Set(paths)];
    if (!unique.length) return;
    const name = unique[0].split(/[\\/]/).pop() ?? '这个文件';
    const message = unique.length === 1
      ? `将「${name}」移到回收站？`
      : `将选中的 ${unique.length} 个文件移到回收站？`;
    if (!window.confirm(message)) return;
    let deleted = 0;
    let firstError = '';
    for (const filePath of unique) {
      try {
        const result = await window.nyxel.library.delete(filePath);
        if (result.ok) deleted += 1;
        else firstError = result.error ?? '未知错误';
      } catch (error) {
        firstError = error instanceof Error ? error.message : String(error);
      }
    }
    if (deleted) {
      this.applySelection(new Set());
      this.callbacks.toast(`已将 ${deleted} 个文件移到回收站`, 'success');
      await this.load();
    }
    if (firstError) this.callbacks.toast(`部分文件删除失败：${firstError}`, 'error');
  }

  private openImageMoveModal(paths: string[]): void {
    if (!this.moveModal || !this.moveTarget) return;
    const isModels = this.mode === 'models';
    this.moveSource = '';
    this.moveImagePaths = [...new Set(paths)];
    const title = this.moveModal.querySelector('.move-modal-card h3');
    if (title) title.textContent = isModels ? '迁移模型' : '迁移图片';
    const desc = this.moveModal.querySelector('#move-desc');
    if (desc) {
      desc.textContent = isModels
        ? `把选中的 ${this.moveImagePaths.length} 个模型移动到：`
        : `把选中的 ${this.moveImagePaths.length} 张图片移动到：`;
    }
    this.moveTarget.innerHTML = '';
    const rootOption = document.createElement('option');
    rootOption.value = '';
    rootOption.textContent = isModels ? '全部模型（根目录）' : '全部贴图（根目录）';
    this.moveTarget.append(rootOption);
    this.element.querySelectorAll<HTMLElement>('.folder-row[data-folder]').forEach((row) => {
      const value = row.dataset.folder ?? '';
      if (!value) return;
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value.split('/').join(' / ');
      this.moveTarget?.append(option);
    });
    if (this.currentFolder) this.moveTarget.value = this.currentFolder;
    if (this.moveError) this.moveError.textContent = '';
    this.moveModal.classList.remove('hidden');
  }

  private async moveImagesToFolder(paths: string[], folder: string): Promise<void> {
    let moved = 0;
    let skipped = 0;
    let firstError = '';
    const isModels = this.mode === 'models';
    for (const filePath of paths) {
      try {
        const result = isModels
          ? await window.nyxel.library.moveModel(filePath, folder)
          : await window.nyxel.library.moveImage(filePath, folder);
        if (!result.ok) firstError = result.error ?? '未知错误';
        else if (result.moved) moved += 1;
        else skipped += 1;
      } catch (error) {
        firstError = error instanceof Error ? error.message : String(error);
      }
    }
    if (moved) {
      this.applySelection(new Set());
      this.callbacks.toast(isModels ? `已迁移 ${moved} 个模型` : `已迁移 ${moved} 张图片`, 'success');
      await this.load();
    } else if (skipped) {
      this.callbacks.toast(isModels ? '所选模型已经在目标文件夹' : '所选图片已经在目标文件夹', 'info');
    }
    if (firstError) this.callbacks.toast(isModels ? `部分模型迁移失败：${firstError}` : `部分图片迁移失败：${firstError}`, 'error');
  }

  private openContextMenu(
    x: number,
    y: number,
    items: Array<{ label: string; danger?: boolean; action: () => void }>
  ): void {
    this.contextActions.clear();
    this.contextMenu.innerHTML = '';
    items.forEach((item, index) => {
      const key = String(index);
      this.contextActions.set(key, item.action);
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.contextAction = key;
      button.textContent = item.label;
      if (item.danger) button.classList.add('danger');
      this.contextMenu.append(button);
    });
    this.contextMenu.classList.remove('hidden');
    const rect = this.contextMenu.getBoundingClientRect();
    this.contextMenu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - rect.width - 8))}px`;
    this.contextMenu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - rect.height - 8))}px`;
  }

  private hideContextMenu(): void {
    this.contextMenu?.classList.add('hidden');
    this.contextActions.clear();
  }

  private openMoveFolderModal(source: string): void {
    if (!this.moveModal || !this.moveTarget) return;
    this.moveSource = source;
    this.moveImagePaths = [];
    const title = this.moveModal.querySelector('.move-modal-card h3');
    if (title) title.textContent = '迁移文件夹';
    const desc = this.moveModal.querySelector('#move-desc');
    if (desc) desc.textContent = `把「${source.split('/').pop() ?? source}」移动到：`;
    this.moveTarget.innerHTML = '';
    const rootOption = document.createElement('option');
    rootOption.value = '';
    rootOption.textContent = this.mode === 'models' ? '全部模型（根目录）' : '全部贴图（根目录）';
    this.moveTarget.append(rootOption);
    this.element.querySelectorAll<HTMLElement>('.folder-row[data-folder]').forEach((row) => {
      const value = row.dataset.folder ?? '';
      if (!value) return;
      if (value === source || value.startsWith(`${source}/`)) return;
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value.split('/').join(' / ');
      this.moveTarget?.append(option);
    });
    if (this.moveError) this.moveError.textContent = '';
    this.moveModal.classList.remove('hidden');
  }

  private closeMoveModal(): void {
    this.moveModal?.classList.add('hidden');
    if (this.moveError) this.moveError.textContent = '';
    this.moveSource = '';
    this.moveImagePaths = [];
  }

  private async confirmMoveFolder(): Promise<void> {
    if (!this.moveTarget) return;
    const target = this.moveTarget.value;
    const source = this.moveSource;
    const imagePaths = this.moveImagePaths;
    this.closeMoveModal();
    if (imagePaths.length) {
      await this.moveImagesToFolder(imagePaths, target);
      return;
    }
    if (!source) return;
    await this.moveFolder(source, target);
  }

  private async deleteFolder(folder: string): Promise<void> {
    const name = folder.split('/').pop() ?? folder;
    if (!window.confirm(`将文件夹「${name}」及其中所有文件移到回收站？`)) return;
    try {
      const result = this.mode === 'models'
        ? await window.nyxel.library.deleteModelFolder(folder)
        : await window.nyxel.library.deleteFolder(folder);
      if (!result.ok) {
        this.callbacks.toast(`删除失败：${result.error ?? '未知错误'}`, 'error');
        return;
      }
      if (this.currentFolder === folder || this.currentFolder.startsWith(`${folder}/`)) {
        this.currentFolder = '';
      }
      this.callbacks.toast('文件夹已移到回收站', 'success');
      await this.load();
    } catch (error) {
      this.callbacks.toast(`删除失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private async migrateVideo(filePath: string): Promise<void> {
    const destination = await window.nyxel.dialog.openDirectory();
    if (!destination) return;
    try {
      const result = await window.nyxel.library.moveVideo(filePath, destination);
      if (!result.ok) {
        this.callbacks.toast(`迁移失败：${result.error ?? '未知错误'}`, 'error');
        return;
      }
      if (this.playerPath === filePath) this.closePlayer();
      this.callbacks.toast(`视频已迁移到：${destination}`, 'success');
      await this.load();
    } catch (error) {
      this.callbacks.toast(`迁移失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private openColorPop(relative: string, anchor: HTMLElement): void {
    const rect = anchor.getBoundingClientRect();
    this.openColorPopAt(relative, rect.left - 8, rect.bottom + 6);
  }

  private openColorPopAt(relative: string, x: number, y: number): void {
    if (!this.colorPop) return;
    this.colorFolder = relative;
    this.colorPop.classList.remove('hidden');
    const popRect = this.colorPop.getBoundingClientRect();
    const left = Math.max(8, Math.min(x, window.innerWidth - popRect.width - 8));
    const top = Math.max(8, Math.min(y, window.innerHeight - popRect.height - 8));
    this.colorPop.style.left = `${left}px`;
    this.colorPop.style.top = `${top}px`;
  }

  private hideColorPop(): void {
    this.colorPop?.classList.add('hidden');
    this.colorFolder = '';
  }

  private async saveFolderColor(color: string | null): Promise<void> {
    if (!this.colorFolder) return;
    const folder = this.colorFolder;
    this.hideColorPop();
    try {
      const result = this.mode === 'models'
        ? await window.nyxel.library.setModelFolderColor(folder, color)
        : await window.nyxel.library.setFolderColor(folder, color);
      if (!result.ok) {
        this.callbacks.toast(`改色失败：${result.error ?? '未知错误'}`, 'error');
        return;
      }
      await this.load();
    } catch (error) {
      this.callbacks.toast(`改色失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private renderFolderPath(): void {
    if (!this.folderPath) return;
    const crumbs = this.folderPath.querySelector('.folder-path-crumbs');
    if (!crumbs) return;
    crumbs.innerHTML = '';
    const parts = this.currentFolder.split('/').filter(Boolean);
    const makeCrumb = (label: string, value: string, current: boolean): HTMLElement => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `path-crumb${current ? ' active' : ''}`;
      button.dataset.crumb = value;
      button.textContent = label;
      return button;
    };
    crumbs.append(makeCrumb(this.mode === 'models' ? '全部模型' : '全部贴图', '', parts.length === 0));
    parts.forEach((part, index) => {
      const separator = document.createElement('span');
      separator.className = 'path-sep';
      separator.textContent = '/';
      crumbs.append(separator);
      crumbs.append(makeCrumb(part, parts.slice(0, index + 1).join('/'), index === parts.length - 1));
    });
    this.element.querySelectorAll<HTMLButtonElement>('[data-action="up"]').forEach((button) => {
      button.disabled = parts.length === 0;
    });
  }

  private toggleFolder(relative: string): void {
    if (!relative) return;
    if (this.collapsedFolders.has(relative)) {
      this.collapsedFolders.delete(relative);
    } else {
      this.collapsedFolders.add(relative);
    }
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...this.collapsedFolders]));
    this.renderFolders(this.allFolders, this.folderTotal);
    this.updateFolderActive();
  }

  private updateFolderActive(): void {
    this.element.querySelectorAll<HTMLElement>('[data-folder]').forEach((row) => {
      row.classList.toggle('active', (row.dataset.folder ?? '') === this.currentFolder);
    });
  }

  private async navigateUp(): Promise<void> {
    if (!this.currentFolder) return;
    const parts = this.currentFolder.split('/').filter(Boolean);
    parts.pop();
    this.currentFolder = parts.join('/');
    this.updateFolderActive();
    await this.load();
  }

  private async openRoot(): Promise<void> {
    try {
      const target = this.mode === 'gallery'
        ? this.info?.galleryDir
        : this.mode === 'videos'
          ? this.info?.videosDir
          : this.mode === 'models'
            ? this.info?.modelsDir
            : this.info?.texturesDir;
      if (!target) {
        this.info = await window.nyxel.library.info();
      }
      const root = this.mode === 'gallery'
        ? this.info?.galleryDir
        : this.mode === 'videos'
          ? this.info?.videosDir
          : this.mode === 'models'
            ? this.info?.modelsDir
            : this.info?.texturesDir;
      if (!root) return;
      const error = await window.nyxel.app.openPath(root);
      if (error) this.callbacks.toast(`打开文件夹失败：${error}`, 'error');
    } catch (error) {
      this.callbacks.toast(`打开文件夹失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private openPlayer(card: HTMLElement): void {
    if (!this.player || !this.playerVideo) return;
    const filePath = card.dataset.videoPath ?? '';
    if (!filePath) return;
    const name = card.querySelector('.video-name')?.textContent ?? '视频作品';
    const meta = card.querySelector('.video-card-meta')?.textContent ?? '';
    this.playerPath = filePath;
    if (this.playerTitle) this.playerTitle.textContent = name;
    if (this.playerMeta) this.playerMeta.textContent = meta;
    const note = this.player.querySelector('#video-player-note');
    if (note) note.textContent = filePath;
    if (this.playerResolution) this.playerResolution.textContent = '';
    if (this.playerCurrentTime) this.playerCurrentTime.textContent = '0:00';
    if (this.playerDurationTime) this.playerDurationTime.textContent = '0:00';
    if (this.playerSeek) this.playerSeek.value = '0';
    if (this.playerPlayButton) this.playerPlayButton.textContent = '▶';
    this.playerSeeking = false;
    if (this.playerSeekFrame) {
      cancelAnimationFrame(this.playerSeekFrame);
      this.playerSeekFrame = 0;
    }
    this.resetPlayerZoom();
    this.playerVideo.src = window.nyxel.library.mediaUrl(filePath);
    this.player.classList.remove('hidden');
    void this.notebook?.setVideo(filePath, name);
    void this.playerVideo.play().catch(() => {
      // Autoplay may be blocked; the native controls remain available.
    });
  }

  private closePlayer(): void {
    if (!this.player || !this.playerVideo) return;
    this.playerVideo.pause();
    this.playerVideo.removeAttribute('src');
    this.playerVideo.load();
    this.player.classList.add('hidden');
    void this.notebook?.close();
    this.playerPath = '';
    this.playerSeeking = false;
    if (this.playerSeekFrame) {
      cancelAnimationFrame(this.playerSeekFrame);
      this.playerSeekFrame = 0;
    }
    if (this.playerPlayButton) this.playerPlayButton.textContent = '▶';
    this.resetPlayerZoom();
  }

  private resetPlayerZoom(): void {
    this.playerZoom = 1;
    this.playerOffsetX = 0;
    this.playerOffsetY = 0;
    this.playerPanning = false;
    this.applyPlayerZoom();
  }

  private zoomPlayer(factor: number): void {
    this.playerZoom = Math.max(0.25, Math.min(8, this.playerZoom * factor));
    if (this.playerZoom <= 1.001) {
      this.playerOffsetX = 0;
      this.playerOffsetY = 0;
    }
    this.applyPlayerZoom();
  }

  private zoomPlayerToNative(): void {
    if (!this.playerVideo || !this.playerStage) return;
    const width = this.playerVideo.videoWidth;
    const height = this.playerVideo.videoHeight;
    const stageWidth = this.playerStage.clientWidth;
    const stageHeight = this.playerStage.clientHeight;
    if (!width || !height || !stageWidth || !stageHeight) return;
    // The fitted content width inside an object-fit: contain video.
    const fitWidth = Math.min(stageWidth, stageHeight * (width / height));
    if (!fitWidth) return;
    this.playerZoom = Math.max(0.1, Math.min(8, width / fitWidth));
    this.playerOffsetX = 0;
    this.playerOffsetY = 0;
    this.applyPlayerZoom();
  }

  private formatMediaTime(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const total = Math.floor(seconds);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const pad = (value: number) => String(value).padStart(2, '0');
    return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${minutes}:${pad(secs)}`;
  }

  private syncPlayerTimeline(): void {
    if (!this.playerVideo) return;
    const duration = Number.isFinite(this.playerVideo.duration) ? this.playerVideo.duration : 0;
    if (!this.playerSeeking && this.playerSeek) {
      const ratio = duration > 0 ? Math.max(0, Math.min(1, this.playerVideo.currentTime / duration)) : 0;
      this.playerSeek.value = String(Math.round(ratio * 1000));
    }
    if (this.playerCurrentTime) this.playerCurrentTime.textContent = this.formatMediaTime(this.playerVideo.currentTime);
    if (this.playerDurationTime) this.playerDurationTime.textContent = this.formatMediaTime(duration);
  }

  private applyPlayerZoom(): void {
    if (!this.playerVideo || !this.playerZoomLabel) return;
    this.playerVideo.style.transform = `translate(${this.playerOffsetX}px, ${this.playerOffsetY}px) scale(${this.playerZoom})`;
    this.playerVideo.style.cursor = this.playerZoom > 1.01
      ? (this.playerPanning ? 'grabbing' : 'grab')
      : 'default';
    this.playerZoomLabel.textContent = this.playerZoom <= 1.001
      ? '适应'
      : `${Math.round(this.playerZoom * 100)}%`;
  }

  private async deleteFile(filePath: string): Promise<void> {
    const name = filePath.split(/[\\/]/).pop() ?? '这个文件';
    if (!window.confirm(`将「${name}」移到回收站？`)) return;
    try {
      const result = await window.nyxel.library.delete(filePath);
      if (result.ok) {
        if (this.playerPath === filePath) this.closePlayer();
        this.callbacks.toast('已移到回收站', 'success');
        await this.load();
      } else {
        this.callbacks.toast(`删除失败：${result.error ?? '未知错误'}`, 'error');
      }
    } catch (error) {
      this.callbacks.toast(`删除失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private openFolderModal(): void {
    if (!this.modal || !this.folderInput || !this.modalError) return;
    this.modalError.textContent = '';
    this.folderInput.value = '';
    this.modal.classList.remove('hidden');
    this.folderInput.focus();
  }

  private closeFolderModal(): void {
    this.modal?.classList.add('hidden');
    if (this.modalError) this.modalError.textContent = '';
  }

  private async createFolder(): Promise<void> {
    if (!this.folderInput || !this.modalError) return;
    const name = this.folderInput.value.trim();
    if (!name) {
      this.modalError.textContent = '请输入文件夹名称';
      return;
    }
    try {
      const result = this.mode === 'models'
        ? await window.nyxel.library.createModelFolder(this.currentFolder, name)
        : await window.nyxel.library.createFolder(this.currentFolder, name);
      if (!result.ok) {
        this.modalError.textContent = result.error ?? '创建失败';
        return;
      }
      this.closeFolderModal();
      this.callbacks.toast(`已创建文件夹：${name}`, 'success');
      this.currentFolder = result.path ?? this.currentFolder;
      await this.load();
    } catch (error) {
      this.modalError.textContent = error instanceof Error ? error.message : String(error);
    }
  }

  private async importFiles(): Promise<void> {
    try {
      const result = this.mode === 'models'
        ? await window.nyxel.library.importModels(this.currentFolder)
        : await window.nyxel.library.importTextures(this.currentFolder);
      if (result.cancelled) return;
      if (!result.ok) {
        this.callbacks.toast(`导入失败：${result.error ?? '未知错误'}`, 'error');
        return;
      }
      this.callbacks.toast(
        this.mode === 'models'
          ? `已导入 ${result.imported ?? 0} 个模型`
          : `已导入 ${result.imported ?? 0} 张贴图`,
        'success'
      );
      await this.load();
    } catch (error) {
      this.callbacks.toast(`导入失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private async importVideos(): Promise<void> {
    try {
      const result = await window.nyxel.library.importVideos();
      if (result.cancelled) return;
      if (!result.ok) {
        this.callbacks.toast(`上传失败：${result.error ?? '未知错误'}`, 'error');
        return;
      }
      this.callbacks.toast(`已上传 ${result.imported ?? 0} 个视频作品`, 'success');
      await this.load();
    } catch (error) {
      this.callbacks.toast(`上传失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }
}
