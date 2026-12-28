import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BoardCoord,
  GameEvent,
  GameState,
  GameVariant,
  Move,
  TerrainTheme,
} from '../game/types';
import { PieceAnimator } from './animator';
import {
  boardToWorld,
  getBoardWorldSize,
  getBreakAreaSlot,
  XIANGQI_GRID_DEPTH,
  XIANGQI_GRID_WIDTH,
} from './boardLayout';
import { createPieceRig, PieceDisplayMode, PieceRig } from './chibiFactory';
import { BoardHighlights } from './highlights';
import { buildTerrain, TerrainRig } from './terrain';

export interface SceneCallbacks {
  onTileClick: (coord: BoardCoord) => void;
  onTileHover: (coord: BoardCoord | null) => void;
}

interface CameraPose {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  distance: number;
}

const PORTRAIT_ASPECT_THRESHOLD = 0.85;
const TAP_DRAG_THRESHOLD_PX = 10;
const XIANGQI_PIECE_SCALE = 0.84;

export class SceneManager {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private envRT: THREE.WebGLRenderTarget;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(-10, -10);

  private terrainRig: TerrainRig | null = null;
  private currentTheme: TerrainTheme = 'valley';
  private currentVariant: GameVariant = 'dark';
  private piecesRoot = new THREE.Group();
  private fxRoot = new THREE.Group();
  private highlights = new BoardHighlights();
  private animator: PieceAnimator;
  private pieceRigs = new Map<string, PieceRig>();

  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;

  private orbitPreview = true;
  private shakeIntensity = 0;
  private shakeRemaining = 0;

  // Camera smooth transitions (reset / 180 flip / key moment zoom)
  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;
  private camTransitionSpeed = 5.0;
  private savedCamPos: THREE.Vector3 | null = null;
  private savedCamTarget: THREE.Vector3 | null = null;
  private focusTimer = 0;
  private cameraAngle180 = false;
  private wasPortrait = false;
  private framedDistance = 18;
  private orientationTimer: number | null = null;

  private lastHoverKey = '';
  private hoveredPieceId: string | null = null;
  private displayMode: PieceDisplayMode = 'badge';
  private topDownView = false;
  private lastGameState: GameState | null = null;
  private callbacks: SceneCallbacks;
  private resizeHandler: () => void;
  private orientationHandler: () => void;
  private blurHandler: () => void;
  private pointerMoveHandler: (e: PointerEvent) => void;
  private pointerDownHandler: (e: PointerEvent) => void;
  private pointerUpHandler: (e: PointerEvent) => void;
  private pointerCancelHandler: (e: PointerEvent) => void;
  private contextMenuHandler: (e: MouseEvent) => void;
  private downPos = { x: 0, y: 0 };
  private activePointers = new Set<number>();
  private primaryPointerId: number | null = null;
  private multiTouchActive = false;

