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
      const vel = new THREE.Vector3(
        Math.cos(angle) * speed,
        1.2 + Math.random() * 2.2,
        Math.sin(angle) * speed
      );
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

  private spawnConfetti(pos: THREE.Vector3, count: number): void {
    const palette = [0xfff8eb, 0xffd43b, 0xff6b6b, 0x45e0f0];
    const geo = new THREE.PlaneGeometry(0.22, 0.14);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: palette[i % palette.length],
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
      });
      const sheet = new THREE.Mesh(geo.clone(), mat);
      sheet.position.copy(pos);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.35;
      const speed = 2.4 + Math.random() * 2.8;
      const vel = new THREE.Vector3(
        Math.cos(angle) * speed,
        2.5 + Math.random() * 2.6,
        Math.sin(angle) * speed
      );
      const spinX = (Math.random() - 0.5) * 14;
      const spinZ = (Math.random() - 0.5) * 12;
      this.fxRoot.add(sheet);

      void this.runTask(0.75 + Math.random() * 0.25, (t, dt) => {
        sheet.position.addScaledVector(vel, dt);
        vel.y -= dt * 4.8;
        sheet.rotation.x += spinX * dt;
        sheet.rotation.z += spinZ * dt;
        mat.opacity = 1 - t * t;
      }).then(() => {
        this.fxRoot.remove(sheet);
        sheet.geometry.dispose();
        mat.dispose();
      });
    }
    geo.dispose();
  }

  public async playFlip(rig: PieceRig): Promise<void> {
    const baseY = rig.root.position.y;
    let swapped = false;

    await this.runTask(0.56, (t) => {
      if (t < 0.44) {
        const u = t / 0.44;
        rig.root.position.y = baseY + Math.sin(u * Math.PI * 0.5) * 1.12;
        rig.hiddenGroup.rotation.y = u * Math.PI * 3;
        rig.hiddenGroup.rotation.x = u * Math.PI * 0.65;
      } else {
        if (!swapped) {
          swapped = true;
          rig.hiddenGroup.rotation.set(0, 0, 0);
          rig.setVisualState('board');
          rig.setExpression('happy');
          rig.chibiGroup.scale.setScalar(0.15);
          this.spawnBurst(
            new THREE.Vector3(rig.root.position.x, baseY + 0.72, rig.root.position.z),
            0xfff3d1,
            10,
            2.8
          );
        }
        const u = (t - 0.44) / 0.56;
        const bounce = 1 + Math.sin(u * Math.PI * 2.2) * (1 - u) * 0.34;
        rig.chibiGroup.scale.setScalar(bounce);
        rig.root.position.y = baseY + Math.max(0, (1 - u * u) * 0.92);
        rig.rightArm.rotation.x = -1.1 * Math.sin(u * Math.PI);
        rig.leftLeg.rotation.x = Math.sin(u * Math.PI * 2) * 0.28;
        rig.rightLeg.rotation.x = -Math.sin(u * Math.PI * 2) * 0.28;
      }
    });

    rig.root.position.y = baseY;
    rig.chibiGroup.scale.setScalar(1);
    rig.hiddenGroup.rotation.set(0, 0, 0);
    rig.rightArm.rotation.x = 0;
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    if (!rig.victoryMode && rig.visualState !== 'break') {
      rig.setExpression('normal');
    }
  }

  public async playMove(
    rig: PieceRig,
    fromPos: THREE.Vector3,
    toPos: THREE.Vector3
  ): Promise<void> {
    const dx = toPos.x - fromPos.x;
    const dz = toPos.z - fromPos.z;
    rig.root.rotation.y = Math.atan2(dx, dz);

    await this.runTask(0.36, (t) => {
      rig.root.position.lerpVectors(fromPos, toPos, t);
      rig.root.position.y += Math.sin(t * Math.PI) * 0.68;
      rig.bodyPivot.rotation.x = Math.sin(t * Math.PI) * 0.22;
      // Cute brisk stepping swing
      const swing = Math.sin(t * Math.PI * 3) * 0.65;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.7;
      rig.rightArm.rotation.x = swing * 0.7;
    });

    rig.root.position.copy(toPos);
    rig.bodyPivot.rotation.x = 0;
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = 0;
    rig.rightArm.rotation.x = 0;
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
    attackerRig.setExpression('attack');

    if (event.isKeyMoment) {
      cameraFX.focusKeyMoment(
        toPos.clone().add(new THREE.Vector3(0, 0.75, 0)),
        event.wasSoldierKillsGeneral ? 1.65 : 1.35
      );
    }

    // Blind cannon reveals target first so player sees the comedic reveal!
    if (event.move.isBlindCannon && defenderRig.visualState === 'hidden') {
      await this.playFlip(defenderRig);
    }

    defenderRig.setExpression('shocked');
    const isCannon = attackerRig.piece.type === 'cannon';
    const isBlack = attackerRig.piece.side === 'black';

    if (isCannon && screenPos) {
      // Brace cannon forward then recoil backward on firing!
      await this.runTask(0.14, (t) => {
        attackerRig.bodyPivot.rotation.x = 0.2 * t;
        attackerRig.rightArm.rotation.x = -0.35 * t;
      });
      await this.runTask(0.12, (t) => {
        attackerRig.bodyPivot.rotation.x = 0.2 - 0.56 * t;
        attackerRig.rightArm.rotation.x = -0.35 - 0.35 * t;
      });

      const start = fromPos.clone().add(new THREE.Vector3(0, 0.95, 0));
      const peak = screenPos.clone().add(new THREE.Vector3(0, 3.1, 0));
      const end = toPos.clone().add(new THREE.Vector3(0, 0.65, 0));
      const curve = new THREE.QuadraticBezierCurve3(start, peak, end);

      const shellColor = isBlack ? 0x45f0ff : 0xff8c1a;
      const shellGeo = new THREE.SphereGeometry(isBlack ? 0.22 : 0.25, 14, 14);
      const shellMat = new THREE.MeshBasicMaterial({ color: shellColor });
      const shell = new THREE.Mesh(shellGeo, shellMat);
      this.fxRoot.add(shell);

      this.spawnBurst(start, isBlack ? 0x7ef8ff : 0xffd166, 7, 2.0);

      // Recover from recoil while projectile flies
      await this.runTask(0.46, (t) => {
        shell.position.copy(curve.getPoint(t));
        shell.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.48);
        attackerRig.bodyPivot.rotation.x = THREE.MathUtils.lerp(-0.36, 0, t);
        attackerRig.rightArm.rotation.x = THREE.MathUtils.lerp(-0.7, 0, t);
      });

      this.fxRoot.remove(shell);
      shellGeo.dispose();
      shellMat.dispose();

      onImpactSfx();
      this.spawnBurst(end, isBlack ? 0x22d3ee : 0xff6b35, 16, 4.5);
      this.spawnBurst(end, isBlack ? 0xb5fcff : 0xffe66d, 10, 3.2);
      cameraFX.triggerShake(event.isKeyMoment ? 0.38 : 0.22, 0.28);

      await Promise.all([
        this.playMove(attackerRig, fromPos, toPos),
        this.launchToBreakArea(defenderRig, toPos, breakPos, event.isKeyMoment),
      ]);
    } else if (event.wasSoldierKillsGeneral) {
      // Signature move: 兵剋帥 — high leap + dramatic resignation/complaint letter slap!
      const windup = fromPos.clone().add(new THREE.Vector3(-dx * 0.22, 0, -dz * 0.22));
      await this.runTask(0.24, (t) => {
        attackerRig.root.position.lerpVectors(fromPos, windup, t);
        attackerRig.bodyPivot.rotation.x = -0.32 * t;
        attackerRig.rightArm.rotation.x = -2.35 * t;
        attackerRig.leftLeg.rotation.x = 0.45 * t;
        attackerRig.rightLeg.rotation.x = -0.45 * t;
      });
      await this.runTask(0.2, (t) => {
        attackerRig.root.position.lerpVectors(windup, toPos, t * t);
        attackerRig.root.position.y += Math.sin(t * Math.PI) * 1.45;
        attackerRig.bodyPivot.rotation.x = -0.32 + 0.85 * t;
        attackerRig.rightArm.rotation.x = -2.35 + 2.85 * t;
      });

      onImpactSfx();
      const hitPos = toPos.clone().add(new THREE.Vector3(0, 0.8, 0));
      this.spawnBurst(hitPos, 0xffd43b, 18, 4.8);
      this.spawnConfetti(hitPos, 18);
      cameraFX.triggerShake(0.42, 0.34);

      attackerRig.bodyPivot.rotation.x = 0;
      attackerRig.rightArm.rotation.x = 0;
      attackerRig.leftLeg.rotation.x = 0;
      attackerRig.rightLeg.rotation.x = 0;
      attackerRig.root.position.copy(toPos);

      await this.launchToBreakArea(defenderRig, toPos, breakPos, true);
    } else {
      // Crisp melee charge with weapon swing & stepping legs
      const windup = fromPos.clone().add(new THREE.Vector3(-dx * 0.14, 0, -dz * 0.14));
      await this.runTask(0.15, (t) => {
        attackerRig.root.position.lerpVectors(fromPos, windup, t);
        attackerRig.bodyPivot.rotation.x = -0.25 * t;
        attackerRig.rightArm.rotation.x = -1.75 * t;
      });
      await this.runTask(0.18, (t) => {
        attackerRig.root.position.lerpVectors(windup, toPos, t * t);
        attackerRig.bodyPivot.rotation.x = -0.25 + 0.62 * t;
        attackerRig.rightArm.rotation.x = -1.75 + 2.05 * t;
        attackerRig.leftLeg.rotation.x = Math.sin(t * Math.PI) * 0.58;
        attackerRig.rightLeg.rotation.x = -Math.sin(t * Math.PI) * 0.58;
      });

      onImpactSfx();
      this.spawnBurst(
        toPos.clone().add(new THREE.Vector3(0, 0.72, 0)),
        isBlack ? 0x45e0f0 : 0xff6b6b,
        event.isKeyMoment ? 16 : 9,
        event.isKeyMoment ? 4.4 : 2.8
      );
      cameraFX.triggerShake(event.isKeyMoment ? 0.34 : 0.14, 0.24);
      attackerRig.bodyPivot.rotation.x = 0;
      attackerRig.rightArm.rotation.x = 0;
      attackerRig.leftLeg.rotation.x = 0;
      attackerRig.rightLeg.rotation.x = 0;
      attackerRig.root.position.copy(toPos);

      await this.launchToBreakArea(defenderRig, toPos, breakPos, event.isKeyMoment);
    }

    if (!attackerRig.victoryMode && attackerRig.visualState !== 'break') {
      attackerRig.setExpression('normal');
    }
  }

  private async launchToBreakArea(
    defenderRig: PieceRig,
    fromPos: THREE.Vector3,
    breakPos: THREE.Vector3,
    dramatic: boolean
  ): Promise<void> {
    defenderRig.setExpression('shocked');
    const duration = dramatic ? 0.92 : 0.66;
    const peakHeight = dramatic ? 4.8 : 3.3;

    await this.runTask(duration, (t) => {
      defenderRig.root.position.lerpVectors(fromPos, breakPos, t);
      defenderRig.root.position.y += Math.sin(t * Math.PI) * peakHeight;
      defenderRig.chibiGroup.rotation.x = t * Math.PI * 4;
      defenderRig.chibiGroup.rotation.z = t * Math.PI * 2;
      // Panicked flailing arms & legs mid-air!
      const flail = Math.sin(t * Math.PI * 8) * 1.1;
      defenderRig.leftArm.rotation.x = -1.6 + flail;
      defenderRig.rightArm.rotation.x = -1.6 - flail;
      defenderRig.leftLeg.rotation.x = flail * 0.6;
      defenderRig.rightLeg.rotation.x = -flail * 0.6;
    });

    defenderRig.chibiGroup.rotation.set(0, 0, 0);
    defenderRig.root.position.copy(breakPos);
    defenderRig.root.rotation.y = breakPos.x < 0 ? Math.PI * 0.35 : -Math.PI * 0.35;
    defenderRig.setVisualState('break'); // automatically sets sleepy break-area expression
  }
}
