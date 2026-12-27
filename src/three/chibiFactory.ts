import * as THREE from 'three';
import { Piece } from '../game/types';
import {
  BadgeState,
  getArmorTexture,
  getHiddenDiscTexture,
  getOverheadBadgeTexture,
  getTacticalDiscTexture,
} from './textures';

export type PieceVisualState = 'hidden' | 'board' | 'selected' | 'break';
export type PieceDisplayMode = 'badge' | 'tactical' | 'pure';

export interface PieceRig {
  piece: Piece;
  root: THREE.Group;
  hiddenGroup: THREE.Group;
  chibiGroup: THREE.Group;
  tacticalDiscGroup: THREE.Group;
  badgeSprite: THREE.Sprite;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weaponPivot: THREE.Group;
  visualState: PieceVisualState;
  displayMode: PieceDisplayMode;
  badgeState: BadgeState;
  hovered: boolean;
  phase: number;
  emoteTime: number;
  setVisualState(state: PieceVisualState): void;
  setDisplayMode(mode: PieceDisplayMode): void;
  setBadgeState(state: BadgeState): void;
  setHovered(hovered: boolean): void;
  triggerEmote(): void;
  updateIdle(dt: number, elapsed: number): void;
  getHeadWorldPosition(out: THREE.Vector3): THREE.Vector3;
}

const SKIN_COLOR = 0xffdfc4;
const BLUSH_COLOR = 0xff8fa3;

interface AnimHooks {
  wheels?: THREE.Group[];
  steamPuffs?: THREE.Mesh[];
  fuseSpark?: THREE.Mesh;
  headbandTails?: THREE.Group;
  cape?: THREE.Mesh;
}

