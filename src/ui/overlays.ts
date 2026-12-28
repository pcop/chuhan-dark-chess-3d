import {
  AI_PERSONAS,
  CHARACTER_ROSTER,
  getCharacterProfile,
  getSettlementSummary,
  SkitLine,
  TERRAIN_META,
} from '../game/story';
import {
  AIDifficulty,
  GameMode,
  GameState,
  GameVariant,
  PieceType,
  RuleConfig,
  Side,
  TerrainTheme,
} from '../game/types';
import { ExpressionState } from '../three/chibiFactory';
import { GalleryViewer } from '../three/galleryViewer';

export interface MatchConfig {
  variant: GameVariant;
  mode: GameMode;
  difficulty: AIDifficulty;
  terrain: TerrainTheme;
  rules: RuleConfig;
}

export class LobbyOverlay {
  public readonly el: HTMLDivElement;
  private config: MatchConfig;
  private onVariantPreview: (variant: GameVariant) => void;
  private onThemePreview: (theme: TerrainTheme) => void;
  private onStart: (cfg: MatchConfig) => void;
  private onOpenGallery: () => void;
  private onClickSfx: () => void;

  constructor(
    parent: HTMLElement,
    initial: MatchConfig,
    callbacks: {
      onVariantPreview: (variant: GameVariant) => void;
      onThemePreview: (theme: TerrainTheme) => void;
      onStart: (cfg: MatchConfig) => void;
      onOpenGallery: () => void;
      onClickSfx: () => void;
    }
  ) {
    this.config = {
      ...initial,
      variant: initial.variant ?? 'dark',
      rules: { ...initial.rules },
    };
    this.onVariantPreview = callbacks.onVariantPreview;
    this.onThemePreview = callbacks.onThemePreview;
    this.onStart = callbacks.onStart;
    this.onOpenGallery = callbacks.onOpenGallery;
    this.onClickSfx = callbacks.onClickSfx;

    this.el = document.createElement('div');
    this.el.className = 'lobby-overlay';
    parent.appendChild(this.el);
    this.render();
  }

  public show(): void {
    this.el.classList.remove('hidden');
    this.render();
  }

  public hide(): void {
    this.el.classList.add('hidden');
  }

