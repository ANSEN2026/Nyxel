import './styles.css';
import {palette} from './lib/studio';
import logoUrl from './assets/app-icon-face.png';
import { audioMonitor } from './lib/audio-monitor';
import { startTitleWave } from './lib/title-wave';
import type { AccountUser, AppInfo, RecentProject, Settings, StatusApi, ToastApi, ToastKind, ViewName } from './types';
import { AboutView } from './views/about';
import { AccountView } from './views/account';
import { AudioView } from './views/audio';
import { ColorView } from './views/color';
import { DownloadView } from './views/download';
import { DrawView } from './views/draw';
import { FilesView } from './views/files';
import { HomeView } from './views/home';
import { ModelView } from './views/model';
import { NotesView } from './views/notes';
import { PluginsView } from './views/plugins';
import { ReferenceView } from './views/reference';
import { SettingsView } from './views/settings';
import { setUndoHistoryLimit } from './lib/undo-history';
import { TextureView } from './views/texture';
import { VideoView } from './views/video';
import { basename, isImageFile, isModelFile } from './utils';

const appRoot = document.querySelector('#app') as HTMLElement;
appRoot.innerHTML = `
  <div class="shell">
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-head">
        <button class="logo-button" id="btn-account" type="button" title="登录 / 注册" aria-label="登录或注册账号">
          <img class="logo" src="${logoUrl}" alt="Texture map" draggable="false" />
          <span class="logo-status" id="logo-status" aria-hidden="true"></span>
          <span class="logo-tooltip" id="logo-tooltip">登录 / 注册</span>
        </button>
        <div class="sidebar-brand">
          <span class="sidebar-brand-name">Texture map</span>
          <span class="sidebar-brand-sub">材质与 3D 工作台</span>
        </div>
      </div>
      <button class="sidebar-toggle" id="btn-sidebar-toggle" type="button" title="收起侧栏" aria-label="收起侧栏" aria-expanded="true">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6.5-5.5 5.5 5.5 5.5"/></svg>
      </button>
      <nav class="nav">
        <button class="nav-button active" data-view="home" type="button">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.8 12 4l8 6.8"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5.5h4V20"/></svg>
          <span class="nav-label">首页</span>
          <span class="nav-tooltip">首页 Ctrl+0</span>
        </button>
        <button class="nav-button" id="finder" title="快速打开 Ctrl + K"><svg viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><span class="nav-label">快速打开</span><span class="nav-tooltip">Ctrl + K</span></button>
        <div class="nav-group">
          <div class="nav-section-title">创作</div>
          <button class="nav-button" data-view="texture" type="button">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4" width="17" height="16" rx="2.2"/><circle cx="8.3" cy="8.8" r="1.4"/><path d="m4.5 16.8 4.6-4.3 3.2 2.8 3-2.7 4.2 4"/></svg>
            <span class="nav-label">贴图</span>
            <span class="nav-tooltip">贴图 Ctrl+1</span>
          </button>
          <button class="nav-button" data-view="model" type="button">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.2 8.2 4.6v8.4L12 20.8l-8.2-4.6V7.8z"/><path d="m3.8 7.8 8.2 4.6 8.2-4.6M12 12.4v8.4"/></svg>
            <span class="nav-label">模型</span>
            <span class="nav-tooltip">模型 Ctrl+2</span>
          </button>
          <button class="nav-button" id="nav-resource" data-view="gallery" data-resource-nav type="button">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.4"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4"/></svg>
            <span class="nav-label">资源库</span>
            <span class="nav-tooltip">资源库 Ctrl+4</span>
          </button>
        </div>
        <div class="nav-group">
          <div class="nav-section-title">工具</div>
          <button class="nav-button" data-view="color" type="button">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6a8.4 8.4 0 1 0 0 16.8h1.2a1.9 1.9 0 0 0 0-3.8h-1.1a1.7 1.7 0 0 1 0-3.4h2.4a4.3 4.3 0 0 0 0-8.6z"/><circle cx="8.4" cy="9.8" r=".95" fill="currentColor" stroke="none"/><circle cx="10.4" cy="6.8" r=".95" fill="currentColor" stroke="none"/><circle cx="14.1" cy="7.5" r=".95" fill="currentColor" stroke="none"/></svg>
            <span class="nav-label">配色</span>
            <span class="nav-tooltip">配色 Ctrl+3</span>
          </button>
          <button class="nav-button" data-view="video" type="button">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.2"/><path d="m9 9 4 2.6-4 2.6z"/><path d="M16.8 9v4.2M15.6 12l1.2 1.2 1.2-1.2"/></svg>
            <span class="nav-label">视频压缩</span>
            <span class="nav-tooltip">视频压缩 Ctrl+6</span>
          </button>
          <button class="nav-button" data-view="download" type="button">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v11.8"/><path d="m7.4 10.7 4.6 4.6 4.6-4.6"/><path d="M4.5 20h15"/></svg>
            <span class="nav-label">下载</span>
            <span class="nav-tooltip">下载 Ctrl+9</span>
          </button>
        </div>
        <div class="nav-group nav-extensions" id="nav-extensions-group">
          <button class="nav-button nav-extensions-toggle" id="btn-nav-extensions" type="button" aria-expanded="false" title="展开扩展" aria-label="展开扩展">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 4.2 7.8 4-7.8 4-7.8-4z"/><path d="m4.2 12.2 7.8 4 7.8-4"/><path d="m4.2 16.2 7.8 4 7.8-4"/></svg>
            <span class="nav-label">扩展</span>
            <svg class="nav-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m8 10 4 4 4-4"/></svg>
            <span class="nav-tooltip">展开扩展</span>
          </button>
          <div class="nav-extensions-body" id="nav-extensions">
            <button class="nav-button" data-view="reference" type="button">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4" width="17" height="16" rx="2.2"/><circle cx="8.4" cy="9" r="1.5"/><path d="m4.5 17 4.7-4.4 3.2 2.9 3-2.8 4.1 4.3"/></svg>
              <span class="nav-label">参考图</span>
              <span class="nav-tooltip">参考图置顶</span>
            </button>
            <button class="nav-button" data-view="audio" type="button">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/></svg>
              <span class="nav-label">音频调节</span>
              <span class="nav-tooltip">音频调节</span>
            </button>
            <button class="nav-button" data-view="draw" type="button">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4.2 19.8 4-1 11-11a2.1 2.1 0 0 0-3-3l-11 11z"/><path d="m13.7 6.3 3.9 3.9M4.2 19.8l1-4"/></svg>
              <span class="nav-label">绘画</span>
              <span class="nav-tooltip">绘画 Ctrl+8</span>
            </button>
            <button class="nav-button" data-view="videos" type="button">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 9h17M7 5v4M17 5v4"/><path d="m10 12.2 4.2 2.4-4.2 2.4z"/></svg>
              <span class="nav-label">视频作品</span>
              <span class="nav-tooltip">视频作品 Ctrl+7</span>
            </button>
            <button class="nav-button" data-view="notes" type="button">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.2 3.8h8.2l3.8 3.8V20H6.2z"/><path d="M14.4 3.8v3.9h3.8M9 12h6M9 15.5h6"/></svg>
              <span class="nav-label">备忘录</span>
              <span class="nav-tooltip">备忘录 Ctrl+Shift+N</span>
            </button>
          </div>
        </div>
      </nav>
      <div class="sidebar-bottom">
        <button class="about-button" id="btn-about" type="button" title="关于我们" aria-label="关于我们">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2"/><path d="M12 11v6"/><circle cx="12" cy="7.7" r=".9" fill="currentColor" stroke="none"/></svg>
        </button>
        <div class="sidebar-footer">v1.0</div>
      </div>
    </aside>
    <div class="main">
      <header class="titlebar" id="titlebar">
        <canvas class="titlebar-wave" id="titlebar-wave" aria-hidden="true"></canvas>
        <div class="titlebar-title" id="titlebar-title">当前：<strong>首页</strong></div>
        <div class="titlebar-actions">
          <button id="btn-plugins" type="button" title="插件中心" aria-label="插件中心">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3.2v4.2M15 3.2v4.2"/><path d="M7.2 7.4h9.6v3.2a4.8 4.8 0 0 1-9.6 0z"/><path d="M12 15.4v5.4"/></svg>
          </button>
          <button id="btn-update" class="update-button" type="button" title="下载最新版本" aria-label="下载最新版本">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.2"/><path d="M12 16.2V7.8M8.6 11.2 12 7.8l3.4 3.4"/></svg>
          </button>
          <button id="btn-screenshot" type="button" title="截图（Ctrl+Alt+A）">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="6.5" r="2.4"/><circle cx="6" cy="17.5" r="2.4"/><path d="M8.2 7.6 20 18.5M8.2 16.4 20 5.5"/></svg>
          </button>
          <button id="btn-settings" type="button" title="设置（Ctrl+,）">⚙</button>
          <button id="btn-min" type="button" title="最小化">─</button>
          <button id="btn-max" type="button" title="最大化">□</button>
          <button id="btn-close" class="close" type="button" title="关闭">×</button>
        </div>
      </header>
      <section class="workspace" id="workspace"></section>
      <footer class="statusbar">
        <span class="status-dot"></span>
        <span class="status-file" id="status-file">就绪</span>
        <span class="status-info" id="status-info"></span>
        <span class="status-log" id="status-log"></span>
      </footer>
    </div>
  </div>
  <aside class="sponsor-card" id="sponsor-card" aria-label="赞助支持 Texture map" hidden>
    <button class="sponsor-close" type="button" data-sponsor-close aria-label="关闭赞助提示">×</button>
    <div class="sponsor-top">
      <span class="sponsor-avatar" aria-hidden="true">爱</span>
      <div class="sponsor-copy">
        <strong>喜欢 Texture map？</strong>
        <p>可以请开发者喝杯咖啡，支持它继续更新。</p>
      </div>
    </div>
    <a class="sponsor-cta" href="https://ifdian.net/a/nyxelstudio" target="_blank" rel="noreferrer">
      去爱发电支持 <span aria-hidden="true">↗</span>
    </a>
  </aside>
  <div class="close-prompt hidden" id="close-prompt" role="dialog" aria-modal="true" aria-labelledby="close-prompt-title">
    <div class="close-prompt-card">
      <h3 id="close-prompt-title">关闭 Texture map</h3>
      <p>要最小化到右下角通知区域，还是退出应用？</p>
      <label class="close-prompt-remember">
        <input id="close-remember" type="checkbox">
        记住我的选择
      </label>
      <div class="close-prompt-actions">
        <button type="button" data-close-choice="cancel">取消</button>
        <button type="button" class="primary" data-close-choice="tray">最小化到托盘</button>
        <button type="button" class="danger" data-close-choice="quit">退出应用</button>
      </div>
    </div>
  </div>
  <div class="toast-container" id="toast-container"></div>
`;