export function createPieceRig(piece: Piece): PieceRig {
  const root = new THREE.Group();
  root.name = `piece_${piece.id}`;
  root.userData = { kind: 'piece', pieceId: piece.id };

  const isRed = piece.side === 'red';
  const primaryHex = isRed ? 0xc82b2b : 0x1c2b3c;
  const accentHex = isRed ? 0xf4c542 : 0x45d4e6;
  const trimHex = isRed ? 0x8a1818 : 0x124d5e;
  const darkHex = 0x1d1b22;
  const hairHex = isRed
    ? piece.type === 'elephant'
      ? 0xe9eef4
      : 0x3b241d
    : piece.type === 'elephant'
    ? 0xe2e8f0
    : 0x1c1e28;

  const primaryMat = new THREE.MeshStandardMaterial({
    color: primaryHex,
    roughness: 0.46,
    metalness: 0.16,
  });
  const torsoMat = new THREE.MeshStandardMaterial({
    map: getArmorTexture(piece.side, piece.type),
    roughness: 0.5,
    metalness: 0.14,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.28,
    metalness: 0.62,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    roughness: 0.55,
    metalness: 0.18,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: SKIN_COLOR,
    roughness: 0.66,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairHex,
    roughness: 0.58,
    metalness: 0.08,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: darkHex,
    roughness: 0.55,
    metalness: 0.15,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: 0xf8f9fb,
    roughness: 0.45,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf5c84c,
    metalness: 0.78,
    roughness: 0.24,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0x8b673c,
    metalness: 0.6,
    roughness: 0.35,
  });

  // === Hidden Face-Down Dark Chess Disc ===
  const hiddenGroup = new THREE.Group();
  const discSideMat = new THREE.MeshStandardMaterial({
    color: 0x3b2618,
    roughness: 0.48,
    metalness: 0.18,
  });
  const discTopMat = new THREE.MeshStandardMaterial({
    map: getHiddenDiscTexture(),
    roughness: 0.36,
    metalness: 0.28,
  });
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.67, 0.31, 28),
    [discSideMat, discTopMat, discSideMat]
  );
  disc.position.y = 0.155;
  disc.castShadow = true;
  disc.receiveShadow = true;
  hiddenGroup.add(disc);
  const discRim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.028, 8, 28), goldMat);
  discRim.rotation.x = Math.PI / 2;
  discRim.position.y = 0.31;
  hiddenGroup.add(discRim);
  root.add(hiddenGroup);

  // === Tactical Flat 3D Carved Xiangqi Disc ===
  const tacticalDiscGroup = new THREE.Group();
  const tacSideMat = new THREE.MeshStandardMaterial({
    color: isRed ? 0x991e1e : 0x162938,
    roughness: 0.38,
    metalness: 0.25,
  });
  const tacTopMat = new THREE.MeshStandardMaterial({
    map: getTacticalDiscTexture(piece.char, piece.side, piece.rank),
    roughness: 0.34,
    metalness: 0.12,
    emissive: isRed ? new THREE.Color(0x220808) : new THREE.Color(0x05242c),
    emissiveIntensity: 0.35,
  });
  const tacMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.64, 0.68, 0.34, 28),
    [tacSideMat, tacTopMat, tacSideMat]
  );
  tacMesh.position.y = 0.17;
  tacMesh.castShadow = true;
  tacMesh.receiveShadow = true;
  tacticalDiscGroup.add(tacMesh);
  const tacBezel = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.032, 10, 28), accentMat);
  tacBezel.rotation.x = Math.PI / 2;
  tacBezel.position.y = 0.34;
  tacticalDiscGroup.add(tacBezel);
  tacticalDiscGroup.visible = false;
  root.add(tacticalDiscGroup);

  // === Revealed High-Craft 3D Q-Version Collectible Figurine ===
  const chibiGroup = new THREE.Group();

  // Multi-tiered Collectible Octagonal Pedestal
  const pedOuterMat = new THREE.MeshStandardMaterial({
    color: isRed ? 0x731414 : 0x0f1c28,
    roughness: 0.32,
    metalness: 0.4,
  });
  const pedInnerMat = new THREE.MeshStandardMaterial({
    color: isRed ? 0xc22727 : 0x1e3346,
    roughness: 0.26,
    metalness: 0.32,
  });
  const lowerPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.67, 0.12, 8),
    pedOuterMat
  );
  lowerPlinth.position.y = 0.06;
  lowerPlinth.castShadow = true;
  lowerPlinth.receiveShadow = true;
  chibiGroup.add(lowerPlinth);

  const midRing = new THREE.Mesh(new THREE.TorusGeometry(0.585, 0.03, 10, 8), accentMat);
  midRing.rotation.x = Math.PI / 2;
  midRing.rotation.z = Math.PI / 8;
  midRing.position.y = 0.125;
  chibiGroup.add(midRing);

  const upperDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.53, 0.59, 0.11, 8),
    pedInnerMat
  );
  upperDeck.position.y = 0.175;
  upperDeck.castShadow = true;
  upperDeck.receiveShadow = true;
  chibiGroup.add(upperDeck);

  const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.525, 0.025, 8, 8), goldMat);
  topRim.rotation.x = Math.PI / 2;
  topRim.rotation.z = Math.PI / 8;
  topRim.position.y = 0.23;
  chibiGroup.add(topRim);

  // Subtle rank-based scale for clear hierarchy
  const bodyScale =
    piece.type === 'general'
      ? 1.1
      : piece.type === 'advisor' || piece.type === 'elephant'
      ? 1.04
      : piece.type === 'soldier'
      ? 0.92
      : 1.0;

  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = 0.22;
  bodyPivot.scale.setScalar(bodyScale);
  chibiGroup.add(bodyPivot);

  // Rounded tapered torso with corporate-suit + scale-armor texture
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.31, 0.48, 20),
    torsoMat
  );
  torso.position.y = 0.33;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Sculpted collar rim at neck
  const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.042, 8, 16), whiteMat);
  neckCollar.rotation.x = Math.PI / 2;
  neckCollar.position.y = 0.56;
  bodyPivot.add(neckCollar);

  // Sculpted waist belt with metallic buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.33, 0.085, 18), darkMat);
  belt.position.y = 0.19;
  bodyPivot.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), accentMat);
  buckle.position.set(0, 0.19, 0.32);
  bodyPivot.add(buckle);

  // Flared armored skirt / coat-tail flaps (4 panels around waist)
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const flapGroup = new THREE.Group();
    flapGroup.position.set(Math.sin(angle) * 0.27, 0.18, Math.cos(angle) * 0.27);
    flapGroup.rotation.y = angle;
    const flap = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.17, 0.05),
      i === 0 ? trimMat : primaryMat
    );
    flap.position.set(0, -0.06, 0.03);
    flap.rotation.x = -0.26;
    flap.castShadow = true;
    flapGroup.add(flap);

    const flapTrim = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.032, 0.058), accentMat);
    flapTrim.position.set(0, -0.14, 0.055);
    flapTrim.rotation.x = -0.26;
    flapGroup.add(flapTrim);
    bodyPivot.add(flapGroup);
  }

  // Sculpted armored boots with metallic ankle cuffs
  for (const fx of [-0.14, 0.14]) {
    const boot = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), darkMat);
    boot.scale.set(0.95, 0.65, 1.38);
    boot.position.set(fx, 0.075, 0.06);
    boot.castShadow = true;
    bodyPivot.add(boot);

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), accentMat);
    toeCap.scale.set(0.95, 0.62, 0.85);
    toeCap.position.set(fx, 0.065, 0.16);
    bodyPivot.add(toeCap);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 6, 12), goldMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(fx, 0.125, 0.02);
    bodyPivot.add(cuff);
  }

  // Domed Pauldrons (Shoulder Pads) with metallic rims
  for (const sx of [-0.31, 0.31]) {
    const pad = new THREE.Mesh(
      new THREE.SphereGeometry(0.145, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      piece.type === 'soldier' ? trimMat : primaryMat
    );
    pad.position.set(sx, 0.51, 0);
    pad.rotation.z = sx < 0 ? 0.42 : -0.42;
    pad.castShadow = true;
    bodyPivot.add(pad);

    const padRim = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.022, 6, 16), accentMat);
    padRim.rotation.x = Math.PI / 2;
    padRim.rotation.y = sx < 0 ? -0.42 : 0.42;
    padRim.position.set(sx, 0.49, 0);
    bodyPivot.add(padRim);
  }

  // Articulated Arms with flared gauntlets/cuffs
  const leftArm = buildArm(trimMat, accentMat, skinMat, false);
  leftArm.position.set(-0.33, 0.46, 0);
  bodyPivot.add(leftArm);

  const rightArm = buildArm(trimMat, accentMat, skinMat, true);
  rightArm.position.set(0.33, 0.46, 0);
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.27, 0.09);
  rightArm.add(weaponPivot);
  bodyPivot.add(rightArm);

  // Nendoroid-Quality Oversized Head Pivot
  const headPivot = new THREE.Group();
  headPivot.position.y = 0.87;
  bodyPivot.add(headPivot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.37, 28, 22), skinMat);
  head.scale.set(1.06, 0.96, 1.01);
  head.castShadow = true;
  headPivot.add(head);

  // Cute sculpted 3D ears
  for (const ex of [-0.385, 0.385]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), skinMat);
    ear.scale.set(0.55, 0.95, 0.72);
    ear.position.set(ex, -0.02, -0.02);
    headPivot.add(ear);
  }

  // Tiny cute nose nub
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), skinMat);
  nose.position.set(0, -0.045, 0.37);
  headPivot.add(nose);

  // Back Hair Volume (soft layered tufts peeking beneath headwear)
  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.385, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  );
  backHair.position.set(0, 0.06, -0.05);
  backHair.rotation.x = -0.28;
  backHair.castShadow = true;
  headPivot.add(backHair);

  // Front Layered Hair Bangs (3–5 soft sculpted tufts)
  for (let i = -2; i <= 2; i++) {
    const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.13, 5, 8), hairMat);
    const angle = i * 0.24;
    bang.position.set(Math.sin(angle) * 0.34, 0.2 - Math.abs(i) * 0.02, Math.cos(angle) * 0.31);
    bang.rotation.z = -angle * 0.65;
    bang.rotation.x = 0.32;
    headPivot.add(bang);
  }

  // Multi-part expressive eyes & unique sculpted eyebrows/mouths
  buildExpressiveFace(piece, headPivot, darkMat, whiteMat, accentMat, hairMat, isRed);

  // Archetype Headwear, Accessories & Corporate Props
  const animHooks: AnimHooks = {};
  addArchetypeDetails(
    piece,
    headPivot,
    bodyPivot,
    leftArm,
    weaponPivot,
    primaryMat,
    accentMat,
    trimMat,
    darkMat,
    whiteMat,
    goldMat,
    bronzeMat,
    hairMat,
    animHooks
  );

  chibiGroup.visible = false;
  root.add(chibiGroup);

  // === Overhead 3D Floating Circular Chess Crest (THREE.Sprite) ===
  const badgeSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getOverheadBadgeTexture(piece.char, piece.side, piece.rank, 'normal'),
      transparent: true,
      depthTest: false,
      depthWrite: false,
    })
  );
  badgeSprite.renderOrder = 20;
  // Disable raycasting on floating sprite so clicks pass through accurately to tiles behind!
  badgeSprite.raycast = () => {};
  const badgeBaseY =
    piece.type === 'general' || piece.type === 'chariot' ? 2.18 : 2.0;
  badgeSprite.position.set(0, badgeBaseY, 0);
  badgeSprite.scale.set(0.86, 0.86, 1);
  badgeSprite.visible = false;
  root.add(badgeSprite);

  const rig: PieceRig = {
    piece,
    root,
    hiddenGroup,
    chibiGroup,
    tacticalDiscGroup,
    badgeSprite,
    bodyPivot,
    headPivot,
    leftArm,
    rightArm,
    weaponPivot,
    visualState: 'hidden',
    displayMode: 'badge',
    badgeState: 'normal',
    hovered: false,
    phase: Math.random() * Math.PI * 2,
    emoteTime: 0,
    setVisualState(state: PieceVisualState) {
      rig.visualState = state;
      syncVisibility();
      if (state === 'break') {
        bodyPivot.rotation.x = -0.25;
      } else {
        bodyPivot.rotation.x = 0;
      }
    },
    setDisplayMode(mode: PieceDisplayMode) {
      rig.displayMode = mode;
      syncVisibility();
    },
    setBadgeState(state: BadgeState) {
      if (rig.badgeState === state) return;
      rig.badgeState = state;
      (badgeSprite.material as THREE.SpriteMaterial).map = getOverheadBadgeTexture(
        piece.char,
        piece.side,
        piece.rank,
        state
      );
      badgeSprite.material.needsUpdate = true;
      badgeSprite.renderOrder = state === 'target' ? 24 : state === 'selected' ? 23 : 20;
      syncVisibility();
    },
    setHovered(hovered: boolean) {
      if (rig.hovered === hovered) return;
      rig.hovered = hovered;
      syncVisibility();
    },
    triggerEmote() {
      rig.emoteTime = 0.9;
    },
    updateIdle(dt: number, elapsed: number) {
      // Secondary prop animations
      if (animHooks.wheels) {
        for (const w of animHooks.wheels) {
          w.rotation.x =
            rig.visualState === 'selected'
              ? elapsed * 5.0
              : Math.sin(elapsed * 0.8 + rig.phase) * 0.25;
        }
      }
      if (animHooks.steamPuffs) {
        for (let i = 0; i < animHooks.steamPuffs.length; i++) {
          const puff = animHooks.steamPuffs[i];
          const cyc = (elapsed * 0.9 + i * 0.45 + rig.phase) % 1.35;
          puff.position.y = 0.34 + cyc * 0.38;
          puff.position.x = Math.sin(elapsed * 2.5 + i * 2) * 0.04;
          const s = (0.45 + cyc * 0.55) * Math.sin(Math.min(1, cyc / 1.35) * Math.PI);
          puff.scale.setScalar(Math.max(0.01, s));
        }
      }
      if (animHooks.fuseSpark) {
        const pulse = 0.8 + Math.sin(elapsed * 16 + rig.phase) * 0.35;
        animHooks.fuseSpark.scale.setScalar(pulse);
      }
      if (animHooks.headbandTails) {
        animHooks.headbandTails.rotation.y = Math.sin(elapsed * 4.5 + rig.phase) * 0.28;
        animHooks.headbandTails.rotation.x = Math.cos(elapsed * 3.8 + rig.phase) * 0.14;
      }
      if (animHooks.cape) {
        animHooks.cape.rotation.x = 0.18 + Math.sin(elapsed * 2.8 + rig.phase) * 0.08;
      }

      // Badge bob & dynamic scale
      if (badgeSprite.visible) {
        const bob = Math.sin(elapsed * 2.8 + rig.phase) * 0.045;
        const targetLift =
          rig.badgeState === 'selected'
            ? 0.22 + Math.abs(Math.sin(elapsed * 5.2)) * 0.09
            : rig.badgeState === 'target'
            ? 0.12 + Math.sin(elapsed * 7.0) * 0.06
            : 0;
        badgeSprite.position.y = badgeBaseY + bob + targetLift;

        const baseScale =
          rig.badgeState === 'target'
            ? 0.96 + Math.sin(elapsed * 8.0) * 0.08
            : rig.badgeState === 'selected'
            ? 0.98
            : rig.hovered
            ? 0.96
            : 0.86;
        badgeSprite.scale.set(baseScale, baseScale, 1);
      }

      if (rig.emoteTime > 0) {
        rig.emoteTime = Math.max(0, rig.emoteTime - dt);
        const t = rig.emoteTime / 0.9;
        bodyPivot.position.y = 0.22 + Math.sin(t * Math.PI * 3) * 0.24 * t;
        rightArm.rotation.x = -1.6 + Math.sin(t * Math.PI * 6) * 0.5;
        leftArm.rotation.x = -1.1 * t;
        headPivot.rotation.z = Math.sin(t * Math.PI * 4) * 0.22;
        return;
      }

      const p = elapsed * 2.5 + rig.phase;

      if (rig.visualState === 'hidden') {
        hiddenGroup.rotation.y = Math.sin(elapsed * 0.6 + rig.phase) * 0.04;
        return;
      }

      if (rig.visualState === 'selected') {
        bodyPivot.position.y = 0.22 + Math.abs(Math.sin(p * 2.1)) * 0.2;
        rightArm.rotation.x = -0.9 + Math.sin(p * 2.5) * 0.25;
        leftArm.rotation.x = -0.4;
        headPivot.rotation.z = Math.sin(p * 2) * 0.08;
        return;
      }

      if (rig.visualState === 'break') {
        bodyPivot.position.y = 0.14 + Math.sin(p * 0.6) * 0.025;
        bodyPivot.rotation.x = -0.3;
        headPivot.rotation.z = Math.sin(p * 0.5) * 0.14;
        rightArm.rotation.x = -0.3 + Math.sin(p * 0.8) * 0.15;
        leftArm.rotation.x = -0.1;
        return;
      }

      // Standard breathing idle on board
      bodyPivot.position.y = 0.22 + Math.sin(p) * 0.026;
      bodyPivot.rotation.x = 0;
      headPivot.rotation.z = Math.sin(p * 0.55) * 0.05;
      rightArm.rotation.x = -0.32 + Math.sin(p * 0.9) * 0.09;
      leftArm.rotation.x = 0.14 - Math.sin(p * 0.9) * 0.08;
    },
    getHeadWorldPosition(out: THREE.Vector3) {
      if (rig.displayMode === 'tactical' && rig.visualState !== 'break') {
        out.set(0, 1.15, 0);
      } else {
        out.set(0, 2.45 * bodyScale, 0);
      }
      return root.localToWorld(out);
    },
  };

  function syncVisibility(): void {
    if (rig.visualState === 'hidden') {
      hiddenGroup.visible = true;
      chibiGroup.visible = false;
      tacticalDiscGroup.visible = false;
      badgeSprite.visible = false;
      return;
    }

    hiddenGroup.visible = false;

    if (rig.visualState === 'break') {
      // Captured pieces lounging in side break area stay cute chibis with no floating badge
      chibiGroup.visible = true;
      tacticalDiscGroup.visible = false;
      badgeSprite.visible = false;
      return;
    }

    if (rig.displayMode === 'tactical') {
      chibiGroup.visible = false;
      tacticalDiscGroup.visible = true;
      badgeSprite.visible = false;
      return;
    }

    chibiGroup.visible = true;
    tacticalDiscGroup.visible = false;

    if (rig.displayMode === 'badge') {
      badgeSprite.visible = true;
    } else {
      // 'pure' mode: hide floating crest unless hovered, selected, or marked as capture target
      badgeSprite.visible =
        rig.hovered || rig.badgeState === 'selected' || rig.badgeState === 'target';
    }
  }

  return rig;
}

