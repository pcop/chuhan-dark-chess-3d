import * as THREE from 'three';
import { Piece, PieceType } from '../../game/types';
import {
  BadgeState,
  getHiddenDiscTexture,
  getOverheadBadgeTexture,
  getTacticalDiscTexture,
} from '../textures';
import { addArchetypeDetails } from './archetypes';
import { getFaceTexture } from './faceTextures';
import { getChibiMaterials, getSharedGeometries } from './materials';
import { buildPedestal } from './pedestal';
import {
  AnimHooks,
  ExpressionState,
  PieceDisplayMode,
  PieceRig,
  PieceVisualState,
} from './types';

export * from './types';

const BODY_SCALE_MAP: Record<PieceType, number> = {
  general: 1.18,
  advisor: 1.1,
  elephant: 1.06,
  chariot: 1.02,
  horse: 0.99,
  cannon: 0.96,
  soldier: 0.88,
};

function buildArm(
  sleeveMat: THREE.Material,
  cuffMat: THREE.Material,
  skinMat: THREE.Material,
  geos: ReturnType<typeof getSharedGeometries>,
  isRight: boolean
): THREE.Group {
  const arm = new THREE.Group();
  const sleeve = new THREE.Mesh(geos.armSleeve, sleeveMat);
  sleeve.position.y = -0.1;
  sleeve.castShadow = true;
  arm.add(sleeve);

  const cuff = new THREE.Mesh(geos.armCuff, cuffMat);
  cuff.position.y = -0.2;
  arm.add(cuff);

  const hand = new THREE.Mesh(geos.hand, skinMat);
  hand.position.set(isRight ? 0.01 : -0.01, -0.27, 0.01);
  arm.add(hand);
  return arm;
}

