import * as THREE from 'three';
import { Piece, PieceType, Side } from '../game/types';
import { PIECE_CHARS, PIECE_RANKS } from '../game/rules';
import { createPieceRig, PieceRig } from './chibiFactory';

/**
 * Interactive 3D turntable viewer for the Character Gallery (社畜武將圖鑑).
 */
export class GalleryViewer {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private stageGroup = new THREE.Group();
  private currentRig: PieceRig | null = null;

  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private dragging = false;
  private dragStartX = 0;
  private rotY = 0;
  private autoRotate = true;

  private onDown: (e: PointerEvent) => void;
  private onMove: (e: PointerEvent) => void;
  private onUp: () => void;

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#1d2430');

    const w = Math.max(240, container.clientWidth);
    const h = Math.max(220, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 40);
    this.camera.position.set(0, 2.15, 4.4);
    this.camera.lookAt(0, 0.92, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xf6f8ff, 0x3b4252, 1.15);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff4de, 1.85);
    key.position.set(3.5, 5.5, 4.5);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xdceeff, 0.65);
    fill.position.set(-2.5, 2.2, 5.0);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight(0x7be0f2, 0.9);
    rim.position.set(-4, 3.5, -3.5);
    this.scene.add(rim);

    // Showcase Turntable Pedestal
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.28, 0.24, 32),
      new THREE.MeshStandardMaterial({ color: 0x2e3748, roughness: 0.42, metalness: 0.35 })
    );
    base.position.y = -0.12;
    this.stageGroup.add(base);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.14, 0.035, 10, 48),
      new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.28, metalness: 0.75 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.01;
    this.stageGroup.add(ring);

    this.scene.add(this.stageGroup);

    this.onDown = (e) => {
      this.dragging = true;
      this.autoRotate = false;
      this.dragStartX = e.clientX;
    };
    this.onMove = (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.dragStartX;
      this.dragStartX = e.clientX;
      this.rotY += dx * 0.012;
    };
    this.onUp = () => {
      this.dragging = false;
    };

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public showCharacter(side: Side, type: PieceType): void {
    if (this.currentRig) {
      this.stageGroup.remove(this.currentRig.root);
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
    rig.root.scale.setScalar(1.22);
    this.stageGroup.add(rig.root);
    this.currentRig = rig;
    this.rotY = 0.25;
    this.autoRotate = true;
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
    const el = this.renderer.domElement;
    el.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    this.renderer.dispose();
    if (el.parentElement === this.container) {
      this.container.removeChild(el);
    }
  }
}
