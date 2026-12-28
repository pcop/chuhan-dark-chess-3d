import './styles/main.css';
import { AudioEngine } from './audio/audioEngine';
import { chooseAIMove } from './game/ai';
import {
  agreeDraw,
  applyMove,
  createInitialState,
  getLegalMovesForPiece,
  resignGame,
  undoMove,
} from './game/rules';
import {
  getBanterForEvent,
  getIntroSkit,
  IDLE_QUOTES,
  UNDO_QUOTES,
} from './game/story';
import {
  BoardCoord,
  DEFAULT_RULE_CONFIG,
  GameEvent,
  GameState,
  GameVariant,
  Move,
  TerrainTheme,
} from './game/types';
import { PieceDisplayMode } from './three/chibiFactory';
import { SceneManager } from './three/sceneManager';
import { GameHUD } from './ui/hud';
import {
  ConfirmModal,
  GalleryModal,
  IntroSkitModal,
  LobbyOverlay,
  MatchConfig,
  SettlementModal,
} from './ui/overlays';
import { SpeechBubbleManager } from './ui/speechBubbles';

class App {
  private audio = new AudioEngine();
  private scene: SceneManager;
  private hud: GameHUD;
  private lobby: LobbyOverlay;
  private skit: IntroSkitModal;
  private settlement: SettlementModal;
  private gallery: GalleryModal;
  private confirm: ConfirmModal;
  private bubbles: SpeechBubbleManager;

  private config: MatchConfig = {
    variant: 'dark',
    mode: 'pve',
    difficulty: 'normal',
    terrain: 'valley',
    rules: { ...DEFAULT_RULE_CONFIG },
  };

  private state: GameState;
  private inMatch = false;
  private isBusy = false;
  private isAiThinking = false;
  private displayMode: PieceDisplayMode = 'badge';
  private matchSessionId = 0;

  private selectedCoord: BoardCoord | null = null;
  private currentPieceMoves: Move[] = [];
  private idleTimer: number | null = null;

