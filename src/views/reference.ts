import type { ViewCallbacks } from '../types';

const STORAGE_KEY = 'nyxel.reference.image';

export class ReferenceView {
  readonly element: HTMLElement;

  private callbacks: ViewCallbacks;
  private emptyState: HTMLElement;
  private workspace: HTMLElement;
  private image: HTMLImageElement;
  private name: HTMLElement;
  private meta: HTMLElement;
  private path = '';
  private dragDepth = 0;

  constructor(callbacks: ViewCallbacks) {
    this.callbacks = callbacks;
    this.element = document.createElement('div');
    this.element.className = 'view reference-view';
    this.element.innerHTML = `
      <div class="view-toolbar">
        <strong class="files-title">参考图</strong>
        <button data-board>多图参考板</button>
        <span class="spacer"></span>
        <button type="button" class="primary" data-ref-open>打开图片</button>
        <button type="button" data-ref-pin>置顶显示</button>
        <button type="button" data-ref-close-window>关闭置顶</button>
      </div>
      <div class="view-body reference-body">
        <section class="reference-empty" id="reference-empty">
          <span class="reference-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><rect x="3.5" y="4" width="17" height="16" rx="2.2"/><circle cx="8.4" cy="9" r="1.5"/><path d="m4.5 17 4.7-4.4 3.2 2.9 3-2.8 4.1 4.3"/></svg>
          </span>
          <strong>拖入参考图，或点「打开图片」</strong>
          <span>支持 PNG / JPG / WebP / BMP · 单张切换</span>
          <button type="button" class="primary" data-ref-open>打开图片</button>
        </section>
        <div class="reference-workspace hidden" id="reference-workspace">
          <div class="reference-preview">
            <img id="reference-image" alt="参考图" draggable="false">
          </div>
          <aside class="reference-side">
            <div class="reference-side-head">
              <strong>参考图</strong>
              <span id="reference-name">未选择</span>
            </div>
            <div class="reference-file-meta" id="reference-meta"></div>
            <button type="button" data-ref-open>更换图片</button>
            <button type="button" class="primary" data-ref-pin>置顶显示</button>
            <button type="button" data-ref-close-window>关闭置顶窗口</button>
            <p class="reference-hint">置顶窗口中：滚轮缩放，拖动画面平移，双击适应窗口；鼠标移入底部可分别调节背景玻璃和图片透明度。</p>
          </aside>
        </div>
      </div>
    `;

    this.emptyState = this.element.querySelector('#reference-empty') as HTMLElement;
    this.workspace = this.element.querySelector('#reference-workspace') as HTMLElement;
    this.image = this.element.querySelector('#reference-image') as HTMLImageElement;
    this.name = this.element.querySelector('#reference-name') as HTMLElement;
    this.meta = this.element.querySelector('#reference-meta') as HTMLElement;

    this.element.querySelector('[data-board]')!.addEventListener('click',()=>void window.nyxel.reference.openWindow(''));
    this.element.querySelectorAll('[data-ref-open]').forEach((button) => {
      button.addEventListener('click', () => void this.openImage());
    });
    this.element.querySelectorAll('[data-ref-pin]').forEach((button) => {
      button.addEventListener('click', () => void this.pinWindow());
    });
    this.element.querySelectorAll('[data-ref-close-window]').forEach((button) => {
      button.addEventListener('click', () => void window.nyxel.reference.closeWindow());
    });

    this.element.addEventListener('dragover', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      this.element.classList.add('reference-drop');
    });
    this.element.addEventListener('dragenter', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.dragDepth += 1;
      this.element.classList.add('reference-drop');
    });
    this.element.addEventListener('dragleave', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.dragDepth = Math.max(0, this.dragDepth - 1);
      if (!this.dragDepth) this.element.classList.remove('reference-drop');
    });
    window.nyxel.reference.onImageChanged((path) => {
      if (path && path !== this.path) void this.loadPath(path, false);
    });

    this.element.addEventListener('drop', (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.dragDepth = 0;
      this.element.classList.remove('reference-drop');
      const file = event.dataTransfer?.files?.[0];
      if (!file) return;
      if (!/\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name)) {
        this.callbacks.toast('只支持 PNG / JPG / WebP / BMP / GIF 图片', 'error');
        return;
      }
      let path = '';
      try {
        path = window.nyxel.library.getPathForFile(file) || '';
      } catch {
        path = '';
      }
      if (!path) {
        this.callbacks.toast('无法定位拖入的图片，请使用「打开图片」', 'info');
        return;
      }
      void this.loadPath(path);
    });
  }

  deactivate(): void {
    // The reference view keeps its image selection in memory.
  }

  async activate(): Promise<void> {
    if (this.path) {
      await this.loadPath(this.path, false);
      return;
    }
    let saved = '';
    try {
      saved = localStorage.getItem(STORAGE_KEY) ?? '';
    } catch {
      saved = '';
    }
    if (saved) await this.loadPath(saved, false);
  }

  private async openImage(): Promise<void> {
    const path = await window.nyxel.dialog.openImage();
    if (path) await this.loadPath(path);
  }

  private async loadPath(path: string, reveal = true): Promise<void> {
    const applied = await window.nyxel.reference.setImage(path);
    if (!applied.ok) {
      this.callbacks.toast(applied.error ?? '无法读取参考图', 'error');
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
      this.path = '';
      return;
    }
    this.path = path;
    try { localStorage.setItem(STORAGE_KEY, path); } catch { /* ignore */ }
    this.name.textContent = path.split(/[\\/]/).pop() || path;
    this.image.src = window.nyxel.reference.mediaUrl(path);
    this.image.onload = () => {
      this.emptyState.classList.add('hidden');
      this.workspace.classList.remove('hidden');
      this.meta.textContent = `${this.image.naturalWidth} × ${this.image.naturalHeight}`;
      if (reveal) this.callbacks.status.set('参考图', this.name.textContent ?? '', '');
    };
    this.image.onerror = () => {
      this.callbacks.toast('参考图加载失败，可能已被移动或删除', 'error');
      this.path = '';
      this.workspace.classList.add('hidden');
      this.emptyState.classList.remove('hidden');
      try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    };
  }

  private async pinWindow(): Promise<void> {
    if (!this.path) {
      this.callbacks.toast('请先选择一张参考图', 'info');
      return;
    }
    const result = await window.nyxel.reference.openWindow(this.path);
    if (result.ok) this.callbacks.toast('参考图已置顶显示', 'success');
    else this.callbacks.toast(result.error ?? '无法打开置顶窗口', 'error');
  }
}
