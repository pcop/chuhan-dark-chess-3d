import * as THREE from 'three';
import { GameEvent } from '../game/types';
import { PieceRig } from './chibiFactory';

interface EffectTask {
  duration: number;
  elapsed: number;
  onUpdate: (t: number, dt: number) => void;
  onComplete: () => void;
}

export interface CameraFXHooks {
  triggerShake(intensity: number, duration: number): void;
  focusKeyMoment(worldTarget: THREE.Vector3, duration: number): void;
}

export class PieceAnimator {
  private tasks: EffectTask[] = [];
  private fxRoot: THREE.Group;

  constructor(fxRoot: THREE.Group) {
    this.fxRoot = fxRoot;
  }

  public cancelAll(): void {
    this.tasks = [];
    for (const child of [...this.fxRoot.children]) {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
      this.fxRoot.remove(child);
    }
  }

  public update(dt: number): void {
    for (let i = this.tasks.length - 1; i >= 0; i--) {
      const task = this.tasks[i];
      task.elapsed += dt;
      const t = Math.min(1, task.elapsed / Math.max(0.001, task.duration));
      task.onUpdate(t, dt);
      if (t >= 1) {
        this.tasks.splice(i, 1);
        task.onComplete();
      }
    }
  }

  private runTask(duration: number, onUpdate: (t: number, dt: number) => void): Promise<void> {
    return new Promise((resolve) => {
      this.tasks.push({
        duration,
        elapsed: 0,
        onUpdate,
        onComplete: resolve,
      });
    });
  }

