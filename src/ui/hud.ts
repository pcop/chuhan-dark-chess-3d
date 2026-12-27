import { AudioEngine } from '../audio/audioEngine';
import { getSideStats, PIECE_CHARS } from '../game/rules';
import { COMPANY_NAMES, getCharacterProfile, TERRAIN_META } from '../game/story';
import {
  AIDifficulty,
  FIFTY_MOVE_LIMIT,
  GameMode,
  GameState,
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
  private topBar: HTMLDivElement;
  private bottomBar: HTMLDivElement;
  private inspectCard: HTMLDivElement;
  private statsDrawer: HTMLDivElement;
  private audioPopover: HTMLDivElement;
  private hintStrip: HTMLDivElement;

  private audio: AudioEngine;
  private cb: HudCallbacks;
  private statsOpen = false;
  private audioOpen = false;

  constructor(parent: HTMLElement, audio: AudioEngine, cb: HudCallbacks) {
    this.audio = audio;
    this.cb = cb;

    this.root = document.createElement('div');
    this.root.className = 'hidden';
    parent.appendChild(this.root);

    this.topBar = document.createElement('div');
    this.topBar.className = 'hud-top';
    this.root.appendChild(this.topBar);

    this.statsDrawer = document.createElement('div');
    this.statsDrawer.className = 'stats-drawer hidden';
    this.root.appendChild(this.statsDrawer);

    this.audioPopover = document.createElement('div');
    this.audioPopover.className = 'audio-popover hidden';
    this.root.appendChild(this.audioPopover);

    this.inspectCard = document.createElement('div');
    this.inspectCard.className = 'inspect-card hidden';
    this.root.appendChild(this.inspectCard);

    this.hintStrip = document.createElement('div');
    this.hintStrip.className = 'controls-hint';
    this.hintStrip.textContent = '左鍵選棋・右鍵旋轉・滾輪縮放・V 切棋字模式・T 切俯視・R 回正';
    this.root.appendChild(this.hintStrip);

    this.bottomBar = document.createElement('div');
    this.bottomBar.className = 'hud-bottom';
    this.root.appendChild(this.bottomBar);
  }

  public show(): void {
    this.root.classList.remove('hidden');
  }

  public hide(): void {
    this.root.classList.add('hidden');
    this.statsOpen = false;
    this.audioOpen = false;
    this.statsDrawer.classList.add('hidden');
    this.audioPopover.classList.add('hidden');
    this.inspectCard.classList.add('hidden');
  }

  public update(
    state: GameState,
    mode: GameMode,
    _difficulty: AIDifficulty,
    theme: TerrainTheme,
    rules: RuleConfig,
    isAiThinking: boolean,
    displayMode: PieceDisplayMode = 'badge',
    isTopDown = false
  ): void {
    const tMeta = TERRAIN_META[theme];
    const audioSettings = this.audio.getSettings();

    let turnLabel = '首翻定色（任選暗棋）';
    let dotClass = '';
    if (state.winner) {
      turnLabel = state.winner === 'draw' ? '本局和局' : `${COMPANY_NAMES[state.winner]} 獲勝`;
      dotClass = state.winner === 'draw' ? '' : state.winner;
    } else if (state.currentTurn) {
      dotClass = state.currentTurn;
      const comp = COMPANY_NAMES[state.currentTurn];
      if (isAiThinking) {
        turnLabel = `AI 思考中 (${comp})`;
      } else if (state.chainPieceId) {
        turnLabel = `${comp} 連吃回合！`;
      } else {
        const pTag = mode === 'pvp' ? `P${state.currentPlayerIndex + 1} ` : state.currentPlayerIndex === 0 ? '你方 ' : '對手 ';
        turnLabel = `${pTag}${comp} 回合`;
      }
    }

    const redLeft = Object.values(state.pieces).filter((p) => p.alive && p.side === 'red').length;
    const blackLeft = Object.values(state.pieces).filter((p) => p.alive && p.side === 'black').length;

    this.topBar.innerHTML = `
      <div class="hud-pill">
        <span class="turn-dot ${dotClass}"></span>
        <strong>${turnLabel}</strong>
        <span style="opacity:0.4;">|</span>
        <span>第 ${state.turnNumber} 回合</span>
        <span style="opacity:0.4;">|</span>
        <span title="連續無翻無吃達 50 步自動判和">和平步數 ${state.noProgressMoves}/${FIFTY_MOVE_LIMIT}</span>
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

    this.topBar.querySelector('[data-act="mute"]')?.addEventListener('click', () => {
      this.audio.toggleMute();
      this.audio.playUiClick();
      this.update(state, mode, _difficulty, theme, rules, isAiThinking, displayMode, isTopDown);
    });
    this.topBar.querySelector('[data-act="audio"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.audioOpen = !this.audioOpen;
      this.audioPopover.classList.toggle('hidden', !this.audioOpen);
      if (this.audioOpen) this.renderAudioPopover();
    });

    const canUndo =
      !state.winner &&
      state.history.length > 0 &&
      (mode === 'pve' || rules.allowPvpUndo) &&
      !isAiThinking;

    const modeLabel =
      displayMode === 'badge'
        ? '棋字：頭頂棋徽'
        : displayMode === 'tactical'
        ? '棋字：戰術棋盤'
        : '棋字：純3D賞玩';

    this.bottomBar.innerHTML = `
      ${
        state.chainPieceId && !state.winner && !isAiThinking
          ? `<button type="button" class="btn btn-pulse" data-act="endChain">結束連吃</button>`
          : ''
      }
      <button type="button" class="btn ${displayMode === 'tactical' ? 'btn-gold' : ''}" data-act="displayMode">${modeLabel}</button>
      <button type="button" class="btn ${isTopDown ? 'btn-gold' : ''}" data-act="topDown">俯視視角</button>
      <button type="button" class="btn" data-act="stats">${this.statsOpen ? '隱藏戰損' : '階級與戰損'}</button>
      <button type="button" class="btn" data-act="resetCam">回正視角</button>
      <button type="button" class="btn" data-act="rot180">旋轉 180°</button>
      <button type="button" class="btn" data-act="undo" ${canUndo ? '' : 'disabled'}>悔棋</button>
      <button type="button" class="btn" data-act="draw" ${state.winner ? 'disabled' : ''}>求和</button>
      <button type="button" class="btn" data-act="resign" ${state.winner ? 'disabled' : ''}>投降</button>
      <button type="button" class="btn" data-act="lobby">回選單</button>
    `;

    this.bottomBar.querySelector('[data-act="endChain"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onEndChain();
    });
    this.bottomBar.querySelector('[data-act="displayMode"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onCycleDisplayMode();
    });
    this.bottomBar.querySelector('[data-act="topDown"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onToggleTopDown();
    });
    this.bottomBar.querySelector('[data-act="stats"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.statsOpen = !this.statsOpen;
      this.statsDrawer.classList.toggle('hidden', !this.statsOpen);
      this.update(state, mode, _difficulty, theme, rules, isAiThinking, displayMode, isTopDown);
    });
    this.bottomBar.querySelector('[data-act="resetCam"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onResetCamera();
    });
    this.bottomBar.querySelector('[data-act="rot180"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onRotate180();
    });
    this.bottomBar.querySelector('[data-act="undo"]')?.addEventListener('click', () => {
      this.cb.onUndo();
    });
    this.bottomBar.querySelector('[data-act="draw"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onDrawOffer();
    });
    this.bottomBar.querySelector('[data-act="resign"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onResign();
    });
    this.bottomBar.querySelector('[data-act="lobby"]')?.addEventListener('click', () => {
      this.cb.onClickSfx();
      this.cb.onReturnLobby();
    });

    if (this.statsOpen) {
      this.renderStatsDrawer(state);
    }
  }

  public setInspectPiece(piece: Piece | null): void {
    if (!piece || !piece.revealed) {
      this.inspectCard.classList.add('hidden');
      return;
    }
    const prof = getCharacterProfile(piece.side, piece.type);
    this.inspectCard.className = `inspect-card ${piece.side}`;
    this.inspectCard.innerHTML = `
      <div class="inspect-title">
        <span>${prof.char} ${prof.name}</span>
        <span style="font-size:11px;color:#f2c14e;">階級 ${prof.rank}</span>
      </div>
      <div class="inspect-sub">${prof.company} · ${prof.title}</div>
      <div class="inspect-quote">${prof.catchphrase}</div>
    `;
  }

  private renderAudioPopover(): void {
    const s = this.audio.getSettings();
    this.audioPopover.innerHTML = `
      <div style="font-size:13px;font-weight:800;color:#f2c14e;margin-bottom:10px;">音樂與音效設定</div>
      <div class="slider-row">
        <span>背景音樂</span>
        <input type="range" min="0" max="100" value="${Math.round(s.bgmVolume * 100)}" data-s="bgm" />
        <span style="width:32px;text-align:right;">${Math.round(s.bgmVolume * 100)}%</span>
      </div>
      <div class="slider-row">
        <span>音效 SFX</span>
        <input type="range" min="0" max="100" value="${Math.round(s.sfxVolume * 100)}" data-s="sfx" />
        <span style="width:32px;text-align:right;">${Math.round(s.sfxVolume * 100)}%</span>
      </div>
      <button type="button" class="btn" style="width:100%;justify-content:center;margin-top:4px;" data-s="mute">
        ${s.muted ? '解除靜音 🔊' : '一鍵靜音 🔇'}
      </button>
    `;

    this.audioPopover.querySelector('[data-s="bgm"]')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value);
      this.audio.setBgmVolume(val / 100);
      this.renderAudioPopover();
    });
    this.audioPopover.querySelector('[data-s="sfx"]')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value);
      this.audio.setSfxVolume(val / 100);
      this.renderAudioPopover();
    });
    this.audioPopover.querySelector('[data-s="mute"]')?.addEventListener('click', () => {
      this.audio.toggleMute();
      this.renderAudioPopover();
    });
  }

  private renderStatsDrawer(state: GameState): void {
    const redStats = getSideStats(state, 'red');
    const blackStats = getSideStats(state, 'black');
    const hiddenTotal = Object.values(state.pieces).filter((p) => p.alive && !p.revealed).length;

    const rows = RANK_ORDER.map((type) => {
      const r = redStats[type];
      const b = blackStats[type];
      return `
        <tr>
          <td class="red-txt"><strong>${PIECE_CHARS.red[type]}</strong></td>
          <td>${r.alive}/${r.total}</td>
          <td style="opacity:0.75;">→</td>
          <td class="black-txt"><strong>${PIECE_CHARS.black[type]}</strong></td>
          <td>${b.alive}/${b.total}</td>
        </tr>
      `;
    }).join('');

    this.statsDrawer.innerHTML = `
      <div style="font-size:13px;font-weight:800;color:#f2c14e;margin-bottom:4px;">階級與戰損表（未翻 ${hiddenTotal} 子）</div>
      <div style="font-size:11px;color:#b7c0cc;margin-bottom:6px;">
        帥/將 &gt; 仕/士 &gt; 相/象 &gt; 俥/車 &gt; 傌/馬 &gt; 炮/包 &gt; 兵/卒｜兵卒剋帥將｜炮隔一子跳吃
      </div>
      <table class="stats-table">
        <thead>
          <tr><th>紅</th><th>存活</th><th></th><th>黑</th><th>存活</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }
}