function buildArm(
  sleeveMat: THREE.MeshStandardMaterial,
  cuffMat: THREE.MeshStandardMaterial,
  skinMat: THREE.MeshStandardMaterial,
  isRight: boolean
): THREE.Group {
  const arm = new THREE.Group();
  const sleeve = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.075, 0.16, 6, 10),
    sleeveMat
  );
  sleeve.position.y = -0.1;
  sleeve.castShadow = true;
  arm.add(sleeve);

  const cuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.082, 0.095, 0.07, 10),
    cuffMat
  );
  cuff.position.y = -0.2;
  arm.add(cuff);

  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.082, 12, 10), skinMat);
  hand.position.set(isRight ? 0.01 : -0.01, -0.27, 0.01);
  arm.add(hand);
  return arm;
}

function buildExpressiveFace(
  piece: Piece,
  headPivot: THREE.Group,
  darkMat: THREE.MeshStandardMaterial,
  whiteMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  hairMat: THREE.MeshStandardMaterial,
  isRed: boolean
): void {
  const irisColor = isRed ? 0x6b2c1a : 0x1a566b;
  const irisMat = new THREE.MeshStandardMaterial({ color: irisColor, roughness: 0.15 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x111018, roughness: 0.1 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const blushMat = new THREE.MeshBasicMaterial({
    color: BLUSH_COLOR,
    transparent: true,
    opacity: 0.52,
  });

  // Blush cheeks
  for (const cx of [-0.22, 0.22]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), blushMat);
    cheek.scale.set(1.25, 0.62, 0.35);
    cheek.position.set(cx, -0.08, 0.32);
    headPivot.add(cheek);
  }

  // Eyes: elder elephant gets happy squinting '^ ^' arcs, others get rich multi-part glossy eyes
  if (piece.type === 'elephant') {
    for (const ex of [-0.145, 0.145]) {
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(0.06, 0.016, 6, 12, Math.PI),
        darkMat
      );
      arc.position.set(ex, 0.0, 0.345);
      headPivot.add(arc);
    }
  } else {
    for (const ex of [-0.145, 0.145]) {
      // Dark outer eye sphere
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 12), pupilMat);
      eye.scale.set(0.95, 1.12, 0.65);
      eye.position.set(ex, 0.01, 0.338);
      headPivot.add(eye);

      // Colored lower iris crescent
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), irisMat);
      iris.scale.set(0.95, 0.72, 0.55);
      iris.position.set(ex, -0.012, 0.352);
      headPivot.add(iris);

      // Dual specular white glints
      const g1 = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), glintMat);
      g1.position.set(ex + 0.018, 0.036, 0.376);
      headPivot.add(g1);
      const g2 = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), glintMat);
      g2.position.set(ex - 0.02, -0.024, 0.373);
      headPivot.add(g2);

      // Curved upper lash / eyelid line
      const lash = new THREE.Mesh(
        new THREE.TorusGeometry(0.068, 0.013, 6, 12, Math.PI * 0.85),
        darkMat
      );
      lash.position.set(ex, 0.025, 0.348);
      lash.rotation.z = Math.PI * 0.075;
      headPivot.add(lash);
    }
  }

  // Unique sculpted 3D eyebrows & mouths per archetype
  const browTilt =
    piece.type === 'general'
      ? 0.28
      : piece.type === 'chariot'
      ? 0.36
      : piece.type === 'soldier'
      ? -0.26
      : piece.type === 'horse'
      ? 0.16
      : 0.08;

  for (const bx of [-0.145, 0.145]) {
    const brow = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.016, 0.09, 4, 6),
      piece.type === 'elephant' ? whiteMat : hairMat
    );
    brow.rotation.z = Math.PI / 2 + (bx < 0 ? -browTilt : browTilt);
    if (piece.type === 'horse' && bx > 0) {
      brow.rotation.z = Math.PI / 2 - 0.28;
    }
    brow.position.set(bx, piece.type === 'elephant' ? 0.13 : 0.115, 0.345);
    headPivot.add(brow);
  }

  // Mouths
  if (piece.type === 'general') {
    // Smug curved imperial mustache + goatee + smirk
    for (const mx of [-0.08, 0.08]) {
      const stache = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.11, 4, 8), darkMat);
      stache.rotation.z = Math.PI / 2 + (mx < 0 ? -0.32 : 0.32);
      stache.position.set(mx, -0.095, 0.35);
      headPivot.add(stache);
    }
    const goatee = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 8), darkMat);
    goatee.rotation.x = Math.PI;
    goatee.position.set(0, -0.21, 0.33);
    headPivot.add(goatee);
  } else if (piece.type === 'soldier') {
    // Wavy stressed mouth + cartoon blue sweat-drop!
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.012, 6, 10, Math.PI), darkMat);
    mouth.position.set(0, -0.155, 0.35);
    headPivot.add(mouth);

    const sweat = new THREE.Mesh(
      new THREE.ConeGeometry(0.036, 0.095, 8),
      new THREE.MeshBasicMaterial({ color: 0x5cc8ff })
    );
    sweat.position.set(0.28, 0.12, 0.28);
    sweat.rotation.z = -0.35;
    headPivot.add(sweat);
  } else if (piece.type === 'chariot') {
    // Wide confident grin
    const grin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.03), whiteMat);
    grin.position.set(0, -0.135, 0.348);
    headPivot.add(grin);
  } else {
    // Charming smile
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.048, 0.012, 6, 12, Math.PI),
      darkMat
    );
    smile.rotation.z = Math.PI;
    smile.position.set(0, -0.115, 0.35);
    headPivot.add(smile);
  }

  void accentMat;
}

