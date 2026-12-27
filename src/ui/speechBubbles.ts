import { Side } from '../game/types';

interface BubbleEntry {
  el: HTMLDivElement;
  pieceId: string | null;
  expiresAt: number;
}

/**
 * Displays up to 2 simultaneous comic speech bubbles anchored over 3D chibi heads
 * (or fixed top-right corner badge when no piece anchor is available).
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
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isCompact = vw <= 768 || vh <= 520;

    const rect = entry.el.getBoundingClientRect();
    const bubbleW = rect.width > 0 ? rect.width : isCompact ? Math.min(210, vw * 0.68) : 245;
    const bubbleH = rect.height > 0 ? rect.height : isCompact ? 62 : 76;

    const edgePad = isCompact ? 10 : 16;
    const topSafe = isCompact ? 64 : 74;
    const bottomSafe = isCompact ? 96 : 112;

    if (entry.pieceId) {
      const pt = this.projectFn(entry.pieceId);
      if (pt) {
        const halfW = bubbleW / 2;
        const minX = halfW + edgePad;
        const maxX = Math.max(minX, vw - halfW - edgePad);
        const clampedX = Math.max(minX, Math.min(maxX, pt.x));

        // Anchored bubble uses transform: translate(-50%, -100%), so y is its bottom edge
        const maxY = Math.max(topSafe + 24, vh - bottomSafe);
        const minY = Math.min(maxY, topSafe + bubbleH);
        const targetY = pt.y - (isCompact ? 20 : 26);
        const clampedY = Math.max(minY, Math.min(maxY, targetY));

        entry.el.style.left = `${clampedX}px`;
        entry.el.style.top = `${clampedY}px`;
        entry.el.classList.remove('is-corner');
        return;
      }
    }

    // Corner bubble uses transform: none, so top is its top edge
    entry.el.classList.add('is-corner');
    entry.el.style.left = '';
    const step = isCompact ? Math.max(66, bubbleH + 8) : 92;
    const maxTop = Math.max(topSafe, vh - bottomSafe - bubbleH);
    const cornerTop = Math.min(maxTop, topSafe + index * step);
    entry.el.style.top = `${cornerTop}px`;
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
