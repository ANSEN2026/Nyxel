import type {
  RifeProgress,
  RifeStatus,
  VideoAudio,
  VideoCodec,
  VideoCompressOptions,
  VideoFps,
  VideoInfo,
  VideoInterpolateResult,
  VideoProgress,
  VideoResolution,
  VideoStatus,
  ViewCallbacks
} from '../types';
import { basename, formatBytes } from '../utils';

const VIDEO_EXTS = ['.mp4', '.mov', '.mkv', '.avi', '.webm', '.m4v', '.ts', '.flv', '.wmv'];

interface PresetValues {
  codec: VideoCodec;
  crf: number;
  resolution: VideoResolution;
  fps: VideoFps;
  audio: VideoAudio;
}

const PRESETS: Record<string, PresetValues> = {
  original: { codec: 'copy', crf: 18, resolution: 'source', fps: 'source', audio: 'copy' },
  high: { codec: 'h264', crf: 20, resolution: 'source', fps: 'source', audio: 'aac192' },
  balanced: { codec: 'h264', crf: 25, resolution: '1080', fps: 'source', audio: 'aac96' },
  small: { codec: 'h265', crf: 32, resolution: '720', fps: '30', audio: 'aac64' }
};

export class VideoView {
  readonly element: HTMLElement;

  private callbacks: ViewCallbacks;
  private active = false;
  private info: VideoInfo | null = null;
  private outputDir = '';
  private outputPath = '';
  private busy = false;
  private status: VideoStatus | null = null;
  private mode: 'compress' | 'interpolate' = 'compress';
  private rifeStatus: RifeStatus | null = null;
  private rifeBusy = false;
  private rifeOutputPath = '';
  private rifeLimitsOk = true;

  private empty: HTMLElement;
  private workspace: HTMLElement;
  private fileName: HTMLElement;
  private fileMeta: HTMLElement;
  private outputInput: HTMLInputElement;
  private presetSelect: HTMLSelectElement;
  private codecSelect: HTMLSelectElement;
  private crfInput: HTMLInputElement;
  private crfValue: HTMLElement;
  private resolutionSelect: HTMLSelectElement;
  private fpsSelect: HTMLSelectElement;
  private audioSelect: HTMLSelectElement;
  private progressBar: HTMLElement;
  private progressText: HTMLElement;
  private result: HTMLElement;
  private startButton: HTMLButtonElement;
  private cancelButton: HTMLButtonElement;
  private openOutputButton: HTMLButtonElement;
  private runtime: HTMLElement;
  private pluginWarning: HTMLElement;
  private runtimeText: HTMLElement;
  private runtimeBar: HTMLElement;
  private runtimePercent: HTMLElement;
  private runtimeButton: HTMLButtonElement;
  private runtimeLabel: HTMLElement;
  private tabs: HTMLButtonElement[];
  private compressPanels: HTMLElement[];
  private interpolatePanels: HTMLElement[];
  private rifeTarget: HTMLElement;
  private rifeLimitHint: HTMLElement;
  private rifeRuntime: HTMLElement;
  private rifeRuntimeText: HTMLElement;
  private rifeRuntimeBar: HTMLElement;
  private rifeRuntimePercent: HTMLElement;
  private rifeDownloadButton: HTMLButtonElement;
  private rifeStartButton: HTMLButtonElement;
  private rifeCancelButton: HTMLButtonElement;
  private rifeShowOutputButton: HTMLButtonElement;
  private rifeProgressBar: HTMLElement;
  private rifeProgressText: HTMLElement;
  private rifeResult: HTMLElement;
  private applyingPreset = false;

