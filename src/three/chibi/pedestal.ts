import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Piece } from '../../game/types';
import { getPedestalPlateTexture } from './faceTextures';
import { ChibiMaterialSet, getSharedGeo } from './materials';

/**
 * Tiered collectible blind-box pedestal with tilted front chess plaque:
 * - Tier 3 (Lv.6-7): triple-stepped grand plinth + dual metallic rings + corner gems
 * - Tier 2 (Lv.3-5): double-stepped refined plinth + waist ring
 * - Tier 1 (Lv.1-2): sleek low disc plinth + single accent bezel
 */
export function buildPedestal(
  piece: Piece,
  mats: ChibiMaterialSet
): { group: THREE.Group; topY: number; plaqueMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const isRed = piece.side === 'red';
  const tier = piece.rank >= 6 ? 3 : piece.rank >= 3 ? 2 : 1;

  const baseDarkMat = new THREE.MeshPhysicalMaterial({
    color: isRed ? 0x6b1212 : 0x0d1b28,
    roughness: 0.28,
    metalness: 0.42,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
  });
  const baseMidMat = new THREE.MeshPhysicalMaterial({
    color: isRed ? 0xba2525 : 0x1b3248,
    roughness: 0.24,
    metalness: 0.36,
    clearcoat: 0.8,
    clearcoatRoughness: 0.18,
  });

  // Note: mark as private so rig.dispose() cleans them cleanly
  baseDarkMat.userData.shared = false;
  baseMidMat.userData.shared = false;

  let topY = 0;

  if (tier === 3) {
    const p1 = new THREE.Mesh(
      getSharedGeo('ped_t3_1', () => new THREE.CylinderGeometry(0.65, 0.71, 0.12, 8)),
      baseDarkMat
    );
    p1.position.y = 0.06;
    p1.castShadow = true;
    p1.receiveShadow = true;
    group.add(p1);

    const r1 = new THREE.Mesh(
      getSharedGeo('ped_t3_r1', () => new THREE.TorusGeometry(0.635, 0.032, 10, 8)),
      mats.accent
    );
    r1.rotation.x = Math.PI / 2;
    r1.rotation.z = Math.PI / 8;
    r1.position.y = 0.12;
    group.add(r1);

    const p2 = new THREE.Mesh(
      getSharedGeo('ped_t3_2', () => new THREE.CylinderGeometry(0.57, 0.62, 0.09, 8)),
      baseMidMat
    );
    p2.position.y = 0.165;
    p2.castShadow = true;
    p2.receiveShadow = true;
    group.add(p2);

    const p3 = new THREE.Mesh(
      getSharedGeo('ped_t3_3', () => new THREE.CylinderGeometry(0.52, 0.56, 0.08, 16)),
      baseDarkMat
    );
    p3.position.y = 0.25;
    p3.castShadow = true;
    p3.receiveShadow = true;
    group.add(p3);

    const r2 = new THREE.Mesh(
      getSharedGeo('ped_t3_r2', () => new THREE.TorusGeometry(0.52, 0.024, 10, 24)),
      mats.gold
    );
    r2.rotation.x = Math.PI / 2;
    r2.position.y = 0.29;
    group.add(r2);

    // Corner decorative studs
    const gemGeo = getSharedGeo('ped_gem', () => new THREE.OctahedronGeometry(0.045, 0));
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * 0.25 + (i * Math.PI) / 2;
      const gem = new THREE.Mesh(gemGeo, mats.techGlow);
      gem.position.set(Math.cos(a) * 0.61, 0.14, Math.sin(a) * 0.61);
      group.add(gem);
    }

    topY = 0.29;
  } else if (tier === 2) {
    const p1 = new THREE.Mesh(
      getSharedGeo('ped_t2_1', () => new THREE.CylinderGeometry(0.61, 0.66, 0.12, 8)),
      baseDarkMat
    );
    p1.position.y = 0.06;
    p1.castShadow = true;
    p1.receiveShadow = true;
    group.add(p1);

    const r1 = new THREE.Mesh(
      getSharedGeo('ped_t2_r1', () => new THREE.TorusGeometry(0.59, 0.028, 10, 8)),
      mats.accent
    );
    r1.rotation.x = Math.PI / 2;
    r1.rotation.z = Math.PI / 8;
    r1.position.y = 0.125;
    group.add(r1);

    const p2 = new THREE.Mesh(
      getSharedGeo('ped_t2_2', () => new THREE.CylinderGeometry(0.52, 0.57, 0.11, 8)),
      baseMidMat
    );
    p2.position.y = 0.18;
    p2.castShadow = true;
    p2.receiveShadow = true;
    group.add(p2);

    const r2 = new THREE.Mesh(
      getSharedGeo('ped_t2_r2', () => new THREE.TorusGeometry(0.515, 0.022, 8, 8)),
      mats.gold
    );
    r2.rotation.x = Math.PI / 2;
    r2.rotation.z = Math.PI / 8;
    r2.position.y = 0.235;
    group.add(r2);

    topY = 0.24;
  } else {
    const p1 = new THREE.Mesh(
      getSharedGeo('ped_t1_1', () => new THREE.CylinderGeometry(0.58, 0.63, 0.12, 24)),
      baseDarkMat
    );
    p1.position.y = 0.06;
    p1.castShadow = true;
    p1.receiveShadow = true;
    group.add(p1);

    const p2 = new THREE.Mesh(
      getSharedGeo('ped_t1_2', () => new THREE.CylinderGeometry(0.51, 0.55, 0.07, 24)),
      baseMidMat
    );
    p2.position.y = 0.155;
    p2.castShadow = true;
    p2.receiveShadow = true;
    group.add(p2);

    const r1 = new THREE.Mesh(
      getSharedGeo('ped_t1_r1', () => new THREE.TorusGeometry(0.52, 0.022, 8, 24)),
      mats.accent
    );
    r1.rotation.x = Math.PI / 2;
    r1.position.y = 0.19;
    group.add(r1);

    topY = 0.19;
  }

  // Tilted Front Chess Plaque (28° tilted upward toward camera for pure-3D clarity)
  const plaqueGroup = new THREE.Group();
  plaqueGroup.position.set(0, 0.15, 0.61);
  plaqueGroup.rotation.x = -0.49; // ~28° tilt up

  const frame = new THREE.Mesh(
    getSharedGeo('ped_plaque_frame', () => new RoundedBoxGeometry(0.54, 0.27, 0.055, 3, 0.02)),
    mats.gold
  );
  frame.castShadow = true;
  plaqueGroup.add(frame);

  const plaqueMat = new THREE.MeshStandardMaterial({
    map: getPedestalPlateTexture(piece.char, piece.side, piece.rank),
    roughness: 0.35,
    metalness: 0.1,
  });
  plaqueMat.userData.shared = false;

  const face = new THREE.Mesh(
    getSharedGeo('ped_plaque_face', () => new THREE.PlaneGeometry(0.49, 0.235)),
    plaqueMat
  );
  face.position.z = 0.03;
  plaqueGroup.add(face);
  group.add(plaqueGroup);

  // Store private materials on group for tidy disposal
  group.userData.privateMats = [baseDarkMat, baseMidMat, plaqueMat];

  return { group, topY, plaqueMat };
}