  private render(): void {
    const { variant, mode, difficulty, terrain, rules } = this.config;
    const isXiangqi = variant === 'xiangqi';
    const aiSection =
      mode === 'pve'
        ? `
      <div class="lobby-section">
        <div class="section-label">AI 對手與難度</div>
        <div class="choice-row">
          ${(['easy', 'normal', 'hard'] as AIDifficulty[])
            .map((d) => {
              const p = AI_PERSONAS[d];
              return `
                <button type="button" class="choice-card ${difficulty === d ? 'active' : ''}" data-diff="${d}">
                  <div class="choice-title">${p.name} <span class="choice-badge">${p.badge}</span></div>
                  <div class="choice-desc">${p.description}</div>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>`
        : '';

    const rulesSection = isXiangqi
      ? `
        <div class="lobby-section">
          <div class="section-label">標準象棋規則與對戰設定</div>
          <div class="xiangqi-rule-note">
            紅先行・王不見王・將軍絕殺・60 回合無吃和局
          </div>
          <div class="toggle-grid">
            <label class="toggle-item">
              <input type="checkbox" data-rule="allowPvpUndo" ${rules.allowPvpUndo ? 'checked' : ''} />
              <span>PvP 允許悔棋</span>
            </label>
            <label class="toggle-item">
              <input type="checkbox" data-rule="autoRotatePvpCamera" ${rules.autoRotatePvpCamera ? 'checked' : ''} />
              <span>PvP 每回合自動旋轉 180°</span>
            </label>
          </div>
        </div>`
      : `
        <div class="lobby-section">
          <div class="section-label">進階規則設定（台灣標準暗棋預設）</div>
          <div class="toggle-grid">
            <label class="toggle-item">
              <input type="checkbox" data-rule="cannonCaptureFaceDown" ${rules.cannonCaptureFaceDown ? 'checked' : ''} />
              <span>炮可吃暗子（盲炸小心誤殺隊友！）</span>
            </label>
            <label class="toggle-item">
              <input type="checkbox" data-rule="allowChainCapture" ${rules.allowChainCapture ? 'checked' : ''} />
              <span>允許連吃（吃子後可續吃）</span>
            </label>
            <label class="toggle-item">
              <input type="checkbox" data-rule="allowPvpUndo" ${rules.allowPvpUndo ? 'checked' : ''} />
              <span>PvP 允許悔棋</span>
            </label>
            <label class="toggle-item">
              <input type="checkbox" data-rule="autoRotatePvpCamera" ${rules.autoRotatePvpCamera ? 'checked' : ''} />
              <span>PvP 每回合自動旋轉 180°</span>
            </label>
          </div>
        </div>`;

    this.el.innerHTML = `
      <div class="lobby-panel">
        <div class="lobby-header">
          <div class="lobby-kicker">霸王集團 VS 漢王科技</div>
          <h1 class="lobby-title">楚漢社畜象棋 3D</h1>
          <p class="lobby-sub">暗棋翻牌變身・標準 9×10 楚河漢界大盤・三套擬真地形・爆笑職場吐槽・純 Web Audio 古風配樂</p>
        </div>

        <div class="lobby-section">
          <div class="section-label">棋局玩法（點擊即時切換背景 3D 棋盤）</div>
          <div class="choice-row choice-row-2">
            <button type="button" class="choice-card ${variant === 'dark' ? 'active' : ''}" data-variant="dark">
              <div class="choice-title">暗棋模式 <span class="choice-badge">4×8 翻棋</span></div>
              <div class="choice-desc">經典半盤暗棋，隨機翻子定陣營、兵剋帥、炮隔山打牛。</div>
            </button>
            <button type="button" class="choice-card ${variant === 'xiangqi' ? 'active' : ''}" data-variant="xiangqi">
              <div class="choice-title">標準象棋 <span class="choice-badge">9×10 大盤</span></div>
              <div class="choice-desc">正統楚河漢界大盤對弈，九宮格・蹩馬腳・塞象眼・將軍絕殺！</div>
            </button>
          </div>
        </div>

        <div class="lobby-section">
          <div class="section-label">對戰模式</div>
          <div class="choice-row choice-row-2">
            <button type="button" class="choice-card ${mode === 'pve' ? 'active' : ''}" data-mode="pve">
              <div class="choice-title">人對電腦 (PvE) <span class="choice-badge">單人</span></div>
              <div class="choice-desc">挑戰三段難度搞笑職場主管 AI，支援免費悔棋。</div>
            </button>
            <button type="button" class="choice-card ${mode === 'pvp' ? 'active' : ''}" data-mode="pvp">
              <div class="choice-title">人對人熱座 (PvP) <span class="choice-badge">同機雙人</span></div>
              <div class="choice-desc">輪流操作同螢幕對弈，可開啟每回合自動旋轉視角 180°。</div>
            </button>
          </div>
        </div>

        ${aiSection}

        <div class="lobby-section">
          <div class="section-label">擬真 3D 地形（點擊即時預覽場景與配樂風格）</div>
          <div class="choice-row">
            ${(['valley', 'chibi', 'snow'] as TerrainTheme[])
              .map((t) => {
                const m = TERRAIN_META[t];
                return `
                  <button type="button" class="choice-card ${terrain === t ? 'active' : ''}" data-terrain="${t}">
                    <div class="choice-title">${m.name} <span class="choice-badge">${m.subtitle}</span></div>
                    <div class="choice-desc">${m.description}</div>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>

        ${rulesSection}

        <div class="lobby-actions">
          <button type="button" class="btn btn-gold" data-action="start">開始對局</button>
          <button type="button" class="btn" data-action="gallery">社畜武將圖鑑</button>
        </div>
      </div>
    `;

    this.el.querySelectorAll('[data-variant]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.onClickSfx();
        const nextVariant = btn.getAttribute('data-variant') as GameVariant;
        if (this.config.variant !== nextVariant) {
          this.config.variant = nextVariant;
          this.onVariantPreview(nextVariant);
        }
        this.render();
      });
    });

    this.el.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.onClickSfx();
        this.config.mode = btn.getAttribute('data-mode') as GameMode;
        this.render();
      });
    });

    this.el.querySelectorAll('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.onClickSfx();
        this.config.difficulty = btn.getAttribute('data-diff') as AIDifficulty;
        this.render();
      });
    });

    this.el.querySelectorAll('[data-terrain]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.onClickSfx();
        const theme = btn.getAttribute('data-terrain') as TerrainTheme;
        this.config.terrain = theme;
        this.onThemePreview(theme);
        this.render();
      });
    });

    this.el.querySelectorAll('[data-rule]').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        this.onClickSfx();
        const key = inp.getAttribute('data-rule') as keyof RuleConfig;
        this.config.rules[key] = (e.target as HTMLInputElement).checked;
      });
    });

    this.el.querySelector('[data-action="start"]')?.addEventListener('click', () => {
      this.onClickSfx();
      this.onStart({ ...this.config, rules: { ...this.config.rules } });
    });

    this.el.querySelector('[data-action="gallery"]')?.addEventListener('click', () => {
      this.onClickSfx();
      this.onOpenGallery();
    });
  }
}