const workspace = document.querySelector('#workspace') as HTMLElement;
const titlebarTitle = document.querySelector('#titlebar-title') as HTMLElement;
const statusFile = document.querySelector('#status-file') as HTMLElement;
const statusInfo = document.querySelector('#status-info') as HTMLElement;
const statusLog = document.querySelector('#status-log') as HTMLElement;
const sidebarFooter = document.querySelector('.sidebar-footer') as HTMLElement | null;
const toastContainer = document.querySelector('#toast-container') as HTMLElement;
const sponsorCard = document.querySelector('#sponsor-card') as HTMLElement | null;
const updateButton = document.querySelector('#btn-update') as HTMLButtonElement | null;
const pluginsButton = document.querySelector('#btn-plugins') as HTMLButtonElement | null;
const titleWaveCanvas = document.querySelector('#titlebar-wave') as HTMLCanvasElement | null;
if (titleWaveCanvas) startTitleWave(titleWaveCanvas);

window.addEventListener('focus', () => {
  void syncAudioMonitor();
  void refreshPluginIndicator();
});
window.addEventListener('blur', () => {
  audioMonitor.stop();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) audioMonitor.stop();
  else void syncAudioMonitor();
});

let updateCheckInFlight = false;

function applyUpdateResult(result: { ok: boolean; hasUpdate?: boolean; latestVersion?: string }): void {
  if (!updateButton) return;
  if (result.ok && result.hasUpdate && result.latestVersion) {
    updateButton.classList.add('has-update');
    updateButton.title = `发现新版本 v${result.latestVersion}，点击前往 GitHub 下载`;
    updateButton.setAttribute('aria-label', `发现新版本 v${result.latestVersion}，前往 GitHub 下载`);
  } else {
    updateButton.classList.remove('has-update');
    updateButton.title = '下载最新版本';
    updateButton.setAttribute('aria-label', '下载最新版本');
  }
}