  constructor(
    container: HTMLElement,
    initialTheme: TerrainTheme,
    callbacks: SceneCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;

    const { width: initW, height: initH } = this.getViewportSize();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(44, initW / initH, 0.2, 180);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // Virtual studio environment map for blind-box lacquer / metallic clearcoat reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minPolarAngle = 0.12;
    this.controls.maxPolarAngle = Math.PI * 0.44;
    // Left click reserved for picking chess pieces; right-drag rotates view on desktop
    this.controls.mouseButtons = {
      LEFT: null as unknown as THREE.MOUSE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    // 1-finger drag rotates camera, 2-finger pinch zooms cleanly (pan disabled)
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    this.wasPortrait = this.isPortrait();
    const initialPose = this.computeCameraPose(false);
    this.camera.position.copy(initialPose.pos);
    this.controls.target.copy(initialPose.target);
    this.updateControlDistanceLimits(initialPose.distance);
    this.controls.update();

    this.scene.add(this.piecesRoot);
    this.scene.add(this.highlights.root);
    this.scene.add(this.fxRoot);
    this.animator = new PieceAnimator(this.fxRoot);

    this.setTheme(initialTheme, 'dark');

    this.resizeHandler = () => this.onResize();
    this.orientationHandler = () => {
      this.onResize();
      if (this.orientationTimer !== null) {
        window.clearTimeout(this.orientationTimer);
      }
      this.orientationTimer = window.setTimeout(() => {
        this.orientationTimer = null;
        this.onResize();
      }, 120);
    };
    this.blurHandler = () => {
      this.activePointers.clear();
      this.primaryPointerId = null;
      this.multiTouchActive = false;
    };
    this.pointerMoveHandler = (e) => this.onPointerMove(e);
    this.pointerDownHandler = (e) => this.onPointerDown(e);
    this.pointerUpHandler = (e) => this.onPointerUp(e);
    this.pointerCancelHandler = (e) => this.onPointerCancel(e);
    this.contextMenuHandler = (e) => e.preventDefault();

    window.addEventListener('resize', this.resizeHandler);
    window.addEventListener('orientationchange', this.orientationHandler);
    window.addEventListener('blur', this.blurHandler);
    this.renderer.domElement.addEventListener('pointermove', this.pointerMoveHandler);
    this.renderer.domElement.addEventListener('pointerdown', this.pointerDownHandler);
    this.renderer.domElement.addEventListener('pointerup', this.pointerUpHandler);
    this.renderer.domElement.addEventListener('pointercancel', this.pointerCancelHandler);
    this.renderer.domElement.addEventListener('contextmenu', this.contextMenuHandler);

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private getViewportSize(): { width: number; height: number } {
    const w = this.container.clientWidth || window.innerWidth || 1;
    const h = this.container.clientHeight || window.innerHeight || 1;
    return { width: Math.max(1, w), height: Math.max(1, h) };
  }

  private isPortrait(): boolean {
    const { width, height } = this.getViewportSize();
    return width / height < PORTRAIT_ASPECT_THRESHOLD;
  }

  private getBaseAzimuth(): number {
    // Standard 9x10 Xiangqi ALWAYS stays vertical (Red bottom +Z, Black top -Z)
    if (this.currentVariant === 'xiangqi') {
      return this.cameraAngle180 ? Math.PI : 0;
    }
    // Dark chess 8x4 auto-rotates 90° in portrait into a 4x8 vertical board
    if (this.isPortrait()) {
      return this.cameraAngle180 ? -Math.PI * 0.5 : Math.PI * 0.5;
    }
    return this.cameraAngle180 ? Math.PI : 0;
  }

  private getBoardPieceYaw(): number {
    return this.getBaseAzimuth();
  }

  private syncBoardPiecesYaw(): void {
    const yaw = this.getBoardPieceYaw();
    for (const rig of this.pieceRigs.values()) {
      if (rig.visualState !== 'break') {
        rig.root.rotation.y = yaw;
      }
    }
  }

  private computeCameraPose(topDown: boolean, azimuthOverride?: number): CameraPose {
    const { width, height } = this.getViewportSize();
    const aspect = width / height;
    const portrait = aspect < PORTRAIT_ASPECT_THRESHOLD;
    const isXiangqi = this.currentVariant === 'xiangqi';

    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    const tanHalfVFov = Math.tan(vFov * 0.5);
    const hFov = 2 * Math.atan(tanHalfVFov * aspect);
    const tanHalfHFov = Math.tan(hFov * 0.5);

    const polar = topDown
      ? portrait
        ? isXiangqi
          ? 0.12
          : 0.14
        : isXiangqi
        ? 0.16
        : 0.18
      : portrait
      ? THREE.MathUtils.degToRad(isXiangqi ? 35 : 36)
      : THREE.MathUtils.degToRad(isXiangqi ? 46 : 48.5);
    const azimuth = azimuthOverride !== undefined ? azimuthOverride : this.getBaseAzimuth();

    // Reserve safe vertical viewport margins for top & bottom HUD bars
    const isCompact = width < 900 || height < 540;
    const isShortLandscape = !portrait && height < 520;
    const topHudPx = portrait
      ? isXiangqi
        ? 66
        : 62
      : isShortLandscape
      ? isXiangqi
        ? 70
        : 50
      : isXiangqi
      ? 72
      : 66;
    const bottomHudPx = portrait
      ? isXiangqi
        ? 62
        : 54
      : isShortLandscape
      ? isXiangqi
        ? 68
        : 50
      : isXiangqi
      ? 74
      : 58;
    const maxHudFrac = isXiangqi && isShortLandscape ? 0.26 : 0.22;
    const topFrac = Math.min(maxHudFrac, topHudPx / height);
    const bottomFrac = Math.min(maxHudFrac, bottomHudPx / height);
    const ndcTop = Math.max(0.42, 1 - 2 * topFrac);
    const ndcBottom = Math.min(-0.42, -1 + 2 * bottomFrac);
    const hFill = isXiangqi
      ? portrait
        ? 0.94
        : isCompact
        ? 0.92
        : 0.88
      : isCompact
      ? 0.96
      : 0.86;

    const targetY = topDown ? 0.15 : 0.2;
    // Slight forward target Z bias on angled Xiangqi view balances perspective foreshortening
    // so Black's back-rank badges & Red's front board edge sit symmetrically between HUDs
    const targetZ =
      isXiangqi && !topDown
        ? (this.cameraAngle180 ? -1 : 1) * (portrait ? 0.32 : 0.48)
        : 0;
    const target = new THREE.Vector3(0, targetY, targetZ);

    // Camera orthonormal basis (U points from target toward camera)
    const sinP = Math.sin(polar);
    const cosP = Math.cos(polar);
    const sinA = Math.sin(azimuth);
    const cosA = Math.cos(azimuth);

    const Ux = sinP * sinA;
    const Uy = cosP;
    const Uz = sinP * cosA;
    const Rx = cosA;
    const Rz = -sinA;
    const Vx = -cosP * sinA;
    const Vy = sinP;
    const Vz = -cosP * cosA;

    const { width: boardW, depth: boardD } = getBoardWorldSize(this.currentVariant);
    const boardPad = isXiangqi ? 0.36 : 0.56;
    const halfX = boardW * 0.5 + boardPad;
    const halfZ = boardD * 0.5 + boardPad;
    const pieceHalfX = isXiangqi ? XIANGQI_GRID_WIDTH * 0.5 + 0.45 : boardW * 0.5 - 0.25;
    const pieceHalfZ = isXiangqi ? XIANGQI_GRID_DEPTH * 0.5 + 0.45 : boardD * 0.5 - 0.25;
    const pieceTopY = topDown ? 0.5 : isXiangqi ? 2.65 : 2.2;

    let distance = 0;
    const fitPoint = (wx: number, wy: number, wz: number) => {
      const px = wx - target.x;
      const py = wy - target.y;
      const pz = wz - target.z;
      const pDotU = px * Ux + py * Uy + pz * Uz;
      const xCam = px * Rx + pz * Rz;
      const yCam = px * Vx + py * Vy + pz * Vz;

      const dH = pDotU + Math.abs(xCam) / (tanHalfHFov * hFill);
      const dV =
        yCam >= 0
          ? pDotU + yCam / (tanHalfVFov * ndcTop)
          : pDotU + -yCam / (tanHalfVFov * -ndcBottom);

      if (dH > distance) distance = dH;
      if (dV > distance) distance = dV;
    };

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        fitPoint(sx * halfX, 0.0, sz * halfZ);
        fitPoint(sx * halfX, 0.35, sz * halfZ);
        fitPoint(sx * pieceHalfX, pieceTopY, sz * pieceHalfZ);
      }
    }

    const pos = new THREE.Vector3(
      target.x + distance * Ux,
      target.y + distance * Uy,
      target.z + distance * Uz
    );

    return { pos, target, distance };
  }