export class IntroSkitModal {
  private el: HTMLDivElement;
  private lines: SkitLine[] = [];
  private index = 0;
  private onDone: (() => void) | null = null;
  private onClickSfx: () => void;

  constructor(parent: HTMLElement, onClickSfx: () => void) {
    this.onClickSfx = onClickSfx;
    this.el = document.createElement('div');
    this.el.className = 'skit-box hidden';
    parent.appendChild(this.el);
  }

  public isOpen(): boolean {
    return !this.el.classList.contains('hidden');
  }

  public open(lines: SkitLine[], onDone: () => void): void {
    this.lines = lines;
    this.index = 0;
    this.onDone = onDone;
    this.el.classList.remove('hidden');
    this.render();
  }

  public advance(): void {
    if (!this.isOpen()) return;
    this.onClickSfx();
    this.index += 1;
    if (this.index >= this.lines.length) {
      this.finish();
    } else {
      this.render();
    }
  }

  public finish(): void {
    this.el.classList.add('hidden');
    const cb = this.onDone;
    this.onDone = null;
    if (cb) cb();
  }

  private render(): void {
    const line = this.lines[this.index];
    if (!line) return;
    const isLast = this.index === this.lines.length - 1;
    this.el.innerHTML = `
      <div class="skit-speaker ${line.side}">
        <span>${line.speaker}</span>
        <span style="opacity:0.75;font-weight:500;">· ${line.role}</span>
      </div>
      <div class="skit-text">${line.text}</div>
      <div class="skit-actions">
        <span style="font-size:12px;color:#b7c0cc;">${this.index + 1} / ${this.lines.length}</span>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" data-act="skip">跳過劇情</button>
          <button type="button" class="btn btn-gold" data-act="next">${isLast ? '開戰！' : '下一句 ▶'}</button>
        </div>
      </div>
    `;
    this.el.querySelector('[data-act="skip"]')?.addEventListener('click', () => {
      this.onClickSfx();
      this.finish();
    });
    this.el.querySelector('[data-act="next"]')?.addEventListener('click', () => this.advance());
  }
}

export class SettlementModal {
  private el: HTMLDivElement;
  private onClickSfx: () => void;

  constructor(parent: HTMLElement, onClickSfx: () => void) {
    this.onClickSfx = onClickSfx;
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop hidden';
    parent.appendChild(this.el);
  }

  public show(
    state: GameState,
    mode: GameMode,
    difficulty: AIDifficulty,
    callbacks: { onRematch: () => void; onLobby: () => void }
  ): void {
    const sum = getSettlementSummary(state, mode, difficulty);
    this.el.classList.remove('hidden');
    this.el.innerHTML = `
      <div class="modal-card">
        <div class="hr-stamp">${sum.stamp}</div>
        <div class="grade-circle">${sum.grade}</div>
        <h2 style="font-size:22px;margin-bottom:8px;">${sum.headline}</h2>
        <p style="font-size:14px;color:#d8dee9;line-height:1.55;margin-bottom:14px;">${sum.verdict}</p>
        <div style="background:rgba(255,255,255,0.06);border-radius:12px;padding:12px;margin-bottom:18px;font-size:13px;">
          <div style="color:#f2c14e;font-weight:700;margin-bottom:4px;">${sum.mvpTitle}</div>
          <div>${sum.mvpText}</div>
        </div>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-gold" data-act="rematch">再戰一局</button>
          <button type="button" class="btn" data-act="lobby">回到大廳 / 換地形</button>
        </div>
      </div>
    `;
    this.el.querySelector('[data-act="rematch"]')?.addEventListener('click', () => {
      this.onClickSfx();
      this.hide();
      callbacks.onRematch();
    });
    this.el.querySelector('[data-act="lobby"]')?.addEventListener('click', () => {
      this.onClickSfx();
      this.hide();
      callbacks.onLobby();
    });
  }