  constructor(callbacks: ViewCallbacks) {
    this.callbacks = callbacks;
    this.element = document.createElement('div');
    this.element.className = 'view video-view';
    this.element.innerHTML = `
      <div class="view-toolbar">
        <strong class="files-title">视频压缩</strong>
        <span class="files-sub" id="video-runtime-label">检查 ffmpeg…</span>
        <div class="video-tabs">
          <button type="button" data-video-tab="compress" class="active">压缩</button>
          <button type="button" data-video-tab="interpolate">AI 补帧</button>
        </div>
        <span class="spacer"></span>
        <button data-action="choose" class="primary">选择视频</button>
        <button data-action="open-output">输出文件夹</button>
      </div>
      <div class="view-body video-body">
        <div class="plugin-warning" id="video-plugin-warning">
          <span class="plugin-warning-icon">!</span>
          <div class="plugin-warning-body">
            <strong>需要下载外部组件</strong>
            <span>视频压缩依赖 ffmpeg 运行时（约 200 MB），首次使用会联网下载，下载后可离线使用。</span>
          </div>
          <button class="plugin-warning-action" type="button" data-action="open-plugins">打开插件中心</button>
        </div>
        <div class="video-runtime hidden" id="video-runtime">
          <div class="video-runtime-info">
            <strong>需要 ffmpeg 运行时</strong>
            <span id="video-runtime-text">首次压缩前需要下载 ffmpeg（约 200 MB），之后可离线使用。</span>
          </div>
          <div class="video-runtime-progress">
            <div class="video-progress-track"><div id="video-runtime-bar"></div></div>
            <span id="video-runtime-percent">0%</span>
          </div>
          <button class="primary" data-action="download">下载 ffmpeg</button>
          <button data-action="open-plugins">插件中心</button>
        </div>

        <div class="video-empty" id="video-empty">
          <strong>拖入视频，或点右上角「选择视频」</strong>
          <span>支持 MP4 / MOV / MKV / AVI / WebM 等常见格式</span>
        </div>

        <div class="video-workspace hidden" id="video-workspace">
          <section class="video-file-card">
            <div class="video-file-head">
              <span class="video-file-icon">▶</span>
              <div class="video-file-title">
                <strong id="video-file-name">未选择视频</strong>
                <span id="video-file-meta"></span>
              </div>
            </div>
            <div class="video-meta-grid" id="video-meta-grid"></div>
            <div class="video-output-row">
              <label for="video-output-dir">输出目录</label>
              <input id="video-output-dir" type="text" spellcheck="false">
              <button data-action="browse-output">浏览…</button>
            </div>
          </section>

          <section class="video-settings" data-video-panel="compress">
            <div class="video-setting-row">
              <label for="video-preset">压缩预设</label>
              <select id="video-preset">
                <option value="original">原始画质（不重编码）</option>
                <option value="high">高画质（近无损）</option>
                <option value="balanced" selected>平衡（推荐，体积更小）</option>
                <option value="small">小体积（720p / 30fps）</option>
                <option value="custom">自定义</option>
              </select>
            </div>
            <div class="video-setting-row">
              <label for="video-codec">编码器</label>
              <select id="video-codec">
                <option value="h264">H.264（兼容性好）</option>
                <option value="h265">H.265（体积更小）</option>
                <option value="copy">原始画质（不重编码）</option>
              </select>
            </div>
            <div class="video-setting-row">
              <label for="video-crf">质量 CRF</label>
              <div class="video-range-wrap">
                <input id="video-crf" type="range" min="12" max="35" step="1" value="18">
                <span id="video-crf-value">23</span>
              </div>
            </div>
            <div class="video-setting-row">
              <label for="video-resolution">分辨率</label>
              <select id="video-resolution">
                <option value="source">保持原始</option>
                <option value="1080">1080p</option>
                <option value="720">720p</option>
                <option value="480">480p</option>
              </select>
            </div>
            <div class="video-setting-row">
              <label for="video-fps">帧率</label>
              <select id="video-fps">
                <option value="source">保持原始</option>
                <option value="60">60 fps</option>
                <option value="30">30 fps</option>
                <option value="24">24 fps</option>
              </select>
            </div>
            <div class="video-setting-row">
              <label for="video-audio">音频</label>
              <select id="video-audio">
                <option value="copy">保持原始音频（不重编码）</option>
                <option value="aac192" selected>AAC 192k</option>
                <option value="aac128">AAC 128k</option>
                <option value="aac96">AAC 96k</option>
                <option value="aac64">AAC 64k（更小）</option>
                <option value="none">移除音频</option>
              </select>
            </div>
            <div class="video-setting-hint">「平衡」会把分辨率限制在 1080p 并使用更小的音频码率；「小体积」使用 H.265、720p、30fps 和 AAC 64k，文件会明显更小，但需要较新的播放器。要完全保留清晰度，请选择「原始画质（不重编码）」。</div>
          </section>

          <section class="video-run" data-video-panel="compress">
            <div class="video-progress-wrap">
              <div class="video-progress-track"><div id="video-progress-bar"></div></div>
              <div class="video-progress-text" id="video-progress-text">选择视频后开始压缩</div>
            </div>
            <div class="video-actions">
              <button class="primary" data-action="start" disabled>开始压缩</button>
              <button data-action="cancel" disabled>取消</button>
              <button data-action="show-output" class="hidden">打开输出文件</button>
            </div>
            <div class="video-result hidden" id="video-result"></div>
          </section>

          <section class="video-settings hidden" data-video-panel="interpolate">
            <div class="video-setting-row">
              <label>补帧引擎</label>
              <span class="video-static-value">RIFE AI · 2×</span>
            </div>
            <div class="video-setting-row">
              <label>目标帧率</label>
              <span class="video-static-value" id="rife-target">选择视频后显示</span>
            </div>
            <div class="video-setting-row">
              <label>限制</label>
              <span class="video-static-value">最高 1080p · 最长 5 分钟 · 最多 9000 帧</span>
            </div>
            <div class="video-setting-hint" id="rife-limit-hint">
              AI 补帧会先把视频拆成逐帧图片，再补帧并重新编码；临时文件可能占用数 GB，请确保磁盘空间充足。
            </div>
            <div class="video-runtime hidden" id="rife-runtime">
              <div class="video-runtime-info">
                <strong>需要 RIFE 补帧运行时</strong>
                <span id="rife-runtime-text">首次使用需要下载 RIFE 运行时和模型（约 411 MB）。</span>
              </div>
              <div class="video-runtime-progress">
                <div class="video-progress-track"><div id="rife-runtime-bar"></div></div>
                <span id="rife-runtime-percent">0%</span>
              </div>
              <button class="primary" data-action="download-rife">下载 RIFE</button>
              <button data-action="open-plugins">插件中心</button>
            </div>
          </section>

          <section class="video-run hidden" data-video-panel="interpolate">
            <div class="video-progress-wrap">
              <div class="video-progress-track"><div id="rife-progress-bar"></div></div>
              <div class="video-progress-text" id="rife-progress-text">选择视频后开始 AI 补帧</div>
            </div>
            <div class="video-actions">
              <button class="primary" data-action="interpolate" disabled>开始 AI 补帧（2×）</button>
              <button data-action="rife-cancel" disabled>取消</button>
              <button data-action="rife-show-output" class="hidden">打开输出文件</button>
            </div>
            <div class="video-result hidden" id="rife-result"></div>
          </section>
        </div>
      </div>
    `;

    this.empty = this.element.querySelector('#video-empty') as HTMLElement;
    this.workspace = this.element.querySelector('#video-workspace') as HTMLElement;
    this.fileName = this.element.querySelector('#video-file-name') as HTMLElement;
    this.fileMeta = this.element.querySelector('#video-file-meta') as HTMLElement;
    this.outputInput = this.element.querySelector('#video-output-dir') as HTMLInputElement;
    this.presetSelect = this.element.querySelector('#video-preset') as HTMLSelectElement;
    this.codecSelect = this.element.querySelector('#video-codec') as HTMLSelectElement;
    this.crfInput = this.element.querySelector('#video-crf') as HTMLInputElement;
    this.crfValue = this.element.querySelector('#video-crf-value') as HTMLElement;
    this.resolutionSelect = this.element.querySelector('#video-resolution') as HTMLSelectElement;
    this.fpsSelect = this.element.querySelector('#video-fps') as HTMLSelectElement;
    this.audioSelect = this.element.querySelector('#video-audio') as HTMLSelectElement;
    this.progressBar = this.element.querySelector('#video-progress-bar') as HTMLElement;
    this.progressText = this.element.querySelector('#video-progress-text') as HTMLElement;
    this.result = this.element.querySelector('#video-result') as HTMLElement;
    this.startButton = this.element.querySelector('[data-action="start"]') as HTMLButtonElement;
    this.cancelButton = this.element.querySelector('[data-action="cancel"]') as HTMLButtonElement;
    this.openOutputButton = this.element.querySelector('[data-action="show-output"]') as HTMLButtonElement;
    this.runtime = this.element.querySelector('#video-runtime') as HTMLElement;
    this.pluginWarning = this.element.querySelector('#video-plugin-warning') as HTMLElement;
    this.runtimeText = this.element.querySelector('#video-runtime-text') as HTMLElement;
    this.runtimeBar = this.element.querySelector('#video-runtime-bar') as HTMLElement;
    this.runtimePercent = this.element.querySelector('#video-runtime-percent') as HTMLElement;
    this.runtimeButton = this.element.querySelector('[data-action="download"]') as HTMLButtonElement;
    this.runtimeLabel = this.element.querySelector('#video-runtime-label') as HTMLElement;
    this.tabs = [...this.element.querySelectorAll<HTMLButtonElement>('[data-video-tab]')];
    this.compressPanels = [...this.element.querySelectorAll<HTMLElement>('[data-video-panel="compress"]')];
    this.interpolatePanels = [...this.element.querySelectorAll<HTMLElement>('[data-video-panel="interpolate"]')];
    this.rifeTarget = this.element.querySelector('#rife-target') as HTMLElement;
    this.rifeLimitHint = this.element.querySelector('#rife-limit-hint') as HTMLElement;
    this.rifeRuntime = this.element.querySelector('#rife-runtime') as HTMLElement;
    this.rifeRuntimeText = this.element.querySelector('#rife-runtime-text') as HTMLElement;
    this.rifeRuntimeBar = this.element.querySelector('#rife-runtime-bar') as HTMLElement;
    this.rifeRuntimePercent = this.element.querySelector('#rife-runtime-percent') as HTMLElement;
    this.rifeDownloadButton = this.element.querySelector('[data-action="download-rife"]') as HTMLButtonElement;
    this.rifeStartButton = this.element.querySelector('[data-action="interpolate"]') as HTMLButtonElement;
    this.rifeCancelButton = this.element.querySelector('[data-action="rife-cancel"]') as HTMLButtonElement;
    this.rifeShowOutputButton = this.element.querySelector('[data-action="rife-show-output"]') as HTMLButtonElement;
    this.rifeProgressBar = this.element.querySelector('#rife-progress-bar') as HTMLElement;
    this.rifeProgressText = this.element.querySelector('#rife-progress-text') as HTMLElement;
    this.rifeResult = this.element.querySelector('#rife-result') as HTMLElement;

    this.bindEvents();
    this.setMode('compress');
    window.nyxel.video.onRifeProgress((progress) => this.onRifeProgress(progress));
    this.applyPreset('balanced');
    window.nyxel.video.onProgress((progress) => this.onProgress(progress));
  }

