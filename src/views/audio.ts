import type { AudioExportOptions, VideoProgress, ViewCallbacks } from '../types';
import { basename, formatBytes } from '../utils';

const AUDIO_FILE_PATTERN = /\.(mp3|wav|ogg|m4a|aac|flac|opus)$/i;

const EQ_PRESETS: Array<{ key: string; label: string; low: number; mid: number; high: number }> = [
  { key: 'flat', label: '原声', low: 0, mid: 0, high: 0 },
  { key: 'warm', label: '低沉', low: 5, mid: -1, high: -4 },
  { key: 'bright', label: '明亮', low: -2, mid: 1, high: 5 },
  { key: 'vocal', label: '人声清晰', low: -4, mid: 4, high: 2 }
];

function formatTime(seconds: number): string {
  const total = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = Math.floor(total % 60);
  const centis = Math.floor((total % 1) * 100);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(secs)}.${pad(centis)}`
    : `${minutes}:${pad(secs)}.${pad(centis)}`;
}

function formatDb(value: number): string {
  return `${value > 0 ? '+' : ''}${Math.round(value)} dB`;
}

export class AudioView {
  readonly element: HTMLElement;

  private callbacks: ViewCallbacks;
  private active = false;
  private emptyState: HTMLElement;
  private workspace: HTMLElement;
  private fileNameLabel: HTMLElement;
  private fileMetaLabel: HTMLElement;
  private waveCanvas: HTMLCanvasElement;
  private playButton: HTMLButtonElement;
  private playheadLabel: HTMLElement;
  private loopCheckbox: HTMLInputElement;
  private startTimeLabel: HTMLElement;
  private endTimeLabel: HTMLElement;
  private selectionLabel: HTMLElement;
  private volumeInput: HTMLInputElement;
  private volumeValue: HTMLElement;
  private lowInput: HTMLInputElement;
  private midInput: HTMLInputElement;
  private highInput: HTMLInputElement;
  private lowValue: HTMLElement;
  private midValue: HTMLElement;
  private highValue: HTMLElement;
  private bitrateSelect: HTMLSelectElement;
  private exportButtons: HTMLButtonElement[];
  private runtimeBox: HTMLElement;
  private runtimeText: HTMLElement;
  private runtimeBar: HTMLElement;
  private runtimeButton: HTMLButtonElement;
  private exportStatus: HTMLElement;
  private presetButtons: HTMLButtonElement[];
  private dirty = false;

  private audioContext: AudioContext | null = null;
  private buffer: AudioBuffer | null = null;
  private filePath = '';
  private duration = 0;
  private trimStart = 0;
  private trimEnd = 0;
  private playhead = 0;
  private volumeDb = 0;
  private lowDb = 0;
  private midDb = 0;
  private highDb = 0;
  private bitrate = 192;
  private peaks: Float32Array | null = null;

  private sourceNode: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private lowFilter: BiquadFilterNode | null = null;
  private midFilter: BiquadFilterNode | null = null;
  private highFilter: BiquadFilterNode | null = null;
  private playing = false;
  private startedAt = 0;
  private startOffset = 0;
  private raf = 0;
  private draggingHandle: 'start' | 'end' | null = null;
  private waveBase: HTMLCanvasElement | null = null;
  private waveWidth = 0;
  private waveHeight = 0;
  private waveColors = { background: '#12161d', accent: '#5aa9ff', border: '#2c3442', muted: '#76849a' };
  private resizeObserver: ResizeObserver;
  private runtimeAvailable = false;
  private runtimeDownloading = false;
  private exporting = false;

  constructor(callbacks: ViewCallbacks) {
    this.callbacks = callbacks;
    this.element = document.createElement('div');
    this.element.className = 'view audio-view';
    this.element.innerHTML = `
      <div class="view-toolbar audio-toolbar">
        <strong class="files-title">音频调节</strong>
        <span class="files-sub">导入 · 裁剪 · 音量 · 三频音色</span>
        <span class="spacer"></span>
        <button type="button" data-audio-open>导入音频</button>
        <button type="button" class="primary" data-audio-export disabled>导出 MP3</button>
      </div>
      <div class="view-body audio-body-inner">
        <div class="audio-empty" data-audio-empty>
          <div class="audio-empty-icon">
            <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" aria-hidden="true">
              <path d="M9 28v-8M15 34V14M21 31v-14M27 36V12M33 30V18M39 27v-6"/>
            </svg>
          </div>
          <strong>导入一段音频</strong>
          <span>支持 MP3 / WAV / OGG / M4A / AAC / FLAC</span>
          <button type="button" class="primary" data-audio-open>选择音频</button>
          <small>也可以把音频文件拖到这里</small>
        </div>
        <div class="audio-workspace hidden">
          <section class="audio-wave-card">
            <div class="audio-file-row">
              <div class="audio-file-info">
                <strong id="audio-file-name">未载入音频</strong>
                <span id="audio-file-meta"></span>
              </div>
              <button type="button" id="audio-play" class="audio-play-button">播放</button>
            </div>
            <div class="audio-wave-wrap"><canvas id="audio-wave"></canvas></div>
            <div class="audio-time-row">
              <span>起点 <b id="audio-start-time">0:00.00</b></span>
              <span>终点 <b id="audio-end-time">0:00.00</b></span>
              <span>选区 <b id="audio-selection-length">0:00.00</b></span>
              <button type="button" id="audio-trim-reset">完整长度</button>
            </div>
            <div class="audio-play-row">
              <label class="audio-loop"><input id="audio-loop" type="checkbox"> 循环选区</label>
              <span class="audio-playhead">位置 <b id="audio-playhead">0:00.00</b></span>
            </div>
            <p class="audio-hint">拖动波形上的两个手柄裁剪；点击选区内的波形会从该位置开始播放，不用从头听。播放和导出只使用选区。</p>
          </section>
          <aside class="audio-controls">
            <section class="audio-panel">
              <header>
                <span>音量</span>
                <button type="button" data-audio-volume-reset>原音量</button>
              </header>
              <label class="audio-slider-row">
                <span>音量</span>
                <input id="audio-volume" type="range" min="-60" max="12" step="1" value="0">
                <b id="audio-volume-value">0 dB</b>
              </label>
              <p class="audio-slider-hint">0 dB = 原文件音量；系统播放器的音量或音量均衡可能不同。</p>
            </section>
            <section class="audio-panel">
              <header>
                <span>音色 · 三段均衡</span>
                <button type="button" data-audio-eq-reset>重置</button>
              </header>
              <div class="audio-presets">
                ${EQ_PRESETS.map((preset) => `<button type="button" data-audio-preset="${preset.key}">${preset.label}</button>`).join('')}
              </div>
              <label class="audio-slider-row">
                <span>低音</span>
                <input id="audio-low" type="range" min="-12" max="12" step="1" value="0">
                <b id="audio-low-value">0 dB</b>
              </label>
              <label class="audio-slider-row">
                <span>中音</span>
                <input id="audio-mid" type="range" min="-12" max="12" step="1" value="0">
                <b id="audio-mid-value">0 dB</b>
              </label>
              <label class="audio-slider-row">
                <span>高音</span>
                <input id="audio-high" type="range" min="-12" max="12" step="1" value="0">
                <b id="audio-high-value">0 dB</b>
              </label>
            </section>
            <section class="audio-panel">
              <header><span>导出</span></header>
              <label class="audio-slider-row audio-bitrate-row">
                <span>MP3 码率</span>
                <select id="audio-bitrate">
                  <option value="128">128 kbps</option>
                  <option value="192" selected>192 kbps</option>
                  <option value="320">320 kbps</option>
                </select>
              </label>
              <div class="audio-runtime hidden" id="audio-runtime">
                <span id="audio-runtime-text">需要下载 ffmpeg 音频组件</span>
                <div class="audio-runtime-track"><div id="audio-runtime-bar"></div></div>
                <button type="button" id="audio-runtime-download">下载组件</button>
                <button type="button" id="audio-runtime-plugins">打开插件中心</button>
              </div>
              <button type="button" class="primary audio-export-button" data-audio-export disabled>导出 MP3</button>
              <p class="audio-export-status" id="audio-export-status">当前没有未导出的调整</p>
              <p class="audio-export-hint">导出会写入裁剪、音量和音色设置；默认另存为 MP3，选择同名文件时会先询问是否覆盖。</p>
            </section>
          </aside>
        </div>
      </div>
    `;

    this.emptyState = this.element.querySelector('[data-audio-empty]') as HTMLElement;
    this.workspace = this.element.querySelector('.audio-workspace') as HTMLElement;
    this.fileNameLabel = this.element.querySelector('#audio-file-name') as HTMLElement;
    this.fileMetaLabel = this.element.querySelector('#audio-file-meta') as HTMLElement;
    this.waveCanvas = this.element.querySelector('#audio-wave') as HTMLCanvasElement;
    this.playButton = this.element.querySelector('#audio-play') as HTMLButtonElement;
    this.playheadLabel = this.element.querySelector('#audio-playhead') as HTMLElement;
    this.loopCheckbox = this.element.querySelector('#audio-loop') as HTMLInputElement;
    this.startTimeLabel = this.element.querySelector('#audio-start-time') as HTMLElement;
    this.endTimeLabel = this.element.querySelector('#audio-end-time') as HTMLElement;
    this.selectionLabel = this.element.querySelector('#audio-selection-length') as HTMLElement;
    this.volumeInput = this.element.querySelector('#audio-volume') as HTMLInputElement;
    this.volumeValue = this.element.querySelector('#audio-volume-value') as HTMLElement;
    this.lowInput = this.element.querySelector('#audio-low') as HTMLInputElement;
    this.midInput = this.element.querySelector('#audio-mid') as HTMLInputElement;
    this.highInput = this.element.querySelector('#audio-high') as HTMLInputElement;
    this.lowValue = this.element.querySelector('#audio-low-value') as HTMLElement;
    this.midValue = this.element.querySelector('#audio-mid-value') as HTMLElement;
    this.highValue = this.element.querySelector('#audio-high-value') as HTMLElement;
    this.bitrateSelect = this.element.querySelector('#audio-bitrate') as HTMLSelectElement;
    this.exportButtons = [...this.element.querySelectorAll<HTMLButtonElement>('[data-audio-export]')];
    this.runtimeBox = this.element.querySelector('#audio-runtime') as HTMLElement;
    this.runtimeText = this.element.querySelector('#audio-runtime-text') as HTMLElement;
    this.runtimeBar = this.element.querySelector('#audio-runtime-bar') as HTMLElement;
    this.runtimeButton = this.element.querySelector('#audio-runtime-download') as HTMLButtonElement;
    this.exportStatus = this.element.querySelector('#audio-export-status') as HTMLElement;
    this.presetButtons = [...this.element.querySelectorAll<HTMLButtonElement>('[data-audio-preset]')];

    this.bind();
    this.syncPresetButtons();
    this.updateEditStatus();
    this.resizeObserver = new ResizeObserver(() => {
      if (this.active) this.renderWaveBase();
    });
  }

  activate(): void {
    this.active = true;
    this.resizeObserver.observe(this.waveCanvas);
    void this.refreshRuntime();
    window.requestAnimationFrame(() => this.renderWaveBase());
  }

  deactivate(): void {
    this.active = false;
    this.resizeObserver.unobserve(this.waveCanvas);
    this.stopPlayback();
  }

  async loadPath(filePath: string): Promise<void> {
    try {
      const data = await window.nyxel.file.read(filePath);
      const buffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
      await this.loadArrayBuffer(buffer, basename(filePath), filePath, data.byteLength);
    } catch (error) {
      this.callbacks.toast(`打开音频失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private bind(): void {
    this.element.querySelectorAll<HTMLElement>('[data-audio-open]').forEach((button) => {
      button.addEventListener('click', () => void this.chooseAudio());
    });
    this.exportButtons.forEach((button) => {
      button.addEventListener('click', () => void this.exportMp3());
    });
    this.playButton.addEventListener('click', () => void this.togglePlayback());
    this.element.querySelector('#audio-trim-reset')?.addEventListener('click', () => this.resetTrim());
    this.volumeInput.addEventListener('input', () => {
      this.volumeDb = Number(this.volumeInput.value) || 0;
      this.volumeValue.textContent = formatDb(this.volumeDb);
      this.applyAudioNodes();
      this.syncDirty();
    });
    const bindEq = (input: HTMLInputElement, value: HTMLElement, update: (value: number) => void): void => {
      input.addEventListener('input', () => {
        const next = Number(input.value) || 0;
        update(next);
        value.textContent = formatDb(next);
        this.applyAudioNodes();
        this.syncPresetButtons();
        this.syncDirty();
      });
    };
    bindEq(this.lowInput, this.lowValue, (value) => { this.lowDb = value; });
    bindEq(this.midInput, this.midValue, (value) => { this.midDb = value; });
    bindEq(this.highInput, this.highValue, (value) => { this.highDb = value; });
    this.element.querySelector('[data-audio-volume-reset]')?.addEventListener('click', () => {
      this.volumeDb = 0;
      this.volumeInput.value = '0';
      this.volumeValue.textContent = '0 dB';
      this.applyAudioNodes();
      this.syncDirty();
    });
    this.element.querySelector('[data-audio-eq-reset]')?.addEventListener('click', () => {
      this.setEq(0, 0, 0);
    });
    this.presetButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const preset = EQ_PRESETS.find((item) => item.key === button.dataset.audioPreset);
        if (preset) this.setEq(preset.low, preset.mid, preset.high);
      });
    });
    this.bitrateSelect.addEventListener('change', () => {
      this.bitrate = Number(this.bitrateSelect.value) || 192;
    });
    this.runtimeButton.addEventListener('click', () => void this.downloadRuntime());
    this.element.querySelector('#audio-runtime-plugins')?.addEventListener('click', () => this.callbacks.openPlugins());

    this.waveCanvas.addEventListener('pointerdown', (event) => this.onWavePointerDown(event));
    window.addEventListener('pointermove', (event) => this.onWavePointerMove(event));
    window.addEventListener('pointerup', () => this.onWavePointerUp());

    this.element.addEventListener('dragover', (event) => {
      if (!event.dataTransfer?.types.includes('Files')) return;
      event.preventDefault();
      this.element.classList.add('audio-drag');
    });
    this.element.addEventListener('dragleave', (event) => {
      if (!this.element.contains(event.relatedTarget as Node | null)) {
        this.element.classList.remove('audio-drag');
      }
    });
    this.element.addEventListener('drop', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.element.classList.remove('audio-drag');
      const file = event.dataTransfer?.files?.[0];
      if (file) void this.loadDroppedFile(file);
    });

    window.nyxel.video.onProgress((progress) => this.onRuntimeProgress(progress));
  }

  private async chooseAudio(): Promise<void> {
    const path = await window.nyxel.dialog.openAudio();
    if (path) await this.loadPath(path);
  }

  private async loadDroppedFile(file: File): Promise<void> {
    if (!AUDIO_FILE_PATTERN.test(file.name)) {
      this.callbacks.toast('只支持 MP3 / WAV / OGG / M4A / AAC / FLAC 音频', 'error');
      return;
    }
    let filePath = '';
    try {
      filePath = window.nyxel.library.getPathForFile(file) || '';
    } catch {
      filePath = '';
    }
    try {
      const buffer = await file.arrayBuffer();
      await this.loadArrayBuffer(buffer, file.name, filePath, file.size);
    } catch (error) {
      this.callbacks.toast(`打开音频失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  }

  private ensureContext(): AudioContext {
    if (!this.audioContext) this.audioContext = new AudioContext({ latencyHint: 'interactive' });
    return this.audioContext;
  }

  private async loadArrayBuffer(data: ArrayBuffer, name: string, path: string, size: number): Promise<void> {
    this.stopPlayback();
    try {
      const context = this.ensureContext();
      const decoded = await context.decodeAudioData(data.slice(0));
      this.buffer = decoded;
      this.filePath = path;
      this.duration = Math.max(0.01, decoded.duration);
      this.trimStart = 0;
      this.trimEnd = this.duration;
      this.playhead = 0;
      this.playheadLabel.textContent = formatTime(0);
      this.peaks = this.computePeaks(decoded);
      this.emptyState.classList.add('hidden');
      this.workspace.classList.remove('hidden');
      this.fileNameLabel.textContent = name;
      this.fileMetaLabel.textContent = `${formatTime(decoded.duration)} · ${decoded.numberOfChannels} 声道 · ${formatBytes(size)}`;
      this.updateTimeLabels();
      this.updateExportState();
      this.syncDirty();
      this.callbacks.status.set(name, `${formatTime(decoded.duration)} · ${formatBytes(size)}`, '');
      window.requestAnimationFrame(() => this.renderWaveBase());
    } catch (error) {
      console.warn('audio decode failed', error);
      this.callbacks.toast('无法解码这个音频文件，请换用 MP3 / WAV / OGG / M4A / AAC / FLAC', 'error');
    }
  }

  private computePeaks(buffer: AudioBuffer): Float32Array {
    const buckets = 1800;
    const peaks = new Float32Array(buckets);
    const channels = Math.min(2, buffer.numberOfChannels);
    const length = buffer.length;
    for (let bucket = 0; bucket < buckets; bucket += 1) {
      const start = Math.floor((bucket / buckets) * length);
      const end = Math.min(length, Math.max(start + 1, Math.floor(((bucket + 1) / buckets) * length)));
      const step = Math.max(1, Math.floor((end - start) / 128));
      let peak = 0;
      for (let channel = 0; channel < channels; channel += 1) {
        const channelData = buffer.getChannelData(channel);
        for (let index = start; index < end; index += step) {
          const value = Math.abs(channelData[index]);
          if (value > peak) peak = value;
        }
      }
      peaks[bucket] = peak;
    }
    return peaks;
  }

  private renderWaveBase(): void {
    if (!this.buffer || !this.peaks) return;
    const rect = this.waveCanvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(rect.width * dpr));
    const height = Math.max(1, Math.round(rect.height * dpr));
    if (this.waveCanvas.width !== width || this.waveCanvas.height !== height) {
      this.waveCanvas.width = width;
      this.waveCanvas.height = height;
    }
    this.waveWidth = width;
    this.waveHeight = height;
    this.readWaveColors();
    const base = document.createElement('canvas');
    base.width = width;
    base.height = height;
    const context = base.getContext('2d');
    if (!context) return;
    const colors = this.waveColors;
    context.fillStyle = colors.background;
    context.fillRect(0, 0, width, height);

    const startX = (this.trimStart / this.duration) * width;
    const endX = (this.trimEnd / this.duration) * width;
    const centerY = height / 2;
    const barWidth = Math.max(1, width / this.peaks.length);
    for (let index = 0; index < this.peaks.length; index += 1) {
      const x = (index / this.peaks.length) * width;
      const inside = x >= startX && x <= endX;
      const amplitude = Math.max(0.012, this.peaks[index]);
      const barHeight = Math.max(1, amplitude * height * 0.46);
      context.fillStyle = inside ? colors.accent : colors.muted;
      context.globalAlpha = inside ? 0.72 : 0.3;
      context.fillRect(x, centerY - barHeight, Math.max(1, barWidth - 0.3), barHeight * 2);
    }
    context.globalAlpha = 1;

    context.fillStyle = 'rgba(0, 0, 0, 0.45)';
    context.fillRect(0, 0, startX, height);
    context.fillRect(endX, 0, width - endX, height);

    context.strokeStyle = colors.accent;
    context.lineWidth = Math.max(2, dpr * 1.4);
    context.beginPath();
    context.moveTo(startX + 1, 0);
    context.lineTo(startX + 1, height);
    context.moveTo(endX - 1, 0);
    context.lineTo(endX - 1, height);
    context.stroke();

    const handleWidth = Math.max(6, dpr * 4);
    context.fillStyle = colors.accent;
    context.fillRect(startX, centerY - 14 * dpr, handleWidth, 28 * dpr);
    context.fillRect(endX - handleWidth, centerY - 14 * dpr, handleWidth, 28 * dpr);

    context.strokeStyle = colors.border;
    context.lineWidth = 1;
    context.strokeRect(0.5, 0.5, width - 1, height - 1);

    this.waveBase = base;
    this.drawWave();
  }

  private readWaveColors(): void {
    const styles = getComputedStyle(this.element);
    const read = (name: string, fallback: string): string => styles.getPropertyValue(name).trim() || fallback;
    this.waveColors = {
      background: read('--panel-2', '#12161d'),
      accent: read('--accent', '#5aa9ff'),
      border: read('--border-strong', '#2c3442'),
      muted: read('--muted', '#76849a')
    };
  }

  private drawWave(): void {
    if (!this.waveBase) return;
    const context = this.waveCanvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, this.waveCanvas.width, this.waveCanvas.height);
    context.drawImage(this.waveBase, 0, 0);
    if (!this.duration) return;
    const x = Math.max(0, Math.min(1, this.playhead / this.duration)) * this.waveCanvas.width;
    context.strokeStyle = '#ff6b6b';
    context.lineWidth = Math.max(1, (window.devicePixelRatio || 1));
    context.beginPath();
    context.moveTo(x + 0.5, 0);
    context.lineTo(x + 0.5, this.waveCanvas.height);
    context.stroke();
  }

  private onWavePointerDown(event: PointerEvent): void {
    if (!this.buffer) return;
    const rect = this.waveCanvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
    const startX = (this.trimStart / this.duration) * rect.width;
    const endX = (this.trimEnd / this.duration) * rect.width;
    const startDistance = Math.abs(x - startX);
    const endDistance = Math.abs(x - endX);
    if (Math.min(startDistance, endDistance) <= 12) {
      this.draggingHandle = startDistance <= endDistance ? 'start' : 'end';
      this.stopPlayback();
      try {
        this.waveCanvas.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic pointer events may not have an active pointer.
      }
      event.preventDefault();
      this.updateTrimFromPointer(x, rect.width);
      return;
    }
    const rawTime = (x / rect.width) * this.duration;
    if (rawTime < this.trimStart || rawTime > this.trimEnd) {
      if (this.playing) this.stopPlayback();
      this.playhead = Math.max(this.trimStart, Math.min(this.trimEnd, rawTime));
      this.playheadLabel.textContent = formatTime(this.playhead);
      this.drawWave();
      return;
    }
    this.playhead = rawTime;
    this.playheadLabel.textContent = formatTime(rawTime);
    this.drawWave();
    // Clicking inside the selection auditions from that point instead of restarting at the trim start.
    void this.startPlayback();
  }

  private onWavePointerMove(event: PointerEvent): void {
    if (!this.draggingHandle) return;
    const rect = this.waveCanvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
    this.updateTrimFromPointer(x, rect.width);
  }

  private onWavePointerUp(): void {
    if (!this.draggingHandle) return;
    this.draggingHandle = null;
  }

  private updateTrimFromPointer(x: number, width: number): void {
    const minGap = Math.min(0.05, this.duration * 0.01);
    const time = Math.max(0, Math.min(this.duration, (x / width) * this.duration));
    if (this.draggingHandle === 'start') {
      this.trimStart = Math.min(time, this.trimEnd - minGap);
    } else {
      this.trimEnd = Math.max(time, this.trimStart + minGap);
    }
    this.trimStart = Math.max(0, Math.min(this.trimStart, this.duration - minGap));
    this.trimEnd = Math.min(this.duration, Math.max(this.trimEnd, this.trimStart + minGap));
    if (this.playhead < this.trimStart) this.playhead = this.trimStart;
    if (this.playhead > this.trimEnd) this.playhead = this.trimEnd;
    this.playheadLabel.textContent = formatTime(this.playhead);
    this.updateTimeLabels();
    this.syncDirty();
    this.renderWaveBase();
  }

  private updateTimeLabels(): void {
    this.startTimeLabel.textContent = formatTime(this.trimStart);
    this.endTimeLabel.textContent = formatTime(this.trimEnd);
    this.selectionLabel.textContent = formatTime(Math.max(0, this.trimEnd - this.trimStart));
  }

  private resetTrim(): void {
    this.trimStart = 0;
    this.trimEnd = this.duration;
    this.playhead = 0;
    this.playheadLabel.textContent = formatTime(0);
    this.updateTimeLabels();
    this.syncDirty();
    this.renderWaveBase();
  }

  private setEq(low: number, mid: number, high: number): void {
    this.lowDb = low;
    this.midDb = mid;
    this.highDb = high;
    this.lowInput.value = String(low);
    this.midInput.value = String(mid);
    this.highInput.value = String(high);
    this.lowValue.textContent = formatDb(low);
    this.midValue.textContent = formatDb(mid);
    this.highValue.textContent = formatDb(high);
    this.applyAudioNodes();
    this.syncPresetButtons();
    this.syncDirty();
  }

  private resetEditsAfterBake(): void {
    this.volumeDb = 0;
    this.volumeInput.value = '0';
    this.volumeValue.textContent = '0 dB';
    this.setEq(0, 0, 0);
    this.trimStart = 0;
    this.trimEnd = this.duration;
    this.playhead = 0;
    this.playheadLabel.textContent = formatTime(0);
    this.updateTimeLabels();
    this.applyAudioNodes();
    this.syncDirty();
  }

  private syncPresetButtons(): void {
    this.presetButtons.forEach((button) => {
      const preset = EQ_PRESETS.find((item) => item.key === button.dataset.audioPreset);
      const active = Boolean(preset && preset.low === this.lowDb && preset.mid === this.midDb && preset.high === this.highDb);
      button.classList.toggle('active', active);
    });
  }

  private ensureNodes(): void {
    const context = this.audioContext;
    if (!context) return;
    if (this.gainNode && this.lowFilter && this.midFilter && this.highFilter) return;
    const low = context.createBiquadFilter();
    low.type = 'lowshelf';
    low.frequency.value = 200;
    const mid = context.createBiquadFilter();
    mid.type = 'peaking';
    mid.frequency.value = 1000;
    mid.Q.value = 1;
    const high = context.createBiquadFilter();
    high.type = 'highshelf';
    high.frequency.value = 4000;
    const gain = context.createGain();
    low.connect(mid);
    mid.connect(high);
    high.connect(gain);
    gain.connect(context.destination);
    this.lowFilter = low;
    this.midFilter = mid;
    this.highFilter = high;
    this.gainNode = gain;
  }

  private applyAudioNodes(): void {
    if (this.gainNode) this.gainNode.gain.value = Math.pow(10, this.volumeDb / 20);
    if (this.lowFilter) this.lowFilter.gain.value = this.lowDb;
    if (this.midFilter) this.midFilter.gain.value = this.midDb;
    if (this.highFilter) this.highFilter.gain.value = this.highDb;
  }

  private async togglePlayback(): Promise<void> {
    if (this.playing) {
      this.stopPlayback();
      return;
    }
    await this.startPlayback();
  }

  private async startPlayback(): Promise<void> {
    if (!this.buffer) return;
    const context = this.ensureContext();
    await context.resume();
    this.stopSource();
    this.ensureNodes();
    if (!this.gainNode || !this.lowFilter || !this.midFilter || !this.highFilter) return;
    const source = context.createBufferSource();
    source.buffer = this.buffer;
    source.connect(this.lowFilter);
    this.applyAudioNodes();
    this.sourceNode = source;
    if (this.playhead < this.trimStart || this.playhead >= this.trimEnd) {
      this.playhead = this.trimStart;
    }
    const offset = this.playhead;
    const duration = Math.max(0.01, this.trimEnd - offset);
    this.startedAt = context.currentTime;
    this.startOffset = offset;
    this.playing = true;
    this.playButton.textContent = '暂停';
    source.onended = () => {
      if (!this.playing) return;
      if (this.loopCheckbox.checked) {
        this.playhead = this.trimStart;
        void this.startPlayback();
        return;
      }
      this.playing = false;
      this.playhead = this.trimEnd;
      this.playheadLabel.textContent = formatTime(this.playhead);
      this.playButton.textContent = '播放';
      this.drawWave();
    };
    source.start(0, offset, duration);
    this.tick();
  }

  private tick = (): void => {
    if (!this.playing || !this.audioContext) return;
    const time = this.startOffset + (this.audioContext.currentTime - this.startedAt);
    this.playhead = Math.max(this.trimStart, Math.min(this.trimEnd, time));
    this.playheadLabel.textContent = formatTime(this.playhead);
    this.drawWave();
    this.raf = requestAnimationFrame(this.tick);
  };

  private stopSource(): void {
    if (this.sourceNode) {
      this.sourceNode.onended = null;
      try {
        this.sourceNode.stop();
      } catch {
        // Source may already have stopped.
      }
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  private stopPlayback(): void {
    this.playing = false;
    this.stopSource();
    this.playButton.textContent = '播放';
    this.drawWave();
  }

  private updateExportState(): void {
    const disabled = !this.buffer || !this.filePath || this.exporting;
    this.exportButtons.forEach((button) => {
      button.disabled = disabled;
      button.textContent = this.exporting ? '导出中…' : '导出 MP3';
    });
  }

  private syncDirty(): void {
    this.dirty =
      Math.abs(this.volumeDb) > 0.01 ||
      this.lowDb !== 0 ||
      this.midDb !== 0 ||
      this.highDb !== 0 ||
      this.trimStart > 0.005 ||
      this.trimEnd < this.duration - 0.005;
    this.updateEditStatus();
  }

  private updateEditStatus(): void {
    if (!this.exportStatus) return;
    this.exportStatus.textContent = !this.buffer
      ? '导入音频后可调整'
      : this.dirty
        ? '有未导出的调整，点「导出 MP3」写入文件'
        : '当前没有未导出的调整';
    this.exportStatus.classList.toggle('dirty', this.dirty);
  }

  private async refreshRuntime(): Promise<boolean> {
    try {
      const status = await window.nyxel.video.status();
      this.runtimeAvailable = status.available;
      this.runtimeDownloading = status.downloading;
      this.renderRuntime();
      if (status.progress && (status.progress.phase === 'download' || status.progress.phase === 'extract')) {
        this.onRuntimeProgress(status.progress);
      }
      return status.available;
    } catch {
      this.runtimeAvailable = false;
      this.renderRuntime();
      return false;
    }
  }

  private renderRuntime(): void {
    this.runtimeBox.classList.toggle('hidden', this.runtimeAvailable);
    this.runtimeButton.disabled = this.runtimeDownloading;
    this.runtimeButton.textContent = this.runtimeDownloading ? '下载中…' : '下载组件';
    if (this.runtimeAvailable) this.runtimeBar.style.width = '0%';
    else if (!this.runtimeDownloading && !this.runtimeBar.style.width) {
      this.runtimeText.textContent = '导出 MP3 需要 ffmpeg 音频组件';
    }
  }

  private onRuntimeProgress(progress: VideoProgress): void {
    if (progress.phase !== 'download' && progress.phase !== 'extract') return;
    this.runtimeBox.classList.remove('hidden');
    const percent = Math.max(0, Math.min(100, progress.percent || 0));
    this.runtimeBar.style.width = `${percent}%`;
    this.runtimeText.textContent = progress.message ?? (progress.phase === 'extract' ? '正在解压音频组件…' : `正在下载音频组件 ${percent.toFixed(0)}%`);
  }

  private async downloadRuntime(): Promise<void> {
    if (this.runtimeDownloading) return;
    this.runtimeDownloading = true;
    this.renderRuntime();
    try {
      const result = await window.nyxel.video.download();
      if (!result.ok) {
        this.callbacks.toast(`音频组件下载失败：${result.error ?? '未知错误'}`, 'error');
      } else {
        this.callbacks.toast('音频组件已就绪', 'success');
      }
      this.runtimeAvailable = result.status.available;
      this.runtimeDownloading = false;
      this.renderRuntime();
    } catch (error) {
      this.callbacks.toast(`音频组件下载失败：${error instanceof Error ? error.message : String(error)}`, 'error');
      this.runtimeDownloading = false;
      this.renderRuntime();
    }
  }

  private async exportMp3(): Promise<void> {
    if (!this.buffer) {
      this.callbacks.toast('请先导入音频', 'info');
      return;
    }
    if (!this.filePath) {
      this.callbacks.toast('无法定位源音频文件，请通过「导入音频」选择文件后再导出', 'error');
      return;
    }
    if (this.exporting) return;
    const available = this.runtimeAvailable || (await this.refreshRuntime());
    if (!available) {
      this.runtimeBox.classList.remove('hidden');
      this.callbacks.toast('导出 MP3 需要先下载 ffmpeg 音频组件', 'info');
      return;
    }
    this.exporting = true;
    this.updateExportState();
    try {
      const options: AudioExportOptions = {
        inputPath: this.filePath,
        start: this.trimStart,
        end: this.trimEnd,
        volumeDb: this.volumeDb,
        lowDb: this.lowDb,
        midDb: this.midDb,
        highDb: this.highDb,
        bitrate: this.bitrate
      };
      const result = await window.nyxel.audio.exportMp3(options);
      if (result.cancelled) return;
      if (result.ok) {
        const outputPath = result.path ?? '';
        const overwritten = Boolean(
          outputPath && this.filePath && outputPath.toLowerCase() === this.filePath.toLowerCase()
        );
        this.dirty = false;
        this.updateEditStatus();
        if (overwritten) {
          this.resetEditsAfterBake();
          await this.loadPath(this.filePath);
          this.callbacks.toast('已覆盖原文件并重新载入', 'success');
        } else {
          this.callbacks.toast(`已导出 MP3：${outputPath}`, 'success');
        }
      } else {
        this.callbacks.toast(`导出失败：${result.error ?? '未知错误'}`, 'error');
      }
    } catch (error) {
      this.callbacks.toast(`导出失败：${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally {
      this.exporting = false;
      this.updateExportState();
    }
  }
}