  public hide(): void {
    this.el.classList.add('hidden');
  }
}

export class GalleryModal {
  private el: HTMLDivElement;
  private viewer: GalleryViewer | null = null;
  private activeSide: Side = 'red';
  private activeType: PieceType = 'general';
  private activeExpr: ExpressionState = 'normal';
  private onClickSfx: () => void;

  constructor(parent: HTMLElement, onClickSfx: () => void) {
    this.onClickSfx = onClickSfx;
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop hidden';
    parent.appendChild(this.el);
  }

  public open(): void {
    this.el.classList.remove('hidden');
    this.renderShell();
    const vp = this.el.querySelector('.gallery-viewport') as HTMLElement;
    if (this.viewer) {
      this.viewer.dispose();
    }
    this.viewer = new GalleryViewer(vp);
    this.updateSelection();
  }

  public close(): void {
    this.el.classList.add('hidden');
    if (this.viewer) {
      this.viewer.dispose();
      this.viewer = null;
    }
  }

  private renderShell(): void {
    this.el.innerHTML = `
      <div class="gallery-card">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div>
            <h2 style="font-size:20px;color:#f2c14e;">社畜武將 3D 圖鑑</h2>
            <p style="font-size:12px;color:#b7c0cc;">拖曳 360° 旋轉・滾輪縮放檢視盲盒細節・點擊下方按鈕預覽 5 種表情</p>
          </div>
          <button type="button" class="btn" data-act="close">關閉 ✕</button>
        </div>

        <div class="gallery-layout">
          <div>
            <div class="gallery-tabs">
              <button type="button" class="btn" data-side="red">紅方・霸王集團</button>
              <button type="button" class="btn" data-side="black">黑方・漢王科技</button>
            </div>
            <div class="gallery-viewport"></div>
            <div class="gallery-expr-row">
              <button type="button" class="expr-chip" data-expr="normal">待機</button>
              <button type="button" class="expr-chip" data-expr="attack">攻擊</button>
              <button type="button" class="expr-chip" data-expr="shocked">驚嚇</button>
              <button type="button" class="expr-chip" data-expr="sleepy">摸魚</button>
              <button type="button" class="expr-chip" data-expr="happy">勝利</button>
            </div>
            <div class="gallery-piece-grid"></div>
          </div>
          <div class="gallery-bio"></div>
        </div>
      </div>
    `;

    this.el.querySelector('[data-act="close"]')?.addEventListener('click', () => {
      this.onClickSfx();
      this.close();
    });
    this.el.onclick = (e) => {
      if (e.target === this.el) {
        this.onClickSfx();
        this.close();
      }
    };
    this.el.querySelectorAll('[data-side]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.onClickSfx();
        this.activeSide = btn.getAttribute('data-side') as Side;
        this.updateSelection();
      });
    });
    this.el.querySelectorAll('[data-expr]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.onClickSfx();
        this.activeExpr = btn.getAttribute('data-expr') as ExpressionState;
        this.syncExprButtons();
        this.viewer?.setExpression(this.activeExpr);
      });
    });
  }

  private syncExprButtons(): void {
    this.el.querySelectorAll('[data-expr]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-expr') === this.activeExpr);
    });
  }

  private updateSelection(): void {
    this.el.querySelectorAll('[data-side]').forEach((btn) => {
      const s = btn.getAttribute('data-side') as Side;
      btn.classList.toggle('btn-primary', s === this.activeSide && s === 'red');
      btn.classList.toggle('btn-gold', s === this.activeSide && s === 'black');
    });

    const sideRoster = CHARACTER_ROSTER.filter((c) => c.side === this.activeSide);
    const grid = this.el.querySelector('.gallery-piece-grid')!;
    grid.innerHTML = sideRoster
      .map(
        (c) => `
        <button type="button" class="piece-chip ${c.type === this.activeType ? 'active' : ''}" data-type="${c.type}">
          ${c.char}
          <div style="font-size:10px;opacity:0.75;">Lv.${c.rank}</div>
        </button>`
      )
      .join('');

    grid.querySelectorAll('[data-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.onClickSfx();
        this.activeType = btn.getAttribute('data-type') as PieceType;
        this.updateSelection();
      });
    });

    const prof = getCharacterProfile(this.activeSide, this.activeType);
    const bio = this.el.querySelector('.gallery-bio')!;
    bio.innerHTML = `
      <div>
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
          <span style="font-size:34px;font-weight:900;color:${prof.side === 'red' ? '#ff7b7b' : '#6be5f5'};">${prof.char}</span>
          <div>
            <div style="font-size:19px;font-weight:800;">${prof.name}</div>
            <div style="font-size:12.5px;color:#f2c14e;">${prof.company} ｜ ${prof.title} (階級 ${prof.rank})</div>
          </div>
        </div>
        <div style="padding:10px 12px;border-left:3px solid #f2c14e;background:rgba(242,193,78,0.1);border-radius:8px;font-size:13.5px;margin-bottom:12px;">
          ${prof.catchphrase}
        </div>
        <p style="font-size:13.5px;line-height:1.6;color:#e5e9f0;margin-bottom:12px;">${prof.bio}</p>
        <div style="font-size:12.5px;color:#ffd8a8;background:rgba(255,146,43,0.12);padding:8px 10px;border-radius:8px;">
          ${prof.specialNote}
        </div>
      </div>
      <div style="margin-top:16px;">
        <button type="button" class="btn btn-gold" style="width:100%;justify-content:center;" data-act="emote">
          演出招牌動作！
        </button>
      </div>
    `;

    bio.querySelector('[data-act="emote"]')?.addEventListener('click', () => {
      this.onClickSfx();
      this.viewer?.triggerEmote();
    });

    this.syncExprButtons();
    this.viewer?.showCharacter(this.activeSide, this.activeType);
    this.viewer?.setExpression(this.activeExpr);
  }
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  onConfirm: () => void;
}

