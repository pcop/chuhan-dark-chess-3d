import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PIECE_CHARS, PIECE_RANKS } from '../game/rules';
import { Piece, PieceType, Side } from '../game/types';
import { createPieceRig, ExpressionState, PieceRig } from './chibiFactory';

/**
 * Interactive 3D studio turntable viewer for the Character Gallery (社畜武將圖鑑).
 */
export class GalleryViewer {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private envRT: THREE.WebGLRenderTarget;
  private camera: THREE.PerspectiveCamera;
  private stageGroup = new THREE.Group();
  private currentRig: PieceRig | null = null;
  private currentExpression: ExpressionState = 'normal';

  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private dragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private rotY = 0.25;
  private pitch = 0.06;
  private distance = 4.35;
  private autoRotate = true;

  private onDown: (e: PointerEvent) => void;
  private onMove: (e: PointerEvent) => void;
  private onUp: () => void;
  private onWheel: (e: WheelEvent) => void;

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#19212e');

    const w = Math.max(240, container.clientWidth);
    const h = Math.max(220, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 40);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    // Studio RoomEnvironment reflection for blind-box lacquer sheen
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.78;
    roomEnv.dispose();
    pmrem.dispose();

    // Soft three-point studio lighting
    const hemi = new THREE.HemisphereLight(0xf8fbff, 0x3b4456, 0.9);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff5e0, 1.85);
    key.position.set(3.5, 5.5, 4.5);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xdceeff, 0.65);
    fill.position.set(-2.8, 2.4, 4.8);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0x7be0f2, 1.0);
    rim.position.set(-4, 3.6, -3.5);
    this.scene.add(rim);

    // Dual-tier glossy studio turntable
    const lowerBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.36, 1.48, 0.16, 40),
      new THREE.MeshPhysicalMaterial({
        color: 0x202736,
        roughness: 0.28,
        metalness: 0.45,
        clearcoat: 0.75,
        clearcoatRoughness: 0.18,
      })
    );
    lowerBase.position.y = -0.2;
    this.stageGroup.add(lowerBase);

    const upperBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.16, 1.24, 0.14, 40),
      new THREE.MeshPhysicalMaterial({
        color: 0x2e394d,
        roughness: 0.22,
        metalness: 0.35,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
      })
    );
    upperBase.position.y = -0.07;
    this.stageGroup.add(upperBase);

    const goldRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.17, 0.032, 12, 56),
      new THREE.MeshPhysicalMaterial({
        color: 0xf4c542,
        roughness: 0.2,
        metalness: 0.85,
        clearcoat: 0.85,
      })
    );
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = 0.005;
    this.stageGroup.add(goldRing);

    const cyanAccentRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.36, 0.018, 8, 56),
      new THREE.MeshStandardMaterial({
        color: 0x45e0f0,
        emissive: 0x00bcd4,
        emissiveIntensity: 0.55,
      })
    );
    cyanAccentRing.rotation.x = Math.PI / 2;
    cyanAccentRing.position.y = -0.12;
    this.stageGroup.add(cyanAccentRing);

    this.scene.add(this.stageGroup);
    this.updateCameraPose();

    this.onDown = (e) => {
      this.dragging = true;
      this.autoRotate = false;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
    };
    this.onMove = (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.dragStartX;
      const dy = e.clientY - this.dragStartY;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.rotY += dx * 0.012;
      this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.006, -0.22, 0.38);
      this.updateCameraPose();
    };
    this.onUp = () => {
      this.dragging = false;
    };
    this.onWheel = (e) => {
      e.preventDefault();
      this.distance = THREE.MathUtils.clamp(this.distance + e.deltaY * 0.003, 2.7, 6.2);
      this.updateCameraPose();
    };

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  private updateCameraPose(): void {
    const targetY = 1.02;
    const camY = targetY + 0.95 + Math.sin(this.pitch) * this.distance * 0.55;
    const camZ = Math.cos(this.pitch) * this.distance;
    this.camera.position.set(0, camY, camZ);
    this.camera.lookAt(0, targetY, 0);
  }

  public showCharacter(side: Side, type: PieceType): void {
    if (this.currentRig) {
      this.stageGroup.remove(this.currentRig.root);
      this.currentRig.dispose();
      this.currentRig = null;
    }

    const mock: Piece = {
      id: `gallery_${side}_${type}`,
      side,
      type,
      rank: PIECE_RANKS[type],
      char: PIECE_CHARS[side][type],
      revealed: true,
      alive: true,
      pos: { row: 0, col: 0 },
    };

    const rig = createPieceRig(mock);
    rig.setDisplayMode('pure');
    rig.setVisualState('board');
    rig.setExpression(this.currentExpression);
    rig.root.scale.setScalar(1.18);
    this.stageGroup.add(rig.root);
    this.currentRig = rig;
    this.rotY = 0.25;
    this.autoRotate = true;
  }

  public setExpression(expr: ExpressionState): void {
    this.currentExpression = expr;
    if (!this.currentRig) return;
    this.currentRig.victoryMode = expr === 'happy';
    if (expr === 'sleepy') {
      this.currentRig.setVisualState('break');
    } else {
      this.currentRig.setVisualState('board');
      this.currentRig.setExpression(expr);
    }
  }

  public triggerEmote(): void {
    if (this.currentRig) this.currentRig.triggerEmote();
  }

  private loop = (now: number): void => {
    this.rafId = window.requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    if (this.autoRotate) {
      this.rotY += dt * 0.55;
    }
    this.stageGroup.rotation.y = this.rotY;

    if (this.currentRig) {
      this.currentRig.updateIdle(dt, this.elapsed);
    }

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    if (this.currentRig) {
      this.currentRig.dispose();
      this.currentRig = null;
    }
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onDown);
    el.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    this.envRT.dispose();
    this.renderer.dispose();
    if (el.parentElement === this.container) {
      this.container.removeChild(el);
    }
  }
}