  private updateControlDistanceLimits(framedDist?: number): void {
    const dist =
      framedDist ??
      this.computeCameraPose(this.topDownView || this.displayMode === 'tactical').distance;
    this.framedDistance = dist;
    this.controls.minDistance = Math.max(7.0, dist * 0.52);
    this.controls.maxDistance = Math.min(72, Math.max(28, dist * 1.65));
  }

  private applyCameraGoal(pose: CameraPose, speed = 5.2): void {
    this.updateControlDistanceLimits(pose.distance);
    this.camGoalPos = pose.pos;
    this.camGoalTarget = pose.target;
    this.camTransitionSpeed = speed;
    this.savedCamPos = null;
    this.savedCamTarget = null;
    this.focusTimer = 0;
  }

  private syncCheckHighlight(state: GameState | null): void {
    if (!state || state.variant !== 'xiangqi' || !state.inCheckSide || state.winner !== null) {
      this.setCheckSquare(null);
      return;
    }
    for (const piece of Object.values(state.pieces)) {
      if (
        piece.side === state.inCheckSide &&
        piece.type === 'general' &&
        piece.alive &&
        piece.pos
      ) {
        this.setCheckSquare(piece.pos);
        return;
      }
    }
    this.setCheckSquare(null);
  }

  public setOrbitPreview(enabled: boolean): void {
    this.orbitPreview = enabled;
    if (!enabled) {
      if (this.topDownView || this.displayMode === 'tactical') {
        this.moveToTopDownPose();
      } else {
        this.resetCamera();
      }
    }
  }

