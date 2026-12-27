import { Side } from '../game/types';

interface BubbleEntry {
  el: HTMLDivElement;
  pieceId: string | null;
  expiresAt: number;
}

/**
 * Displays up to 2 simultaneous comic speech bubbles anchored over 3D chibi heads
 * (or fixed bottom-right corner badge when no piece anchor is available).
 */
export class SpeechBubbleManager {
  private layer: HTMLDivElement;
  private entries: BubbleEntry[] = [];
  private rafId: number | null = null;
  private projectFn: (pieceId: string) => { x: number; y: number } | null;

  constructor(
    parent: HTMLElement,
    projectFn: (pieceId: string) => { x: number; y: number } | null
  ) {
    this.projectFn = projectFn;
    this.layer = document.createElement('div');
    this.layer.className = 'speech-layer';
    parent.appendChild(this.layer);
    this.loop();
  }

  public show(opts: {
    speaker: string;
    side: Side;
    text: string;
    pieceId?: string | null;
    durationMs?: number;
  }): void {
    // Limit simultaneous bubbles to 2
    while (this.entries.length >= 2) {
      const oldest = this.entries.shift();
      oldest?.el.remove();
    }

    const el = document.createElement('div');
    el.className = `speech-bubble side-${opts.side}`;
    el.innerHTML = `
      <div class="speech-speaker">${escapeHtml(opts.speaker)}</div>
      <div class="speech-text">${escapeHtml(opts.text)}</div>
    `;
    this.layer.appendChild(el);

    const entry: BubbleEntry = {
      el,
      pieceId: opts.pieceId ?? null,
      expiresAt: performance.now() + (opts.durationMs ?? 3400),
    };
    this.entries.push(entry);
    this.positionEntry(entry, this.entries.length - 1);
  }

  public clear(): void {
    for (const e of this.entries) e.el.remove();
    this.entries = [];
  }

  private positionEntry(entry: BubbleEntry, index: number): void {
    if (entry.pieceId) {
      const pt = this.projectFn(entry.pieceId);
      if (pt) {
        const clampedX = Math.max(125, Math.min(window.innerWidth - 125, pt.x));
        const clampedY = Math.max(96, Math.min(window.innerHeight - 130, pt.y - 26));
        entry.el.style.left = `${clampedX}px`;
        entry.el.style.top = `${clampedY}px`;
        entry.el.classList.remove('is-corner');
        return;
      }
    }
    entry.el.classList.add('is-corner');
    entry.el.style.left = '';
    entry.el.style.top = `${110 + index * 96}px`;
  }

  private loop = (): void => {
    this.rafId = window.requestAnimationFrame(this.loop);
    const now = performance.now();
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const e = this.entries[i];
      if (now >= e.expiresAt) {
        e.el.remove();
        this.entries.splice(i, 1);
      } else {
        this.positionEntry(e, i);
        if (e.expiresAt - now < 380) {
          e.el.style.opacity = `${Math.max(0, (e.expiresAt - now) / 380)}`;
        }
      }
    }
  };

  public dispose(): void {
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    this.clear();
    this.layer.remove();
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
