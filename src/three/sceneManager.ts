import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BoardCoord,
  GameEvent,
  GameState,
  Move,
  TerrainTheme,
} from '../game/types';
import { PieceAnimator } from './animator';
import { boardToWorld, getBreakAreaSlot } from './boardLayout';
import { createPieceRig, PieceDisplayMode, PieceRig } from './chibiFactory';
import { BoardHighlights } from './highlights';
import { buildTerrain, TerrainRig } from './terrain';

export interface SceneCallbacks {
  onTileClick: (coord: BoardCoord) => void;
  onTileHover: (coord: BoardCoord | null) => void;
}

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

  private lastHoverKey = '';
  private hoveredPieceId: string | null = null;
  private displayMode: PieceDisplayMode = 'badge';
  private topDownView = false;
  private lastGameState: GameState | null = null;
  private callbacks: SceneCallbacks;
  private resizeHandler: () => void;
  private pointerMoveHandler: (e: PointerEvent) => void;
  private pointerDownHandler: (e: PointerEvent) => void;
  private pointerUpHandler: (e: PointerEvent) => void;
  private downPos = { x: 0, y: 0 };

  constructor(container: HTMLElement, initialTheme: TerrainTheme, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      44,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.2,
      140
    );
    this.camera.position.set(0, 12.2, 13.8);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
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
    this.controls.minDistance = 8.2;
    this.controls.maxDistance = 26;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = Math.PI * 0.44;
    // Left click reserved for picking chess pieces; right-drag rotates view
    this.controls.mouseButtons = {
      LEFT: null as unknown as THREE.MOUSE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    this.controls.target.set(0, 0.2, 0);
    this.controls.update();

    this.scene.add(this.piecesRoot);
    this.scene.add(this.highlights.root);
    this.scene.add(this.fxRoot);
    this.animator = new PieceAnimator(this.fxRoot);

    this.setTheme(initialTheme);

    this.resizeHandler = () => this.onResize();
    this.pointerMoveHandler = (e) => this.onPointerMove(e);
    this.pointerDownHandler = (e) => {
      if (e.button === 0) {
        this.downPos = { x: e.clientX, y: e.clientY };
      }
    };
    this.pointerUpHandler = (e) => this.onPointerUp(e);

    window.addEventListener('resize', this.resizeHandler);
    this.renderer.domElement.addEventListener('pointermove', this.pointerMoveHandler);
    this.renderer.domElement.addEventListener('pointerdown', this.pointerDownHandler);
    this.renderer.domElement.addEventListener('pointerup', this.pointerUpHandler);
    this.renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public setOrbitPreview(enabled: boolean): void {
    this.orbitPreview = enabled;
    if (!enabled) {
      this.resetCamera();
    }
  }

  public setTheme(theme: TerrainTheme): void {
    this.currentTheme = theme;
    if (this.terrainRig) {
      this.scene.remove(this.terrainRig.root);
      this.terrainRig.dispose();
      this.terrainRig = null;
    }

    this.terrainRig = buildTerrain(theme);
    this.scene.add(this.terrainRig.root);
    this.scene.background = this.terrainRig.skyColor;
    this.scene.fog = new THREE.FogExp2(
      this.terrainRig.fogColor.getHex(),
      this.terrainRig.fogDensity
    );
    this.scene.environmentIntensity =
      theme === 'chibi' ? 0.5 : theme === 'snow' ? 0.68 : 0.62;
  }

  public syncState(state: GameState): void {
    this.lastGameState = state;
    this.animator.cancelAll();
    this.highlights.clearTargets();
    this.highlights.setSelected(null, this.currentTheme);
    this.hoveredPieceId = null;

    // Clear existing piece meshes & private materials cleanly
    for (const rig of this.pieceRigs.values()) {
      this.piecesRoot.remove(rig.root);
      rig.dispose();
    }
    this.pieceRigs.clear();

    // Build rigs for all 32 pieces
    for (const id of Object.keys(state.pieces)) {
      const piece = state.pieces[id];
      const rig = createPieceRig(piece);
      rig.setDisplayMode(this.displayMode);
      if (piece.alive && piece.pos) {
        const wPos = boardToWorld(piece.pos.row, piece.pos.col, this.currentTheme);
        rig.root.position.copy(wPos);
        rig.setVisualState(piece.revealed ? 'board' : 'hidden');
        rig.root.rotation.y = this.cameraAngle180 ? Math.PI : 0;
      } else {
        const order = state.capturedOrder[piece.side];
        const idx = Math.max(0, order.indexOf(piece.id));
        const bPos = getBreakAreaSlot(piece.side, idx, this.currentTheme);
        rig.root.position.copy(bPos);
        rig.setVisualState('break');
        rig.root.rotation.y = bPos.x < 0 ? Math.PI * 0.35 : -Math.PI * 0.35;
      }
      this.piecesRoot.add(rig.root);
      this.pieceRigs.set(piece.id, rig);
    }
  }

  public repositionForTheme(state: GameState): void {
    for (const id of Object.keys(state.pieces)) {
      const piece = state.pieces[id];
      const rig = this.pieceRigs.get(id);
      if (!rig) continue;
      if (piece.alive && piece.pos) {
        rig.root.position.copy(boardToWorld(piece.pos.row, piece.pos.col, this.currentTheme));
      } else {
        const idx = Math.max(0, state.capturedOrder[piece.side].indexOf(piece.id));
        rig.root.position.copy(getBreakAreaSlot(piece.side, idx, this.currentTheme));
      }
    }
  }

  public setSelection(coord: BoardCoord | null, moves: Move[]): void {
    // Reset previous selected visual state & badges
    for (const rig of this.pieceRigs.values()) {
      if (rig.visualState === 'selected') rig.setVisualState('board');
      rig.setBadgeState('normal');
    }

    this.highlights.setSelected(coord, this.currentTheme);
    this.highlights.setMoves(moves, this.currentTheme);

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
    this.highlights.setSelected(null, this.currentTheme);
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
      const zSign = this.cameraAngle180 ? -1 : 1;
      this.camGoalPos = new THREE.Vector3(0, 12.2, 13.8 * zSign);
      this.camGoalTarget = new THREE.Vector3(0, 0.2, 0);
      this.camTransitionSpeed = 5.2;
      this.savedCamPos = null;
      this.focusTimer = 0;
    }
    return this.topDownView;
  }

  public isTopDownView(): boolean {
    return this.topDownView;
  }

  private moveToTopDownPose(): void {
    const zSign = this.cameraAngle180 ? -1 : 1;
    this.camGoalPos = new THREE.Vector3(0, 16.8, 3.1 * zSign);
    this.camGoalTarget = new THREE.Vector3(0, 0.15, 0);
    this.camTransitionSpeed = 5.2;
    this.savedCamPos = null;
    this.focusTimer = 0;
  }

  public async animateEvent(
    event: GameEvent,
    newState: GameState,
    onImpactSfx: () => void
  ): Promise<void> {
    this.lastGameState = newState;
    const actorRig = this.pieceRigs.get(event.actorPiece.id);
    if (!actorRig) return;

    // Keep piece snapshot synced inside rig
    actorRig.piece = newState.pieces[event.actorPiece.id];

    const fxHooks = {
      triggerShake: (intensity: number, duration: number) => {
        this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
        this.shakeRemaining = Math.max(this.shakeRemaining, duration);
      },
      focusKeyMoment: (target: THREE.Vector3, duration: number) => {
        this.savedCamPos = this.camera.position.clone();
        this.savedCamTarget = this.controls.target.clone();
        const dir = this.camera.position.clone().sub(this.controls.target).normalize();
        this.camGoalTarget = target.clone();
        this.camGoalPos = target.clone().addScaledVector(dir, 8.6).add(new THREE.Vector3(0, 1.4, 0));
        this.camTransitionSpeed = 7.5;
        this.focusTimer = duration;
      },
    };

    if (event.move.kind === 'flip') {
      await this.animator.playFlip(actorRig);
      actorRig.root.rotation.y = this.cameraAngle180 ? Math.PI : 0;
    } else if (event.move.kind === 'move' && event.move.to) {
      const fromPos = boardToWorld(event.move.from.row, event.move.from.col, this.currentTheme);
      const toPos = boardToWorld(event.move.to.row, event.move.to.col, this.currentTheme);
      await this.animator.playMove(actorRig, fromPos, toPos);
      actorRig.root.rotation.y = this.cameraAngle180 ? Math.PI : 0;
    } else if (event.move.kind === 'capture' && event.move.to && event.capturedPiece) {
      const defRig = this.pieceRigs.get(event.capturedPiece.id);
      if (!defRig) return;
      defRig.piece = newState.pieces[event.capturedPiece.id];

      const fromPos = boardToWorld(event.move.from.row, event.move.from.col, this.currentTheme);
      const toPos = boardToWorld(event.move.to.row, event.move.to.col, this.currentTheme);
      const screenPos = event.move.screenPos
        ? boardToWorld(event.move.screenPos.row, event.move.screenPos.col, this.currentTheme)
        : null;
      const breakIdx = Math.max(
        0,
        newState.capturedOrder[event.capturedPiece.side].indexOf(event.capturedPiece.id)
      );
      const breakPos = getBreakAreaSlot(event.capturedPiece.side, breakIdx, this.currentTheme);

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
      actorRig.root.rotation.y = this.cameraAngle180 ? Math.PI : 0;
    }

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
    const zSign = forceAngle !== undefined ? Math.cos(forceAngle) : this.cameraAngle180 ? -1 : 1;
    this.camGoalPos = new THREE.Vector3(0, 12.2, 13.8 * zSign);
    this.camGoalTarget = new THREE.Vector3(0, 0.2, 0);
    this.camTransitionSpeed = 5.2;
    this.savedCamPos = null;
    this.focusTimer = 0;
  }

  public toggleRotate180(): void {
    this.cameraAngle180 = !this.cameraAngle180;
    if (this.topDownView || this.displayMode === 'tactical') {
      this.moveToTopDownPose();
    } else {
      this.resetCamera();
    }
    for (const rig of this.pieceRigs.values()) {
      if (rig.visualState === 'board' || rig.visualState === 'selected') {
        rig.root.rotation.y = this.cameraAngle180 ? Math.PI : 0;
      }
    }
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
      for (const rig of this.pieceRigs.values()) {
        if (rig.visualState === 'board' || rig.visualState === 'selected') {
          rig.root.rotation.y = this.cameraAngle180 ? Math.PI : 0;
        }
      }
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

  private onPointerMove(e: PointerEvent): void {
    const coord = this.pickTile(e.clientX, e.clientY);
    const key = coord ? `${coord.row}_${coord.col}` : '';
    if (key !== this.lastHoverKey) {
      this.lastHoverKey = key;
      this.highlights.setHover(coord, this.currentTheme);
      this.renderer.domElement.style.cursor = coord ? 'pointer' : 'default';

      // Update hovered piece badge magnification / temporary reveal in pure mode
      const nextPieceId =
        coord && this.lastGameState ? this.lastGameState.board[coord.row][coord.col] : null;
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
    if (e.button !== 0) return;
    const dist = Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y);
    if (dist > 8) return; // drag gesture, ignore click
    const coord = this.pickTile(e.clientX, e.clientY);
    if (coord) {
      this.callbacks.onTileClick(coord);
    }
  }

  private onResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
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

    // Gentle lobby preview orbit
    if (this.orbitPreview) {
      const r = 15.8;
      this.camera.position.set(
        Math.sin(this.elapsed * 0.16) * r,
        10.2 + Math.sin(this.elapsed * 0.3) * 0.6,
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
    window.removeEventListener('resize', this.resizeHandler);
    this.renderer.domElement.removeEventListener('pointermove', this.pointerMoveHandler);
    this.renderer.domElement.removeEventListener('pointerdown', this.pointerDownHandler);
    this.renderer.domElement.removeEventListener('pointerup', this.pointerUpHandler);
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