  public setTheme(theme: TerrainTheme, variant?: GameVariant): void {
    const nextVariant = variant ?? this.currentVariant;
    const variantChanged = nextVariant !== this.currentVariant;
    this.currentTheme = theme;
    this.currentVariant = nextVariant;

    if (this.terrainRig) {
      this.scene.remove(this.terrainRig.root);
      this.terrainRig.dispose();
      this.terrainRig = null;
    }

    this.terrainRig = buildTerrain(theme, this.currentVariant);
    this.scene.add(this.terrainRig.root);
    this.scene.background = this.terrainRig.skyColor;
    this.scene.fog = new THREE.FogExp2(
      this.terrainRig.fogColor.getHex(),
      this.terrainRig.fogDensity
    );
    this.scene.environmentIntensity =
      theme === 'chibi' ? 0.5 : theme === 'snow' ? 0.68 : 0.62;

    if (variantChanged) {
      const useTopDown = this.topDownView || this.displayMode === 'tactical';
      const pose = this.computeCameraPose(useTopDown);
      this.updateControlDistanceLimits(pose.distance);
      if (!this.orbitPreview) {
        this.applyCameraGoal(pose, 6.2);
      }
      this.syncBoardPiecesYaw();
    }
  }

  public setVariant(variant: GameVariant): void {
    if (variant === this.currentVariant) return;
    this.setTheme(this.currentTheme, variant);
  }

  public getVariant(): GameVariant {
    return this.currentVariant;
  }

  public setCheckSquare(coord: BoardCoord | null): void {
    this.highlights.setCheckSquare(coord, this.currentTheme, this.currentVariant);
  }

  public syncState(state: GameState): void {
    this.lastGameState = state;
    if (state.variant !== this.currentVariant) {
      this.setTheme(this.currentTheme, state.variant);
    }

    this.animator.cancelAll();
    this.highlights.clearTargets();
    this.highlights.setSelected(null, this.currentTheme, this.currentVariant);
    this.highlights.setHover(null, this.currentTheme, this.currentVariant);
    this.lastHoverKey = '';
    this.hoveredPieceId = null;

    // Clear existing piece meshes & private materials cleanly
    for (const rig of this.pieceRigs.values()) {
      this.piecesRoot.remove(rig.root);
      rig.dispose();
    }
    this.pieceRigs.clear();

    // Build rigs for all 32 pieces
    const boardYaw = this.getBoardPieceYaw();
    const pieceScale = this.currentVariant === 'xiangqi' ? XIANGQI_PIECE_SCALE : 1.0;
    for (const id of Object.keys(state.pieces)) {
      const piece = state.pieces[id];
      const rig = createPieceRig(piece);
      rig.root.scale.setScalar(pieceScale);
      rig.setDisplayMode(this.displayMode);
      if (piece.alive && piece.pos) {
        const wPos = boardToWorld(
          piece.pos.row,
          piece.pos.col,
          this.currentTheme,
          this.currentVariant
        );
        rig.root.position.copy(wPos);
        rig.setVisualState(piece.revealed ? 'board' : 'hidden');
        rig.root.rotation.y = boardYaw;
      } else {
        const order = state.capturedOrder[piece.side];
        const idx = Math.max(0, order.indexOf(piece.id));
        const bPos = getBreakAreaSlot(
          piece.side,
          idx,
          this.currentTheme,
          this.currentVariant
        );
        rig.root.position.copy(bPos);
        rig.setVisualState('break');
        rig.root.rotation.y = bPos.x < 0 ? Math.PI * 0.35 : -Math.PI * 0.35;
      }
      this.piecesRoot.add(rig.root);
      this.pieceRigs.set(piece.id, rig);
    }

    this.syncCheckHighlight(state);
  }

  public repositionForTheme(state: GameState): void {
    if (state.variant !== this.currentVariant) {
      this.syncState(state);
      return;
    }
    for (const id of Object.keys(state.pieces)) {
      const piece = state.pieces[id];
      const rig = this.pieceRigs.get(id);
      if (!rig) continue;
      if (piece.alive && piece.pos) {
        rig.root.position.copy(
          boardToWorld(
            piece.pos.row,
            piece.pos.col,
            this.currentTheme,
            this.currentVariant
          )
        );
      } else {
        const idx = Math.max(0, state.capturedOrder[piece.side].indexOf(piece.id));
        rig.root.position.copy(
          getBreakAreaSlot(piece.side, idx, this.currentTheme, this.currentVariant)
        );
      }
    }
    this.syncCheckHighlight(state);
  }

