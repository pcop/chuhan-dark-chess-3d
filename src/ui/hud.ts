import { AudioEngine } from '../audio/audioEngine';
import { getSideStats, PIECE_CHARS } from '../game/rules';
import { COMPANY_NAMES, getCharacterProfile, TERRAIN_META } from '../game/story';
import {
  AIDifficulty,
  GameMode,
  GameState,
  getNoProgressLimit,
  Piece,
  PieceType,
  RuleConfig,
  TerrainTheme,
} from '../game/types';
import { PieceDisplayMode } from '../three/chibiFactory';

export interface HudCallbacks {
  onCycleDisplayMode: () => void;
  onToggleTopDown: () => void;
  onResetCamera: () => void;
  onRotate180: () => void;
  onUndo: () => void;
  onEndChain: () => void;
  onDrawOffer: () => void;
  onResign: () => void;
  onReturnLobby: () => void;
  onClickSfx: () => void;
}

const RANK_ORDER: PieceType[] = [
  'general',
  'advisor',
  'elephant',
  'chariot',
  'horse',
  'cannon',
  'soldier',
];

export class GameHUD {
  private root: HTMLDivElement;
  private topBarDesktop: HTMLDivElement;
  private topBarMobile: HTMLDivElement;
  private bottomBarDesktop: HTMLDivElement;
  private bottomBarMobile: HTMLDivElement;
  private chainFloating: HTMLDivElement;
  private inspectCard: HTMLDivElement;
  private statsDrawer: HTMLDivElement;
  private audioPopover: HTMLDivElement;
  private moreBackdrop: HTMLDivElement;
  private moreSheet: HTMLDivElement;
  private hintStrip: HTMLDivElement;

  private audio: AudioEngine;
  private cb: HudCallbacks;
  private statsOpen = false;
  private audioOpen = false;
  private moreOpen = false;

  // Cached latest state for smooth local UI toggles without losing context
  private lastState: GameState | null = null;
  private lastMode: GameMode = 'pve';
  private lastDifficulty: AIDifficulty = 'normal';
  private lastTheme: TerrainTheme = 'valley';
  private lastRules: RuleConfig | null = null;
  private lastAiThinking = false;
  private lastDisplayMode: PieceDisplayMode = 'badge';
  private lastTopDown = false;

  // Persistent audio controls (desktop popover + mobile More sheet) so dragging never loses focus
  private desktopBgmSlider!: HTMLInputElement;
  private desktopBgmVal!: HTMLSpanElement;
  private desktopSfxSlider!: HTMLInputElement;
  private desktopSfxVal!: HTMLSpanElement;
  private desktopMuteBtn!: HTMLButtonElement;

  private mobileBgmSlider!: HTMLInputElement;
  private mobileBgmVal!: HTMLSpanElement;
  private mobileSfxSlider!: HTMLInputElement;
  private mobileSfxVal!: HTMLSpanElement;
  private mobileMuteBtn!: HTMLButtonElement;
  private moreDrawBtn!: HTMLButtonElement;
  private moreResignBtn!: HTMLButtonElement;

  constructor(parent: HTMLElement, audio: AudioEngine, cb: HudCallbacks) {
    this.audio = audio;
    this.cb = cb;

    this.root = document.createElement('div');
    this.root.className = 'hidden';
    parent.appendChild(this.root);

    this.topBarDesktop = document.createElement('div');
    this.topBarDesktop.className = 'hud-top hud-top-desktop';
    this.root.appendChild(this.topBarDesktop);

    this.topBarMobile = document.createElement('div');
    this.topBarMobile.className = 'hud-top-mobile';
    this.root.appendChild(this.topBarMobile);

    this.statsDrawer = document.createElement('div');
    this.statsDrawer.className = 'stats-drawer hidden';
    this.root.appendChild(this.statsDrawer);

    this.audioPopover = document.createElement('div');
    this.audioPopover.className = 'audio-popover hidden';
    this.root.appendChild(this.audioPopover);
    this.initAudioPopover();

    this.inspectCard = document.createElement('div');
    this.inspectCard.className = 'inspect-card hidden';
    this.root.appendChild(this.inspectCard);

    this.hintStrip = document.createElement('div');
    this.hintStrip.className = 'controls-hint';
    this.hintStrip.textContent = '左鍵選棋・右鍵旋轉・滾輪縮放・V 切棋字模式・T 切俯視・R 回正';
    this.root.appendChild(this.hintStrip);

    this.chainFloating = document.createElement('div');
    this.chainFloating.className = 'chain-floating hidden';
    this.chainFloating.innerHTML = `<button type="button" class="btn btn-pulse chain-float-btn" data-act="endChain">結束連吃</button>`;
    this.chainFloating.querySelector('[data-act="endChain"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onEndChain();
    });
    this.root.appendChild(this.chainFloating);

