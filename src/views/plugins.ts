import type { AiStatus, RifeStatus, VideoStatus, ViewCallbacks } from '../types';

type PluginId = 'ffmpeg' | 'rife' | 'realesrgan' | 'upscayl';

interface PluginDefinition {
  id: PluginId;
  name: string;
  tag: string;
  description: string;
  size: string;
  icon: string;
}

interface PluginState {
  installed: boolean;
  downloading: boolean;
  percent: number;
  message: string;
}

const PLUGIN_DEFINITIONS: PluginDefinition[] = [
  {
    id: 'ffmpeg',
    name: 'ffmpeg 视频 / 音频组件',
    tag: '视频 · 音频',
    description: '视频压缩、AI 补帧编码和 MP3 导出都依赖它，包含 ffmpeg 与 ffprobe 两个可执行文件。',
    size: '约 200 MB 下载 · 安装后约 340 MB',
    icon: '<rect x="3.5" y="5" width="17" height="14" rx="2.2"/><path d="m9 9 4 2.6-4 2.6z"/><path d="M16.8 9v4.2M15.6 12l1.2 1.2 1.2-1.2"/>'
  },
  {
    id: 'rife',
    name: 'RIFE AI 补帧',
    tag: 'AI 补帧',
    description: '把视频帧率提升到 2×，例如 30 → 60 fps；支持 1080p 以内、5 分钟以内的视频。',
    size: '约 411.5 MB · 含 rife-v4.6 模型',
    icon: '<path d="M12 3.5v17"/><path d="m7.5 7.5 4.5-4 4.5 4"/><path d="m7.5 16.5 4.5 4 4.5-4"/><path d="M4.5 12h15"/>'
  },
  {
    id: 'realesrgan',
    name: 'Real-ESRGAN 超分',
    tag: 'AI 超分',
    description: '本地贴图与图片超分，内置动漫 / 通用模型，适合照片和特效贴图。',
    size: '约 45 MB · 含常用模型',
    icon: '<rect x="3.5" y="4" width="17" height="16" rx="2.2"/><path d="M8 15.5 12 8l4 7.5"/><path d="M9.3 13h5.4"/>'
  },
  {
    id: 'upscayl',
    name: 'Upscayl 超分',
    tag: 'AI 超分',
    description: '本地贴图与图片超分，Ultrasharp 模型对线条和贴图更锐利。',
    size: '约 33 MB · 含 Ultrasharp 4x 模型',
    icon: '<path d="M4 18.5 9.5 13l3 3 3.5-4 4 6.5z"/><circle cx="8" cy="7.5" r="2"/><path d="M3.5 3.5h4M3.5 3.5v4M20.5 20.5h-4M20.5 20.5v-4"/>'
  }
];

const PLUGIN_LABELS: Record<PluginId, string> = {
  ffmpeg: 'ffmpeg 组件',
  rife: 'RIFE AI 补帧',
  realesrgan: 'Real-ESRGAN',
  upscayl: 'Upscayl'
};

export class PluginsView {
  readonly element: HTMLElement;

  private callbacks: ViewCallbacks;
  private cards = new Map<PluginId, {
    card: HTMLElement;
    badge: HTMLElement;
    bar: HTMLElement;
    percent: HTMLElement;
    progress: HTMLElement;
    button: HTMLButtonElement;
    hint: HTMLElement;
  }>();
  private timer: number | null = null;
  private active = false;
  private refreshing = false;
  private busyId: PluginId | null = null;