async function refreshUpdateIndicator(): Promise<void> {
  try {
    applyUpdateResult(await window.nyxel.update.check());
  } catch {
    // The download page can still be opened when the manifest is unavailable.
  }
}

async function openDownloadPage(): Promise<void> {
  if (!updateButton || updateCheckInFlight) return;
  updateCheckInFlight = true;
  updateButton.classList.add('checking');
  try {
    const result = await window.nyxel.update.check();
    applyUpdateResult(result);
    const url = result.downloadUrl || result.releaseUrl;
    if (!url) {
      toast('下载地址不可用', 'error');
      return;
    }
    window.open(url, '_blank');
    if (result.ok && result.hasUpdate && result.latestVersion) {
      toast(`发现新版本 v${result.latestVersion}，已打开 GitHub 下载页`, 'success');
    } else {
      toast('已打开 Texture map GitHub 下载页', 'success');
    }
  } catch {
    toast('无法打开下载页，请稍后重试', 'error');
  } finally {
    updateCheckInFlight = false;
    updateButton.classList.remove('checking');
  }
}

updateButton?.addEventListener('click', () => void openDownloadPage());

let pluginCheckInFlight = false;

async function refreshPluginIndicator(): Promise<void> {
  if (!pluginsButton || pluginCheckInFlight) return;
  pluginCheckInFlight = true;
  try {
    const available = async (task: () => Promise<{ available: boolean }>): Promise<boolean> => {
      try {
        return (await task()).available;
      } catch {
        return true;
      }
    };
    const [video, rife, realesrgan, upscayl] = await Promise.all([
      available(() => window.nyxel.video.status()),
      available(() => window.nyxel.video.rifeStatus()),
      available(() => window.nyxel.ai.status('realesrgan', 'realesrgan-x4plus-anime')),
      available(() => window.nyxel.ai.status('upscayl', 'ultrasharp-4x'))
    ]);
    const missing = !video || !rife || !realesrgan || !upscayl;
    pluginsButton.classList.toggle('has-missing', missing);
    pluginsButton.title = missing ? '插件中心 · 有组件未安装' : '插件中心';
    pluginsButton.setAttribute('aria-label', missing ? '插件中心，有组件未安装' : '插件中心');
  } finally {
    pluginCheckInFlight = false;
  }
}

window.setInterval(() => {
  if (!document.hidden && document.hasFocus()) void refreshPluginIndicator();
}, 5000);

const SPONSOR_VISIBLE_MS = 12_000;
let sponsorDismissTimer: number | null = null;
let sponsorCollapseTimer: number | null = null;

function clearSponsorTimers(): void {
  if (sponsorDismissTimer !== null) {
    window.clearTimeout(sponsorDismissTimer);
    sponsorDismissTimer = null;
  }
  if (sponsorCollapseTimer !== null) {
    window.clearTimeout(sponsorCollapseTimer);
    sponsorCollapseTimer = null;
  }
}

function scheduleSponsorDismiss(): void {
  if (sponsorDismissTimer !== null) window.clearTimeout(sponsorDismissTimer);
  sponsorDismissTimer = window.setTimeout(() => dismissSponsorCard(), SPONSOR_VISIBLE_MS);
}