  public setSelection(coord: BoardCoord | null, moves: Move[]): void {
    // Reset previous selected visual state & badges
    for (const rig of this.pieceRigs.values()) {
      if (rig.visualState === 'selected') rig.setVisualState('board');
      rig.setBadgeState('normal');
    }

    this.highlights.setSelected(coord, this.currentTheme, this.currentVariant);
    this.highlights.setMoves(moves, this.currentTheme, this.currentVariant);

    if (coord) {
      for (const rig of this.pieceRigs.values()) {
        if (
          rig.piece.alive &&
          rig.piece.revealed &&
          rig.piece.pos &&
          rig.piece.pos.row === coord.row &&
          rig.piece.pos.col === coord.col
        ) {
          rig.setVisualState('selected');
          rig.setBadgeState('selected');
        }
      }
    }

    // Highlight every capturable enemy's overhead badge as 'target'
    for (const m of moves) {
      if (m.kind !== 'capture' || !m.to) continue;
      for (const rig of this.pieceRigs.values()) {
        if (
          rig.piece.alive &&
          rig.piece.pos &&
          rig.piece.pos.row === m.to.row &&
          rig.piece.pos.col === m.to.col
        ) {
          rig.setBadgeState('target');
        }
      }
    }
  }

  public clearHighlights(): void {
    this.highlights.setSelected(null, this.currentTheme, this.currentVariant);
    this.highlights.clearTargets();
    for (const rig of this.pieceRigs.values()) {
      if (rig.visualState === 'selected') rig.setVisualState('board');
      rig.setBadgeState('normal');
    }
  }

  public setDisplayMode(mode: PieceDisplayMode): void {
    this.displayMode = mode;
    for (const rig of this.pieceRigs.values()) {
      rig.setDisplayMode(mode);
    }
    if (!this.orbitPreview) {
      if (mode === 'tactical') {
        this.moveToTopDownPose();
      } else if (!this.topDownView) {
        this.resetCamera();
      }
    }
  }

  public getDisplayMode(): PieceDisplayMode {
    return this.displayMode;
  }

  public toggleTopDownView(): boolean {
    this.topDownView = !this.topDownView;
    if (this.topDownView) {
      this.moveToTopDownPose();
    } else {
      this.applyCameraGoal(this.computeCameraPose(false));
    }
    return this.topDownView;
  }

  public isTopDownView(): boolean {
    return this.topDownView;
  }

  private moveToTopDownPose(): void {
    this.applyCameraGoal(this.computeCameraPose(true));
  }

  public async animateEvent(
    event: GameEvent,
    newState: GameState,
    onImpactSfx: () => void
  ): Promise<void> {
    this.lastGameState = newState;
    const variant = this.currentVariant;
    const actorRig = this.pieceRigs.get(event.actorPiece.id);
    if (!actorRig) {
      this.syncCheckHighlight(newState);
      return;
    }

    // Keep piece snapshot synced inside rig
    actorRig.piece = newState.pieces[event.actorPiece.id];

    const fxHooks = {
      triggerShake: (intensity: number, duration: number) => {
        this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
        this.shakeRemaining = Math.max(this.shakeRemaining, duration);
      },
      focusKeyMoment: (target: THREE.Vector3, duration: number) => {
        if (!this.savedCamPos || !this.savedCamTarget) {
          this.savedCamPos = (this.camGoalPos ?? this.camera.position).clone();
          this.savedCamTarget = (this.camGoalTarget ?? this.controls.target).clone();
        }
        const refPos = this.savedCamPos;
        const refTarget = this.savedCamTarget;
        const dir = refPos.clone().sub(refTarget);
        if (dir.lengthSq() < 1e-4) {
          dir.set(0, 1, 1);
        }
        dir.normalize();
        const { width, height } = this.getViewportSize();
        const isShortCompact = this.currentVariant === 'xiangqi' && height < 520;
        const blendFactor = isShortCompact
          ? 0.22
          : this.currentVariant === 'xiangqi'
          ? 0.42
          : width < 900
          ? 0.65
          : 1.0;
        const blendedTarget = refTarget.clone().lerp(target, blendFactor);
        const zoomRatio = isShortCompact
          ? 0.88
          : this.currentVariant === 'xiangqi'
          ? 0.78
          : 0.62;
        const focusDist = Math.max(
          this.controls.minDistance + 0.6,
          Math.min(
            this.framedDistance * zoomRatio,
            Math.max(8.6, this.framedDistance * zoomRatio)
          )
        );
        const yLift = isShortCompact ? 0.6 : Math.min(2.0, focusDist * 0.14);
        this.camGoalTarget = blendedTarget;
        this.camGoalPos = blendedTarget
          .clone()
          .addScaledVector(dir, focusDist)
          .add(new THREE.Vector3(0, yLift, 0));
        this.camTransitionSpeed = 7.5;
        this.focusTimer = duration;
      },
    };

    if (event.move.kind === 'flip') {
      await this.animator.playFlip(actorRig);
      actorRig.root.rotation.y = this.getBoardPieceYaw();
    } else if (event.move.kind === 'move' && event.move.to) {
      const fromPos = boardToWorld(
        event.move.from.row,
        event.move.from.col,
        this.currentTheme,
        variant
      );
      const toPos = boardToWorld(
        event.move.to.row,
        event.move.to.col,
        this.currentTheme,
        variant
      );
      await this.animator.playMove(actorRig, fromPos, toPos);
      actorRig.root.rotation.y = this.getBoardPieceYaw();
      if (event.causedCheck || event.wasCheckmate) {
        fxHooks.triggerShake(event.wasCheckmate ? 0.3 : 0.18, 0.24);
      }
    } else if (event.move.kind === 'capture' && event.move.to && event.capturedPiece) {
      const defRig = this.pieceRigs.get(event.capturedPiece.id);
      if (!defRig) {
        this.syncCheckHighlight(newState);
        return;
      }
      defRig.piece = newState.pieces[event.capturedPiece.id];

      const fromPos = boardToWorld(
        event.move.from.row,
        event.move.from.col,
        this.currentTheme,
        variant
      );
      const toPos = boardToWorld(
        event.move.to.row,
        event.move.to.col,
        this.currentTheme,
        variant
      );
      const screenPos = event.move.screenPos
        ? boardToWorld(
            event.move.screenPos.row,
            event.move.screenPos.col,
            this.currentTheme,
            variant
          )
        : null;
      const breakIdx = Math.max(
        0,
        newState.capturedOrder[event.capturedPiece.side].indexOf(event.capturedPiece.id)
      );
      const breakPos = getBreakAreaSlot(
        event.capturedPiece.side,
        breakIdx,
        this.currentTheme,
        variant
      );

      await this.animator.playCapture(
        actorRig,
        defRig,
        fromPos,
        toPos,
        screenPos,
        breakPos,
        event,
        fxHooks,
        onImpactSfx
      );
      actorRig.root.rotation.y = this.getBoardPieceYaw();
    }

    // Update pulsing crimson check halo after the move settles
    this.syncCheckHighlight(newState);

    // Victory celebration cheer for surviving winners!
    if (event.gameOver && event.gameOver.winner !== 'draw') {
      const winnerSide = event.gameOver.winner;
      for (const rig of this.pieceRigs.values()) {
        if (rig.piece.alive && rig.piece.revealed && rig.piece.side === winnerSide) {
          rig.triggerVictory();
        }
      }
    }
  }