  constructor(callbacks: ViewCallbacks) {
    this.callbacks = callbacks;
    this.element = document.createElement('div');
    this.element.className = 'view plugins-view';
    this.element.innerHTML = `
      <div class="view-toolbar">
        <strong class="files-title">插件中心</strong>
        <span class="files-sub">本地运行时 · 按需安装</span>
        <span class="spacer"></span>
        <button type="button" data-plugins-refresh>刷新状态</button>
      </div>
      <div class="view-body plugins-body">
        <section class="plugins-hero">
          <div>
            <h2>需要安装的组件都在这里</h2>
            <p>下载使用 32 线程分段与镜像加速；安装完成后可离线使用。一次只下载一个组件，避免互相抢带宽。</p>
          </div>
          <span class="plugins-speed">⚡ 多线程加速</span>
        </section>
        <div class="plugins-grid">
          ${PLUGIN_DEFINITIONS.map((plugin) => `
            <article class="plugin-card" data-plugin="${plugin.id}">
              <div class="plugin-card-head">
                <span class="plugin-card-icon">
                  <svg viewBox="0 0 24 24" aria-hidden="true">${plugin.icon}</svg>
                </span>
                <div class="plugin-card-title">
                  <strong>${plugin.name}</strong>
                  <span>${plugin.tag}</span>
                </div>
                <span class="plugin-badge" data-plugin-badge>检查中…</span>
              </div>
              <p class="plugin-card-desc">${plugin.description}</p>
              <div class="plugin-card-size">${plugin.size}</div>
              <div class="plugin-card-progress hidden">
                <div class="plugin-progress-track"><div data-plugin-bar></div></div>
                <span data-plugin-percent>0%</span>
              </div>
              <div class="plugin-card-actions">
                <button type="button" class="primary" data-plugin-download disabled>检查中…</button>
                <span data-plugin-hint>正在检查安装状态…</span>
              </div>
            </article>
          `).join('')}
        </div>
      </div>
    `;

    this.element.querySelectorAll<HTMLElement>('[data-plugin]').forEach((card) => {
      const id = card.dataset.plugin as PluginId;
      if (!PLUGIN_DEFINITIONS.some((plugin) => plugin.id === id)) return;
      this.cards.set(id, {
        card,
        badge: card.querySelector('[data-plugin-badge]') as HTMLElement,
        bar: card.querySelector('[data-plugin-bar]') as HTMLElement,
        percent: card.querySelector('[data-plugin-percent]') as HTMLElement,
        progress: card.querySelector('.plugin-card-progress') as HTMLElement,
        button: card.querySelector('[data-plugin-download]') as HTMLButtonElement,
        hint: card.querySelector('[data-plugin-hint]') as HTMLElement
      });
      card.querySelector('[data-plugin-download]')?.addEventListener('click', () => void this.download(id));
    });

    this.element.querySelector('[data-plugins-refresh]')?.addEventListener('click', () => void this.refresh());
  }

  activate(): void {
    this.active = true;
    void this.refresh();
    if (this.timer === null) {
      this.timer = window.setInterval(() => void this.refresh(), 1000);
    }
  }