  private spawnBurst(pos: THREE.Vector3, colorHex: number, count: number, spread: number): void {
    const geo = new THREE.SphereGeometry(0.18, 8, 8);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
      });
      const puff = new THREE.Mesh(geo.clone(), mat);
      puff.position.copy(pos);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = spread * (0.6 + Math.random() * 0.7);
      const vel = new THREE.Vector3(Math.cos(angle) * speed, 1.2 + Math.random() * 2.2, Math.sin(angle) * speed);
      this.fxRoot.add(puff);

      void this.runTask(0.42 + Math.random() * 0.16, (t, dt) => {
        puff.position.addScaledVector(vel, dt);
        vel.y -= dt * 4.2;
        const s = 1 + t * 0.85;
        puff.scale.setScalar(s * (1 - t * 0.7));
        mat.opacity = 1 - t;
      }).then(() => {
        this.fxRoot.remove(puff);
        puff.geometry.dispose();
        mat.dispose();
      });
    }
    geo.dispose();
  }

  public async playFlip(rig: PieceRig): Promise<void> {
    const baseY = rig.root.position.y;
    let swapped = false;

    await this.runTask(0.54, (t) => {
      if (t < 0.45) {
        const u = t / 0.45;
        rig.root.position.y = baseY + Math.sin(u * Math.PI * 0.5) * 1.1;
        rig.hiddenGroup.rotation.y = u * Math.PI * 3;
        rig.hiddenGroup.rotation.x = u * Math.PI * 0.65;
      } else {
        if (!swapped) {
          swapped = true;
          rig.hiddenGroup.rotation.set(0, 0, 0);
          rig.setVisualState('board');
          rig.chibiGroup.scale.setScalar(0.15);
          this.spawnBurst(new THREE.Vector3(rig.root.position.x, baseY + 0.7, rig.root.position.z), 0xfff3d1, 10, 2.8);
        }
        const u = (t - 0.45) / 0.55;
        // Elastic pop settle
        const bounce = 1 + Math.sin(u * Math.PI * 2.2) * (1 - u) * 0.35;
        rig.chibiGroup.scale.setScalar(bounce);
        rig.root.position.y = baseY + Math.max(0, (1 - u * u) * 0.9);
      }
    });

    rig.root.position.y = baseY;
    rig.chibiGroup.scale.setScalar(1);
    rig.hiddenGroup.rotation.set(0, 0, 0);
  }

  public async playMove(rig: PieceRig, fromPos: THREE.Vector3, toPos: THREE.Vector3): Promise<void> {
    const dx = toPos.x - fromPos.x;
    const dz = toPos.z - fromPos.z;
    rig.root.rotation.y = Math.atan2(dx, dz);

    await this.runTask(0.32, (t) => {
      rig.root.position.lerpVectors(fromPos, toPos, t);
      rig.root.position.y += Math.sin(t * Math.PI) * 0.68;
      rig.bodyPivot.rotation.x = Math.sin(t * Math.PI) * 0.22;
    });

    rig.root.position.copy(toPos);
    rig.bodyPivot.rotation.x = 0;
  }

  public async playCapture(
    attackerRig: PieceRig,
    defenderRig: PieceRig,
    fromPos: THREE.Vector3,
    toPos: THREE.Vector3,
    screenPos: THREE.Vector3 | null,
    breakPos: THREE.Vector3,
    event: GameEvent,
    cameraFX: CameraFXHooks,
    onImpactSfx: () => void
  ): Promise<void> {
    const dx = toPos.x - fromPos.x;
    const dz = toPos.z - fromPos.z;
    attackerRig.root.rotation.y = Math.atan2(dx, dz);

    if (event.isKeyMoment) {
      cameraFX.focusKeyMoment(toPos.clone().add(new THREE.Vector3(0, 0.7, 0)), 1.35);
    }

    // Blind cannon reveals target first so player sees the comedic reveal!
    if (event.move.isBlindCannon && defenderRig.visualState === 'hidden') {
      await this.playFlip(defenderRig);
    }

    const isCannon = attackerRig.piece.type === 'cannon';

    if (isCannon && screenPos) {
      // Parabolic whistling cannonball over screenPos
      const start = fromPos.clone().add(new THREE.Vector3(0, 0.95, 0));
      const peak = screenPos.clone().add(new THREE.Vector3(0, 3.0, 0));
      const end = toPos.clone().add(new THREE.Vector3(0, 0.65, 0));
      const curve = new THREE.QuadraticBezierCurve3(start, peak, end);

      const shellGeo = new THREE.SphereGeometry(0.24, 12, 12);
      const shellMat = new THREE.MeshBasicMaterial({ color: 0xff8c1a });
      const shell = new THREE.Mesh(shellGeo, shellMat);
      this.fxRoot.add(shell);

      this.spawnBurst(start, 0xffd166, 6, 1.8);

      await this.runTask(0.46, (t) => {
        shell.position.copy(curve.getPoint(t));
        shell.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.45);
      });

      this.fxRoot.remove(shell);
      shellGeo.dispose();
      shellMat.dispose();

      onImpactSfx();
      this.spawnBurst(end, 0xff6b35, 16, 4.5);
      this.spawnBurst(end, 0xffe66d, 10, 3.2);
      cameraFX.triggerShake(event.isKeyMoment ? 0.36 : 0.2, 0.28);

      // Launch attacker gracefully onto tile & defender soaring to break camp
      await Promise.all([
        this.playMove(attackerRig, fromPos, toPos),
        this.launchToBreakArea(defenderRig, toPos, breakPos, event.isKeyMoment),
      ]);
    } else {
      // Melee charge bash
      const windup = fromPos.clone().add(new THREE.Vector3(-dx * 0.14, 0, -dz * 0.14));
      await this.runTask(0.14, (t) => {
        attackerRig.root.position.lerpVectors(fromPos, windup, t);
        attackerRig.bodyPivot.rotation.x = -0.25 * t;
      });
      await this.runTask(0.18, (t) => {
        attackerRig.root.position.lerpVectors(windup, toPos, t * t);
        attackerRig.bodyPivot.rotation.x = 0.32 * t;
      });

      onImpactSfx();
      this.spawnBurst(
        toPos.clone().add(new THREE.Vector3(0, 0.7, 0)),
        event.wasSoldierKillsGeneral ? 0xffd43b : 0xff6b6b,
        event.isKeyMoment ? 16 : 9,
        event.isKeyMoment ? 4.4 : 2.8
      );
      cameraFX.triggerShake(event.isKeyMoment ? 0.34 : 0.14, 0.24);
      attackerRig.bodyPivot.rotation.x = 0;
      attackerRig.root.position.copy(toPos);

      await this.launchToBreakArea(defenderRig, toPos, breakPos, event.isKeyMoment);
    }
  }

  private async launchToBreakArea(
    defenderRig: PieceRig,
    fromPos: THREE.Vector3,
    breakPos: THREE.Vector3,
    dramatic: boolean
  ): Promise<void> {
    const duration = dramatic ? 0.88 : 0.62;
    const peakHeight = dramatic ? 4.6 : 3.2;

    await this.runTask(duration, (t) => {
      defenderRig.root.position.lerpVectors(fromPos, breakPos, t);
      defenderRig.root.position.y += Math.sin(t * Math.PI) * peakHeight;
      defenderRig.chibiGroup.rotation.x = t * Math.PI * 4;
      defenderRig.chibiGroup.rotation.z = t * Math.PI * 2;
    });

    defenderRig.chibiGroup.rotation.set(0, 0, 0);
    defenderRig.root.position.copy(breakPos);
    // Face center of battlefield slightly angled toward camera
    defenderRig.root.rotation.y = breakPos.x < 0 ? Math.PI * 0.35 : -Math.PI * 0.35;
    defenderRig.setVisualState('break');
  }
}