  public projectPieceHeadToScreen(pieceId: string): { x: number; y: number } | null {
    const rig = this.pieceRigs.get(pieceId);
    if (!rig) return null;
    const v = rig.getHeadWorldPosition(new THREE.Vector3());
    v.project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return {
      x: (v.x * 0.5 + 0.5) * rect.width,
      y: (-v.y * 0.5 + 0.5) * rect.height,
    };
  }

  public resetCamera(forceAngle?: number): void {
    this.topDownView = false;
    this.applyCameraGoal(this.computeCameraPose(false, forceAngle));
  }

  public toggleRotate180(): void {
    this.cameraAngle180 = !this.cameraAngle180;
    if (this.topDownView || this.displayMode === 'tactical') {
      this.moveToTopDownPose();
    } else {
      this.resetCamera();
    }
    this.syncBoardPiecesYaw();
  }

  public setCameraSideIndex(playerIndex: 0 | 1, autoRotate: boolean): void {
    const target180 = autoRotate && playerIndex === 1;
    if (this.cameraAngle180 !== target180) {
      this.cameraAngle180 = target180;
      if (this.topDownView || this.displayMode === 'tactical') {
        this.moveToTopDownPose();
      } else {
        this.resetCamera();
      }
      this.syncBoardPiecesYaw();
    }
  }

  public getCameraAngle180(): boolean {
    return this.cameraAngle180;
  }

  private pickTile(clientX: number, clientY: number): BoardCoord | null {
    if (!this.terrainRig) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);
    const flatTiles = this.terrainRig.tiles.flat();
    const hits = this.raycaster.intersectObjects(flatTiles, false);
    if (hits.length > 0) {
      const { row, col } = hits[0].object.userData as { row: number; col: number };
      return { row, col };
    }

    // Also allow clicking directly on a piece mesh
    const pieceHits = this.raycaster.intersectObjects(this.piecesRoot.children, true);
    if (pieceHits.length > 0) {
      let obj: THREE.Object3D | null = pieceHits[0].object;
      while (obj && obj.userData?.kind !== 'piece') {
        obj = obj.parent;
      }
      if (obj && typeof obj.userData.pieceId === 'string') {
        const rig = this.pieceRigs.get(obj.userData.pieceId);
        if (rig && rig.piece.alive && rig.piece.pos) {
          return { row: rig.piece.pos.row, col: rig.piece.pos.col };
        }
      }
    }