function dismissSponsorCard(): void {
  if (!sponsorCard) return;
  clearSponsorTimers();
  sponsorCard.classList.remove('show');
  toastContainer.classList.remove('sponsor-offset');
  sponsorCollapseTimer = window.setTimeout(() => {
    if (!sponsorCard.classList.contains('show')) sponsorCard.hidden = true;
    sponsorCollapseTimer = null;
  }, 240);
}

function showSponsorCard(): void {
  if (!sponsorCard) return;
  clearSponsorTimers();
  sponsorCard.hidden = false;
  toastContainer.classList.add('sponsor-offset');
  void sponsorCard.offsetWidth;
  sponsorCard.classList.add('show');
  scheduleSponsorDismiss();
}

if (sponsorCard) {
  sponsorCard.querySelector('[data-sponsor-close]')?.addEventListener('click', (event) => {
    event.stopPropagation();
    dismissSponsorCard();
  });
  sponsorCard.addEventListener('pointerenter', () => {
    if (sponsorDismissTimer !== null) {
      window.clearTimeout(sponsorDismissTimer);
      sponsorDismissTimer = null;
    }
  });
  sponsorCard.addEventListener('pointerleave', () => {
    if (sponsorCard.classList.contains('show')) scheduleSponsorDismiss();
  });
  sponsorCard.addEventListener('focusin', () => {
    if (sponsorDismissTimer !== null) {
      window.clearTimeout(sponsorDismissTimer);
      sponsorDismissTimer = null;
    }
  });
  sponsorCard.addEventListener('focusout', (event) => {
    if (sponsorCard.classList.contains('show') && !sponsorCard.contains(event.relatedTarget as Node | null)) {
      scheduleSponsorDismiss();
    }
  });
}

type ResourceTab = 'gallery' | 'textures' | 'models';

const RESOURCE_VIEWS = new Set<ViewName>(['gallery', 'textures', 'models']);
const RESOURCE_TAB_KEY = 'nyxel.resource.tab';

function isResourceView(view: ViewName): view is ResourceTab {
  return RESOURCE_VIEWS.has(view);
}

function readResourceTab(): ResourceTab {
  try {
    const saved = localStorage.getItem(RESOURCE_TAB_KEY);
    if (saved === 'gallery' || saved === 'textures' || saved === 'models') return saved;
  } catch {
    // ignore storage failures
  }
  return 'gallery';
}

let settings: Settings;
let appInfo: AppInfo;
let currentView: ViewName = 'home';
let viewAnimationReady = false;
let resourceTab: ResourceTab = readResourceTab();
let resourceShell: HTMLElement | null = null;
let homeView: HomeView;
let textureView: TextureView;
let modelView: ModelView;
let colorView: ColorView;
let galleryView: FilesView;
let texturesView: FilesView;
let modelsView: FilesView;
let videoView: VideoView;
let videosView: FilesView;
let drawView: DrawView;
let downloadView: DownloadView;
let notesView: NotesView;
let audioView: AudioView;
let pluginsView: PluginsView;
let referenceView: ReferenceView;
let settingsView: SettingsView;
let aboutView: AboutView;
let accountView: AccountView;

function toast(message: string, kind: ToastKind = 'info'): void {
  const node = document.createElement('div');
  node.className = `toast ${kind}`;
  node.textContent = message;
  toastContainer.append(node);
  window.setTimeout(() => node.remove(), 4200);
}

const status: StatusApi = {
  set(file?: string, info?: string, log?: string) {
    if (file !== undefined) statusFile.textContent = file || '就绪';
    if (info !== undefined) statusInfo.textContent = info;
    if (log !== undefined) statusLog.textContent = log;
  }
};

function updateTitle(label: string, file?: string): void {
  titlebarTitle.innerHTML = `当前：<strong>${label}</strong>${file ? ` · ${file}` : ''}`;
}

function resolveTimeTheme(): 'light' | 'dark' {
  const hour = new Date().getHours();
  return hour >= 7 && hour < 19 ? 'light' : 'dark';
}

function applyTheme(theme: Settings['theme']): void {
  const resolved = theme === 'system'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : theme === 'time'
      ? resolveTimeTheme()
      : theme;
  document.documentElement.dataset.theme = resolved;
}

function applyAccountIndicator(user: AccountUser | null): void {
  const button = document.querySelector('#btn-account') as HTMLButtonElement | null;
  const tooltip = document.querySelector('#logo-tooltip') as HTMLElement | null;
  const signedIn = Boolean(user);
  button?.classList.toggle('signed-in', signedIn);
  if (button) {
    button.title = user ? `账号：${user.displayName}` : '登录 / 注册';
    button.setAttribute('aria-label', user ? `账号：${user.displayName}` : '登录或注册账号');
  }
  if (tooltip) tooltip.textContent = user ? user.displayName : '登录 / 注册';
}

let audioVisualizerEnabled = false;

async function syncAudioMonitor(notify = false): Promise<void> {
  const shouldRun = audioVisualizerEnabled && !document.hidden && document.hasFocus();
  if (!shouldRun) {
    audioMonitor.stop();
    return;
  }
  if (audioMonitor.isActive) return;
  try {
    await audioMonitor.start();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn('audio monitor unavailable', message);
    if (notify) toast(`系统音频监听未启动：${message}`, 'error');
    return;
  }
  // Focus can be lost while the stream is opening; release it immediately.
  if (!audioVisualizerEnabled || document.hidden || !document.hasFocus()) {
    audioMonitor.stop();
  }
}

