import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PieceType, Side } from '../../game/types';
import { getArmorTexture } from '../textures';

export interface ChibiMaterialSet {
  primary: THREE.MeshPhysicalMaterial;
  accent: THREE.MeshPhysicalMaterial;
  trim: THREE.MeshPhysicalMaterial;
  torso: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  darkGloss: THREE.MeshPhysicalMaterial;
  white: THREE.MeshStandardMaterial;
  gold: THREE.MeshPhysicalMaterial;
  bronze: THREE.MeshPhysicalMaterial;
  techGlow: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  fur: THREE.MeshStandardMaterial;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.Material>();

export function getSharedGeo(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = factory();
    g.userData.shared = true;
    geoCache.set(key, g);
  }
  return g;
}

function getSharedMat<T extends THREE.Material>(key: string, factory: () => T): T {
  let m = matCache.get(key);
  if (!m) {
    m = factory();
    m.userData.shared = true;
    matCache.set(key, m);
  }
  return m as T;
}

export function getSharedGeometries() {
  return {
    // Soft rounded Nendoroid head
    head: getSharedGeo('head', () => new THREE.SphereGeometry(0.37, 28, 22)),
    // Front curved face decal sphere cap aligned strictly to +Z, no mirroring
    faceCap: getSharedGeo(
      'face_cap',
      () =>
        new THREE.SphereGeometry(
          0.3755,
          28,
          20,
          Math.PI * 0.5 - 0.78,
          1.56,
          Math.PI * 0.30,
          Math.PI * 0.46
        )
    ),
    // Smooth pear-shaped Nendoroid torso via LatheGeometry
    torso: getSharedGeo('torso_lathe', () => {
      const pts = [
        new THREE.Vector2(0.01, 0.0),
        new THREE.Vector2(0.24, 0.0),
        new THREE.Vector2(0.30, 0.06),
        new THREE.Vector2(0.31, 0.16),
        new THREE.Vector2(0.27, 0.28),
        new THREE.Vector2(0.24, 0.39),
        new THREE.Vector2(0.20, 0.46),
        new THREE.Vector2(0.11, 0.48),
        new THREE.Vector2(0.01, 0.48),
      ];
      return new THREE.LatheGeometry(pts, 24);
    }),
    // Sculpted skirt flare shell
    skirtFlap: getSharedGeo('skirt_flap', () => new RoundedBoxGeometry(0.26, 0.16, 0.055, 3, 0.02)),
    // Cute curved ears
    ear: getSharedGeo('ear', () => new THREE.SphereGeometry(0.082, 12, 10)),
    // Tiny nose nub
    nose: getSharedGeo('nose', () => new THREE.SphereGeometry(0.03, 8, 8)),
    // Back hair dome
    backHair: getSharedGeo(
      'back_hair',
      () => new THREE.SphereGeometry(0.388, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62)
    ),
    // Hair bang tuft
    hairBang: getSharedGeo('hair_bang', () => new THREE.CapsuleGeometry(0.062, 0.125, 6, 10)),
    // Neck collar
    neckCollar: getSharedGeo('neck_collar', () => new THREE.TorusGeometry(0.205, 0.042, 10, 20)),
    // Waist belt
    waistBelt: getSharedGeo('waist_belt', () => new THREE.CylinderGeometry(0.315, 0.325, 0.082, 22)),
    // Belt buckle
    buckle: getSharedGeo('buckle', () => new RoundedBoxGeometry(0.145, 0.095, 0.06, 2, 0.018)),
    // Pauldron dome
    pauldron: getSharedGeo(
      'pauldron',
      () => new THREE.SphereGeometry(0.148, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)
    ),
    pauldronRim: getSharedGeo('pauldron_rim', () => new THREE.TorusGeometry(0.144, 0.022, 8, 18)),
    // Arm & hand parts
    armSleeve: getSharedGeo('arm_sleeve', () => new THREE.CapsuleGeometry(0.078, 0.15, 6, 12)),
    armCuff: getSharedGeo('arm_cuff', () => new THREE.CylinderGeometry(0.085, 0.098, 0.068, 14)),
    hand: getSharedGeo('hand', () => new THREE.SphereGeometry(0.082, 14, 12)),
    // Leg & rounded glossy boot parts
    legThigh: getSharedGeo('leg_thigh', () => new THREE.CapsuleGeometry(0.072, 0.09, 6, 10)),
    bootBody: getSharedGeo('boot_body', () => new THREE.SphereGeometry(0.112, 16, 12)),
    bootToe: getSharedGeo('boot_toe', () => new THREE.SphereGeometry(0.082, 12, 10)),
    bootCuff: getSharedGeo('boot_cuff', () => new THREE.TorusGeometry(0.082, 0.022, 8, 14)),
    // Hidden & tactical disc shells
    hiddenDisc: getSharedGeo('hidden_disc', () => new THREE.CylinderGeometry(0.62, 0.67, 0.31, 32)),
    hiddenDiscRim: getSharedGeo('hidden_disc_rim', () => new THREE.TorusGeometry(0.62, 0.03, 10, 32)),
    tacticalDisc: getSharedGeo('tactical_disc', () => new THREE.CylinderGeometry(0.64, 0.68, 0.34, 32)),
    tacticalBezel: getSharedGeo('tactical_bezel', () => new THREE.TorusGeometry(0.64, 0.034, 10, 32)),
  };
}