    return null;
  }

  private clearHoverState(): void {
    if (this.lastHoverKey !== '') {
      this.lastHoverKey = '';
      this.highlights.setHover(null, this.currentTheme, this.currentVariant);
      this.renderer.domElement.style.cursor = 'default';
      this.callbacks.onTileHover(null);
    }
    if (this.hoveredPieceId) {
      this.pieceRigs.get(this.hoveredPieceId)?.setHovered(false);
      this.hoveredPieceId = null;
    }
  }

  private onPointerDown(e: PointerEvent): void {
    if (e.pointerType === 'touch') {
      this.clearHoverState();
    } else if (e.button !== 0) {
      if (this.focusTimer <= 0) {
        this.camGoalPos = null;
        this.camGoalTarget = null;
      }
      return;
    }

    // A mouse has only a single pointer; clear stale state if a prior mouseup happened off-canvas
    if (e.pointerType === 'mouse') {
      this.activePointers.clear();
      this.multiTouchActive = false;
    }

    this.activePointers.add(e.pointerId);
    if (this.activePointers.size > 1) {
      this.multiTouchActive = true;
      this.primaryPointerId = null;
      if (this.focusTimer <= 0) {
        this.camGoalPos = null;
        this.camGoalTarget = null;
      }
    } else {
      this.multiTouchActive = false;
      this.primaryPointerId = e.pointerId;
      this.downPos = { x: e.clientX, y: e.clientY };
    }
  }

  private onPointerMove(e: PointerEvent): void {
    if (e.pointerType === 'touch') {
      // Allow manual 1-finger drag to seamlessly take over from a finished/ongoing camera lerp
      if (
        this.camGoalPos &&
        this.focusTimer <= 0 &&
        this.primaryPointerId === e.pointerId &&
        Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y) >
          TAP_DRAG_THRESHOLD_PX
      ) {
        this.camGoalPos = null;
        this.camGoalTarget = null;
      }
      return;
    }

    const coord = this.pickTile(e.clientX, e.clientY);
    const key = coord ? `${coord.row}_${coord.col}` : '';
    if (key !== this.lastHoverKey) {
      this.lastHoverKey = key;
      this.highlights.setHover(coord, this.currentTheme, this.currentVariant);
      this.renderer.domElement.style.cursor = coord ? 'pointer' : 'default';

      // Update hovered piece badge magnification / temporary reveal in pure mode
      const nextPieceId =
        coord &&
        this.lastGameState &&
        this.lastGameState.board[coord.row] &&
        this.lastGameState.board[coord.row][coord.col] !== undefined
          ? this.lastGameState.board[coord.row][coord.col]
          : null;
      if (nextPieceId !== this.hoveredPieceId) {
        if (this.hoveredPieceId) {
          this.pieceRigs.get(this.hoveredPieceId)?.setHovered(false);
        }
        this.hoveredPieceId = nextPieceId;
        if (this.hoveredPieceId) {
          this.pieceRigs.get(this.hoveredPieceId)?.setHovered(true);
        }
      }

      this.callbacks.onTileHover(coord);
    }
  }

  private onPointerUp(e: PointerEvent): void {
    const wasTracked = this.activePointers.delete(e.pointerId);
    const wasMultiTouch = this.multiTouchActive;
    const isPrimary = this.primaryPointerId === e.pointerId;

    if (this.activePointers.size === 0) {
      this.multiTouchActive = false;
      this.primaryPointerId = null;
    } else if (isPrimary) {
      this.primaryPointerId = null;
    }

    if (!wasTracked || wasMultiTouch || !isPrimary) return;
    if (e.pointerType !== 'touch' && e.button !== 0) return;

    const dist = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
    if (dist > TAP_DRAG_THRESHOLD_PX) return; // drag gesture, ignore click

    const coord = this.pickTile(e.clientX, e.clientY);
    if (coord) {
      this.callbacks.onTileClick(coord);
    }
  }

  private onPointerCancel(e: PointerEvent): void {
    this.activePointers.delete(e.pointerId);
    if (this.primaryPointerId === e.pointerId) {
      this.primaryPointerId = null;
    }
    if (this.activePointers.size === 0) {
      this.multiTouchActive = false;
    }
  }

  private onResize(): void {
    const { width: w, height: h } = this.getViewportSize();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);

    const portrait = this.isPortrait();
    if (portrait !== this.wasPortrait) {
      this.wasPortrait = portrait;
      this.syncBoardPiecesYaw();
    }

    const useTopDown = this.topDownView || this.displayMode === 'tactical';
    const pose = this.computeCameraPose(useTopDown);
    this.updateControlDistanceLimits(pose.distance);

    if (!this.orbitPreview) {
      if (this.focusTimer > 0) {
        this.savedCamPos = pose.pos.clone();
        this.savedCamTarget = pose.target.clone();
      } else {
        this.camera.position.copy(pose.pos);
        this.controls.target.copy(pose.target);
        this.controls.update();
        this.camGoalPos = null;
        this.camGoalTarget = null;
      }
    }
  }

  private loop = (now: number): void => {
    this.rafId = window.requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    if (this.terrainRig) {
      this.terrainRig.update(dt, this.elapsed);
    }

    for (const rig of this.pieceRigs.values()) {
      rig.updateIdle(dt, this.elapsed);
    }

    this.highlights.update(this.elapsed);
    this.animator.update(dt);

    // Gentle lobby preview orbit (scaled out gracefully on narrow/portrait viewports & 9x10 board)
    if (this.orbitPreview) {
      const aspect = Math.max(0.35, this.camera.aspect);
      const isXiangqi = this.currentVariant === 'xiangqi';
      const maxNarrow = isXiangqi ? 1.85 : 1.65;
      const narrowScale =
        aspect < 1.15 ? THREE.MathUtils.clamp(1.15 / aspect, 1, maxNarrow) : 1;
      const r = (isXiangqi ? 19.2 : 15.8) * narrowScale;
      const yBase = (isXiangqi ? 12.6 : 10.2) * (1 + (narrowScale - 1) * 0.72);
      this.camera.position.set(
        Math.sin(this.elapsed * 0.16) * r,
        yBase + Math.sin(this.elapsed * 0.3) * 0.6,
        Math.cos(this.elapsed * 0.16) * r
      );
      this.controls.target.set(0, 0.2, 0);
    } else if (this.focusTimer > 0) {
      this.focusTimer -= dt;
      if (this.focusTimer <= 0 && this.savedCamPos && this.savedCamTarget) {
        this.camGoalPos = this.savedCamPos;
        this.camGoalTarget = this.savedCamTarget;
        this.camTransitionSpeed = 4.6;
        this.savedCamPos = null;
        this.savedCamTarget = null;
      }
    }

    if (!this.orbitPreview && this.camGoalPos && this.camGoalTarget) {
      const alpha = 1 - Math.exp(-dt * this.camTransitionSpeed);
      this.camera.position.lerp(this.camGoalPos, alpha);
      this.controls.target.lerp(this.camGoalTarget, alpha);
      if (
        this.camera.position.distanceTo(this.camGoalPos) < 0.08 &&
        this.controls.target.distanceTo(this.camGoalTarget) < 0.06
      ) {
        this.camGoalPos = null;
        this.camGoalTarget = null;
      }
    }

    this.controls.update();

    // Apply brief impact shake offset
    if (this.shakeRemaining > 0) {
      this.shakeRemaining = Math.max(0, this.shakeRemaining - dt);
      const decay = this.shakeRemaining > 0 ? this.shakeIntensity : 0;
      const ox = (Math.random() - 0.5) * decay;
      const oy = (Math.random() - 0.5) * decay;
      this.camera.position.x += ox;
      this.camera.position.y += oy;
      this.renderer.render(this.scene, this.camera);
      this.camera.position.x -= ox;
      this.camera.position.y -= oy;
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  };

  public dispose(): void {
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    if (this.orientationTimer !== null) {
      window.clearTimeout(this.orientationTimer);
      this.orientationTimer = null;
    }
    window.removeEventListener('resize', this.resizeHandler);
    window.removeEventListener('orientationchange', this.orientationHandler);
    window.removeEventListener('blur', this.blurHandler);
    this.renderer.domElement.removeEventListener('pointermove', this.pointerMoveHandler);
    this.renderer.domElement.removeEventListener('pointerdown', this.pointerDownHandler);
    this.renderer.domElement.removeEventListener('pointerup', this.pointerUpHandler);
    this.renderer.domElement.removeEventListener('pointercancel', this.pointerCancelHandler);
    this.renderer.domElement.removeEventListener('contextmenu', this.contextMenuHandler);
    this.controls.dispose();
    for (const rig of this.pieceRigs.values()) {
      rig.dispose();
    }
    this.pieceRigs.clear();
    if (this.terrainRig) this.terrainRig.dispose();
    this.envRT.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