async function applyAudioMonitor(enabled: boolean, notify = false): Promise<void> {
  audioVisualizerEnabled = enabled;
  titleWaveCanvas?.classList.toggle('hidden', !enabled);
  await syncAudioMonitor(notify);
}

async function saveSettings(next: Settings): Promise<void> {
  const previousHotkey = settings?.screenshotHotkey;
  const previousTheme = settings?.theme;
  const previousAudio = settings?.audioVisualizer;
  settings = await window.nyxel.settings.save(next);
  setUndoHistoryLimit(settings.undoHistoryLimit);
  if (settings.theme !== previousTheme) applyTheme(settings.theme);
  if (settings.audioVisualizer !== previousAudio) {
    void applyAudioMonitor(settings.audioVisualizer, true);
  }
  if (settings.screenshotHotkey !== previousHotkey) {
    const result = await window.nyxel.screenshot.setHotkey(settings.screenshotHotkey);
    if (!result.ok) toast(`截图热键 ${settings.screenshotHotkey} 注册失败`, 'error');
  }
}

function addRecent(type: 'texture' | 'model', path: string, name: string): void {
  if (!path) return;
  const next: RecentProject[] = [
    { type, path, name, time: Date.now() },
    ...(settings.recentProjects ?? []).filter((item) => !(item.type === type && item.path === path))
  ].slice(0, 8);
  settings = { ...settings, recentProjects: next };
  void window.nyxel.settings.save(settings);
  homeView.renderRecent(settings.recentProjects);
}

const callbacks = {
  openTexturePath: async (path: string) => {
    await openTexturePath(path);
  },
  openModelPath: async (path: string) => {
    await openModelPath(path);
  },
  renameTextureTitle: (name: string) => updateTitle('贴图', name),
  renameModelTitle: (name: string) => updateTitle('模型', name),
  pushRecent: addRecent,
  openPlugins: () => showView('plugins'),
  toast,
  status
};

async function openTexturePath(path: string): Promise<void> {
  showView('texture');
  updateTitle('贴图', basename(path));
  await textureView.loadPath(path);
}

async function openModelPath(path: string): Promise<void> {
  showView('model');
  updateTitle('模型', basename(path));
  await modelView.loadPath(path);
}

async function openTextureFile(file: File): Promise<void> {
  showView('texture');
  updateTitle('贴图', file.name);
  await textureView.loadFile(file);
  const path = (file as File & { path?: string }).path;
  if (path) addRecent('texture', path, file.name);
}

async function openModelFile(file: File): Promise<void> {
  showView('model');
  updateTitle('模型', file.name);
  await modelView.loadFile(file);
  const path = (file as File & { path?: string }).path;
  if (path) addRecent('model', path, file.name);
}

async function openColorPath(path: string): Promise<void> {
  showView('color');
  updateTitle('配色', basename(path));
  await colorView.loadPath(path);
}

async function openColorFile(file: File): Promise<void> {
  showView('color');
  updateTitle('配色', file.name);
  await colorView.loadFile(file);
}

async function openVideoPath(path: string): Promise<void> {
  showView('video');
  updateTitle('视频压缩', basename(path));
  await videoView.loadPath(path);
}

async function openAudioPath(path: string): Promise<void> {
  showView('audio');
  updateTitle('音频调节', basename(path));
  await audioView.loadPath(path);
}