  constructor() {
    const appEl = document.getElementById('app')!;
    const canvasHost = document.createElement('div');
    canvasHost.className = 'canvas-host';
    appEl.appendChild(canvasHost);

    const uiLayer = document.createElement('div');
    uiLayer.className = 'ui-layer';
    appEl.appendChild(uiLayer);

    this.state = createInitialState(undefined, this.config.variant);

    this.scene = new SceneManager(canvasHost, this.config.terrain, {
      onTileClick: (coord) => void this.handleTileClick(coord),
      onTileHover: (coord) => this.handleTileHover(coord),
    });
    this.scene.syncState(this.state);

    this.bubbles = new SpeechBubbleManager(uiLayer, (pieceId) =>
      this.scene.projectPieceHeadToScreen(pieceId)
    );

    this.hud = new GameHUD(uiLayer, this.audio, {
      onCycleDisplayMode: () => this.cycleDisplayMode(),
      onToggleTopDown: () => this.toggleTopDownView(),
      onResetCamera: () => {
        this.scene.resetCamera();
        this.updateHud();
      },
      onRotate180: () => this.scene.toggleRotate180(),
      onUndo: () => this.handleUndo(),
      onEndChain: () => void this.handleEndChain(),
      onDrawOffer: () => this.handleDrawOffer(),
      onResign: () => this.handleResign(),
      onReturnLobby: () => this.returnToLobby(),
      onClickSfx: () => this.audio.playUiClick(),
    });

    this.lobby = new LobbyOverlay(uiLayer, this.config, {
      onVariantPreview: (variant) => this.previewVariant(variant),
      onThemePreview: (theme) => this.previewTheme(theme),
      onStart: (cfg) => this.startMatch(cfg),
      onOpenGallery: () => this.gallery.open(),
      onClickSfx: () => this.audio.playUiClick(),
    });

    this.skit = new IntroSkitModal(uiLayer, () => this.audio.playUiClick());
    this.settlement = new SettlementModal(uiLayer, () => this.audio.playUiClick());
    this.gallery = new GalleryModal(uiLayer, () => this.audio.playUiClick());
    this.confirm = new ConfirmModal(uiLayer, () => this.audio.playUiClick());

    // Unlock Web Audio on first user interaction
    const unlockOnce = () => {
      this.audio.unlock();
      this.audio.startBgm(this.config.terrain);
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.key === 'r' || e.key === 'R') {
        if (this.inMatch) {
          this.scene.resetCamera();
          this.updateHud();
        }
      } else if (e.key === 'v' || e.key === 'V') {
        if (this.inMatch) {
          this.audio.playUiClick();
          this.cycleDisplayMode();
        }
      } else if (e.key === 't' || e.key === 'T') {
        if (this.inMatch) {
          this.audio.playUiClick();
          this.toggleTopDownView();
        }
      } else if (e.key === 'Escape') {
        if (this.confirm.isOpen()) {
          this.confirm.close();
        } else if (this.hud.hasOpenDrawer()) {
          this.hud.closeDrawers();
        } else {
          this.clearSelection();
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (!this.confirm.isOpen() && this.skit.isOpen()) {
          e.preventDefault();
          this.skit.advance();
        }
      }
    });
  }

  private previewTheme(theme: TerrainTheme): void {
    this.config.terrain = theme;
    this.scene.setTheme(theme, this.config.variant);
    this.scene.repositionForTheme(this.state);
    this.audio.startBgm(theme);
  }

  private previewVariant(variant: GameVariant): void {
    this.config.variant = variant;
    this.state = createInitialState(undefined, variant);
    this.scene.setTheme(this.config.terrain, variant);
    this.scene.syncState(this.state);
  }

  private startMatch(cfg: MatchConfig): void {
    this.matchSessionId += 1;
    this.config = {
      ...cfg,
      variant: cfg.variant ?? 'dark',
      rules: { ...cfg.rules },
    };

    this.inMatch = true;
    this.isBusy = false;
    this.isAiThinking = false;
    this.selectedCoord = null;
    this.currentPieceMoves = [];
    this.bubbles.clear();
    this.confirm.close();
    this.settlement.hide();
    this.lobby.hide();

    this.state = createInitialState(undefined, this.config.variant);
    this.scene.setTheme(this.config.terrain, this.config.variant);
    this.scene.setOrbitPreview(false);
    this.scene.setCameraSideIndex(0, false);
    this.scene.syncState(this.state);
    this.audio.startBgm(this.config.terrain);

    this.hud.show();
    this.updateHud();

    // Play funny opening skit!
    const skitLines = getIntroSkit(
      this.config.mode,
      this.config.difficulty,
      this.config.terrain,
      this.config.variant
    );
    this.skit.open(skitLines, () => {
      this.resetIdleTimer();
    });
  }

  private returnToLobby(): void {
    this.matchSessionId += 1;
    this.inMatch = false;
    this.isBusy = false;
    this.isAiThinking = false;
    this.clearIdleTimer();
    this.clearSelection();
    this.bubbles.clear();
    this.confirm.close();
    this.skit.finish();
    this.settlement.hide();
    this.hud.hide();
    this.scene.setOrbitPreview(true);
    this.lobby.show();
  }

  private clearSelection(): void {
    this.selectedCoord = null;
    this.currentPieceMoves = [];
    this.scene.clearHighlights();
    this.hud.setInspectPiece(null);
  }

  private handleTileHover(coord: BoardCoord | null): void {
    if (!this.inMatch || !coord || !this.state.board[coord.row]) {
      if (!this.selectedCoord) this.hud.setInspectPiece(null);
      return;
    }
    const id = this.state.board[coord.row][coord.col];
    if (id) {
      const p = this.state.pieces[id];
      this.hud.setInspectPiece(p.revealed ? p : null);
    } else if (!this.selectedCoord) {
      this.hud.setInspectPiece(null);
    }
  }

  private isHumanTurn(): boolean {
    if (this.state.winner !== null) return false;
    if (this.config.mode === 'pvp') return true;
    return this.state.currentPlayerIndex === 0;
  }

  private async handleTileClick(coord: BoardCoord): Promise<void> {
    if (!this.inMatch || this.isBusy || this.skit.isOpen() || this.confirm.isOpen() || !this.isHumanTurn()) return;
    if (!this.state.board[coord.row]) return;
    this.resetIdleTimer();

    const clickedId = this.state.board[coord.row][coord.col];
    const clickedPiece = clickedId ? this.state.pieces[clickedId] : null;

    // Mid-chain capture mode: only allowed to pick chain piece targets
    if (this.state.chainPieceId) {
      const match = this.currentPieceMoves.find(
        (m) => m.to && m.to.row === coord.row && m.to.col === coord.col
      );
      if (match) {
        await this.executeMove(match);
      } else {
        this.audio.playUiClick();
      }
      return;
    }

    // If a piece is already selected, check if clicked tile is a valid move/capture target
    if (this.selectedCoord) {
      const match = this.currentPieceMoves.find(
        (m) => m.to && m.to.row === coord.row && m.to.col === coord.col
      );
      if (match) {
        await this.executeMove(match);
        return;
      }
      // Clicking same selected piece deselects it
      if (this.selectedCoord.row === coord.row && this.selectedCoord.col === coord.col) {
        this.clearSelection();
        this.audio.playUiClick();
        return;
      }
    }

    // Clicking an unrevealed tile flips it immediately
    if (clickedPiece && !clickedPiece.revealed) {
      await this.executeMove({ kind: 'flip', from: coord });
      return;
    }

    // Clicking one of current player's revealed pieces selects it
    if (
      clickedPiece &&
      clickedPiece.revealed &&
      this.state.currentTurn !== null &&
      clickedPiece.side === this.state.currentTurn
    ) {
      this.selectedCoord = coord;
      this.currentPieceMoves = getLegalMovesForPiece(this.state, clickedPiece.id, this.config.rules);
      this.scene.setSelection(coord, this.currentPieceMoves);
      this.hud.setInspectPiece(clickedPiece);
      this.audio.playSelect();
      return;
    }

    this.clearSelection();
  }

  private async executeMove(move: Move): Promise<void> {
    const session = this.matchSessionId;
    this.isBusy = true;
    this.clearSelection();

    try {
      const { nextState, event } = applyMove(this.state, move, this.config.rules);
      this.state = nextState;

      // Trigger pre-animation SFX
      if (event.move.kind === 'flip') {
        this.audio.playFlip();
      } else if (event.move.kind === 'move') {
        this.audio.playMove();
      } else if (event.move.kind === 'capture') {
        if (event.actorPiece.type === 'cannon') {
          this.audio.playCannonFire();
        } else {
          this.audio.playCharge();
        }
      }

      const playImpact = () => {
        if (event.wasFriendlyFire) {
          this.audio.playExplosion();
          this.audio.playFriendlyFire();
        } else if (event.wasSoldierKillsGeneral) {
          this.audio.playSoldierKillsGeneral();
        } else if (event.actorPiece.type === 'cannon') {
          this.audio.playExplosion();
        } else {
          this.audio.playHit();
        }
        this.audio.playKnockback();
      };

      await this.scene.animateEvent(event, this.state, playImpact);
      if (session !== this.matchSessionId) return;

      if (event.wasFirstFlip) {
        this.audio.playClockIn();
      }
      if (event.causedCheck && !event.gameOver) {
        this.audio.playCheckAlert();
      }

      this.showEventBanter(event);

      // If still in chain capture, automatically keep chain piece highlighted!
      if (this.state.chainPieceId && this.isHumanTurn()) {
        const cp = this.state.pieces[this.state.chainPieceId];
        if (cp && cp.pos) {
          this.selectedCoord = { ...cp.pos };
          this.currentPieceMoves = getLegalMovesForPiece(
            this.state,
            cp.id,
            this.config.rules,
            true
          );
          this.scene.setSelection(this.selectedCoord, this.currentPieceMoves);
        }
      }

      // PvP hotseat optional camera rotation
      if (this.config.mode === 'pvp' && this.config.rules.autoRotatePvpCamera && !this.state.chainPieceId && !this.state.winner) {
        this.scene.setCameraSideIndex(this.state.currentPlayerIndex, true);
      }

      this.updateHud();

      if (this.state.winner !== null) {
        this.clearIdleTimer();
        const p1Side = this.state.playerSides.p1 ?? 'red';
        if (this.state.winner === 'draw' || this.config.mode === 'pvp' || this.state.winner === p1Side) {
          this.audio.playVictoryFanfare();
        } else {
          this.audio.playDefeatFanfare();
        }
        window.setTimeout(() => {
          if (session === this.matchSessionId && this.state.winner !== null) {
            this.settlement.show(this.state, this.config.mode, this.config.difficulty, {
              onRematch: () => this.startMatch(this.config),
              onLobby: () => this.returnToLobby(),
            });
          }
        }, 620);
        return;
      }
    } finally {
      if (session === this.matchSessionId) {
        this.isBusy = false;
      }
    }

    // Trigger AI turn if PvE & AI's turn
    if (
      session === this.matchSessionId &&
      this.config.mode === 'pve' &&
      this.state.winner === null &&
      this.state.currentPlayerIndex === 1
    ) {
      void this.runAITurn(session);
    } else if (session === this.matchSessionId) {
      this.resetIdleTimer();
    }
  }

  private async runAITurn(session: number): Promise<void> {
    this.isAiThinking = true;
    this.clearIdleTimer();
    this.updateHud();

    await new Promise((r) => window.setTimeout(r, this.config.difficulty === 'hard' ? 560 : 420));
    if (session !== this.matchSessionId || !this.inMatch || this.state.winner !== null) {
      this.isAiThinking = false;
      return;
    }

    const aiMove = chooseAIMove(this.state, this.config.difficulty, this.config.rules);
    this.isAiThinking = false;
    await this.executeMove(aiMove);
  }

  private async handleEndChain(): Promise<void> {
    if (!this.inMatch || this.isBusy || !this.state.chainPieceId || !this.isHumanTurn()) return;
    const cp = this.state.pieces[this.state.chainPieceId];
    if (!cp || !cp.pos) return;
    await this.executeMove({ kind: 'end_chain', from: cp.pos });
  }

  private handleUndo(): void {
    if (!this.inMatch || this.isBusy || this.state.winner !== null) return;
    if (this.config.mode === 'pvp' && !this.config.rules.allowPvpUndo) return;

    const restored = undoMove(this.state, this.config.mode);
    if (!restored) return;

    this.matchSessionId += 1;
    this.isAiThinking = false;
    this.state = restored;
    this.clearSelection();
    this.scene.syncState(this.state);
    this.audio.playUndo();

    if (this.config.mode === 'pvp' && this.config.rules.autoRotatePvpCamera) {
      this.scene.setCameraSideIndex(this.state.currentPlayerIndex, true);
    }

    this.bubbles.show({
      speaker: '旁白 HR',
      side: this.state.currentTurn ?? 'red',
      text: UNDO_QUOTES[Math.floor(Math.random() * UNDO_QUOTES.length)],
      pieceId: null,
      durationMs: 2600,
    });
    this.updateHud();
    this.resetIdleTimer();
  }

  private handleDrawOffer(): void {
    if (!this.inMatch || this.isBusy || this.state.winner !== null) return;
    this.confirm.open({
      title: '和平摸魚求和',
      message: '確定要向對手提出「和平摸魚求和」，立即以和局結束本局嗎？',
      confirmText: '確定求和',
      cancelText: '繼續奮戰',
      onConfirm: () => {
        if (!this.inMatch || this.isBusy || this.state.winner !== null) return;
        this.state = agreeDraw(this.state);
        this.clearIdleTimer();
        this.updateHud();
        this.audio.playVictoryFanfare();
        this.settlement.show(this.state, this.config.mode, this.config.difficulty, {
          onRematch: () => this.startMatch(this.config),
          onLobby: () => this.returnToLobby(),
        });
      },
    });
  }

  private handleResign(): void {
    if (!this.inMatch || this.isBusy || this.state.winner !== null) return;
    this.confirm.open({
      title: '甩辭呈投降',
      message: '確定要甩出辭呈提前離職投降嗎？本局將直接判負。',
      confirmText: '甩辭呈投降',
      cancelText: '再撐一下',
      danger: true,
      onConfirm: () => {
        if (!this.inMatch || this.isBusy || this.state.winner !== null) return;
        const resigningSide =
          this.state.currentTurn ?? this.state.playerSides.p1 ?? 'red';
        this.state = resignGame(this.state, resigningSide);
        this.clearIdleTimer();
        this.updateHud();
        this.audio.playDefeatFanfare();
        this.settlement.show(this.state, this.config.mode, this.config.difficulty, {
          onRematch: () => this.startMatch(this.config),
          onLobby: () => this.returnToLobby(),
        });
      },
    });
  }

  private showEventBanter(event: GameEvent): void {
    const banter = getBanterForEvent(
      event,
      this.state,
      this.config.mode,
      this.config.difficulty
    );
    if (!banter) return;
    this.bubbles.show({
      speaker: banter.speaker,
      side: banter.side,
      text: banter.text,
      pieceId: banter.target === 'actor' ? event.actorPiece.id : null,
      durationMs:
        event.isKeyMoment || event.causedCheck || event.wasCheckmate ? 4200 : 3200,
    });
  }

  private resetIdleTimer(): void {
    this.clearIdleTimer();
    if (!this.inMatch || this.state.winner !== null || !this.isHumanTurn()) return;
    this.idleTimer = window.setTimeout(() => {
      if (!this.inMatch || this.isBusy || !this.isHumanTurn() || this.skit.isOpen()) return;
      this.bubbles.show({
        speaker: '場邊茶水間廣播',
        side: this.state.currentTurn ?? 'red',
        text: IDLE_QUOTES[Math.floor(Math.random() * IDLE_QUOTES.length)],
        pieceId: null,
        durationMs: 3600,
      });
    }, 16000);
  }

  private clearIdleTimer(): void {
    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private cycleDisplayMode(): void {
    const order: PieceDisplayMode[] = ['badge', 'tactical', 'pure'];
    const next = order[(order.indexOf(this.displayMode) + 1) % order.length];
    this.displayMode = next;
    this.scene.setDisplayMode(next);
    this.updateHud();
  }

  private toggleTopDownView(): void {
    this.scene.toggleTopDownView();
    this.updateHud();
  }

  private updateHud(): void {
    this.hud.update(
      this.state,
      this.config.mode,
      this.config.difficulty,
      this.config.terrain,
      this.config.rules,
      this.isAiThinking,
      this.displayMode,
      this.scene.isTopDownView()
    );
  }
}

new App();