  deactivate(): void {
    this.active = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async readStatuses(): Promise<{
    video: VideoStatus | null;
    rife: RifeStatus | null;
    realesrgan: AiStatus | null;
    upscayl: AiStatus | null;
  }> {
    const safe = async <T>(task: () => Promise<T>): Promise<T | null> => {
      try {
        return await task();
      } catch {
        return null;
      }
    };
    const [video, rife, realesrgan, upscayl] = await Promise.all([
      safe(() => window.nyxel.video.status()),
      safe(() => window.nyxel.video.rifeStatus()),
      safe(() => window.nyxel.ai.status('realesrgan', 'realesrgan-x4plus-anime')),
      safe(() => window.nyxel.ai.status('upscayl', 'ultrasharp-4x'))
    ]);
    return { video, rife, realesrgan, upscayl };
  }

  private async refresh(): Promise<void> {
    if (!this.active || this.refreshing) return;
    this.refreshing = true;
    try {
      const { video, rife, realesrgan, upscayl } = await this.readStatuses();
      if (!this.active) return;
      const states: Record<PluginId, PluginState> = {
        ffmpeg: this.stateFromVideo(video),
        rife: this.stateFromRife(rife),
        realesrgan: this.stateFromAi(realesrgan),
        upscayl: this.stateFromAi(upscayl)
      };
      const downloading = Object.values(states).some((state) => state.downloading);
      for (const [id, state] of Object.entries(states) as Array<[PluginId, PluginState]>) {
        this.renderCard(id, state, downloading);
      }
    } finally {
      this.refreshing = false;
    }
  }

  private stateFromVideo(status: VideoStatus | null): PluginState {
    if (!status) return { installed: false, downloading: false, percent: 0, message: '无法读取安装状态' };
    const percent = Math.max(0, Math.min(100, status.progress?.percent ?? 0));
    return {
      installed: status.available,
      downloading: status.downloading,
      percent,
      message: status.progress?.message ?? (status.downloading ? '正在下载 ffmpeg…' : '')
    };
  }

  private stateFromRife(status: RifeStatus | null): PluginState {
    if (!status) return { installed: false, downloading: false, percent: 0, message: '无法读取安装状态' };
    const percent = Math.max(0, Math.min(100, status.progress?.percent ?? 0));
    return {
      installed: status.available,
      downloading: status.downloading,
      percent,
      message: status.progress?.message ?? (status.downloading ? '正在下载 RIFE…' : '')
    };
  }

  private stateFromAi(status: AiStatus | null): PluginState {
    if (!status) return { installed: false, downloading: false, percent: 0, message: '无法读取安装状态' };
    const percent = Math.max(0, Math.min(100, status.progress?.percent ?? 0));
    return {
      installed: status.available,
      downloading: status.downloading,
      percent,
      message: status.progress?.message ?? (status.downloading ? '正在下载 AI 运行时…' : '')
    };
  }

  private renderCard(id: PluginId, state: PluginState, anyDownloading: boolean): void {
    const item = this.cards.get(id);
    if (!item) return;
    const busyElsewhere = anyDownloading && !state.downloading;
    const percent = state.downloading ? state.percent : 100;
    item.card.classList.toggle('installed', state.installed);
    item.card.classList.toggle('downloading', state.downloading);
    item.badge.textContent = state.installed
      ? '已安装'
      : state.downloading
        ? `下载中 ${Math.round(percent)}%`
        : '未安装';
    item.badge.classList.toggle('ok', state.installed);
    item.progress.classList.toggle('hidden', !state.downloading);
    item.bar.style.width = `${percent}%`;
    item.percent.textContent = `${Math.round(percent)}%`;
    item.button.disabled = state.installed || anyDownloading;
    item.button.classList.toggle('primary', !state.installed);
    item.button.textContent = state.installed
      ? '已安装'
      : state.downloading
        ? '下载中…'
        : busyElsewhere
          ? '等待其他下载'
          : '下载';
    item.hint.textContent = state.installed
      ? '可直接使用'
      : state.downloading
        ? state.message || '下载完成后自动解压安装'
        : busyElsewhere
          ? '请等待当前组件下载完成'
          : '点击下载后自动解压安装';
  }

  private async download(id: PluginId): Promise<void> {
    if (this.busyId) return;
    this.busyId = id;
    const item = this.cards.get(id);
    if (item) {
      item.button.disabled = true;
      item.button.textContent = '准备下载…';
    }
    try {
      if (id === 'ffmpeg') {
        const result = await window.nyxel.video.download();
        if (result.ok) this.callbacks.toast('ffmpeg 组件已安装', 'success');
        else this.callbacks.toast(`ffmpeg 安装失败：${result.error ?? '未知错误'}`, 'error');
      } else if (id === 'rife') {
        const result = await window.nyxel.video.downloadRife();
        if (result.ok) this.callbacks.toast('RIFE AI 补帧已安装', 'success');
        else this.callbacks.toast(`RIFE 安装失败：${result.error ?? '未知错误'}`, 'error');
      } else if (id === 'realesrgan') {
        const result = await window.nyxel.ai.download('realesrgan', 'realesrgan-x4plus-anime');
        if (result.ok) this.callbacks.toast('Real-ESRGAN 已安装', 'success');
        else this.callbacks.toast(`Real-ESRGAN 安装失败：${result.error ?? '未知错误'}`, 'error');
      } else {
        const result = await window.nyxel.ai.download('upscayl', 'ultrasharp-4x');
        if (result.ok) this.callbacks.toast('Upscayl 已安装', 'success');
        else this.callbacks.toast(`Upscayl 安装失败：${result.error ?? '未知错误'}`, 'error');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.callbacks.toast(`${PLUGIN_LABELS[id]} 安装失败：${message}`, 'error');
    } finally {
      this.busyId = null;
      await this.refresh();
    }
  }
}