function buildLeg(
  thighMat: THREE.Material,
  bootMat: THREE.Material,
  toeMat: THREE.Material,
  cuffMat: THREE.Material,
  geos: ReturnType<typeof getSharedGeometries>
): THREE.Group {
  const leg = new THREE.Group();

  const thigh = new THREE.Mesh(geos.legThigh, thighMat);
  thigh.position.y = -0.055;
  thigh.castShadow = true;
  leg.add(thigh);

  const cuff = new THREE.Mesh(geos.bootCuff, cuffMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(0, -0.11, 0.01);
  leg.add(cuff);

  const boot = new THREE.Mesh(geos.bootBody, bootMat);
  boot.scale.set(0.92, 0.65, 1.32);
  boot.position.set(0, -0.155, 0.05);
  boot.castShadow = true;
  leg.add(boot);

  const toe = new THREE.Mesh(geos.bootToe, toeMat);
  toe.scale.set(0.92, 0.62, 0.85);
  toe.position.set(0, -0.165, 0.145);
  leg.add(toe);

  return leg;
}

export function createPieceRig(piece: Piece): PieceRig {
  const root = new THREE.Group();
  root.name = `piece_${piece.id}`;
  root.userData = { kind: 'piece', pieceId: piece.id };

  const isRed = piece.side === 'red';
  const geos = getSharedGeometries();
  const mats = getChibiMaterials(piece.side, piece.type);
  const privateMats: THREE.Material[] = [];

  // === Hidden Face-Down Dark Chess Disc ===
  const hiddenGroup = new THREE.Group();
  const discSideMat = new THREE.MeshStandardMaterial({
    color: 0x3b2618,
    roughness: 0.45,
    metalness: 0.2,
  });
  const discTopMat = new THREE.MeshStandardMaterial({
    map: getHiddenDiscTexture(),
    roughness: 0.34,
    metalness: 0.28,
  });
  privateMats.push(discSideMat, discTopMat);

  const disc = new THREE.Mesh(geos.hiddenDisc, [discSideMat, discTopMat, discSideMat]);
  disc.position.y = 0.155;
  disc.castShadow = true;
  disc.receiveShadow = true;
  hiddenGroup.add(disc);

  const discRim = new THREE.Mesh(geos.hiddenDiscRim, mats.gold);
  discRim.rotation.x = Math.PI / 2;
  discRim.position.y = 0.31;
  hiddenGroup.add(discRim);
  root.add(hiddenGroup);

  // === Tactical Flat 3D Carved Xiangqi Disc ===
  const tacticalDiscGroup = new THREE.Group();
  const tacSideMat = new THREE.MeshStandardMaterial({
    color: isRed ? 0x991e1e : 0x162938,
    roughness: 0.36,
    metalness: 0.28,
  });
  const tacTopMat = new THREE.MeshStandardMaterial({
    map: getTacticalDiscTexture(piece.char, piece.side, piece.rank),
    roughness: 0.32,
    metalness: 0.12,
    emissive: isRed ? new THREE.Color(0x220808) : new THREE.Color(0x05242c),
    emissiveIntensity: 0.35,
  });
  privateMats.push(tacSideMat, tacTopMat);

  const tacMesh = new THREE.Mesh(geos.tacticalDisc, [tacSideMat, tacTopMat, tacSideMat]);
  tacMesh.position.y = 0.17;
  tacMesh.castShadow = true;
  tacMesh.receiveShadow = true;
  tacticalDiscGroup.add(tacMesh);

  const tacBezel = new THREE.Mesh(geos.tacticalBezel, mats.accent);
  tacBezel.rotation.x = Math.PI / 2;
  tacBezel.position.y = 0.34;
  tacticalDiscGroup.add(tacBezel);
  tacticalDiscGroup.visible = false;
  root.add(tacticalDiscGroup);

  // === Revealed Collectible Nendoroid Figurine ===
  const chibiGroup = new THREE.Group();

  // Tiered pedestal with tilted front chess medallion plaque
  const ped = buildPedestal(piece, mats);
  chibiGroup.add(ped.group);
  if (Array.isArray(ped.group.userData.privateMats)) {
    privateMats.push(...(ped.group.userData.privateMats as THREE.Material[]));
  }
  const baseBodyY = ped.topY;

  const bodyScale = BODY_SCALE_MAP[piece.type];
  const bodyPivot = new THREE.Group();
  bodyPivot.position.y = baseBodyY;
  bodyPivot.scale.setScalar(bodyScale);
  chibiGroup.add(bodyPivot);

  // Articulated legs mounted below hips
  const leftLeg = buildLeg(mats.dark, mats.darkGloss, mats.accent, mats.gold, geos);
  leftLeg.position.set(-0.13, 0.21, 0);
  bodyPivot.add(leftLeg);

  const rightLeg = buildLeg(mats.dark, mats.darkGloss, mats.accent, mats.gold, geos);
  rightLeg.position.set(0.13, 0.21, 0);
  bodyPivot.add(rightLeg);

  // Smooth pear-shaped Nendoroid torso (rotated PI so UV u=0.5 suit lapel faces +Z!)
  const torso = new THREE.Mesh(geos.torso, mats.torso);
  torso.position.y = 0.14;
  torso.rotation.y = Math.PI;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Sculpted neck collar
  const neckCollar = new THREE.Mesh(geos.neckCollar, mats.white);
  neckCollar.rotation.x = Math.PI / 2;
  neckCollar.position.y = 0.59;
  bodyPivot.add(neckCollar);

  // Waist belt with metallic buckle
  const belt = new THREE.Mesh(geos.waistBelt, mats.darkGloss);
  belt.position.y = 0.25;
  bodyPivot.add(belt);
  const buckle = new THREE.Mesh(geos.buckle, mats.accent);
  buckle.position.set(0, 0.25, 0.315);
  bodyPivot.add(buckle);

  // Flared armored skirt flaps around waist
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const flapGroup = new THREE.Group();
    flapGroup.position.set(Math.sin(angle) * 0.26, 0.24, Math.cos(angle) * 0.26);
    flapGroup.rotation.y = angle;
    const flap = new THREE.Mesh(geos.skirtFlap, i === 0 ? mats.trim : mats.primary);
    flap.position.set(0, -0.055, 0.03);
    flap.rotation.x = -0.26;
    flap.castShadow = true;
    flapGroup.add(flap);
    bodyPivot.add(flapGroup);
  }

  // Glossy lacquered domed pauldrons
  for (const sx of [-0.3, 0.3]) {
    const pad = new THREE.Mesh(
      geos.pauldron,
      piece.type === 'soldier' ? mats.trim : mats.primary
    );
    pad.position.set(sx, 0.54, 0);
    pad.rotation.z = sx < 0 ? 0.42 : -0.42;
    pad.castShadow = true;
    bodyPivot.add(pad);

    const rim = new THREE.Mesh(geos.pauldronRim, mats.accent);
    rim.rotation.x = Math.PI / 2;
    rim.rotation.y = sx < 0 ? -0.42 : 0.42;
    rim.position.set(sx, 0.52, 0);
    bodyPivot.add(rim);
  }

  // Articulated arms
  const leftArm = buildArm(mats.trim, mats.accent, mats.skin, geos, false);
  leftArm.position.set(-0.32, 0.49, 0);
  bodyPivot.add(leftArm);

  const rightArm = buildArm(mats.trim, mats.accent, mats.skin, geos, true);
  rightArm.position.set(0.32, 0.49, 0);
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.27, 0.09);
  rightArm.add(weaponPivot);
  bodyPivot.add(rightArm);

  // Nendoroid oversized head pivot
  const headPivot = new THREE.Group();
  headPivot.position.y = 0.90;
  bodyPivot.add(headPivot);

  const head = new THREE.Mesh(geos.head, mats.skin);
  head.scale.set(1.06, 0.96, 1.01);
  head.castShadow = true;
  headPivot.add(head);

  // Curved front face decal mesh (private material for instant per-rig expression switching)
  const faceMat = new THREE.MeshStandardMaterial({
    map: getFaceTexture(piece.side, piece.type, 'normal'),
    transparent: true,
    depthWrite: false,
    roughness: 0.55,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  privateMats.push(faceMat);

  const faceCap = new THREE.Mesh(geos.faceCap, faceMat);
  faceCap.scale.set(1.06, 0.96, 1.01);
  faceCap.renderOrder = 2;
  headPivot.add(faceCap);

  // Ears & tiny cute nose nub
  for (const ex of [-0.385, 0.385]) {
    const ear = new THREE.Mesh(geos.ear, mats.skin);
    ear.scale.set(0.55, 0.95, 0.72);
    ear.position.set(ex, -0.02, -0.02);
    headPivot.add(ear);
  }
  const nose = new THREE.Mesh(geos.nose, mats.skin);
  nose.position.set(0, -0.045, 0.37);
  headPivot.add(nose);

  // Back hair dome + layered bangs
  const backHair = new THREE.Mesh(geos.backHair, mats.hair);
  backHair.position.set(0, 0.06, -0.05);
  backHair.rotation.x = -0.28;
  backHair.castShadow = true;
  headPivot.add(backHair);

  for (let i = -2; i <= 2; i++) {
    const bang = new THREE.Mesh(geos.hairBang, mats.hair);
    const angle = i * 0.24;
    bang.position.set(
      Math.sin(angle) * 0.34,
      0.22 - Math.abs(i) * 0.02,
      Math.cos(angle) * 0.31
    );
    bang.rotation.z = -angle * 0.65;
    bang.rotation.x = 0.32;
    headPivot.add(bang);
  }

  // Add 14 distinct character archetype hats, props & secondary animation hooks
  const animHooks: AnimHooks = {};
  addArchetypeDetails(
    piece,
    headPivot,
    bodyPivot,
    leftArm,
    weaponPivot,
    mats,
    animHooks,
    privateMats
  );

  chibiGroup.visible = false;
  root.add(chibiGroup);

  // === Overhead Floating Circular Chess Crest ===
  const badgeMat = new THREE.SpriteMaterial({
    map: getOverheadBadgeTexture(piece.char, piece.side, piece.rank, 'normal'),
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  privateMats.push(badgeMat);
  const badgeSprite = new THREE.Sprite(badgeMat);
  badgeSprite.renderOrder = 20;
  badgeSprite.raycast = () => {};

  // Dynamic height matching pedestal top + scaled body height
  const extraCrown = piece.type === 'general' || piece.type === 'chariot' ? 0.38 : 0.22;
  const badgeBaseY = baseBodyY + 1.48 * bodyScale + extraCrown;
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
    leftLeg,
    rightLeg,
    weaponPivot,
    visualState: 'hidden',
    displayMode: 'badge',
    badgeState: 'normal',
    expression: 'normal',
    hovered: false,
    phase: Math.random() * Math.PI * 2,
    emoteTime: 0,
    victoryMode: false,

    setVisualState(state: PieceVisualState) {
      rig.visualState = state;
      syncVisibility();
      if (state === 'break') {
        bodyPivot.rotation.x = -0.28;
        rig.setExpression('sleepy');
      } else {
        bodyPivot.rotation.x = 0;
        leftLeg.rotation.x = 0;
        rightLeg.rotation.x = 0;
        if (rig.expression === 'sleepy' && !rig.victoryMode) {
          rig.setExpression('normal');
        }
      }
    },

    setDisplayMode(mode: PieceDisplayMode) {
      rig.displayMode = mode;
      syncVisibility();
    },

    setBadgeState(state: BadgeState) {
      if (rig.badgeState === state) return;
      rig.badgeState = state;
      badgeMat.map = getOverheadBadgeTexture(piece.char, piece.side, piece.rank, state);
      badgeMat.needsUpdate = true;
      badgeSprite.renderOrder = state === 'target' ? 24 : state === 'selected' ? 23 : 20;
      syncVisibility();
    },

    setExpression(expr: ExpressionState) {
      if (rig.expression === expr) return;
      rig.expression = expr;
      faceMat.map = getFaceTexture(piece.side, piece.type, expr);
      faceMat.needsUpdate = true;
    },

    setHovered(hovered: boolean) {
      if (rig.hovered === hovered) return;
      rig.hovered = hovered;
      syncVisibility();
    },

    triggerEmote() {
      rig.emoteTime = 1.05;
      rig.setExpression('happy');
    },

    triggerVictory() {
      rig.victoryMode = true;
      rig.setExpression('happy');
    },

    updateIdle(dt: number, elapsed: number) {
      // Secondary prop animations
      if (animHooks.wheels) {
        for (const w of animHooks.wheels) {
          w.rotation.x =
            rig.visualState === 'selected'
              ? elapsed * 5.2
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
      if (animHooks.chargeRings) {
        for (let i = 0; i < animHooks.chargeRings.length; i++) {
          const cr = animHooks.chargeRings[i];
          const s = 0.92 + Math.sin(elapsed * 7.5 - i * 1.1 + rig.phase) * 0.14;
          cr.scale.set(s, s, 1);
        }
      }
      if (animHooks.headbandTails) {
        animHooks.headbandTails.rotation.y = Math.sin(elapsed * 4.5 + rig.phase) * 0.28;
        animHooks.headbandTails.rotation.x = Math.cos(elapsed * 3.8 + rig.phase) * 0.14;
      }
      if (animHooks.cape) {
        animHooks.cape.rotation.x = 0.18 + Math.sin(elapsed * 2.8 + rig.phase) * 0.08;
      }
      if (animHooks.glowPanels) {
        for (const gp of animHooks.glowPanels) {
          const m = gp.material as THREE.MeshStandardMaterial;
          if (m && typeof m.emissiveIntensity === 'number') {
            m.emissiveIntensity = 0.42 + Math.sin(elapsed * 3.8 + rig.phase) * 0.16;
          }
        }
      }

      // Badge bob & scale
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

      // Emote / Victory joyful bounce
      if (rig.victoryMode && rig.visualState !== 'break' && rig.visualState !== 'hidden') {
        const vp = elapsed * 5.4 + rig.phase;
        bodyPivot.position.y = baseBodyY + Math.abs(Math.sin(vp)) * 0.22;
        rightArm.rotation.x = -2.1 + Math.sin(vp * 1.6) * 0.38;
        leftArm.rotation.x = -1.9 - Math.sin(vp * 1.6) * 0.38;
        leftLeg.rotation.x = Math.sin(vp) * 0.28;
        rightLeg.rotation.x = -Math.sin(vp) * 0.28;
        headPivot.rotation.z = Math.sin(vp * 0.9) * 0.14;
        return;
      }

      if (rig.emoteTime > 0) {
        rig.emoteTime = Math.max(0, rig.emoteTime - dt);
        const t = rig.emoteTime / 1.05;
        bodyPivot.position.y = baseBodyY + Math.sin(t * Math.PI * 3) * 0.22 * t;
        rightArm.rotation.x = -1.8 + Math.sin(t * Math.PI * 6) * 0.45;
        leftArm.rotation.x = -1.3 * t;
        leftLeg.rotation.x = Math.sin(t * Math.PI * 6) * 0.25 * t;
        rightLeg.rotation.x = -Math.sin(t * Math.PI * 6) * 0.25 * t;
        headPivot.rotation.z = Math.sin(t * Math.PI * 4) * 0.2;
        if (rig.emoteTime === 0 && !rig.victoryMode && rig.visualState !== 'break') {
          rig.setExpression('normal');
          leftLeg.rotation.x = 0;
          rightLeg.rotation.x = 0;
        }
        return;
      }

      const p = elapsed * 2.5 + rig.phase;

      if (rig.visualState === 'hidden') {
        hiddenGroup.rotation.y = Math.sin(elapsed * 0.6 + rig.phase) * 0.04;
        return;
      }

      if (rig.visualState === 'selected') {
        bodyPivot.position.y = baseBodyY + Math.abs(Math.sin(p * 2.1)) * 0.19;
        rightArm.rotation.x = -0.95 + Math.sin(p * 2.5) * 0.26;
        leftArm.rotation.x = -0.45;
        leftLeg.rotation.x = Math.sin(p * 2.1) * 0.2;
        rightLeg.rotation.x = -Math.sin(p * 2.1) * 0.2;
        headPivot.rotation.z = Math.sin(p * 2) * 0.08;
        return;
      }

      if (rig.visualState === 'break') {
        // Slouching sleepy break-area nap & foot-dangling!
        bodyPivot.position.y = baseBodyY - 0.05 + Math.sin(p * 0.65) * 0.02;
        bodyPivot.rotation.x = -0.28;
        headPivot.rotation.z = Math.sin(p * 0.5) * 0.18;
        headPivot.rotation.x = 0.12 + Math.sin(p * 0.65) * 0.06;
        rightArm.rotation.x = -0.25 + Math.sin(p * 0.7) * 0.12;
        leftArm.rotation.x = -0.1;
        leftLeg.rotation.x = -0.65 + Math.sin(p * 1.1) * 0.12;
        rightLeg.rotation.x = -0.65 - Math.sin(p * 1.1) * 0.12;
        return;
      }

      // Standard breathing idle on board
      bodyPivot.position.y = baseBodyY + Math.sin(p) * 0.026;
      bodyPivot.rotation.x = 0;
      headPivot.rotation.x = 0;
      headPivot.rotation.z = Math.sin(p * 0.55) * 0.05;
      rightArm.rotation.x = -0.32 + Math.sin(p * 0.9) * 0.09;
      leftArm.rotation.x = 0.14 - Math.sin(p * 0.9) * 0.08;
      leftLeg.rotation.x = 0;
      rightLeg.rotation.x = 0;
    },

    getHeadWorldPosition(out: THREE.Vector3) {
      if (rig.displayMode === 'tactical' && rig.visualState !== 'break') {
        out.set(0, 1.15, 0);
      } else {
        out.set(0, badgeBaseY + 0.35, 0);
      }
      return root.localToWorld(out);
    },

    dispose() {
      // Only dispose private per-rig materials; shared geometry/material pool stays alive!
      for (const m of privateMats) {
        m.dispose();
      }
      privateMats.length = 0;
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
      badgeSprite.visible =
        rig.hovered || rig.badgeState === 'selected' || rig.badgeState === 'target';
    }
  }

  return rig;
}