function showView(view: ViewName): void {
  if (currentView === 'texture') textureView.deactivate();
  if (currentView === 'model') modelView.deactivate();
  if (currentView === 'color') colorView.deactivate();
  if (currentView === 'gallery') galleryView.deactivate();
  if (currentView === 'textures') texturesView.deactivate();
  if (currentView === 'models') modelsView.deactivate();
  if (currentView === 'video') videoView.deactivate();
  if (currentView === 'videos') videosView.deactivate();
  if (currentView === 'draw') drawView.deactivate();
  if (currentView === 'download') downloadView.deactivate();
  if (currentView === 'notes') notesView.deactivate();
  if (currentView === 'audio') audioView.deactivate();
  if (currentView === 'plugins') pluginsView.deactivate();
  if (currentView === 'reference') referenceView.deactivate();

  currentView = view;
  if (isResourceView(view)) {
    resourceTab = view;
    try {
      localStorage.setItem(RESOURCE_TAB_KEY, view);
    } catch {
      // ignore storage failures
    }
  }
  const showingResource = isResourceView(view);
  resourceShell?.classList.toggle('hidden', !showingResource);
  homeView.element.classList.toggle('hidden', view !== 'home');
  textureView.element.classList.toggle('hidden', view !== 'texture');
  modelView.element.classList.toggle('hidden', view !== 'model');
  colorView.element.classList.toggle('hidden', view !== 'color');
  galleryView.element.classList.toggle('hidden', view !== 'gallery');
  texturesView.element.classList.toggle('hidden', view !== 'textures');
  modelsView.element.classList.toggle('hidden', view !== 'models');
  videoView.element.classList.toggle('hidden', view !== 'video');
  videosView.element.classList.toggle('hidden', view !== 'videos');
  drawView.element.classList.toggle('hidden', view !== 'draw');
  downloadView.element.classList.toggle('hidden', view !== 'download');
  notesView.element.classList.toggle('hidden', view !== 'notes');
  audioView.element.classList.toggle('hidden', view !== 'audio');
  pluginsView.element.classList.toggle('hidden', view !== 'plugins');
  referenceView.element.classList.toggle('hidden', view !== 'reference');

  document.querySelectorAll('.nav-button').forEach((button) => {
    const element = button as HTMLElement;
    const active = element.hasAttribute('data-resource-nav')
      ? showingResource
      : element.dataset.view === view;
    element.classList.toggle('active', active);
  });
  document.querySelector('#btn-plugins')?.classList.toggle('active', view === 'plugins');
  resourceShell?.querySelectorAll<HTMLButtonElement>('[data-resource-tab]').forEach((button) => {
    const active = button.dataset.resourceTab === view;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  });
  if (view === 'draw' || view === 'videos' || view === 'notes' || view === 'audio' || view === 'reference') {
    setNavExtensions(true, false);
  }

  const viewLabels: Record<ViewName, string> = {
    home: '首页',
    texture: '贴图',
    model: '模型',
    color: '配色',
    gallery: '资源库 · 图库',
    textures: '资源库 · 贴图',
    models: '资源库 · 模型',
    video: '视频压缩',
    videos: '视频作品',
    draw: '绘画',
    download: '下载',
    notes: '备忘录',
    audio: '音频调节',
    plugins: '插件中心',
    reference: '参考图'
  };
  status.set(viewLabels[view], '', '');

  if (view === 'home') {
    homeView.activate();
    updateTitle('首页');
  } else if (view === 'texture') {
    textureView.activate();
    updateTitle('贴图');
  } else if (view === 'color') {
    colorView.activate();
    updateTitle('配色');
  } else if (view === 'gallery') {
    void galleryView.activate();
    updateTitle('资源库', '图库');
  } else if (view === 'textures') {
    void texturesView.activate();
    updateTitle('资源库', '贴图资源');
  } else if (view === 'models') {
    void modelsView.activate();
    updateTitle('资源库', '模型记录');
  } else if (view === 'video') {
    void videoView.activate();
    updateTitle('视频压缩');
  } else if (view === 'videos') {
    void videosView.activate();
    updateTitle('视频作品');
  } else if (view === 'draw') {
    drawView.activate();
    updateTitle('绘画');
  } else if (view === 'download') {
    downloadView.activate();
    updateTitle('下载');
  } else if (view === 'notes') {
    void notesView.activate();
    updateTitle('备忘录');
  } else if (view === 'audio') {
    audioView.activate();
    updateTitle('音频调节');
  } else if (view === 'plugins') {
    pluginsView.activate();
    updateTitle('插件中心');
  } else if (view === 'reference') {
    void referenceView.activate();
    updateTitle('参考图');
  } else {
    modelView.activate();
    updateTitle('模型');
  }

  if (viewAnimationReady) {
    const activeElement = showingResource
      ? resourceShell
      : (Array.from(workspace.children).find((child) => (
        child.classList.contains('view') && !child.classList.contains('hidden')
      )) as HTMLElement | undefined) ?? null;
    if (activeElement) {
      activeElement.classList.remove('view-enter');
      void activeElement.offsetWidth;
      activeElement.classList.add('view-enter');
    }
  }
}

async function captureScreenshot(): Promise<void> {
  const result = await window.nyxel.screenshot.capture();
  if (result.cancelled) return;
  if (result.ok) {
    if (result.copied) {
      toast('截图已复制到剪贴板，并存入图库', 'success');
      status.set(statusFile.textContent ?? '就绪', statusInfo.textContent ?? '', '截图：已复制并存入图库');
    } else {
      toast(`截图已保存并复制到剪贴板：${result.path ?? ''}`, 'success');
      status.set(statusFile.textContent ?? '就绪', statusInfo.textContent ?? '', `截图：${result.path ?? ''}`);
    }
  } else {
    toast(`截图失败：${result.error ?? '未知错误'}`, 'error');
  }
}

const SIDEBAR_COLLAPSED_KEY = 'nyxel.sidebar.collapsed';
const NAV_EXTENSIONS_KEY = 'nyxel.sidebar.extensions';

function setNavExtensions(expanded: boolean, persist: boolean): void {
  const group = document.querySelector('#nav-extensions-group') as HTMLElement | null;
  const toggle = document.querySelector('#btn-nav-extensions') as HTMLButtonElement | null;
  if (!group || !toggle) return;
  group.classList.toggle('expanded', expanded);
  toggle.setAttribute('aria-expanded', String(expanded));
  toggle.setAttribute('aria-label', expanded ? '收起扩展' : '展开扩展');
  toggle.title = expanded ? '收起扩展' : '展开扩展';
  const tooltip = toggle.querySelector('.nav-tooltip');
  if (tooltip) tooltip.textContent = expanded ? '收起扩展' : '展开扩展';
  if (persist) {
    try {
      localStorage.setItem(NAV_EXTENSIONS_KEY, expanded ? '1' : '0');
    } catch {
      // ignore storage failures
    }
  }
}