function addArchetypeDetails(
  piece: Piece,
  headPivot: THREE.Group,
  bodyPivot: THREE.Group,
  leftArm: THREE.Group,
  weaponPivot: THREE.Group,
  primaryMat: THREE.MeshStandardMaterial,
  accentMat: THREE.MeshStandardMaterial,
  trimMat: THREE.MeshStandardMaterial,
  darkMat: THREE.MeshStandardMaterial,
  whiteMat: THREE.MeshStandardMaterial,
  goldMat: THREE.MeshStandardMaterial,
  bronzeMat: THREE.MeshStandardMaterial,
  hairMat: THREE.MeshStandardMaterial,
  animHooks: AnimHooks
): void {
  if (piece.type === 'general') {
    // Multi-tiered Imperial 冕冠 with dragon crest, front & rear pearl beads, silk cords
    const crownBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.35, 0.14, 18),
      goldMat
    );
    crownBand.position.y = 0.27;
    headPivot.add(crownBand);

    const innerCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.32, 0.15, 16),
      primaryMat
    );
    innerCap.position.y = 0.36;
    headPivot.add(innerCap);

    // Front gold crest emblem
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), accentMat);
    crest.scale.set(1.1, 1.35, 0.65);
    crest.position.set(0, 0.32, 0.36);
    headPivot.add(crest);

    // Mortarboard roof
    const mortar = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.065, 0.56), primaryMat);
    mortar.position.y = 0.45;
    mortar.castShadow = true;
    headPivot.add(mortar);
    const mortarRim = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.025, 0.58), goldMat);
    mortarRim.position.y = 0.46;
    headPivot.add(mortarRim);

    // Front & rear dangling pearl bead strings
    for (const fz of [0.27, -0.27]) {
      for (let i = -2; i <= 2; i++) {
        for (let b = 0; b < 3; b++) {
          const bead = new THREE.Mesh(
            new THREE.SphereGeometry(0.022, 6, 6),
            b % 2 === 0 ? whiteMat : goldMat
          );
          bead.position.set(i * 0.14, 0.38 - b * 0.068, fz);
          headPivot.add(bead);
        }
      }
    }

    // Layered Royal Cape with gold fur collar
    const furCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.075, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0xfff3d4, roughness: 0.9 })
    );
    furCollar.rotation.x = Math.PI / 2;
    furCollar.position.y = 0.56;
    bodyPivot.add(furCollar);

    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.64, 0.06), trimMat);
    cape.position.set(0, 0.3, -0.32);
    cape.rotation.x = 0.18;
    cape.castShadow = true;
    bodyPivot.add(cape);
    animHooks.cape = cape;

    // Ornate Golden "畫大餅" Scepter with glowing halo ring
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.92, 10), goldMat);
    staff.position.y = 0.28;
    staff.rotation.x = 0.28;
    weaponPivot.add(staff);

    const pie = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.07, 18),
      new THREE.MeshStandardMaterial({ color: 0xe6a135, roughness: 0.52 })
    );
    pie.rotation.x = Math.PI / 2 + 0.28;
    pie.position.set(0, 0.72, 0.13);
    weaponPivot.add(pie);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.018, 6, 20), accentMat);
    halo.rotation.x = 0.28;
    halo.position.set(0, 0.72, 0.13);
    weaponPivot.add(halo);
  } else if (piece.type === 'advisor') {
    // Double-stepped 展腳幞頭 winged scholar hat + round translucent glasses + KPI clipboard + feather duster
    const hatBase = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.35, 0.2, 16), darkMat);
    hatBase.position.y = 0.27;
    headPivot.add(hatBase);
    const hatTop = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.34), darkMat);
    hatTop.position.set(0, 0.4, -0.04);
    headPivot.add(hatTop);

    for (const wx of [-0.48, 0.48]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.075, 0.12), accentMat);
      wing.position.set(wx, 0.29, -0.04);
      wing.castShadow = true;
      headPivot.add(wing);
    }

    // Gold-rimmed round glasses with translucent lens sheen
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xdff6ff,
      transparent: true,
      opacity: 0.35,
      roughness: 0.05,
      metalness: 0.2,
    });
    for (const gx of [-0.145, 0.145]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.015, 6, 16), goldMat);
      rim.position.set(gx, 0.01, 0.365);
      headPivot.add(rim);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.085, 14), lensMat);
      lens.position.set(gx, 0.01, 0.364);
      headPivot.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.016, 0.016), goldMat);
    bridge.position.set(0, 0.01, 0.368);
    headPivot.add(bridge);

    // Jade waist pendant
    const pendant = new THREE.Mesh(
      new THREE.TorusGeometry(0.06, 0.018, 6, 12),
      new THREE.MeshStandardMaterial({ color: 0x3eb489, roughness: 0.25, metalness: 0.2 })
    );
    pendant.position.set(0.22, 0.09, 0.27);
    bodyPivot.add(pendant);

    // KPI Clipboard with mini bar chart in right hand
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.035), whiteMat);
    board.position.set(0, 0.14, 0.08);
    weaponPivot.add(board);
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.055), goldMat);
    clip.position.set(0, 0.3, 0.09);
    weaponPivot.add(clip);
    const barColors = [0xff6b6b, 0xffd43b, 0x38d9a9];
    for (let i = 0; i < 3; i++) {
      const h = 0.08 + i * 0.05;
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.045, h, 0.02),
        new THREE.MeshBasicMaterial({ color: barColors[i] })
      );
      bar.position.set(-0.07 + i * 0.07, 0.04 + h * 0.5, 0.1);
      weaponPivot.add(bar);
    }

    // Fluffy gold feather duster/fan in left hand
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 8), bronzeMat);
    handle.position.set(0, -0.34, 0.06);
    leftArm.add(handle);
    const fluff = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.26, 8), whiteMat);
    fluff.position.set(0, -0.52, 0.06);
    fluff.rotation.x = Math.PI;
    leftArm.add(fluff);
  } else if (piece.type === 'elephant') {
    // Ornate sage turban with jade gem, prayer bead necklace, multi-layered beard, steaming thermos!
    const turban = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.13, 12, 20), primaryMat);
    turban.rotation.x = Math.PI / 2;
    turban.position.y = 0.28;
    turban.castShadow = true;
    headPivot.add(turban);
    const crownCap = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), trimMat);
    crownCap.scale.set(1, 0.58, 1);
    crownCap.position.y = 0.36;
    headPivot.add(crownCap);
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.09, 0),
      new THREE.MeshStandardMaterial({ color: 0x38d9a9, roughness: 0.18, metalness: 0.35 })
    );
    gem.position.set(0, 0.34, 0.33);
    headPivot.add(gem);

    // Multi-layered flowing white beard
    const mainBeard = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.38, 12), whiteMat);
    mainBeard.rotation.x = Math.PI;
    mainBeard.position.set(0, -0.24, 0.28);
    headPivot.add(mainBeard);
    for (const mx of [-0.1, 0.1]) {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.12, 4, 8), whiteMat);
      m.rotation.z = Math.PI / 2 + (mx < 0 ? 0.25 : -0.25);
      m.position.set(mx, -0.1, 0.34);
      headPivot.add(m);
    }

    // Prayer-bead necklace around neck
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), bronzeMat);
      bead.position.set(Math.sin(a) * 0.26, 0.5, Math.cos(a) * 0.26);
      bodyPivot.add(bead);
    }

    // Oversized steaming thermos mug + bobbing 3D steam puffs!
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.125, 0.115, 0.34, 16),
      new THREE.MeshStandardMaterial({ color: 0x2f8f72, metalness: 0.55, roughness: 0.25 })
    );
    mug.position.set(0, 0.14, 0.08);
    weaponPivot.add(mug);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.06, 16), goldMat);
    lid.position.set(0, 0.32, 0.08);
    weaponPivot.add(lid);

    const steamPuffs: THREE.Mesh[] = [];
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
    });
    for (let i = 0; i < 3; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), steamMat);
      puff.position.set(0, 0.38 + i * 0.14, 0.08);
      weaponPivot.add(puff);
      steamPuffs.push(puff);
    }
    animHooks.steamPuffs = steamPuffs;

    // Curved jade Tai-Chi staff in left hand
    const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.85, 8), bronzeMat);
    cane.position.set(0, -0.1, 0.06);
    leftArm.add(cane);
  } else if (piece.type === 'chariot') {
    // Winged war helmet + curved plume + detailed spoked armored war chariot + crescent halberd!
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      primaryMat
    );
    helm.position.y = 0.09;
    helm.castShadow = true;
    headPivot.add(helm);
    const browPlate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.08), goldMat);
    browPlate.position.set(0, 0.16, 0.34);
    headPivot.add(browPlate);
    for (const wx of [-0.39, 0.39]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 6), goldMat);
      horn.position.set(wx, 0.26, 0.06);
      horn.rotation.z = wx < 0 ? 0.55 : -0.55;
      headPivot.add(horn);
    }
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.38, 10), accentMat);
    plume.position.set(0, 0.56, -0.05);
    plume.rotation.x = -0.3;
    headPivot.add(plume);

    // Armored mini war chariot frame + bumper shield + true spoked wheels
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.78 });
    const cart = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.74), woodMat);
    cart.position.set(0, 0.18, 0.02);
    cart.castShadow = true;
    bodyPivot.add(cart);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.24, 0.08), accentMat);
    bumper.position.set(0, 0.21, 0.41);
    bumper.castShadow = true;
    bodyPivot.add(bumper);

    const wheels: THREE.Group[] = [];
    for (const wx of [-0.44, 0.44]) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, 0.2, 0);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 8, 18), goldMat);
      rim.rotation.y = Math.PI / 2;
      rim.castShadow = true;
      wGroup.add(rim);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.11, 10), bronzeMat);
      hub.rotation.z = Math.PI / 2;
      wGroup.add(hub);

      for (let s = 0; s < 3; s++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.42, 0.035), woodMat);
        spoke.rotation.x = (s * Math.PI) / 3;
        wGroup.add(spoke);
      }
      bodyPivot.add(wGroup);
      wheels.push(wGroup);
    }
    animHooks.wheels = wheels;

    // Gleaming crescent halberd/lance with tassel
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.24, 8), darkMat);
    pole.position.set(0, 0.34, 0.16);
    pole.rotation.x = 0.72;
    weaponPivot.add(pole);
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28, 6), goldMat);
    blade.position.set(0, 0.84, 0.62);
    blade.rotation.x = 0.72;
    weaponPivot.add(blade);
    const crescent = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.022, 6, 12, Math.PI * 1.1),
      accentMat
    );
    crescent.position.set(0, 0.72, 0.56);
    crescent.rotation.y = Math.PI / 2;
    weaponPivot.add(crescent);
  } else if (piece.type === 'horse') {
    // Plush horse-head hood + spiky mane crest + PM boom headset + black frying pan + sticky notes
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      primaryMat
    );
    hood.position.y = 0.1;
    headPivot.add(hood);

    for (const ex of [-0.21, 0.21]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.26, 8), primaryMat);
      ear.position.set(ex, 0.45, -0.02);
      ear.rotation.z = ex < 0 ? 0.28 : -0.28;
      headPivot.add(ear);
      const innerEar = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 6), accentMat);
      innerEar.position.set(ex, 0.43, 0.03);
      innerEar.rotation.z = ex < 0 ? 0.28 : -0.28;
      headPivot.add(innerEar);
    }

    // Spiky mohawk mane crest
    for (let i = 0; i < 4; i++) {
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.18, 6), accentMat);
      tuft.position.set(0, 0.46 - i * 0.06, 0.08 - i * 0.14);
      tuft.rotation.x = -0.6 - i * 0.2;
      headPivot.add(tuft);
    }

    // PM boom headset with glowing mic LED
    const earCup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 12), darkMat);
    earCup.rotation.z = Math.PI / 2;
    earCup.position.set(-0.4, -0.02, 0.02);
    headPivot.add(earCup);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.26), darkMat);
    boom.position.set(-0.34, -0.08, 0.16);
    boom.rotation.y = 0.55;
    headPivot.add(boom);
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.025, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0x38d9a9 })
    );
    led.position.set(-0.24, -0.08, 0.26);
    headPivot.add(led);

    // Sculpted cast-iron black frying pan ("黑鍋")
    const panHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.34, 8), bronzeMat);
    panHandle.position.set(0, 0.12, 0.06);
    panHandle.rotation.x = Math.PI / 2;
    weaponPivot.add(panHandle);
    const panBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.21, 0.075, 18),
      new THREE.MeshStandardMaterial({ color: 0x202226, metalness: 0.72, roughness: 0.38 })
    );
    panBody.position.set(0, 0.12, 0.34);
    panBody.rotation.x = Math.PI / 2;
    panBody.castShadow = true;
    weaponPivot.add(panBody);

    // Colorful sticky-note spec stack in left hand
    const colors = [0xffd43b, 0xff8787, 0x74c0fc];
    for (let i = 0; i < 3; i++) {
      const note = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.18, 0.025),
        new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.7 })
      );
      note.position.set(0, -0.26 + i * 0.015, 0.06 + i * 0.022);
      note.rotation.z = (i - 1) * 0.18;
      leftArm.add(note);
    }
  } else if (piece.type === 'cannon') {
    // Engineer hoodie-cap + oversized reflective goggles + tech backpack + flared bronze mini-cannon + pulsing spark!
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      primaryMat
    );
    cap.position.y = 0.11;
    headPivot.add(cap);

    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.032, 6, 18), darkMat);
    strap.rotation.x = Math.PI / 2;
    strap.position.y = 0.17;
    headPivot.add(strap);

    const goggleLensMat = new THREE.MeshStandardMaterial({
      color: 0xffb703,
      emissive: 0x664000,
      emissiveIntensity: 0.4,
      metalness: 0.65,
      roughness: 0.15,
    });
    for (const gx of [-0.145, 0.145]) {
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.075, 14), bronzeMat);
      housing.rotation.x = Math.PI / 2;
      housing.position.set(gx, 0.17, 0.34);
      headPivot.add(housing);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 14), goggleLensMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(gx, 0.17, 0.348);
      headPivot.add(lens);
    }

    // Mini radar/ammo backpack
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.36, 0.2), darkMat);
    pack.position.set(0, 0.36, -0.34);
    pack.castShadow = true;
    bodyPivot.add(pack);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.32, 6), accentMat);
    ant.position.set(0.14, 0.65, -0.34);
    bodyPivot.add(ant);

    // Flared chunky bronze mini-cannon
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.135, 0.185, 0.6, 16),
      new THREE.MeshStandardMaterial({ color: 0x383e48, metalness: 0.78, roughness: 0.26 })
    );
    barrel.rotation.x = Math.PI / 2 - 0.18;
    barrel.position.set(0, 0.12, 0.26);
    barrel.castShadow = true;
    weaponPivot.add(barrel);

    for (const bz of [0.1, 0.32, 0.54]) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(bz > 0.5 ? 0.14 : 0.16, 0.025, 6, 16),
        bz > 0.5 ? goldMat : accentMat
      );
      band.position.set(0, 0.08 + bz * 0.18, bz);
      weaponPivot.add(band);
    }

    const breech = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), bronzeMat);
    breech.position.set(0, 0.06, -0.05);
    weaponPivot.add(breech);

    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 6), whiteMat);
    fuse.position.set(0, 0.24, 0.04);
    fuse.rotation.x = -0.35;
    weaponPivot.add(fuse);

    const spark = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.075, 0),
      new THREE.MeshBasicMaterial({ color: 0xffd43b })
    );
    spark.position.set(0, 0.33, 0.01);
    weaponPivot.add(spark);
    animHooks.fuseSpark = spark;
  } else {
    // Soldier: spiky anime hair tufts + tied hachimaki headband w/ fluttering tails + lanyard + resignation letter + iced coffee!
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 6), hairMat);
      spike.position.set(Math.sin(a) * 0.22, 0.35, Math.cos(a) * 0.2);
      spike.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
      headPivot.add(spike);
    }

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.365, 0.048, 8, 20), accentMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.2;
    headPivot.add(band);

    // Fluttering knotted headband tails behind head
    const tails = new THREE.Group();
    tails.position.set(0, 0.2, -0.38);
    for (const tx of [-0.05, 0.05]) {
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.28, 0.025), accentMat);
      ribbon.position.set(tx, -0.1, -0.06);
      ribbon.rotation.x = 0.45;
      ribbon.rotation.z = tx < 0 ? 0.2 : -0.2;
      tails.add(ribbon);
    }
    headPivot.add(tails);
    animHooks.headbandTails = tails;

    // Soft purple under-eye bags
    const bagMat = new THREE.MeshBasicMaterial({
      color: 0x7c6a94,
      transparent: true,
      opacity: 0.48,
    });
    for (const bx of [-0.145, 0.145]) {
      const bag = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), bagMat);
      bag.scale.set(1.25, 0.42, 0.35);
      bag.position.set(bx, -0.052, 0.335);
      headPivot.add(bag);
    }

    // Mini spear strapped diagonally on back
    const spearShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.96, 8), bronzeMat);
    spearShaft.position.set(0, 0.44, -0.33);
    spearShaft.rotation.z = 0.48;
    bodyPivot.add(spearShaft);
    const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 6), accentMat);
    spearTip.position.set(-0.24, 0.88, -0.33);
    spearTip.rotation.z = 0.48;
    bodyPivot.add(spearTip);

    // Wax-sealed Resignation Letter in right hand
    const letter = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.19, 0.03), whiteMat);
    letter.position.set(0, 0.11, 0.09);
    weaponPivot.add(letter);
    const seal = new THREE.Mesh(
      new THREE.SphereGeometry(0.038, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xe63946 })
    );
    seal.position.set(0, 0.11, 0.11);
    weaponPivot.add(seal);

    // Detailed iced coffee cup with dome lid & straw in left hand
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.066, 0.22, 12),
      new THREE.MeshStandardMaterial({ color: 0x7b4f2f, roughness: 0.55 })
    );
    cup.position.set(0, -0.26, 0.06);
    leftArm.add(cup);
    const domeLid = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.65 })
    );
    domeLid.position.set(0, -0.15, 0.06);
    leftArm.add(domeLid);
    const straw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6),
      new THREE.MeshBasicMaterial({ color: 0x38d9a9 })
    );
    straw.position.set(0.02, -0.09, 0.06);
    straw.rotation.z = -0.18;
    leftArm.add(straw);
  }
}