  private bindEvents(): void {
    this.element.querySelector('[data-action="choose"]')?.addEventListener('click', () => void this.chooseVideo());
    this.element.querySelector('[data-action="open-output"]')?.addEventListener('click', () => void this.openOutputFolder());
    this.element.querySelector('[data-action="browse-output"]')?.addEventListener('click', () => void this.chooseOutputDir());
    this.element.querySelector('[data-action="download"]')?.addEventListener('click', () => void this.downloadRuntime());
    this.element.querySelectorAll('[data-action="open-plugins"]').forEach((button) => {
      button.addEventListener('click', () => this.callbacks.openPlugins());
    });
    this.element.querySelector('[data-action="start"]')?.addEventListener('click', () => void this.startCompress());
    this.element.querySelector('[data-action="cancel"]')?.addEventListener('click', () => void this.cancelCompress());
    this.element.querySelector('[data-action="show-output"]')?.addEventListener('click', () => {
      if (this.outputPath) void window.nyxel.app.showItemInFolder(this.outputPath);
    });
    this.tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        const mode = tab.dataset.videoTab === 'interpolate' ? 'interpolate' : 'compress';
        this.setMode(mode);
      });
    });
    this.rifeDownloadButton.addEventListener('click', () => void this.downloadRife());
    this.rifeStartButton.addEventListener('click', () => void this.startInterpolate());
    this.rifeCancelButton.addEventListener('click', () => void this.cancelInterpolate());
    this.rifeShowOutputButton.addEventListener('click', () => {
      if (this.rifeOutputPath) void window.nyxel.app.showItemInFolder(this.rifeOutputPath);
    });

    this.presetSelect.addEventListener('change', () => this.applyPreset(this.presetSelect.value));
    this.codecSelect.addEventListener('change', () => {
      if (this.codecSelect.value === 'copy') {
        this.applyPreset('original');
      } else {
        this.markCustom();
        this.updateControlState();
      }
    });
    this.crfInput.addEventListener('input', () => {
      this.crfValue.textContent = this.crfInput.value;
      this.markCustom();
    });
    this.resolutionSelect.addEventListener('change', () => this.markCustom());
    this.fpsSelect.addEventListener('change', () => this.markCustom());
    this.audioSelect.addEventListener('change', () => this.markCustom());
    this.outputInput.addEventListener('change', () => {
      this.outputDir = this.outputInput.value.trim();
    });

    this.element.addEventListener('dragover', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.element.classList.add('video-drop');
    });
    this.element.addEventListener('dragleave', (event) => {
      if (!this.element.contains(event.relatedTarget as Node | null)) {
        this.element.classList.remove('video-drop');
      }
    });
    this.element.addEventListener('drop', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.element.classList.remove('video-drop');
      const file = event.dataTransfer?.files?.[0];
      if (!file) return;
      let path = '';
      try {
        path = window.nyxel.library.getPathForFile(file) || '';
      } catch {
        path = '';
      }
      if (!path) {
        this.callbacks.toast('无法定位拖入的视频文件，请使用「选择视频」按钮', 'info');
        return;
      }
      if (!VIDEO_EXTS.includes(`.${file.name.split('.').pop()?.toLowerCase()}`)) {
        this.callbacks.toast('不支持这个视频格式', 'error');
        return;
      }
      void this.loadPath(path);
    });
  }

  async activate(): Promise<void> {
    this.active = true;
    await this.refreshStatus();
  }

  deactivate(): void {
    this.active = false;
  }

  private async refreshStatus(): Promise<void> {
    try {
      const status = await window.nyxel.video.status();
      this.status = status;
      if (!this.outputDir) {
        this.outputDir = status.defaultOutputDir;
        this.outputInput.value = this.outputDir;
      }
      this.runtimeLabel.textContent = status.available ? 'ffmpeg 已就绪' : '未安装 ffmpeg';
      this.runtime.classList.toggle('hidden', status.available);
      this.pluginWarning.classList.toggle('hidden', status.available);
      this.runtimeButton.disabled = status.downloading;
      this.runtimeButton.textContent = status.downloading ? '下载中…' : '下载 ffmpeg';
      if (status.progress && (status.progress.phase === 'download' || status.progress.phase === 'extract')) {
        this.updateRuntimeProgress(status.progress);
      }
      this.updateButtons();
    } catch (error) {
      this.runtimeLabel.textContent = '无法检查 ffmpeg';
      this.callbacks.toast(`检查 ffmpeg 失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
    void this.refreshRifeStatus();
  }

  private setMode(mode: 'compress' | 'interpolate'): void {
    this.mode = mode;
    this.tabs.forEach((tab) => tab.classList.toggle('active', tab.dataset.videoTab === mode));
    this.compressPanels.forEach((panel) => panel.classList.toggle('hidden', mode !== 'compress'));
    this.interpolatePanels.forEach((panel) => panel.classList.toggle('hidden', mode !== 'interpolate'));
    if (mode === 'interpolate') void this.refreshRifeStatus();
    this.updateButtons();
  }

  private async refreshRifeStatus(): Promise<void> {
    try {
      this.rifeStatus = await window.nyxel.video.rifeStatus();
      this.renderRifeStatus();
      if (this.rifeStatus.progress) this.onRifeProgress(this.rifeStatus.progress);
    } catch {
      this.rifeStatus = null;
      this.rifeRuntime.classList.remove('hidden');
      this.rifeRuntimeText.textContent = '无法检查 RIFE 运行时';
    }
    this.updateButtons();
  }

  private renderRifeStatus(): void {
    const available = Boolean(this.rifeStatus?.available);
    const downloading = Boolean(this.rifeStatus?.downloading);
    this.rifeRuntime.classList.toggle('hidden', available);
    this.rifeDownloadButton.disabled = downloading;
    this.rifeDownloadButton.textContent = downloading ? '下载中…' : '下载 RIFE';
    if (!available && !downloading) {
      this.rifeRuntimeText.textContent = '首次使用需要下载 RIFE 运行时和模型（约 411 MB）。';
    }
    this.updateRifeTarget();
  }

  private updateRifeTarget(): void {
    if (!this.info) {
      this.rifeTarget.textContent = '选择视频后显示';
      this.rifeLimitsOk = false;
      this.rifeLimitHint.textContent = 'AI 补帧会先把视频拆成逐帧图片，再补帧并重新编码；临时文件可能占用数 GB，请确保磁盘空间充足。';
      this.rifeLimitHint.classList.remove('warn');
      return;
    }
    const fps = this.info.fps > 0 ? this.info.fps : 30;
    const target = fps * 2;
    const frames = Math.max(1, Math.round(this.info.duration * fps));
    const problems: string[] = [];
    if (this.info.height > 1080) problems.push(`分辨率 ${this.info.height}p 超过 1080p`);
    if (this.info.duration > 300.01) problems.push(`时长 ${this.formatDuration(this.info.duration)} 超过 5 分钟`);
    if (frames > 9000) problems.push(`输入帧数约 ${frames} 超过 9000`);
    this.rifeLimitsOk = problems.length === 0;
    this.rifeTarget.textContent = `${fps.toFixed(2)} fps → ${target.toFixed(2)} fps · ${this.info.width} × ${this.info.height} · ${this.formatDuration(this.info.duration)}`;
    this.rifeLimitHint.textContent = problems.length
      ? `当前视频不满足限制：${problems.join('；')}。请先用视频压缩或裁剪处理。`
      : 'AI 补帧会先把视频拆成逐帧图片，再补帧并重新编码；临时文件可能占用数 GB，请确保磁盘空间充足。';
    this.rifeLimitHint.classList.toggle('warn', problems.length > 0);
  }

  private async downloadRife(): Promise<void> {
    if (this.rifeDownloadButton.disabled) return;
    this.rifeDownloadButton.disabled = true;
    this.rifeDownloadButton.textContent = '下载中…';
    this.rifeRuntimeBar.style.width = '0%';
    this.rifeRuntimePercent.textContent = '0%';
    this.rifeRuntimeText.textContent = '连接 RIFE 下载服务器…';
    try {
      const result = await window.nyxel.video.downloadRife();
      if (!result.ok) {
        const message = result.error ?? '未知错误';
        this.callbacks.toast(`RIFE 下载失败：${message}`, 'error');
        await this.refreshRifeStatus();
        this.rifeRuntimeText.textContent = `RIFE 下载失败：${message}`;
        return;
      }
      this.callbacks.toast('RIFE 运行时已就绪', 'success');
      await this.refreshRifeStatus();
    } catch (error) {
      this.callbacks.toast(`RIFE 下载失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally {
      this.rifeDownloadButton.disabled = false;
      this.rifeDownloadButton.textContent = '下载 RIFE';
    }
  }

  private async startInterpolate(): Promise<void> {
    if (!this.info || this.rifeBusy || this.busy) return;
    if (!this.status?.available) {
      this.callbacks.toast('请先下载 ffmpeg 运行时', 'info');
      this.runtime.classList.remove('hidden');
      return;
    }
    if (!this.rifeStatus?.available) {
      this.rifeRuntime.classList.remove('hidden');
      this.callbacks.toast('请先下载 RIFE 补帧运行时', 'info');
      return;
    }
    if (!this.rifeLimitsOk) {
      this.callbacks.toast('当前视频超过 AI 补帧限制，请先压缩或裁剪', 'info');
      return;
    }

    this.rifeBusy = true;
    this.rifeOutputPath = '';
    this.rifeResult.classList.add('hidden');
    this.rifeShowOutputButton.classList.add('hidden');
    this.rifeProgressBar.style.width = '0%';
    this.rifeProgressText.textContent = '准备 AI 补帧…';
    this.updateButtons();
    try {
      const result: VideoInterpolateResult = await window.nyxel.video.interpolate({
        input: this.info.path,
        outputDir: this.outputDir || this.status.defaultOutputDir
      });
      if (result.ok && result.output) {
        this.rifeOutputPath = result.output;
        this.rifeResult.textContent = `已生成：${result.output}${result.size ? ` · ${formatBytes(result.size)}` : ''}`;
        this.rifeResult.classList.remove('hidden');
        this.rifeShowOutputButton.classList.remove('hidden');
        this.rifeProgressBar.style.width = '100%';
        this.rifeProgressText.textContent = 'AI 补帧完成';
        this.callbacks.toast('AI 补帧完成', 'success');
      } else if (result.cancelled) {
        this.rifeProgressText.textContent = '已取消';
        this.callbacks.toast('已取消 AI 补帧', 'info');
      } else {
        this.rifeProgressText.textContent = `AI 补帧失败：${result.error ?? '未知错误'}`;
        this.callbacks.toast(`AI 补帧失败：${result.error ?? '未知错误'}`, 'error');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.rifeProgressText.textContent = `AI 补帧失败：${message}`;
      this.callbacks.toast(`AI 补帧失败：${message}`, 'error');
    } finally {
      this.rifeBusy = false;
      this.updateButtons();
    }
  }

  private async cancelInterpolate(): Promise<void> {
    if (!this.rifeBusy) return;
    const cancelled = await window.nyxel.video.cancelInterpolate();
    if (cancelled) this.rifeProgressText.textContent = '正在取消…';
  }

  private onRifeProgress(progress: RifeProgress): void {
    if (!this.active) return;
    if (progress.phase === 'download' || progress.phase === 'extract') {
      this.rifeRuntime.classList.remove('hidden');
      const percent = Math.max(0, Math.min(100, progress.percent || 0));
      this.rifeRuntimeBar.style.width = `${percent}%`;
      this.rifeRuntimePercent.textContent = `${percent.toFixed(0)}%`;
      if (progress.message) this.rifeRuntimeText.textContent = progress.message;
      return;
    }
    if (
      progress.phase === 'frames' ||
      progress.phase === 'interpolate' ||
      progress.phase === 'encode' ||
      progress.phase === 'done' ||
      progress.phase === 'error'
    ) {
      const percent = Math.max(0, Math.min(100, progress.percent || 0));
      this.rifeProgressBar.style.width = `${percent}%`;
      if (progress.phase === 'error') this.rifeProgressText.textContent = progress.message ?? 'AI 补帧失败';
      else if (progress.phase === 'done') this.rifeProgressText.textContent = 'AI 补帧完成';
      else this.rifeProgressText.textContent = progress.message ?? `AI 补帧 ${percent.toFixed(0)}%`;
    }
  }

  private async downloadRuntime(): Promise<void> {
    if (this.runtimeButton.disabled) return;
    this.runtimeButton.disabled = true;
    this.runtimeButton.textContent = '下载中…';
    try {
      const result = await window.nyxel.video.download();
      if (!result.ok) {
        this.callbacks.toast(`ffmpeg 下载失败：${result.error ?? '未知错误'}`, 'error');
      } else {
        this.callbacks.toast('ffmpeg 运行时已就绪', 'success');
      }
      await this.refreshStatus();
    } catch (error) {
      this.callbacks.toast(`ffmpeg 下载失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally {
      this.runtimeButton.disabled = false;
      this.runtimeButton.textContent = '下载 ffmpeg';
    }
  }

  private async chooseVideo(): Promise<void> {
    const path = await window.nyxel.dialog.openVideo();
    if (path) await this.loadPath(path);
  }

  async loadPath(path: string): Promise<void> {
    this.info = null;
    this.updateRifeTarget();
    this.empty.classList.add('hidden');
    this.workspace.classList.remove('hidden');
    this.fileName.textContent = basename(path);
    this.fileMeta.textContent = '读取视频信息…';
    this.progressBar.style.width = '0%';
    this.progressText.textContent = '正在读取视频信息…';
    try {
      const result = await window.nyxel.video.probe(path);
      if (!result.ok || !result.info) {
        this.callbacks.toast(`读取视频失败：${result.error ?? '未知错误'}`, 'error');
        this.progressText.textContent = '读取视频失败';
        this.workspace.classList.add('hidden');
        this.empty.classList.remove('hidden');
        return;
      }
      this.info = result.info;
      this.empty.classList.add('hidden');
      this.workspace.classList.remove('hidden');
      this.renderInfo(result.info);
      this.progressText.textContent = '设置参数后点「开始压缩」';
      this.rifeOutputPath = '';
      this.rifeResult.classList.add('hidden');
      this.rifeShowOutputButton.classList.add('hidden');
      this.rifeProgressBar.style.width = '0%';
      this.rifeProgressText.textContent = '设置参数后点「开始 AI 补帧」';
      this.updateRifeTarget();
      this.updateButtons();
    } catch (error) {
      this.callbacks.toast(`读取视频失败：${error instanceof Error ? error.message : String(error)}`, 'error');
      this.progressText.textContent = '读取视频失败';
    }
  }

  private renderInfo(info: VideoInfo): void {
    this.fileName.textContent = info.name;
    this.fileMeta.textContent = `${formatBytes(info.size)} · ${this.formatDuration(info.duration)}`;
    const grid = this.element.querySelector('#video-meta-grid') as HTMLElement;
    grid.innerHTML = '';
    const items: Array<[string, string]> = [
      ['时长', this.formatDuration(info.duration)],
      ['分辨率', `${info.width} × ${info.height}`],
      ['帧率', info.fps ? `${info.fps.toFixed(2)} fps` : '未知'],
      ['视频编码', info.videoCodec || '未知'],
      ['音频', info.audioCodec || '无'],
      ['大小', formatBytes(info.size)]
    ];
    for (const [label, value] of items) {
      const item = document.createElement('div');
      item.className = 'video-meta-item';
      const strong = document.createElement('span');
      strong.textContent = label;
      const span = document.createElement('strong');
      span.textContent = value;
      item.append(strong, span);
      grid.append(item);
    }
  }

  private formatDuration(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds <= 0) return '未知';
    const total = Math.round(seconds);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const pad = (value: number) => String(value).padStart(2, '0');
    return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${minutes}:${pad(secs)}`;
  }

  private applyPreset(name: string): void {
    const preset = PRESETS[name];
    if (!preset) return;
    this.applyingPreset = true;
    this.codecSelect.value = preset.codec;
    this.crfInput.value = String(preset.crf);
    this.crfValue.textContent = String(preset.crf);
    this.resolutionSelect.value = preset.resolution;
    this.fpsSelect.value = preset.fps;
    this.audioSelect.value = preset.audio;
    this.applyingPreset = false;
    this.updateControlState();
  }

  private markCustom(): void {
    if (this.applyingPreset) return;
    this.presetSelect.value = 'custom';
  }

  private updateControlState(): void {
    const blocked = this.busy || this.rifeBusy;
    const copyMode = this.codecSelect.value === 'copy';
    this.crfInput.disabled = blocked || copyMode;
    this.resolutionSelect.disabled = blocked || copyMode;
    this.fpsSelect.disabled = blocked || copyMode;
    this.presetSelect.disabled = blocked;
    this.codecSelect.disabled = blocked;
    this.audioSelect.disabled = blocked;
    this.outputInput.disabled = blocked;
  }

  private async chooseOutputDir(): Promise<void> {
    const selected = await window.nyxel.dialog.openDirectory();
    if (!selected) return;
    this.outputDir = selected;
    this.outputInput.value = selected;
  }

  private async startCompress(): Promise<void> {
    if (!this.info || this.busy || this.rifeBusy) return;
    if (!this.status?.available) {
      this.callbacks.toast('请先下载 ffmpeg 运行时', 'info');
      this.runtime.classList.remove('hidden');
      return;
    }
    const options: VideoCompressOptions = {
      input: this.info.path,
      outputDir: this.outputDir || this.status.defaultOutputDir,
      codec: this.codecSelect.value as VideoCodec,
      crf: Number(this.crfInput.value) || 23,
      preset: 'slow',
      resolution: this.resolutionSelect.value as VideoResolution,
      fps: this.fpsSelect.value as VideoFps,
      audio: this.audioSelect.value as VideoAudio
    };

    this.busy = true;
    this.outputPath = '';
    this.result.classList.add('hidden');
    this.openOutputButton.classList.add('hidden');
    this.progressBar.style.width = '0%';
    this.progressText.textContent = '准备压缩…';
    this.updateButtons();
    try {
      const result = await window.nyxel.video.compress(options);
      if (result.ok && result.output) {
        this.outputPath = result.output;
        const copyMode = options.codec === 'copy';
        const saved = this.info.size > 0 && result.size ? Math.max(0, 100 - (result.size / this.info.size) * 100) : 0;
        this.result.textContent = `${copyMode ? '已输出原画质文件' : '已压缩'}：${result.output}${result.size ? ` · ${formatBytes(result.size)}` : ''}${saved ? ` · 减少约 ${saved.toFixed(0)}%` : ''}`;
        this.result.classList.remove('hidden');
        this.openOutputButton.classList.remove('hidden');
        this.progressBar.style.width = '100%';
        this.progressText.textContent = copyMode ? '原画质输出完成' : '压缩完成';
        this.callbacks.toast(copyMode ? '原画质输出完成' : '视频压缩完成', 'success');
      } else if (result.cancelled) {
        this.progressText.textContent = '已取消';
        this.callbacks.toast('已取消压缩', 'info');
      } else {
        this.progressText.textContent = `压缩失败：${result.error ?? '未知错误'}`;
        this.callbacks.toast(`压缩失败：${result.error ?? '未知错误'}`, 'error');
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.progressText.textContent = `压缩失败：${message}`;
      this.callbacks.toast(`压缩失败：${message}`, 'error');
    } finally {
      this.busy = false;
      this.updateButtons();
    }
  }

  private async cancelCompress(): Promise<void> {
    if (!this.busy) return;
    const cancelled = await window.nyxel.video.cancel();
    if (cancelled) {
      this.progressText.textContent = '正在取消…';
    }
  }

  private async openOutputFolder(): Promise<void> {
    const target = this.outputDir || this.status?.defaultOutputDir;
    if (!target) return;
    const error = await window.nyxel.app.openPath(target);
    if (error) this.callbacks.toast(`打开输出目录失败：${error}`, 'error');
  }

  private updateButtons(): void {
    const ready = Boolean(this.info) && !this.busy && !this.rifeBusy;
    this.startButton.disabled = !ready || !this.status?.available;
    this.cancelButton.disabled = !this.busy;
    this.rifeStartButton.disabled =
      !ready ||
      !this.status?.available ||
      !this.rifeStatus?.available ||
      !this.rifeLimitsOk;
    this.rifeCancelButton.disabled = !this.rifeBusy;
    this.tabs.forEach((tab) => {
      tab.disabled = this.busy || this.rifeBusy;
    });
    this.updateControlState();
  }

  private onProgress(progress: VideoProgress): void {
    if (!this.active) return;
    if (progress.phase === 'download' || progress.phase === 'extract') {
      this.updateRuntimeProgress(progress);
      return;
    }
    if (progress.phase === 'compress' || progress.phase === 'done' || progress.phase === 'error') {
      const percent = Math.max(0, Math.min(100, progress.percent || 0));
      this.progressBar.style.width = `${percent}%`;
      if (progress.phase === 'error') {
        this.progressText.textContent = progress.message ?? '压缩失败';
      } else if (progress.phase === 'done') {
        this.progressText.textContent = '压缩完成';
      } else {
        this.progressText.textContent = progress.message ?? `压缩中 ${percent.toFixed(0)}%`;
      }
    }
  }

  private updateRuntimeProgress(progress: VideoProgress): void {
    const percent = Math.max(0, Math.min(100, progress.percent || 0));
    this.runtimeBar.style.width = `${percent}%`;
    this.runtimePercent.textContent = `${percent.toFixed(0)}%`;
    if (progress.message) this.runtimeText.textContent = progress.message;
  }
}