export function getChibiMaterials(side: Side, type: PieceType): ChibiMaterialSet {
  const isRed = side === 'red';
  const primaryHex = isRed ? 0xc82b2b : 0x1b2c3e;
  const accentHex = isRed ? 0xf5c542 : 0x45e0f0;
  const trimHex = isRed ? 0x8b1818 : 0x124d60;
  const hairHex = isRed
    ? type === 'elephant'
      ? 0xeef2f6
      : 0x3c231c
    : type === 'elephant'
    ? 0xe4eaf0
    : 0x191d28;

  return {
    // Blind-box lacquered armor/primary
    primary: getSharedMat(
      `primary_${side}`,
      () =>
        new THREE.MeshPhysicalMaterial({
          color: primaryHex,
          roughness: 0.34,
          metalness: 0.16,
          clearcoat: 0.72,
          clearcoatRoughness: 0.18,
        })
    ),
    // Glossy faction metallic accent
    accent: getSharedMat(
      `accent_${side}`,
      () =>
        new THREE.MeshPhysicalMaterial({
          color: accentHex,
          roughness: 0.22,
          metalness: 0.78,
          clearcoat: 0.85,
          clearcoatRoughness: 0.12,
        })
    ),
    trim: getSharedMat(
      `trim_${side}`,
      () =>
        new THREE.MeshPhysicalMaterial({
          color: trimHex,
          roughness: 0.38,
          metalness: 0.22,
          clearcoat: 0.6,
          clearcoatRoughness: 0.22,
        })
    ),
    // Matte-satin composite suit/armor texture
    torso: getSharedMat(
      `torso_${side}_${type}`,
      () =>
        new THREE.MeshStandardMaterial({
          map: getArmorTexture(side, type),
          roughness: 0.62,
          metalness: 0.1,
        })
    ),
    // Soft matte PVC Nendoroid skin
    skin: getSharedMat(
      'skin_pvc',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xffe2c8,
          roughness: 0.74,
          metalness: 0.02,
        })
    ),
    // Matte sculpted vinyl hair
    hair: getSharedMat(
      `hair_${hairHex}`,
      () =>
        new THREE.MeshStandardMaterial({
          color: hairHex,
          roughness: 0.68,
          metalness: 0.04,
        })
    ),
    // Matte dark fabric/strap
    dark: getSharedMat(
      'dark_matte',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x1d1c24,
          roughness: 0.72,
          metalness: 0.08,
        })
    ),
    // Glossy boots / glasses / lacquer dark
    darkGloss: getSharedMat(
      'dark_gloss',
      () =>
        new THREE.MeshPhysicalMaterial({
          color: 0x1e222c,
          roughness: 0.28,
          metalness: 0.25,
          clearcoat: 0.8,
          clearcoatRoughness: 0.15,
        })
    ),
    white: getSharedMat(
      'white_matte',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xf8f9fb,
          roughness: 0.58,
          metalness: 0.02,
        })
    ),
    gold: getSharedMat(
      'gold_gloss',
      () =>
        new THREE.MeshPhysicalMaterial({
          color: 0xf5c84c,
          metalness: 0.82,
          roughness: 0.2,
          clearcoat: 0.85,
          clearcoatRoughness: 0.12,
        })
    ),
    bronze: getSharedMat(
      'bronze_gloss',
      () =>
        new THREE.MeshPhysicalMaterial({
          color: 0x9c6e3c,
          metalness: 0.72,
          roughness: 0.28,
          clearcoat: 0.55,
          clearcoatRoughness: 0.22,
        })
    ),
    techGlow: getSharedMat(
      `tech_glow_${side}`,
      () =>
        new THREE.MeshStandardMaterial({
          color: isRed ? 0xffcb47 : 0x5af2ff,
          emissive: isRed ? 0xff7b1a : 0x00d8ff,
          emissiveIntensity: 0.9,
          roughness: 0.2,
          metalness: 0.1,
        })
    ),
    wood: getSharedMat(
      'wood_matte',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x73482b,
          roughness: 0.82,
          metalness: 0.02,
        })
    ),
    fur: getSharedMat(
      'fur_soft',
      () =>
        new THREE.MeshStandardMaterial({
          color: 0xfff5dd,
          roughness: 0.94,
          metalness: 0.0,
        })
    ),
  };
}