export class ConfirmModal {
  private el: HTMLDivElement;
  private onClickSfx: () => void;
  private activeOnConfirm: (() => void) | null = null;

  constructor(parent: HTMLElement, onClickSfx: () => void) {
    this.onClickSfx = onClickSfx;
    this.el = document.createElement('div');
    this.el.className = 'modal-backdrop hidden';
    parent.appendChild(this.el);

    this.el.addEventListener('click', (e) => {
      if (e.target === this.el) {
        this.onClickSfx();
        this.close();
      }
    });
  }

  public isOpen(): boolean {
    return !this.el.classList.contains('hidden');
  }

  public open(opts: ConfirmOptions): void {
    this.activeOnConfirm = opts.onConfirm;
    const confirmClass = opts.danger ? 'btn btn-primary' : 'btn btn-gold';
    const confirmLabel = opts.confirmText ?? '確定';
    const cancelLabel = opts.cancelText ?? '取消';

    this.el.innerHTML = `
      <div class="modal-card confirm-card" role="dialog" aria-modal="true">
        <h3 class="confirm-title">${escapeOverlayHtml(opts.title)}</h3>
        <p class="confirm-message">${escapeOverlayHtml(opts.message)}</p>
        <div class="confirm-actions">
          <button type="button" class="btn" data-act="cancel">${escapeOverlayHtml(cancelLabel)}</button>
          <button type="button" class="${confirmClass}" data-act="confirm">${escapeOverlayHtml(confirmLabel)}</button>
        </div>
      </div>
    `;

    this.el.querySelector('[data-act="cancel"]')?.addEventListener('click', () => {
      this.onClickSfx();
      this.close();
    });
    this.el.querySelector('[data-act="confirm"]')?.addEventListener('click', () => {
      this.onClickSfx();
      const cb = this.activeOnConfirm;
      this.close();
      cb?.();
    });

    this.el.classList.remove('hidden');
  }

  public close(): void {
    this.activeOnConfirm = null;
    this.el.classList.add('hidden');
  }
}

function escapeOverlayHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