    this.bottomBarDesktop = document.createElement('div');
    this.bottomBarDesktop.className = 'hud-bottom hud-bottom-desktop';
    this.root.appendChild(this.bottomBarDesktop);

    this.bottomBarMobile = document.createElement('div');
    this.bottomBarMobile.className = 'hud-bottom-mobile';
    this.root.appendChild(this.bottomBarMobile);

    this.moreBackdrop = document.createElement('div');
    this.moreBackdrop.className = 'more-sheet-backdrop';
    this.moreSheet = document.createElement('div');
    this.moreSheet.className = 'more-sheet';
    this.moreBackdrop.appendChild(this.moreSheet);
    this.root.appendChild(this.moreBackdrop);
    this.initMoreSheet();

    this.syncAudioControls();
  }

  public show(): void {
    this.root.classList.remove('hidden');
  }

  public hide(): void {
    this.root.classList.add('hidden');
    this.closeDrawers();
    this.inspectCard.classList.add('hidden');
    this.chainFloating.classList.add('hidden');
  }

  public hasOpenDrawer(): boolean {
    return this.statsOpen || this.audioOpen || this.moreOpen;
  }

  public closeDrawers(): void {
    const changed = this.statsOpen || this.audioOpen || this.moreOpen;
    this.statsOpen = false;
    this.audioOpen = false;
    this.moreOpen = false;
    this.statsDrawer.classList.add('hidden');
    this.audioPopover.classList.add('hidden');
    this.moreBackdrop.classList.remove('open');
    if (changed && this.lastState && this.lastRules) {
      this.refreshCurrentView();
    }
  }

  public update(
    state: GameState,
    mode: GameMode,
    difficulty: AIDifficulty,
    theme: TerrainTheme,
    rules: RuleConfig,
    isAiThinking: boolean,
    displayMode: PieceDisplayMode = 'badge',
    isTopDown = false
  ): void {
    this.lastState = state;
    this.lastMode = mode;
    this.lastDifficulty = difficulty;
    this.lastTheme = theme;
    this.lastRules = rules;
    this.lastAiThinking = isAiThinking;
    this.lastDisplayMode = displayMode;
    this.lastTopDown = isTopDown;

    const tMeta = TERRAIN_META[theme];
    const audioSettings = this.audio.getSettings();

    let turnLabel = '首翻定色（任選暗棋）';
    let compactTurnLabel = '首翻定色';
    let dotClass = '';
    if (state.winner) {
      turnLabel = state.winner === 'draw' ? '本局和局' : `${COMPANY_NAMES[state.winner]} 獲勝`;
      compactTurnLabel = state.winner === 'draw' ? '和局' : state.winner === 'red' ? '紅勝' : '黑勝';
      dotClass = state.winner === 'draw' ? '' : state.winner;
    } else if (state.currentTurn) {
      dotClass = state.currentTurn;
      const comp = COMPANY_NAMES[state.currentTurn];
      const sideChar = state.currentTurn === 'red' ? '紅' : '黑';
      if (isAiThinking) {
        turnLabel = `AI 思考中 (${comp})`;
        compactTurnLabel = 'AI思考';
      } else if (state.chainPieceId) {
        turnLabel = `${comp} 連吃回合！`;
        compactTurnLabel = '連吃中!';
      } else {
        const pTag = mode === 'pvp' ? `P${state.currentPlayerIndex + 1} ` : state.currentPlayerIndex === 0 ? '你方 ' : '對手 ';
        turnLabel = `${pTag}${comp} 回合`;
        compactTurnLabel =
          mode === 'pvp'
            ? `P${state.currentPlayerIndex + 1}${sideChar}`
            : state.currentPlayerIndex === 0
            ? `我方${sideChar}`
            : `對手${sideChar}`;
      }
    }

    const redLeft = Object.values(state.pieces).filter((p) => p.alive && p.side === 'red').length;
    const blackLeft = Object.values(state.pieces).filter((p) => p.alive && p.side === 'black').length;
    const noProgressLimit = getNoProgressLimit(state.variant);
    const isXiangqi = state.variant === 'xiangqi';
    const inCheck = Boolean(state.inCheckSide && !state.winner);
    const checkSideName = state.inCheckSide ? COMPANY_NAMES[state.inCheckSide] : '';

    // Desktop two-pill top bar
    this.topBarDesktop.innerHTML = `
      <div class="hud-pill">
        <span class="turn-dot ${dotClass}"></span>
        <strong>${turnLabel}</strong>
        ${inCheck ? `<span class="check-badge" title="${checkSideName}正被將軍！">將軍！</span>` : ''}
        <span style="opacity:0.4;">|</span>
        <span>第 ${state.turnNumber} 回合</span>
        <span style="opacity:0.4;">|</span>
        <span title="${isXiangqi ? `連續 60 回合（${noProgressLimit} 步）無吃子自動判和` : `連續無翻無吃達 ${noProgressLimit} 步自動判和`}">和平步數 ${state.noProgressMoves}/${noProgressLimit}</span>
      </div>
      <div class="hud-pill">
        <span class="red-txt">紅剩 ${redLeft}</span>
        <span style="opacity:0.4;">·</span>
        <span class="black-txt">黑剩 ${blackLeft}</span>
        <span style="opacity:0.4;">|</span>
        <span style="color:#f2c14e;">${tMeta.name}</span>
        <button type="button" class="btn" style="padding:4px 9px;font-size:12px;" data-act="mute">${audioSettings.muted ? '🔇' : '🔊'}</button>
        <button type="button" class="btn" style="padding:4px 9px;font-size:12px;" data-act="audio">音效</button>
      </div>
    `;

    this.topBarDesktop.querySelector('[data-act="mute"]')?.addEventListener('click', () => {
      this.handleToggleMute();
    });
    this.topBarDesktop.querySelector('[data-act="audio"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.toggleAudioPopover();
    });

    // Mobile single-row compact top bar (<= 44px)
    this.topBarMobile.innerHTML = `
      <div class="hud-m-turn">
        <span class="turn-dot ${dotClass}"></span>
        <span class="hud-m-label">${compactTurnLabel}</span>
        ${inCheck ? `<span class="check-badge check-badge-mobile">將軍！</span>` : ''}
      </div>
      <div class="hud-m-meta">
        <span class="hud-m-counts"><span class="red-txt">紅${redLeft}</span><span class="hud-sep">·</span><span class="black-txt">黑${blackLeft}</span></span>
        <span class="hud-m-round">R${state.turnNumber}</span>
        <button type="button" class="btn hud-m-mute" data-act="mute" aria-label="靜音切換">${audioSettings.muted ? '🔇' : '🔊'}</button>
      </div>
    `;

    this.topBarMobile.querySelector('[data-act="mute"]')?.addEventListener('click', () => {
      this.handleToggleMute();
    });

    const canUndo =
      !state.winner &&
      state.history.length > 0 &&
      (mode === 'pve' || rules.allowPvpUndo) &&
      !isAiThinking;

    const showEndChain = Boolean(state.chainPieceId && !state.winner && !isAiThinking);
    this.chainFloating.classList.toggle('hidden', !showEndChain);
    this.inspectCard.classList.toggle('has-chain-btn', showEndChain);

    const modeLabel =
      displayMode === 'badge'
        ? '棋字：頭頂棋徽'
        : displayMode === 'tactical'
        ? '棋字：戰術棋盤'
        : '棋字：純3D賞玩';

    const modeShort =
      displayMode === 'badge' ? '徽' : displayMode === 'tactical' ? '盤' : '純';

    // Desktop full bottom bar
    this.bottomBarDesktop.innerHTML = `
      ${
        showEndChain
          ? `<button type="button" class="btn btn-pulse" data-act="endChain">結束連吃</button>`
          : ''
      }
      <button type="button" class="btn ${displayMode === 'tactical' ? 'btn-gold' : ''}" data-act="displayMode">${modeLabel}</button>
      <button type="button" class="btn ${isTopDown ? 'btn-gold' : ''}" data-act="topDown">俯視視角</button>
      <button type="button" class="btn ${this.statsOpen ? 'btn-active' : ''}" data-act="stats">${this.statsOpen ? '隱藏戰損' : isXiangqi ? '象棋戰損' : '階級與戰損'}</button>
      <button type="button" class="btn" data-act="resetCam">回正視角</button>
      <button type="button" class="btn" data-act="rot180">旋轉 180°</button>
      <button type="button" class="btn" data-act="undo" ${canUndo ? '' : 'disabled'}>悔棋</button>
      <button type="button" class="btn" data-act="draw" ${state.winner ? 'disabled' : ''}>求和</button>
      <button type="button" class="btn" data-act="resign" ${state.winner ? 'disabled' : ''}>投降</button>
      <button type="button" class="btn" data-act="lobby">回選單</button>
    `;

    this.bottomBarDesktop.querySelector('[data-act="endChain"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onEndChain();
    });
    this.bottomBarDesktop.querySelector('[data-act="displayMode"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onCycleDisplayMode();
    });
    this.bottomBarDesktop.querySelector('[data-act="topDown"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onToggleTopDown();
    });
    this.bottomBarDesktop.querySelector('[data-act="stats"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.toggleStatsDrawer();
    });
    this.bottomBarDesktop.querySelector('[data-act="resetCam"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onResetCamera();
    });
    this.bottomBarDesktop.querySelector('[data-act="rot180"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onRotate180();
    });
    this.bottomBarDesktop.querySelector('[data-act="undo"]')?.addEventListener('click', () => {
      this.cb.onUndo();
    });
    this.bottomBarDesktop.querySelector('[data-act="draw"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onDrawOffer();
    });
    this.bottomBarDesktop.querySelector('[data-act="resign"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onResign();
    });
    this.bottomBarDesktop.querySelector('[data-act="lobby"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onReturnLobby();
    });

    // Mobile fixed 5-button single-row bottom toolbar
    this.bottomBarMobile.innerHTML = `
      <button type="button" class="btn m-tool-btn" data-act="undo" ${canUndo ? '' : 'disabled'}>
        <span class="m-tool-icon">↩</span>
        <span class="m-tool-label">悔棋</span>
      </button>
      <button type="button" class="btn m-tool-btn ${this.statsOpen ? 'btn-active' : ''}" data-act="stats">
        <span class="m-tool-icon">⚔</span>
        <span class="m-tool-label">戰損</span>
      </button>
      <button type="button" class="btn m-tool-btn ${displayMode === 'tactical' ? 'btn-gold' : ''}" data-act="displayMode">
        <span class="m-tool-icon">字<span class="m-mode-badge">${modeShort}</span></span>
        <span class="m-tool-label">棋字</span>
      </button>
      <button type="button" class="btn m-tool-btn ${isTopDown ? 'btn-gold' : ''}" data-act="topDown">
        <span class="m-tool-icon">◎</span>
        <span class="m-tool-label">俯視</span>
      </button>
      <button type="button" class="btn m-tool-btn ${this.moreOpen ? 'btn-active' : ''}" data-act="more">
        <span class="m-tool-icon">☰</span>
        <span class="m-tool-label">更多</span>
      </button>
    `;

    this.bottomBarMobile.querySelector('[data-act="undo"]')?.addEventListener('click', () => {
      this.cb.onUndo();
    });
    this.bottomBarMobile.querySelector('[data-act="stats"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.toggleStatsDrawer();
    });
    this.bottomBarMobile.querySelector('[data-act="displayMode"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onCycleDisplayMode();
    });
    this.bottomBarMobile.querySelector('[data-act="topDown"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onToggleTopDown();
    });
    this.bottomBarMobile.querySelector('[data-act="more"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.toggleMoreSheet();
    });

    // Update persistent More sheet button disabled states
    this.moreDrawBtn.disabled = Boolean(state.winner);
    this.moreResignBtn.disabled = Boolean(state.winner);

    if (this.statsOpen) {
      this.renderStatsDrawer(state, theme);
    }
    this.syncAudioControls();
  }

  public setInspectPiece(piece: Piece | null): void {
    if (!piece || !piece.revealed) {
      this.inspectCard.classList.add('hidden');
      return;
    }
    const prof = getCharacterProfile(piece.side, piece.type);
    const isXiangqi = this.lastState?.variant === 'xiangqi';
    const hasChain = !this.chainFloating.classList.contains('hidden');
    this.inspectCard.className = `inspect-card ${piece.side}${hasChain ? ' has-chain-btn' : ''}`;
    this.inspectCard.innerHTML = `
      <div class="inspect-desktop">
        <div class="inspect-title">
          <span>${prof.char} ${prof.name}</span>
          <span style="font-size:11px;color:#f2c14e;">${isXiangqi ? (piece.side === 'red' ? '紅軍' : '黑軍') : `階級 ${prof.rank}`}</span>
        </div>
        <div class="inspect-sub">${prof.company} · ${prof.title}</div>
        <div class="inspect-quote">${prof.catchphrase}</div>
      </div>
      <div class="inspect-mobile">
        <span class="inspect-m-head">${prof.char} ${prof.name}</span>
        <span class="inspect-m-lv">${isXiangqi ? prof.title : `Lv.${prof.rank}`}</span>
        <span class="inspect-m-sep">｜</span>
        <span class="inspect-m-quote">${prof.catchphrase}</span>
      </div>
    `;
  }

  private refreshCurrentView(): void {
    if (!this.lastState || !this.lastRules) return;
    this.update(
      this.lastState,
      this.lastMode,
      this.lastDifficulty,
      this.lastTheme,
      this.lastRules,
      this.lastAiThinking,
      this.lastDisplayMode,
      this.lastTopDown
    );
  }

  private handleToggleMute(): void {
    this.audio.toggleMute();
    this.audio.playUiClick();
    this.syncAudioControls();
    const muted = this.audio.getSettings().muted;
    const icon = muted ? '🔇' : '🔊';
    const dMute = this.topBarDesktop.querySelector('[data-act="mute"]');
    if (dMute) dMute.textContent = icon;
    const mMute = this.topBarMobile.querySelector('[data-act="mute"]');
    if (mMute) mMute.textContent = icon;
  }

  private toggleStatsDrawer(): void {
    this.statsOpen = !this.statsOpen;
    if (this.statsOpen) {
      this.moreOpen = false;
      this.audioOpen = false;
      this.moreBackdrop.classList.remove('open');
      this.audioPopover.classList.add('hidden');
    }
    this.statsDrawer.classList.toggle('hidden', !this.statsOpen);
    this.refreshCurrentView();
  }

  private toggleAudioPopover(): void {
    this.audioOpen = !this.audioOpen;
    if (this.audioOpen) {
      this.statsOpen = false;
      this.moreOpen = false;
      this.statsDrawer.classList.add('hidden');
      this.moreBackdrop.classList.remove('open');
      this.syncAudioControls();
    }
    this.audioPopover.classList.toggle('hidden', !this.audioOpen);
    this.refreshCurrentView();
  }

  private toggleMoreSheet(): void {
    this.moreOpen = !this.moreOpen;
    if (this.moreOpen) {
      this.statsOpen = false;
      this.audioOpen = false;
      this.statsDrawer.classList.add('hidden');
      this.audioPopover.classList.add('hidden');
      this.syncAudioControls();
    }
    this.moreBackdrop.classList.toggle('open', this.moreOpen);
    this.refreshCurrentView();
  }

  private closeMoreSheet(): void {
    if (!this.moreOpen) return;
    this.moreOpen = false;
    this.moreBackdrop.classList.remove('open');
    this.refreshCurrentView();
  }

  private initAudioPopover(): void {
    this.audioPopover.innerHTML = `
      <div style="font-size:13px;font-weight:800;color:#f2c14e;margin-bottom:10px;">音樂與音效設定</div>
      <div class="slider-row">
        <span>背景音樂</span>
        <input type="range" min="0" max="100" value="50" data-s="bgm" />
        <span class="slider-pct" data-v="bgm">50%</span>
      </div>
      <div class="slider-row">
        <span>音效 SFX</span>
        <input type="range" min="0" max="100" value="80" data-s="sfx" />
        <span class="slider-pct" data-v="sfx">80%</span>
      </div>
      <button type="button" class="btn" style="width:100%;justify-content:center;margin-top:4px;" data-s="mute">
        一鍵靜音 🔇
      </button>
    `;

    this.desktopBgmSlider = this.audioPopover.querySelector('[data-s="bgm"]') as HTMLInputElement;
    this.desktopBgmVal = this.audioPopover.querySelector('[data-v="bgm"]') as HTMLSpanElement;
    this.desktopSfxSlider = this.audioPopover.querySelector('[data-s="sfx"]') as HTMLInputElement;
    this.desktopSfxVal = this.audioPopover.querySelector('[data-v="sfx"]') as HTMLSpanElement;
    this.desktopMuteBtn = this.audioPopover.querySelector('[data-s="mute"]') as HTMLButtonElement;

    this.desktopBgmSlider.addEventListener('input', () => {
      const val = Number(this.desktopBgmSlider.value);
      this.audio.setBgmVolume(val / 100);
      this.syncAudioControls(this.desktopBgmSlider);
    });
    this.desktopSfxSlider.addEventListener('input', () => {
      const val = Number(this.desktopSfxSlider.value);
      this.audio.setSfxVolume(val / 100);
      this.syncAudioControls(this.desktopSfxSlider);
    });
    this.desktopMuteBtn.addEventListener('click', () => {
      this.handleToggleMute();
    });
  }

  private initMoreSheet(): void {
    this.moreSheet.innerHTML = `
      <div class="more-sheet-handle"></div>
      <div class="more-sheet-header">
        <span class="more-sheet-title">更多功能</span>
        <button type="button" class="btn more-close-btn" data-act="close" aria-label="關閉">✕</button>
      </div>
      <div class="more-sheet-body">
        <div class="more-action-grid">
          <button type="button" class="btn more-btn" data-act="resetCam">回正視角</button>
          <button type="button" class="btn more-btn" data-act="rot180">旋轉 180°</button>
        </div>

        <div class="more-audio-box">
          <div class="more-section-title">音樂與音效</div>
          <div class="slider-row">
            <span>背景音樂</span>
            <input type="range" min="0" max="100" value="50" data-s="bgm" />
            <span class="slider-pct" data-v="bgm">50%</span>
          </div>
          <div class="slider-row">
            <span>音效 SFX</span>
            <input type="range" min="0" max="100" value="80" data-s="sfx" />
            <span class="slider-pct" data-v="sfx">80%</span>
          </div>
          <button type="button" class="btn more-mute-btn" data-s="mute">一鍵靜音 🔇</button>
        </div>

        <div class="more-action-grid">
          <button type="button" class="btn more-btn" data-act="draw">和平求和</button>
          <button type="button" class="btn more-btn more-btn-danger" data-act="resign">甩辭呈投降</button>
        </div>
        <button type="button" class="btn more-btn more-btn-full" data-act="lobby">回到大廳</button>
      </div>
    `;

    this.mobileBgmSlider = this.moreSheet.querySelector('[data-s="bgm"]') as HTMLInputElement;
    this.mobileBgmVal = this.moreSheet.querySelector('[data-v="bgm"]') as HTMLSpanElement;
    this.mobileSfxSlider = this.moreSheet.querySelector('[data-s="sfx"]') as HTMLInputElement;
    this.mobileSfxVal = this.moreSheet.querySelector('[data-v="sfx"]') as HTMLSpanElement;
    this.mobileMuteBtn = this.moreSheet.querySelector('[data-s="mute"]') as HTMLButtonElement;
    this.moreDrawBtn = this.moreSheet.querySelector('[data-act="draw"]') as HTMLButtonElement;
    this.moreResignBtn = this.moreSheet.querySelector('[data-act="resign"]') as HTMLButtonElement;

    this.moreBackdrop.addEventListener('click', (e) => {
      if (e.target === this.moreBackdrop) {
        this.cb.onClickSfx();
        this.closeMoreSheet();
      }
    });

    this.moreSheet.querySelector('[data-act="close"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.closeMoreSheet();
    });
    this.moreSheet.querySelector('[data-act="resetCam"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.closeMoreSheet();
      this.cb.onResetCamera();
    });
    this.moreSheet.querySelector('[data-act="rot180"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.closeMoreSheet();
      this.cb.onRotate180();
    });
    this.moreDrawBtn.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.closeMoreSheet();
      this.cb.onDrawOffer();
    });
    this.moreResignBtn.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.closeMoreSheet();
      this.cb.onResign();
    });
    this.moreSheet.querySelector('[data-act="lobby"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.closeMoreSheet();
      this.cb.onReturnLobby();
    });

    // Keep More sheet open while dragging sliders or toggling mute
    this.mobileBgmSlider.addEventListener('input', () => {
      const val = Number(this.mobileBgmSlider.value);
      this.audio.setBgmVolume(val / 100);
      this.syncAudioControls(this.mobileBgmSlider);
    });
    this.mobileSfxSlider.addEventListener('input', () => {
      const val = Number(this.mobileSfxSlider.value);
      this.audio.setSfxVolume(val / 100);
      this.syncAudioControls(this.mobileSfxSlider);
    });
    this.mobileMuteBtn.addEventListener('click', () => {
      this.handleToggleMute();
    });
  }

  private syncAudioControls(activeInput?: HTMLInputElement): void {
    const s = this.audio.getSettings();
    const bgmPct = Math.round(s.bgmVolume * 100);
    const sfxPct = Math.round(s.sfxVolume * 100);
    const muteLabel = s.muted ? '解除靜音 🔊' : '一鍵靜音 🔇';

    if (activeInput !== this.desktopBgmSlider) {
      this.desktopBgmSlider.value = String(bgmPct);
    }
    this.desktopBgmVal.textContent = `${bgmPct}%`;

    if (activeInput !== this.desktopSfxSlider) {
      this.desktopSfxSlider.value = String(sfxPct);
    }
    this.desktopSfxVal.textContent = `${sfxPct}%`;
    this.desktopMuteBtn.textContent = muteLabel;

    if (activeInput !== this.mobileBgmSlider) {
      this.mobileBgmSlider.value = String(bgmPct);
    }
    this.mobileBgmVal.textContent = `${bgmPct}%`;

    if (activeInput !== this.mobileSfxSlider) {
      this.mobileSfxSlider.value = String(sfxPct);
    }
    this.mobileSfxVal.textContent = `${sfxPct}%`;
    this.mobileMuteBtn.textContent = muteLabel;
  }

  private renderStatsDrawer(state: GameState, theme: TerrainTheme): void {
    const tMeta = TERRAIN_META[theme];
    const redStats = getSideStats(state, 'red');
    const blackStats = getSideStats(state, 'black');
    const isXiangqi = state.variant === 'xiangqi';
    const noProgressLimit = getNoProgressLimit(state.variant);
    const hiddenTotal = Object.values(state.pieces).filter((p) => p.alive && !p.revealed).length;

    const rows = RANK_ORDER.map((type) => {
      const r = redStats[type];
      const b = blackStats[type];
      return `
        <tr>
          <td class="red-txt"><strong>${PIECE_CHARS.red[type]}</strong></td>
          <td>${r.alive}/${r.total}</td>
          <td style="opacity:0.75;">${isXiangqi ? '·' : '→'}</td>
          <td class="black-txt"><strong>${PIECE_CHARS.black[type]}</strong></td>
          <td>${b.alive}/${b.total}</td>
        </tr>
      `;
    }).join('');

    const drawerTitle = isXiangqi
      ? '標準象棋戰損表（紅先黑後）'
      : `階級與戰損表（未翻 ${hiddenTotal} 子）`;
    const ruleNote = isXiangqi
      ? '車直・馬日・象田・炮隔子・王不見王｜士帥守九宮｜兵過河可橫行'
      : '帥/將 &gt; 仕/士 &gt; 相/象 &gt; 俥/車 &gt; 傌/馬 &gt; 炮/包 &gt; 兵/卒｜兵卒剋帥將｜炮隔一子跳吃';

    this.statsDrawer.innerHTML = `
      <div class="stats-header">
        <div class="stats-title">${drawerTitle}</div>
        <button type="button" class="btn stats-close-btn" data-act="closeStats" aria-label="關閉戰損表">✕</button>
      </div>
      <div class="stats-meta-strip">
        <span>地形：<strong class="gold-txt">${tMeta.name}</strong></span>
        <span>和平步數：<strong>${state.noProgressMoves}/${noProgressLimit}</strong></span>
      </div>
      <div class="stats-rule-note">
        ${ruleNote}
      </div>
      <table class="stats-table">
        <thead>
          <tr><th>紅</th><th>存活</th><th></th><th>黑</th><th>存活</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;

    this.statsDrawer.querySelector('[data-act="closeStats"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.statsOpen = false;
      this.statsDrawer.classList.add('hidden');
      this.refreshCurrentView();
    });
  }
}