function bindSidebar(): void {
  const sidebar = document.querySelector('#sidebar') as HTMLElement | null;
  const toggle = document.querySelector('#btn-sidebar-toggle') as HTMLButtonElement | null;
  const extensionsToggle = document.querySelector('#btn-nav-extensions') as HTMLButtonElement | null;
  const extensionsGroup = document.querySelector('#nav-extensions-group') as HTMLElement | null;
  if (!sidebar || !toggle) return;

  const apply = (collapsed: boolean, persist: boolean): void => {
    sidebar.classList.toggle('collapsed', collapsed);
    toggle.title = collapsed ? '展开侧栏' : '收起侧栏';
    toggle.setAttribute('aria-label', collapsed ? '展开侧栏' : '收起侧栏');
    toggle.setAttribute('aria-expanded', String(!collapsed));
    if (persist) {
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
      } catch {
        // ignore storage failures
      }
    }
  };

  let collapsed = false;
  try {
    collapsed = localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    // ignore storage failures
  }
  apply(collapsed, false);
  toggle.addEventListener('click', () => apply(!sidebar.classList.contains('collapsed'), true));

  let extensionsExpanded = false;
  try {
    extensionsExpanded = localStorage.getItem(NAV_EXTENSIONS_KEY) === '1';
  } catch {
    // ignore storage failures
  }
  setNavExtensions(extensionsExpanded, false);
  extensionsToggle?.addEventListener('click', () => {
    setNavExtensions(!extensionsGroup?.classList.contains('expanded'), true);
  });
}

function bindWindowControls(): void {
  const titlebar = document.querySelector('#titlebar') as HTMLElement;
  const maximize = document.querySelector('#btn-max') as HTMLButtonElement;

  document.querySelector('#btn-min')?.addEventListener('click', () => void window.nyxel.window.minimize());
  document.querySelector('#btn-close')?.addEventListener('click', () => void window.nyxel.window.close());
  document.querySelector('#btn-account')?.addEventListener('click', () => void accountView.open());
  document.querySelector('#btn-plugins')?.addEventListener('click', () => showView('plugins'));
  document.querySelector('#btn-settings')?.addEventListener('click', () => void settingsView.open(settings, appInfo));
  document.querySelector('#btn-about')?.addEventListener('click', () => aboutView.open(appInfo));
  document.querySelector('#btn-screenshot')?.addEventListener('click', () => void captureScreenshot());

  const toggleMaximize = async () => {
    const maximized = await window.nyxel.window.toggleMaximize();
    maximize.textContent = maximized ? '❐' : '□';
    maximize.title = maximized ? '还原' : '最大化';
  };
  maximize.addEventListener('click', () => void toggleMaximize());
  titlebar.addEventListener('dblclick', (event) => {
    if ((event.target as HTMLElement).closest('.titlebar-actions')) return;
    void toggleMaximize();
  });
}

function bindClosePrompt(): void {
  const prompt = document.querySelector('#close-prompt') as HTMLElement | null;
  const remember = document.querySelector('#close-remember') as HTMLInputElement | null;
  if (!prompt || !remember) return;
  let inFlight = false;
  const choose = (choice: 'tray' | 'quit' | 'cancel'): void => {
    if (inFlight) return;
    inFlight = true;
    prompt.classList.add('hidden');
    void window.nyxel.window.closeChoice(choice, remember.checked);
  };
  window.nyxel.window.onClosePrompt(() => {
    inFlight = false;
    remember.checked = false;
    prompt.classList.remove('hidden');
    prompt.querySelector<HTMLButtonElement>('[data-close-choice="tray"]')?.focus();
  });
  prompt.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-close-choice]');
    if (!button) return;
    choose(button.dataset.closeChoice as 'tray' | 'quit' | 'cancel');
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !prompt.classList.contains('hidden')) {
      event.preventDefault();
      choose('cancel');
    }
  });
}

function bindKeyboard(): void {
  window.addEventListener('keydown', (event) => {
    if (!event.ctrlKey || event.altKey) return;
    if (event.shiftKey && event.key.toLowerCase() === 'n') {
      event.preventDefault();
      showView('notes');
      return;
    }
    if (event.shiftKey && event.key.toLowerCase() === 'm') {
      event.preventDefault();
      showView('models');
      return;
    }
    if (event.key === '0') {
      event.preventDefault();
      showView('home');
    } else if (event.key === '1') {
      event.preventDefault();
      showView('texture');
    } else if (event.key === '2') {
      event.preventDefault();
      showView('model');
    } else if (event.key === '3') {
      event.preventDefault();
      showView('color');
    } else if (event.key === '4') {
      event.preventDefault();
      showView('gallery');
    } else if (event.key === '5') {
      event.preventDefault();
      showView('textures');
    } else if (event.key === '6') {
      event.preventDefault();
      showView('video');
    } else if (event.key === '7') {
      event.preventDefault();
      showView('videos');
    } else if (event.key === '8') {
      event.preventDefault();
      showView('draw');
    } else if (event.key === '9') {
      event.preventDefault();
      showView('download');
    } else if (event.key === ',') {
      event.preventDefault();
      void settingsView.open(settings, appInfo);
    }
  });
}

function bindDrop(): void {
  window.addEventListener('dragover', (event) => {
    event.preventDefault();
  });
  window.addEventListener('drop', (event) => {
    event.preventDefault();
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    if (isModelFile(file.name)) {
      void openModelFile(file);
    } else if (isImageFile(file.name)) {
      if (currentView === 'model') void modelView.applyExternalTextureFile(file);
      else if (currentView === 'color') void openColorFile(file);
      else void openTextureFile(file);
    } else {
      toast('只支持贴图图片或 .fbx 模型', 'error');
    }
  });
}

function bindNav(): void {
  document.querySelectorAll('.nav-button').forEach((button) => {
    button.addEventListener('click', () => {
      const element = button as HTMLElement;
      if (element.hasAttribute('data-resource-nav')) {
        showView(resourceTab);
        return;
      }
      if (!element.dataset.view) return;
      showView(element.dataset.view as ViewName);
    });
  });
}

