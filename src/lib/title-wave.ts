import { audioMonitor } from './audio-monitor';

const ACTIVE_FPS = 30;
const IDLE_CHECK_MS = 600;
const SOUND_THRESHOLD = 8;

export function startTitleWave(canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  let stopped = false;
  let raf = 0;
  let timer = 0;
  let gradient: CanvasGradient | null = null;
  let gradientKey = '';
  let lastFrame = 0;

  const canRun = (): boolean =>
    !stopped &&
    canvas.isConnected &&
    canvas.clientWidth > 0 &&
    !document.hidden &&
    document.hasFocus();

  const stopLoops = (): void => {
    cancelAnimationFrame(raf);
    raf = 0;
    window.clearTimeout(timer);
    timer = 0;
  };

  const resize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gradient = null;
  };

  const getGradient = (width: number, height: number): CanvasGradient => {
    const glacier = document.documentElement.dataset.theme === 'light';
    const key = `${width}x${height}:${glacier ? 'light' : 'dark'}`;
    if (gradient && gradientKey === key) return gradient;
    const next = ctx.createLinearGradient(0, height, 0, 0);
    if (glacier) {
      next.addColorStop(0, 'rgba(47, 143, 221, 0.3)');
      next.addColorStop(0.55, 'rgba(112, 190, 242, 0.74)');
      next.addColorStop(1, 'rgba(224, 244, 255, 0.94)');
    } else {
      next.addColorStop(0, 'rgba(138, 109, 47, 0.32)');
      next.addColorStop(0.55, 'rgba(212, 175, 55, 0.76)');
      next.addColorStop(1, 'rgba(255, 238, 180, 0.96)');
    }
    gradient = next;
    gradientKey = key;
    return next;
  };

  const sampleSound = (): { sounding: boolean; frequency: Uint8Array | null } => {
    if (!audioMonitor.isActive) return { sounding: false, frequency: null };
    // Near-silent loopback noise still produces non-zero FFT bins; gate on RMS first.
    if (audioMonitor.readMetrics().db < -50) return { sounding: false, frequency: null };
    const frequency = audioMonitor.readFrequency();
    let peak = 0;
    for (let index = 0; index < frequency.length; index += 1) {
      if (frequency[index] > peak) peak = frequency[index];
    }
    return { sounding: peak > SOUND_THRESHOLD, frequency };
  };

  const paint = (frequency: Uint8Array | null, animate: boolean): void => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);
    const barWidth = 2;
    const gap = 2;
    const barCount = Math.max(18, Math.floor(width / (barWidth + gap)));
    ctx.fillStyle = getGradient(width, height);
    ctx.shadowBlur = 0;
    const active = frequency !== null;
    for (let index = 0; index < barCount; index += 1) {
      let amplitude: number;
      if (active && frequency) {
        const bin = Math.min(
          frequency.length - 1,
          Math.floor(Math.pow(index / barCount, 1.65) * frequency.length * 0.7)
        );
        amplitude = Math.max(0.025, frequency[bin] / 255);
      } else {
        // Idle state is a still wave; only the active audio state animates.
        amplitude = 0.055 + Math.max(0, Math.sin(index * 0.34 + 1.2)) * 0.075;
      }
      const barHeight = Math.max(1.5, amplitude * (height - 2));
      const x = index * (barWidth + gap);
      ctx.globalAlpha = active ? 0.42 + amplitude * 0.58 : 0.3;
      ctx.fillRect(x, height - barHeight, barWidth, barHeight);
    }
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = document.documentElement.dataset.theme === 'light'
      ? 'rgba(112, 190, 242, 0.24)'
      : 'rgba(212, 175, 55, 0.24)';
    ctx.fillRect(0, height - 1, width, 1);
    ctx.globalAlpha = 1;
    if (animate) lastFrame = performance.now();
  };

  const scheduleIdle = (): void => {
    if (!canRun()) return;
    timer = window.setTimeout(() => {
      timer = 0;
      if (!canRun()) return;
      const { sounding, frequency } = sampleSound();
      if (sounding) {
        paint(frequency, true);
        startActive();
        return;
      }
      paint(null, false);
      scheduleIdle();
    }, IDLE_CHECK_MS);
  };

  const startActive = (): void => {
    cancelAnimationFrame(raf);
    raf = 0;
    const frame = (now: number): void => {
      if (!canRun()) return;
      if (now - lastFrame >= 1000 / ACTIVE_FPS - 1) {
        const { sounding, frequency } = sampleSound();
        if (!sounding) {
          paint(null, false);
          scheduleIdle();
          return;
        }
        paint(frequency, true);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  };

  const restart = (): void => {
    stopLoops();
    if (!canRun()) return;
    const { sounding, frequency } = sampleSound();
    if (sounding) {
      paint(frequency, true);
      startActive();
    } else {
      paint(null, false);
      scheduleIdle();
    }
  };

  resize();
  const resizeObserver = new ResizeObserver(() => {
    resize();
    restart();
  });
  resizeObserver.observe(canvas);
  const classObserver = new MutationObserver(restart);
  classObserver.observe(canvas, { attributes: true, attributeFilter: ['class', 'style'] });
  window.addEventListener('resize', resize);
  window.addEventListener('focus', restart);
  window.addEventListener('blur', stopLoops);
  document.addEventListener('visibilitychange', restart);
  restart();

  return () => {
    stopped = true;
    stopLoops();
    resizeObserver.disconnect();
    classObserver.disconnect();
    window.removeEventListener('resize', resize);
    window.removeEventListener('focus', restart);
    window.removeEventListener('blur', stopLoops);
    document.removeEventListener('visibilitychange', restart);
  };
}
