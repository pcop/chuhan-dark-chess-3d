import * as THREE from 'three';
import { BoardCoord, GameVariant, Move, TerrainTheme } from '../game/types';
import { boardToWorld, getTileSize, TILE_SIZE } from './boardLayout';

export class BoardHighlights {
  public readonly root = new THREE.Group();
  private hoverRing: THREE.Mesh;
  private selectedBeacon: THREE.Mesh;
  private checkGroup = new THREE.Group();
  private checkOuterRing: THREE.Mesh;
  private checkInnerRing: THREE.Mesh;
  private targetGroup = new THREE.Group();
  private arcGroup = new THREE.Group();
  private pulseMeshes: THREE.Mesh[] = [];
  private selectedBaseScale = 1;
  private checkBaseScale = 1;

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

    // Pulsing crimson check warning halo under the threatened General/King
    this.checkOuterRing = new THREE.Mesh(
      new THREE.RingGeometry(TILE_SIZE * 0.4, TILE_SIZE * 0.56, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xff1e1e,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.checkInnerRing = new THREE.Mesh(
      new THREE.RingGeometry(TILE_SIZE * 0.24, TILE_SIZE * 0.36, 12).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xff6b35,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.checkInnerRing.position.y = 0.005;
    this.checkGroup.add(this.checkOuterRing);
    this.checkGroup.add(this.checkInnerRing);
    this.checkGroup.visible = false;
    this.root.add(this.checkGroup);

    this.root.add(this.targetGroup);
    this.root.add(this.arcGroup);
  }

  public setHover(
    coord: BoardCoord | null,
    theme: TerrainTheme,
    variant: GameVariant = 'dark'
  ): void {
    if (!coord) {
      this.hoverRing.visible = false;
      return;
    }
    const p = boardToWorld(coord.row, coord.col, theme, variant);
    const scale = getTileSize(variant) / TILE_SIZE;
    this.hoverRing.scale.set(scale, 1, scale);
    this.hoverRing.position.set(p.x, p.y + 0.035, p.z);
    this.hoverRing.visible = true;
  }

  public setSelected(
    coord: BoardCoord | null,
    theme: TerrainTheme,
    variant: GameVariant = 'dark'
  ): void {
    if (!coord) {
      this.selectedBeacon.visible = false;
      return;
    }
    const p = boardToWorld(coord.row, coord.col, theme, variant);
    this.selectedBaseScale = getTileSize(variant) / TILE_SIZE;
    this.selectedBeacon.scale.set(this.selectedBaseScale, 1, this.selectedBaseScale);
    this.selectedBeacon.position.set(p.x, p.y + 0.045, p.z);
    this.selectedBeacon.visible = true;
  }

  public setCheckSquare(
    coord: BoardCoord | null,
    theme: TerrainTheme,
    variant: GameVariant = 'dark'
  ): void {
    if (!coord) {
      this.checkGroup.visible = false;
      return;
    }
    const p = boardToWorld(coord.row, coord.col, theme, variant);
    this.checkBaseScale = getTileSize(variant) / TILE_SIZE;
    this.checkGroup.position.set(p.x, p.y + 0.052, p.z);
    this.checkGroup.scale.set(this.checkBaseScale, 1, this.checkBaseScale);
    this.checkGroup.visible = true;
  }

  public setMoves(
    moves: Move[],
    theme: TerrainTheme,
    variant: GameVariant = 'dark'
  ): void {
    this.clearTargets();
    const tileSize = getTileSize(variant);
    const moveGeo = new THREE.RingGeometry(
      tileSize * 0.22,
      tileSize * 0.34,
      24
    ).rotateX(-Math.PI / 2);
    const capGeo = new THREE.RingGeometry(
      tileSize * 0.32,
      tileSize * 0.46,
      16
    ).rotateX(-Math.PI / 2);

    for (const m of moves) {
      if (!m.to) continue;
      const p = boardToWorld(m.to.row, m.to.col, theme, variant);

      if (m.kind === 'move') {
        const mesh = new THREE.Mesh(
          moveGeo.clone(),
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
          capGeo.clone(),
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
          const start = boardToWorld(m.from.row, m.from.col, theme, variant).add(
            new THREE.Vector3(0, 0.9, 0)
          );
          const mid = boardToWorld(
            m.screenPos.row,
            m.screenPos.col,
            theme,
            variant
          ).add(new THREE.Vector3(0, 2.75, 0));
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

    moveGeo.dispose();
    capGeo.dispose();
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
      this.selectedBeacon.rotation.y = elapsed * 0.9;
      const s = this.selectedBaseScale * (1 + Math.sin(elapsed * 5.2) * 0.06);
      this.selectedBeacon.scale.set(s, 1, s);
    }
    if (this.checkGroup.visible) {
      const pulse = 1 + Math.sin(elapsed * 8.2) * 0.13;
      const outerS = this.checkBaseScale * pulse;
      this.checkGroup.scale.set(outerS, 1, outerS);
      this.checkInnerRing.rotation.y = -elapsed * 2.2;
      const outerMat = this.checkOuterRing.material as THREE.MeshBasicMaterial;
      outerMat.opacity = 0.62 + Math.abs(Math.sin(elapsed * 4.1)) * 0.36;
      const innerMat = this.checkInnerRing.material as THREE.MeshBasicMaterial;
      innerMat.opacity = 0.55 + Math.abs(Math.cos(elapsed * 4.1)) * 0.35;
    }
    for (let i = 0; i < this.pulseMeshes.length; i++) {
      const m = this.pulseMeshes[i];
      const s = 1 + Math.sin(elapsed * 4.5 + i * 0.6) * 0.08;
      m.scale.set(s, 1, s);
    }
  }
}