async function bootstrap(): Promise<void> {
  settings = await window.nyxel.settings.load();
  setUndoHistoryLimit(settings.undoHistoryLimit);
  appInfo = await window.nyxel.app.info();
  if (sidebarFooter) sidebarFooter.textContent = `v${appInfo.version}`;
  applyTheme(settings.theme);

  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', () => {
    if (settings.theme === 'system') applyTheme('system');
  });
  window.setInterval(() => {
    if (settings.theme === 'time') applyTheme('time');
  }, 30_000);

  homeView = new HomeView(callbacks, () => settings.recentProjects ?? []);
  colorView = new ColorView(toast, status, () => settings, saveSettings);
  textureView = new TextureView(callbacks, () => {
    showView('color');
  });
  modelView = new ModelView(callbacks);
  galleryView = new FilesView('gallery', callbacks);
  texturesView = new FilesView('textures', callbacks);
  modelsView = new FilesView('models', callbacks);
  videoView = new VideoView(callbacks);
  videosView = new FilesView('videos', callbacks);
  drawView = new DrawView(callbacks);
  downloadView = new DownloadView(callbacks);
  notesView = new NotesView(callbacks);
  audioView = new AudioView(callbacks);
  pluginsView = new PluginsView(callbacks);
  referenceView = new ReferenceView(callbacks);
  settingsView = new SettingsView(saveSettings, toast);
  aboutView = new AboutView(toast);
  accountView = new AccountView(toast, applyAccountIndicator);

  resourceShell = document.createElement('section');
  resourceShell.className = 'view resource-view hidden';
  resourceShell.innerHTML = `
    <div class="resource-tabbar" role="tablist" aria-label="资源库">
      <button type="button" role="tab" data-resource-tab="gallery" title="图库 Ctrl+4">图库</button>
      <button type="button" role="tab" data-resource-tab="textures" title="贴图资源 Ctrl+5">贴图资源</button>
      <button type="button" role="tab" data-resource-tab="models" title="模型记录 Ctrl+Shift+M">模型记录</button>
    </div>
    <div class="resource-pages"></div>
  `;
  const resourcePages = resourceShell.querySelector('.resource-pages') as HTMLElement;
  resourcePages.append(galleryView.element, texturesView.element, modelsView.element);
  resourceShell.querySelectorAll<HTMLButtonElement>('[data-resource-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      showView((button.dataset.resourceTab as ResourceTab) ?? 'gallery');
    });
  });

  workspace.append(
    homeView.element,
    textureView.element,
    modelView.element,
    colorView.element,
    resourceShell,
    videoView.element,
    videosView.element,
    drawView.element,
    downloadView.element,
    notesView.element,
    audioView.element,
    pluginsView.element,
    referenceView.element
  );
  textureView.element.classList.add('hidden');
  modelView.element.classList.add('hidden');
  colorView.element.classList.add('hidden');
  galleryView.element.classList.add('hidden');
  texturesView.element.classList.add('hidden');
  modelsView.element.classList.add('hidden');
  videoView.element.classList.add('hidden');
  videosView.element.classList.add('hidden');
  drawView.element.classList.add('hidden');
  downloadView.element.classList.add('hidden');
  notesView.element.classList.add('hidden');
  audioView.element.classList.add('hidden');
  pluginsView.element.classList.add('hidden');
  referenceView.element.classList.add('hidden');
  document.body.append(settingsView.element, aboutView.element, accountView.element);

  bindSidebar();
  bindWindowControls();
  bindClosePrompt();
  bindKeyboard();
  bindDrop();
  bindNav();

  window.nyxel.screenshot.onDone((data) => {
    if (data.cancelled) return;
    if (data.ok) {
      toast(data.copied ? '截图已复制到剪贴板，并存入图库' : `截图已保存并复制到剪贴板：${data.path ?? ''}`, 'success');
    } else {
      toast(`截图失败：${data.error ?? '未知错误'}`, 'error');
    }
  });

  window.__nyxel = {
    openTexturePath,
    openModelPath,
    openColorPath,
    openVideoPath,
    openAudioPath,
    applyModelTexturePath: (path: string) => modelView.applyExternalTexturePath(path)
  };

  showView('home');
  viewAnimationReady = true;
  status.set('就绪', '', '');
  void refreshUpdateIndicator();
  void refreshPluginIndicator();
  window.setTimeout(() => showSponsorCard(), 1000);
  void window.nyxel.account.status()
    .then((state) => applyAccountIndicator(state.user))
    .catch(() => applyAccountIndicator(null));
  void applyAudioMonitor(settings.audioVisualizer, false);

  if (!appInfo.hotkeyRegistered) {
    toast(`截图热键 ${settings.screenshotHotkey} 注册失败，可能已被其他程序占用`, 'error');
  }

  const maximized = await window.nyxel.window.isMaximized();
  const maximizeButton = document.querySelector('#btn-max') as HTMLButtonElement;
  maximizeButton.textContent = maximized ? '❐' : '□';
}

const openFinder=()=>{if(!document.querySelector("dialog.studio[open]"))palette()};
document.querySelector<HTMLButtonElement>('#finder')!.onclick=openFinder;
window.addEventListener('keydown',e=>{
 if(document.querySelector('dialog.studio[open]'))return;
 if(e.ctrlKey && e.code==='KeyK'){e.preventDefault();e.stopImmediatePropagation();openFinder()}
},true);
void bootstrap();
