import * as THREE from 'three';
import { BoardCoord, Move, TerrainTheme } from '../game/types';
import { boardToWorld, TILE_SIZE } from './boardLayout';

export class BoardHighlights {
  public readonly root = new THREE.Group();
  private hoverRing: THREE.Mesh;
  private selectedBeacon: THREE.Mesh;
  private targetGroup = new THREE.Group();
  private arcGroup = new THREE.Group();
  private pulseMeshes: THREE.Mesh[] = [];

  constructor() {
    this.root.name = 'highlights';

    const ringGeo = new THREE.RingGeometry(TILE_SIZE * 0.36, TILE_SIZE * 0.46, 28);
    ringGeo.rotateX(-Math.PI / 2);

    this.hoverRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.hoverRing.visible = false;
    this.root.add(this.hoverRing);

    this.selectedBeacon = new THREE.Mesh(
      new THREE.RingGeometry(TILE_SIZE * 0.38, TILE_SIZE * 0.5, 8).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xffd43b,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.selectedBeacon.visible = false;
    this.root.add(this.selectedBeacon);

    this.root.add(this.targetGroup);
    this.root.add(this.arcGroup);
  }

  public setHover(coord: BoardCoord | null, theme: TerrainTheme): void {
    if (!coord) {
      this.hoverRing.visible = false;
      return;
    }
    const p = boardToWorld(coord.row, coord.col, theme);
    this.hoverRing.position.set(p.x, p.y + 0.035, p.z);
    this.hoverRing.visible = true;
  }

  public setSelected(coord: BoardCoord | null, theme: TerrainTheme): void {
    if (!coord) {
      this.selectedBeacon.visible = false;
      return;
    }
    const p = boardToWorld(coord.row, coord.col, theme);
    this.selectedBeacon.position.set(p.x, p.y + 0.045, p.z);
    this.selectedBeacon.visible = true;
  }

  public setMoves(moves: Move[], theme: TerrainTheme): void {
    this.clearTargets();
    const moveGeo = new THREE.RingGeometry(TILE_SIZE * 0.22, TILE_SIZE * 0.34, 24).rotateX(-Math.PI / 2);
    const capGeo = new THREE.RingGeometry(TILE_SIZE * 0.32, TILE_SIZE * 0.46, 16).rotateX(-Math.PI / 2);

    for (const m of moves) {
      if (!m.to) continue;
      const p = boardToWorld(m.to.row, m.to.col, theme);

      if (m.kind === 'move') {
        const mesh = new THREE.Mesh(
          moveGeo,
          new THREE.MeshBasicMaterial({
            color: 0x38d9a9,
            transparent: true,
            opacity: 0.85,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        mesh.position.set(p.x, p.y + 0.04, p.z);
        this.targetGroup.add(mesh);
        this.pulseMeshes.push(mesh);
      } else if (m.kind === 'capture') {
        const mesh = new THREE.Mesh(
          capGeo,
          new THREE.MeshBasicMaterial({
            color: m.isBlindCannon ? 0xff922b : 0xff4d4d,
            transparent: true,
            opacity: 0.92,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        mesh.position.set(p.x, p.y + 0.048, p.z);
        this.targetGroup.add(mesh);
        this.pulseMeshes.push(mesh);

        // Parabolic 3D Cannon Jump Arc over screenPos!
        if (m.screenPos) {
          const start = boardToWorld(m.from.row, m.from.col, theme).add(new THREE.Vector3(0, 0.9, 0));
          const mid = boardToWorld(m.screenPos.row, m.screenPos.col, theme).add(new THREE.Vector3(0, 2.75, 0));
          const end = p.clone().add(new THREE.Vector3(0, 0.6, 0));
          const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
          const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.055, 8, false);
          const tubeMat = new THREE.MeshBasicMaterial({
            color: m.isBlindCannon ? 0xffa94d : 0xff6b6b,
            transparent: true,
            opacity: 0.82,
          });
          const tube = new THREE.Mesh(tubeGeo, tubeMat);
          this.arcGroup.add(tube);
        }
      }
    }
  }

  public clearTargets(): void {
    this.pulseMeshes = [];
    for (const child of [...this.targetGroup.children, ...this.arcGroup.children]) {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
    this.targetGroup.clear();
    this.arcGroup.clear();
  }

  public update(elapsed: number): void {
    if (this.selectedBeacon.visible) {
      this.selectedBeacon.rotation.z = elapsed * 0.9;
      const s = 1 + Math.sin(elapsed * 5.2) * 0.06;
      this.selectedBeacon.scale.set(s, s, 1);
    }
    for (let i = 0; i < this.pulseMeshes.length; i++) {
      const m = this.pulseMeshes[i];
      const s = 1 + Math.sin(elapsed * 4.5 + i * 0.6) * 0.08;
      m.scale.set(s, s, 1);
    }
  }
}
