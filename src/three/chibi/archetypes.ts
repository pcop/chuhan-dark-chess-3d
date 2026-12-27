import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Piece } from '../../game/types';
import { getPropTexture } from './faceTextures';
import { ChibiMaterialSet, getSharedGeo } from './materials';
import { AnimHooks } from './types';

function makeCanvasPropMat(
  kind: Parameters<typeof getPropTexture>[0],
  emissive = false
): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    map: getPropTexture(kind),
    roughness: emissive ? 0.25 : 0.6,
    metalness: 0.05,
    emissive: emissive ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
    emissiveMap: emissive ? getPropTexture(kind) : undefined,
    emissiveIntensity: emissive ? 0.48 : 0,
  });
  m.userData.shared = false;
  return m;
}

/**
 * 14 distinct character archetypes:
 * - Red (霸王集團): Traditional crimson-gold corporate ancient style
 * - Black (漢王科技): Sleek dark-navy & cyan cyber-startup ancient style
 */
export function addArchetypeDetails(
  piece: Piece,
  headPivot: THREE.Group,
  bodyPivot: THREE.Group,
  leftArm: THREE.Group,
  weaponPivot: THREE.Group,
  mats: ChibiMaterialSet,
  animHooks: AnimHooks,
  privateMatsOut: THREE.Material[]
): void {
  const isRed = piece.side === 'red';

  if (piece.type === 'general') {
    if (isRed) {
      // 紅帥・項總董事長：帝王冕冠 + 珠簾 + 毛領披風 + 畫大餅黃金權杖
      const band = new THREE.Mesh(
        getSharedGeo('g_r_band', () => new THREE.CylinderGeometry(0.36, 0.35, 0.14, 22)),
        mats.gold
      );
      band.position.y = 0.27;
      headPivot.add(band);

      const cap = new THREE.Mesh(
        getSharedGeo('g_r_cap', () => new THREE.CylinderGeometry(0.28, 0.32, 0.16, 18)),
        mats.primary
      );
      cap.position.y = 0.37;
      headPivot.add(cap);

      const crest = new THREE.Mesh(
        getSharedGeo('g_r_crest', () => new THREE.OctahedronGeometry(0.08, 0)),
        mats.accent
      );
      crest.scale.set(1.15, 1.4, 0.65);
      crest.position.set(0, 0.32, 0.365);
      headPivot.add(crest);

      const mortar = new THREE.Mesh(
        getSharedGeo('g_r_mortar', () => new RoundedBoxGeometry(0.86, 0.07, 0.56, 3, 0.02)),
        mats.primary
      );
      mortar.position.y = 0.46;
      mortar.castShadow = true;
      headPivot.add(mortar);

      const mortarTrim = new THREE.Mesh(
        getSharedGeo('g_r_mtrim', () => new RoundedBoxGeometry(0.89, 0.028, 0.59, 2, 0.01)),
        mats.gold
      );
      mortarTrim.position.y = 0.465;
      headPivot.add(mortarTrim);

      // Front & rear dangling pearl beads
      const beadGeo = getSharedGeo('g_r_bead', () => new THREE.SphereGeometry(0.024, 8, 8));
      for (const fz of [0.27, -0.27]) {
        for (let i = -2; i <= 2; i++) {
          for (let b = 0; b < 3; b++) {
            const bead = new THREE.Mesh(beadGeo, b % 2 === 0 ? mats.white : mats.gold);
            bead.position.set(i * 0.145, 0.39 - b * 0.068, fz);
            headPivot.add(bead);
          }
        }
      }

      // Mustache & goatee for smug chairman vibe
      const stacheGeo = getSharedGeo('g_stache', () => new THREE.CapsuleGeometry(0.02, 0.095, 5, 8));
      for (const mx of [-0.075, 0.075]) {
        const stache = new THREE.Mesh(stacheGeo, mats.hair);
        stache.rotation.z = Math.PI / 2 + (mx < 0 ? -0.3 : 0.3);
        stache.position.set(mx, -0.09, 0.365);
        headPivot.add(stache);
      }

      // Fur collar + flowing royal cape
      const collar = new THREE.Mesh(
        getSharedGeo('g_r_collar', () => new THREE.TorusGeometry(0.29, 0.08, 10, 20)),
        mats.fur
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.55;
      bodyPivot.add(collar);

      const cape = new THREE.Mesh(
        getSharedGeo('g_cape', () => new RoundedBoxGeometry(0.64, 0.68, 0.065, 3, 0.025)),
        mats.trim
      );
      cape.position.set(0, 0.32, -0.33);
      cape.rotation.x = 0.18;
      cape.castShadow = true;
      bodyPivot.add(cape);
      animHooks.cape = cape;

      // Golden "畫大餅" Scepter
      const staff = new THREE.Mesh(
        getSharedGeo('g_r_staff', () => new THREE.CylinderGeometry(0.032, 0.038, 0.94, 12)),
        mats.gold
      );
      staff.position.y = 0.3;
      staff.rotation.x = 0.25;
      weaponPivot.add(staff);

      const pieMat = new THREE.MeshPhysicalMaterial({
        color: 0xe6a135,
        roughness: 0.42,
        clearcoat: 0.4,
      });
      pieMat.userData.shared = false;
      privateMatsOut.push(pieMat);
      const pie = new THREE.Mesh(
        getSharedGeo('g_r_pie', () => new THREE.CylinderGeometry(0.23, 0.23, 0.075, 22)),
        pieMat
      );
      pie.rotation.x = Math.PI / 2 + 0.25;
      pie.position.set(0, 0.74, 0.12);
      weaponPivot.add(pie);

      const halo = new THREE.Mesh(
        getSharedGeo('g_r_halo', () => new THREE.TorusGeometry(0.27, 0.022, 8, 24)),
        mats.accent
      );
      halo.rotation.x = 0.25;
      halo.position.set(0, 0.74, 0.12);
      weaponPivot.add(halo);
    } else {
      // 黑將・劉執行長：流線科技冠冕 + 單耳藍牙耳機 + 立領賽博披風 + 發光「凌晨 2 點 +1」手機權杖
      const band = new THREE.Mesh(
        getSharedGeo('g_b_band', () => new THREE.CylinderGeometry(0.365, 0.355, 0.13, 24)),
        mats.darkGloss
      );
      band.position.y = 0.27;
      headPivot.add(band);

      const neonRing = new THREE.Mesh(
        getSharedGeo('g_b_neon', () => new THREE.TorusGeometry(0.362, 0.02, 8, 28)),
        mats.techGlow
      );
      neonRing.rotation.x = Math.PI / 2;
      neonRing.position.y = 0.27;
      headPivot.add(neonRing);

      // Swept-back cyber wing fins on crown
      for (const sx of [-1, 1]) {
        const fin = new THREE.Mesh(
          getSharedGeo('g_b_fin', () => new RoundedBoxGeometry(0.11, 0.26, 0.22, 3, 0.03)),
          mats.accent
        );
        fin.position.set(sx * 0.24, 0.42, -0.02);
        fin.rotation.z = sx * -0.28;
        fin.rotation.x = -0.35;
        fin.castShadow = true;
        headPivot.add(fin);
      }

      const centerGem = new THREE.Mesh(
        getSharedGeo('g_b_gem', () => new THREE.OctahedronGeometry(0.085, 0)),
        mats.techGlow
      );
      centerGem.scale.set(0.9, 1.5, 0.55);
      centerGem.position.set(0, 0.40, 0.32);
      headPivot.add(centerGem);

      // Single-ear glowing Bluetooth headset
      const earPod = new THREE.Mesh(
        getSharedGeo('g_b_pod', () => new RoundedBoxGeometry(0.06, 0.12, 0.1, 2, 0.02)),
        mats.darkGloss
      );
      earPod.position.set(0.4, -0.02, 0.06);
      headPivot.add(earPod);
      const podLed = new THREE.Mesh(
        getSharedGeo('g_b_led', () => new THREE.SphereGeometry(0.022, 8, 8)),
        mats.techGlow
      );
      podLed.position.set(0.435, -0.02, 0.08);
      headPivot.add(podLed);

      // High-collar cyber cape
      const collar = new THREE.Mesh(
        getSharedGeo(
          'g_b_collar',
          () => new THREE.CylinderGeometry(0.32, 0.27, 0.22, 18, 1, true, Math.PI * 0.5, Math.PI)
        ),
        mats.accent
      );
      collar.position.set(0, 0.59, -0.04);
      collar.material = mats.accent;
      bodyPivot.add(collar);

      const cape = new THREE.Mesh(
        getSharedGeo('g_cape', () => new RoundedBoxGeometry(0.64, 0.68, 0.065, 3, 0.025)),
        mats.darkGloss
      );
      cape.position.set(0, 0.32, -0.33);
      cape.rotation.x = 0.18;
      cape.castShadow = true;
      bodyPivot.add(cape);
      animHooks.cape = cape;

      const capeTrim = new THREE.Mesh(
        getSharedGeo('g_b_ctrim', () => new THREE.BoxGeometry(0.66, 0.04, 0.072)),
        mats.techGlow
      );
      capeTrim.position.set(0, -0.3, 0);
      cape.add(capeTrim);

      // Glowing "凌晨 2 點群組 +1" Smartphone Scepter
      const staff = new THREE.Mesh(
        getSharedGeo('g_b_staff', () => new THREE.CylinderGeometry(0.026, 0.032, 0.72, 10)),
        mats.darkGloss
      );
      staff.position.y = 0.22;
      staff.rotation.x = 0.22;
      weaponPivot.add(staff);

      const phoneCase = new THREE.Mesh(
        getSharedGeo('g_b_phone', () => new RoundedBoxGeometry(0.36, 0.24, 0.045, 3, 0.02)),
        mats.accent
      );
      phoneCase.position.set(0, 0.64, 0.11);
      phoneCase.rotation.x = 0.22;
      weaponPivot.add(phoneCase);

      const scrMat = makeCanvasPropMat('phone_plus1', true);
      privateMatsOut.push(scrMat);
      const scr = new THREE.Mesh(
        getSharedGeo('g_b_scr', () => new THREE.PlaneGeometry(0.31, 0.19)),
        scrMat
      );
      scr.position.set(0, 0, 0.026);
      phoneCase.add(scr);
      animHooks.glowPanels = [...(animHooks.glowPanels ?? []), scr];
    }
  } else if (piece.type === 'advisor') {
    if (isRed) {
      // 紅仕・范特助：圓潤展腳幞頭 + 金絲圓框眼鏡 + 玉珮 + KPI 折線板 + 雞毛撢子
      const hatBase = new THREE.Mesh(
        getSharedGeo('a_r_base', () => new THREE.CylinderGeometry(0.34, 0.35, 0.2, 20)),
        mats.darkGloss
      );
      hatBase.position.y = 0.27;
      headPivot.add(hatBase);
      const hatTop = new THREE.Mesh(
        getSharedGeo('a_r_top', () => new RoundedBoxGeometry(0.46, 0.17, 0.34, 3, 0.04)),
        mats.darkGloss
      );
      hatTop.position.set(0, 0.41, -0.04);
      headPivot.add(hatTop);

      for (const wx of [-0.47, 0.47]) {
        const wing = new THREE.Mesh(
          getSharedGeo('a_r_wing', () => new RoundedBoxGeometry(0.44, 0.075, 0.12, 3, 0.025)),
          mats.gold
        );
        wing.position.set(wx, 0.3, -0.04);
        wing.castShadow = true;
        headPivot.add(wing);
      }

      // Gold round glasses
      const lensMat = new THREE.MeshPhysicalMaterial({
        color: 0xe6f7ff,
        transparent: true,
        opacity: 0.32,
        roughness: 0.05,
        metalness: 0.15,
        clearcoat: 1.0,
      });
      lensMat.userData.shared = false;
      privateMatsOut.push(lensMat);
      for (const gx of [-0.135, 0.135]) {
        const rim = new THREE.Mesh(
          getSharedGeo('a_r_grim', () => new THREE.TorusGeometry(0.088, 0.015, 8, 18)),
          mats.gold
        );
        rim.position.set(gx, 0.01, 0.38);
        headPivot.add(rim);
        const lens = new THREE.Mesh(
          getSharedGeo('a_r_glens', () => new THREE.CircleGeometry(0.082, 16)),
          lensMat
        );
        lens.position.set(gx, 0.01, 0.378);
        headPivot.add(lens);
      }
      const bridge = new THREE.Mesh(
        getSharedGeo('a_bridge', () => new THREE.BoxGeometry(0.11, 0.016, 0.016)),
        mats.gold
      );
      bridge.position.set(0, 0.01, 0.382);
      headPivot.add(bridge);

      // Jade waist pendant
      const jadeMat = new THREE.MeshPhysicalMaterial({
        color: 0x3eb489,
        roughness: 0.18,
        clearcoat: 0.9,
      });
      jadeMat.userData.shared = false;
      privateMatsOut.push(jadeMat);
      const pendant = new THREE.Mesh(
        getSharedGeo('a_r_jade', () => new THREE.TorusGeometry(0.06, 0.018, 8, 14)),
        jadeMat
      );
      pendant.position.set(0.22, 0.11, 0.29);
      bodyPivot.add(pendant);

      // KPI Clipboard
      const board = new THREE.Mesh(
        getSharedGeo('a_r_clip', () => new RoundedBoxGeometry(0.28, 0.36, 0.036, 2, 0.012)),
        mats.white
      );
      board.position.set(0, 0.14, 0.08);
      weaponPivot.add(board);
      const clip = new THREE.Mesh(
        getSharedGeo('a_r_cliptop', () => new RoundedBoxGeometry(0.12, 0.055, 0.055, 2, 0.01)),
        mats.gold
      );
      clip.position.set(0, 0.3, 0.09);
      weaponPivot.add(clip);
      const barColors = [0xff6b6b, 0xffd43b, 0x38d9a9];
      for (let i = 0; i < 3; i++) {
        const h = 0.08 + i * 0.05;
        const bm = new THREE.MeshBasicMaterial({ color: barColors[i] });
        bm.userData.shared = false;
        privateMatsOut.push(bm);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.045, h, 0.02), bm);
        bar.position.set(-0.07 + i * 0.07, 0.04 + h * 0.5, 0.1);
        weaponPivot.add(bar);
      }

      // Feather duster in left hand
      const handle = new THREE.Mesh(
        getSharedGeo('a_r_hd', () => new THREE.CylinderGeometry(0.02, 0.022, 0.34, 8)),
        mats.bronze
      );
      handle.position.set(0, -0.34, 0.06);
      leftArm.add(handle);
      const fluff = new THREE.Mesh(
        getSharedGeo('a_r_fluff', () => new THREE.ConeGeometry(0.125, 0.27, 10)),
        mats.fur
      );
      fluff.position.set(0, -0.52, 0.06);
      fluff.rotation.x = Math.PI;
      leftArm.add(fluff);
    } else {
      // 黑士・蕭幕僚長：俐落窄翼科技官帽 + 金屬方框眼鏡 + 識別掛牌 + 發光 PPT 平板 + 雷射簡報筆
      const hatBase = new THREE.Mesh(
        getSharedGeo('a_b_base', () => new RoundedBoxGeometry(0.62, 0.19, 0.52, 3, 0.06)),
        mats.primary
      );
      hatBase.position.y = 0.29;
      headPivot.add(hatBase);

      for (const wx of [-0.46, 0.46]) {
        const wing = new THREE.Mesh(
          getSharedGeo('a_b_wing', () => new RoundedBoxGeometry(0.38, 0.055, 0.09, 2, 0.02)),
          mats.accent
        );
        wing.position.set(wx, 0.33, -0.02);
        wing.rotation.z = wx < 0 ? 0.16 : -0.16;
        wing.castShadow = true;
        headPivot.add(wing);
      }

      // Rectangular elite metal glasses
      for (const gx of [-0.135, 0.135]) {
        const frame = new THREE.Mesh(
          getSharedGeo('a_b_gframe', () => new RoundedBoxGeometry(0.18, 0.125, 0.02, 2, 0.01)),
          mats.accent
        );
        frame.position.set(gx, 0.015, 0.38);
        // hollow look via dark semi-transparent lens slightly in front
        headPivot.add(frame);
        const lm = new THREE.MeshBasicMaterial({
          color: 0x0b2230,
          transparent: true,
          opacity: 0.42,
        });
        lm.userData.shared = false;
        privateMatsOut.push(lm);
        const inner = new THREE.Mesh(
          getSharedGeo('a_b_glens', () => new THREE.PlaneGeometry(0.145, 0.09)),
          lm
        );
        inner.position.set(gx, 0.015, 0.392);
        headPivot.add(inner);
      }

      // Glowing PPT Tablet
      const tabFrame = new THREE.Mesh(
        getSharedGeo('a_b_tab', () => new RoundedBoxGeometry(0.34, 0.25, 0.036, 3, 0.016)),
        mats.darkGloss
      );
      tabFrame.position.set(0, 0.14, 0.1);
      weaponPivot.add(tabFrame);
      const tabScrMat = makeCanvasPropMat('ppt_tablet', true);
      privateMatsOut.push(tabScrMat);
      const tabScr = new THREE.Mesh(
        getSharedGeo('a_b_tabscr', () => new THREE.PlaneGeometry(0.295, 0.2)),
        tabScrMat
      );
      tabScr.position.set(0, 0, 0.02);
      tabFrame.add(tabScr);
      animHooks.glowPanels = [...(animHooks.glowPanels ?? []), tabScr];

      // Laser pointer pen in left hand
      const pen = new THREE.Mesh(
        getSharedGeo('a_b_pen', () => new THREE.CylinderGeometry(0.018, 0.018, 0.36, 8)),
        mats.darkGloss
      );
      pen.position.set(0, -0.34, 0.12);
      pen.rotation.x = Math.PI / 2.2;
      leftArm.add(pen);
      const laser = new THREE.Mesh(
        getSharedGeo('a_b_laser', () => new THREE.SphereGeometry(0.024, 8, 8)),
        mats.techGlow
      );
      laser.position.set(0, -0.38, 0.3);
      leftArm.add(laser);
    }
  } else if (piece.type === 'elephant') {
    if (isRed) {
      // 紅相・張資深顧問：玉佩包頭巾 + 白鬍 + 念珠 + 冒煙枸杞保溫杯 + 太極杖
      const turban = new THREE.Mesh(
        getSharedGeo('e_r_turb', () => new THREE.TorusGeometry(0.3, 0.135, 14, 24)),
        mats.primary
      );
      turban.rotation.x = Math.PI / 2;
      turban.position.y = 0.28;
      turban.castShadow = true;
      headPivot.add(turban);

      const cap = new THREE.Mesh(
        getSharedGeo('e_r_cap', () => new THREE.SphereGeometry(0.28, 18, 14)),
        mats.trim
      );
      cap.scale.set(1, 0.56, 1);
      cap.position.y = 0.36;
      headPivot.add(cap);

      const gemMat = new THREE.MeshPhysicalMaterial({
        color: 0x38d9a9,
        roughness: 0.14,
        clearcoat: 0.9,
      });
      gemMat.userData.shared = false;
      privateMatsOut.push(gemMat);
      const gem = new THREE.Mesh(
        getSharedGeo('e_r_gem', () => new THREE.OctahedronGeometry(0.09, 0)),
        gemMat
      );
      gem.position.set(0, 0.34, 0.34);
      headPivot.add(gem);

      // Flowing white beard
      const beard = new THREE.Mesh(
        getSharedGeo('e_beard', () => new THREE.ConeGeometry(0.22, 0.36, 14)),
        mats.white
      );
      beard.rotation.x = Math.PI;
      beard.position.set(0, -0.25, 0.28);
      headPivot.add(beard);

      // Prayer-bead necklace
      const beadGeo = getSharedGeo('e_bead', () => new THREE.SphereGeometry(0.044, 10, 8));
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const bead = new THREE.Mesh(beadGeo, mats.bronze);
        bead.position.set(Math.sin(a) * 0.26, 0.5, Math.cos(a) * 0.26);
        bodyPivot.add(bead);
      }

      // Steaming Goji thermos mug
      const thermosMat = new THREE.MeshPhysicalMaterial({
        color: 0x2f8f72,
        metalness: 0.55,
        roughness: 0.24,
        clearcoat: 0.75,
      });
      thermosMat.userData.shared = false;
      privateMatsOut.push(thermosMat);
      const mug = new THREE.Mesh(
        getSharedGeo('e_r_mug', () => new THREE.CylinderGeometry(0.125, 0.115, 0.34, 18)),
        thermosMat
      );
      mug.position.set(0, 0.14, 0.08);
      weaponPivot.add(mug);
      const lid = new THREE.Mesh(
        getSharedGeo('e_r_lid', () => new THREE.CylinderGeometry(0.132, 0.132, 0.06, 18)),
        mats.gold
      );
      lid.position.set(0, 0.32, 0.08);
      weaponPivot.add(lid);

      const steamPuffs: THREE.Mesh[] = [];
      const steamMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.7,
      });
      steamMat.userData.shared = false;
      privateMatsOut.push(steamMat);
      for (let i = 0; i < 3; i++) {
        const puff = new THREE.Mesh(
          getSharedGeo('e_steam', () => new THREE.SphereGeometry(0.055, 8, 8)),
          steamMat
        );
        puff.position.set(0, 0.38 + i * 0.14, 0.08);
        weaponPivot.add(puff);
        steamPuffs.push(puff);
      }
      animHooks.steamPuffs = steamPuffs;

      // Tai-chi cane in left hand
      const cane = new THREE.Mesh(
        getSharedGeo('e_r_cane', () => new THREE.CylinderGeometry(0.025, 0.028, 0.85, 10)),
        mats.bronze
      );
      cane.position.set(0, -0.1, 0.06);
      leftArm.add(cane);
    } else {
      // 黑象・張首席架構師：道家玉簪髮髻 + 白眉鬍 + 寬袖道袍領 + 冒煙人蔘茶壺 + 祖傳伺服器主機箱
      const bun = new THREE.Mesh(
        getSharedGeo('e_b_bun', () => new THREE.SphereGeometry(0.17, 16, 12)),
        mats.white
      );
      bun.position.set(0, 0.42, -0.04);
      headPivot.add(bun);

      const pin = new THREE.Mesh(
        getSharedGeo('e_b_pin', () => new THREE.CylinderGeometry(0.018, 0.018, 0.56, 8)),
        mats.accent
      );
      pin.rotation.z = Math.PI / 2 - 0.18;
      pin.position.set(0, 0.42, -0.04);
      headPivot.add(pin);

      const beard = new THREE.Mesh(
        getSharedGeo('e_beard', () => new THREE.ConeGeometry(0.22, 0.36, 14)),
        mats.white
      );
      beard.rotation.x = Math.PI;
      beard.position.set(0, -0.25, 0.28);
      headPivot.add(beard);

      // Steaming ceramic ginseng teapot in left hand
      const pot = new THREE.Mesh(
        getSharedGeo('e_b_pot', () => new THREE.SphereGeometry(0.135, 16, 12)),
        mats.darkGloss
      );
      pot.scale.set(1.1, 0.82, 1.1);
      pot.position.set(0, -0.27, 0.09);
      leftArm.add(pot);
      const spout = new THREE.Mesh(
        getSharedGeo('e_b_spout', () => new THREE.CylinderGeometry(0.02, 0.036, 0.16, 8)),
        mats.accent
      );
      spout.position.set(0, -0.24, 0.22);
      spout.rotation.x = 0.7;
      leftArm.add(spout);

      const steamPuffs: THREE.Mesh[] = [];
      const steamMat = new THREE.MeshBasicMaterial({
        color: 0xdff8ff,
        transparent: true,
        opacity: 0.68,
      });
      steamMat.userData.shared = false;
      privateMatsOut.push(steamMat);
      for (let i = 0; i < 3; i++) {
        const puff = new THREE.Mesh(
          getSharedGeo('e_steam', () => new THREE.SphereGeometry(0.055, 8, 8)),
          steamMat
        );
        puff.position.set(0, 0.38 + i * 0.14, 0.08);
        weaponPivot.add(puff);
        steamPuffs.push(puff);
      }
      animHooks.steamPuffs = steamPuffs;

      // Glowing "Legacy Server Box" briefcase in right hand
      const srv = new THREE.Mesh(
        getSharedGeo('e_b_srv', () => new RoundedBoxGeometry(0.36, 0.28, 0.18, 3, 0.02)),
        mats.darkGloss
      );
      srv.position.set(0, 0.12, 0.12);
      weaponPivot.add(srv);
      const ledMat = makeCanvasPropMat('server_led', true);
      privateMatsOut.push(ledMat);
      const ledFace = new THREE.Mesh(
        getSharedGeo('e_b_ledface', () => new THREE.PlaneGeometry(0.31, 0.22)),
        ledMat
      );
      ledFace.position.set(0, 0, 0.093);
      srv.add(ledFace);
      animHooks.glowPanels = [...(animHooks.glowPanels ?? []), ledFace];
    }
  } else if (piece.type === 'chariot') {
    if (isRed) {
      // 紅俥・龍業務部長：紅纓翼盔 + 古典木輪金框戰車 + 方天畫戟
      const helm = new THREE.Mesh(
        getSharedGeo(
          'c_r_helm',
          () => new THREE.SphereGeometry(0.385, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)
        ),
        mats.primary
      );
      helm.position.y = 0.09;
      helm.castShadow = true;
      headPivot.add(helm);
      const browPlate = new THREE.Mesh(
        getSharedGeo('c_r_brow', () => new RoundedBoxGeometry(0.56, 0.085, 0.085, 2, 0.02)),
        mats.gold
      );
      browPlate.position.set(0, 0.17, 0.34);
      headPivot.add(browPlate);
      for (const wx of [-0.39, 0.39]) {
        const horn = new THREE.Mesh(
          getSharedGeo('c_r_horn', () => new THREE.ConeGeometry(0.06, 0.25, 8)),
          mats.gold
        );
        horn.position.set(wx, 0.26, 0.06);
        horn.rotation.z = wx < 0 ? 0.55 : -0.55;
        headPivot.add(horn);
      }
      const plume = new THREE.Mesh(
        getSharedGeo('c_r_plume', () => new THREE.ConeGeometry(0.095, 0.4, 12)),
        mats.accent
      );
      plume.position.set(0, 0.58, -0.05);
      plume.rotation.x = -0.3;
      headPivot.add(plume);

      // Classic wooden war chariot + spoked gold wheels
      const cart = new THREE.Mesh(
        getSharedGeo('c_cart', () => new RoundedBoxGeometry(0.76, 0.22, 0.74, 3, 0.03)),
        mats.wood
      );
      cart.position.set(0, 0.2, 0.02);
      cart.castShadow = true;
      bodyPivot.add(cart);
      const bumper = new THREE.Mesh(
        getSharedGeo('c_bumper', () => new RoundedBoxGeometry(0.84, 0.24, 0.08, 3, 0.02)),
        mats.gold
      );
      bumper.position.set(0, 0.22, 0.41);
      bodyPivot.add(bumper);

      const wheels: THREE.Group[] = [];
      for (const wx of [-0.44, 0.44]) {
        const wg = new THREE.Group();
        wg.position.set(wx, 0.22, 0);
        const rim = new THREE.Mesh(
          getSharedGeo('c_w_rim', () => new THREE.TorusGeometry(0.22, 0.04, 10, 22)),
          mats.gold
        );
        rim.rotation.y = Math.PI / 2;
        wg.add(rim);
        const hub = new THREE.Mesh(
          getSharedGeo('c_w_hub', () => new THREE.CylinderGeometry(0.06, 0.06, 0.11, 12)),
          mats.bronze
        );
        hub.rotation.z = Math.PI / 2;
        wg.add(hub);
        for (let s = 0; s < 3; s++) {
          const sp = new THREE.Mesh(
            getSharedGeo('c_w_sp', () => new THREE.BoxGeometry(0.03, 0.42, 0.036)),
            mats.wood
          );
          sp.rotation.x = (s * Math.PI) / 3;
          wg.add(sp);
        }
        bodyPivot.add(wg);
        wheels.push(wg);
      }
      animHooks.wheels = wheels;

      // Crescent halberd
      const pole = new THREE.Mesh(
        getSharedGeo('c_pole', () => new THREE.CylinderGeometry(0.028, 0.034, 1.24, 10)),
        mats.dark
      );
      pole.position.set(0, 0.34, 0.16);
      pole.rotation.x = 0.72;
      weaponPivot.add(pole);
      const blade = new THREE.Mesh(
        getSharedGeo('c_r_blade', () => new THREE.ConeGeometry(0.078, 0.3, 6)),
        mats.gold
      );
      blade.position.set(0, 0.85, 0.63);
      blade.rotation.x = 0.72;
      weaponPivot.add(blade);
      const crescent = new THREE.Mesh(
        getSharedGeo('c_r_cresc', () => new THREE.TorusGeometry(0.115, 0.022, 8, 14, Math.PI * 1.1)),
        mats.accent
      );
      crescent.position.set(0, 0.72, 0.56);
      crescent.rotation.y = Math.PI / 2;
      weaponPivot.add(crescent);
    } else {
      // 黑車・韓衝鋒營運長：護目戰盔 + 霓虹青光圈推進戰車 + 科技能量長槍
      const helm = new THREE.Mesh(
        getSharedGeo(
          'c_r_helm',
          () => new THREE.SphereGeometry(0.385, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)
        ),
        mats.darkGloss
      );
      helm.position.y = 0.09;
      headPivot.add(helm);

      const visor = new THREE.Mesh(
        getSharedGeo('c_b_visor', () => new RoundedBoxGeometry(0.62, 0.13, 0.12, 3, 0.04)),
        mats.techGlow
      );
      visor.position.set(0, 0.16, 0.34);
      headPivot.add(visor);

      const mohawk = new THREE.Mesh(
        getSharedGeo('c_b_crest', () => new RoundedBoxGeometry(0.08, 0.24, 0.44, 3, 0.03)),
        mats.accent
      );
      mohawk.position.set(0, 0.48, -0.02);
      headPivot.add(mohawk);

      // Sleek cyber chariot + glowing cyan hover-wheels
      const cart = new THREE.Mesh(
        getSharedGeo('c_cart', () => new RoundedBoxGeometry(0.76, 0.22, 0.74, 3, 0.03)),
        mats.darkGloss
      );
      cart.position.set(0, 0.2, 0.02);
      cart.castShadow = true;
      bodyPivot.add(cart);
      const bumper = new THREE.Mesh(
        getSharedGeo('c_bumper', () => new RoundedBoxGeometry(0.84, 0.24, 0.08, 3, 0.02)),
        mats.accent
      );
      bumper.position.set(0, 0.22, 0.41);
      bodyPivot.add(bumper);

      const wheels: THREE.Group[] = [];
      for (const wx of [-0.44, 0.44]) {
        const wg = new THREE.Group();
        wg.position.set(wx, 0.22, 0);
        const rim = new THREE.Mesh(
          getSharedGeo('c_w_rim', () => new THREE.TorusGeometry(0.22, 0.04, 10, 22)),
          mats.techGlow
        );
        rim.rotation.y = Math.PI / 2;
        wg.add(rim);
        const hub = new THREE.Mesh(
          getSharedGeo('c_w_hub', () => new THREE.CylinderGeometry(0.09, 0.09, 0.1, 16)),
          mats.darkGloss
        );
        hub.rotation.z = Math.PI / 2;
        wg.add(hub);
        bodyPivot.add(wg);
        wheels.push(wg);
      }
      animHooks.wheels = wheels;

      // Energy Lance
      const pole = new THREE.Mesh(
        getSharedGeo('c_pole', () => new THREE.CylinderGeometry(0.028, 0.034, 1.24, 10)),
        mats.darkGloss
      );
      pole.position.set(0, 0.34, 0.16);
      pole.rotation.x = 0.72;
      weaponPivot.add(pole);
      const tip = new THREE.Mesh(
        getSharedGeo('c_b_tip', () => new THREE.ConeGeometry(0.082, 0.38, 4)),
        mats.techGlow
      );
      tip.position.set(0, 0.87, 0.65);
      tip.rotation.x = 0.72;
      weaponPivot.add(tip);
    }
  } else if (piece.type === 'horse') {
    if (isRed) {
      // 紅傌・陳跨部 PM：絨毛馬耳兜帽 + 鬃毛 + 耳麥 + 鑄鐵不沾黑鍋 + 彩色便利貼
      const hood = new THREE.Mesh(
        getSharedGeo(
          'h_hood',
          () => new THREE.SphereGeometry(0.385, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)
        ),
        mats.primary
      );
      hood.position.y = 0.1;
      headPivot.add(hood);

      for (const ex of [-0.21, 0.21]) {
        const ear = new THREE.Mesh(
          getSharedGeo('h_ear', () => new THREE.ConeGeometry(0.085, 0.27, 10)),
          mats.primary
        );
        ear.position.set(ex, 0.45, -0.02);
        ear.rotation.z = ex < 0 ? 0.28 : -0.28;
        headPivot.add(ear);
        const innerEar = new THREE.Mesh(
          getSharedGeo('h_iear', () => new THREE.ConeGeometry(0.046, 0.16, 8)),
          mats.accent
        );
        innerEar.position.set(ex, 0.43, 0.03);
        innerEar.rotation.z = ex < 0 ? 0.28 : -0.28;
        headPivot.add(innerEar);
      }

      for (let i = 0; i < 4; i++) {
        const tuft = new THREE.Mesh(
          getSharedGeo('h_tuft', () => new THREE.ConeGeometry(0.068, 0.18, 8)),
          mats.gold
        );
        tuft.position.set(0, 0.46 - i * 0.06, 0.08 - i * 0.14);
        tuft.rotation.x = -0.6 - i * 0.2;
        headPivot.add(tuft);
      }

      // PM boom headset
      const earCup = new THREE.Mesh(
        getSharedGeo('h_cup', () => new THREE.CylinderGeometry(0.09, 0.09, 0.06, 14)),
        mats.darkGloss
      );
      earCup.rotation.z = Math.PI / 2;
      earCup.position.set(-0.4, -0.02, 0.02);
      headPivot.add(earCup);
      const boom = new THREE.Mesh(
        getSharedGeo('h_boom', () => new THREE.BoxGeometry(0.024, 0.024, 0.26)),
        mats.dark
      );
      boom.position.set(-0.34, -0.08, 0.16);
      boom.rotation.y = 0.55;
      headPivot.add(boom);

      // Cast-iron frying pan ("黑鍋")
      const handle = new THREE.Mesh(
        getSharedGeo('h_pan_h', () => new THREE.CylinderGeometry(0.028, 0.03, 0.34, 10)),
        mats.bronze
      );
      handle.position.set(0, 0.12, 0.06);
      handle.rotation.x = Math.PI / 2;
      weaponPivot.add(handle);
      const pan = new THREE.Mesh(
        getSharedGeo('h_pan_b', () => new THREE.CylinderGeometry(0.24, 0.21, 0.075, 22)),
        mats.darkGloss
      );
      pan.position.set(0, 0.12, 0.34);
      pan.rotation.x = Math.PI / 2;
      pan.castShadow = true;
      weaponPivot.add(pan);

      // Sticky notes stack
      const colors = [0xffd43b, 0xff8787, 0x74c0fc];
      for (let i = 0; i < 3; i++) {
        const sm = new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.7 });
        sm.userData.shared = false;
        privateMatsOut.push(sm);
        const note = new THREE.Mesh(
          getSharedGeo('h_note', () => new THREE.BoxGeometry(0.18, 0.18, 0.025)),
          sm
        );
        note.position.set(0, -0.26 + i * 0.015, 0.06 + i * 0.022);
        note.rotation.z = (i - 1) * 0.18;
        leftArm.add(note);
      }
    } else {
      // 黑馬・周產品總監：俐落馬尾戰帽 + 單片 AR 鏡片 + 黑鍋盾牌 + 「臨時改規格」白板
      const cap = new THREE.Mesh(
        getSharedGeo(
          'h_hood',
          () => new THREE.SphereGeometry(0.385, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56)
        ),
        mats.darkGloss
      );
      cap.position.y = 0.1;
      headPivot.add(cap);

      // Sleek ponytail sweeping back
      const tail = new THREE.Mesh(
        getSharedGeo('h_b_tail', () => new THREE.ConeGeometry(0.12, 0.42, 10)),
        mats.accent
      );
      tail.position.set(0, 0.28, -0.44);
      tail.rotation.x = -1.05;
      headPivot.add(tail);

      // Single AR monocle lens on right eye
      const arMat = new THREE.MeshStandardMaterial({
        color: 0x45e0f0,
        emissive: 0x00c2d6,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.58,
        roughness: 0.08,
      });
      arMat.userData.shared = false;
      privateMatsOut.push(arMat);
      const ar = new THREE.Mesh(
        getSharedGeo('h_b_ar', () => new RoundedBoxGeometry(0.17, 0.12, 0.025, 2, 0.015)),
        arMat
      );
      ar.position.set(0.145, 0.02, 0.39);
      headPivot.add(ar);

      // Heavy cast-iron pan shield
      const pan = new THREE.Mesh(
        getSharedGeo('h_pan_b', () => new THREE.CylinderGeometry(0.24, 0.21, 0.075, 22)),
        mats.darkGloss
      );
      pan.position.set(0, 0.14, 0.2);
      pan.rotation.x = Math.PI / 2;
      pan.castShadow = true;
      weaponPivot.add(pan);
      const rim = new THREE.Mesh(
        getSharedGeo('h_b_panrim', () => new THREE.TorusGeometry(0.24, 0.022, 8, 24)),
        mats.accent
      );
      rim.position.set(0, 0.14, 0.24);
      weaponPivot.add(rim);

      // "臨時改規格!" Whiteboard in left hand
      const wb = new THREE.Mesh(
        getSharedGeo('h_b_wb', () => new RoundedBoxGeometry(0.32, 0.22, 0.03, 2, 0.012)),
        mats.darkGloss
      );
      wb.position.set(0, -0.26, 0.1);
      leftArm.add(wb);
      const wbMat = makeCanvasPropMat('spec_board', false);
      privateMatsOut.push(wbMat);
      const wbFace = new THREE.Mesh(
        getSharedGeo('h_b_wbface', () => new THREE.PlaneGeometry(0.29, 0.19)),
        wbMat
      );
      wbFace.position.set(0, 0, 0.018);
      wb.add(wbFace);
    }
  } else if (piece.type === 'cannon') {
    if (isRed) {
      // 紅炮・林遠端工程師：工程師鴨舌帽 + 反光圓護目鏡 + 耳機 + Lathe 復古銅砲 + 引線火花
      const cap = new THREE.Mesh(
        getSharedGeo(
          'n_cap',
          () => new THREE.SphereGeometry(0.385, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5)
        ),
        mats.primary
      );
      cap.position.y = 0.11;
      headPivot.add(cap);
      const brim = new THREE.Mesh(
        getSharedGeo('n_r_brim', () => new RoundedBoxGeometry(0.52, 0.045, 0.26, 2, 0.02)),
        mats.trim
      );
      brim.position.set(0, 0.16, 0.34);
      brim.rotation.x = 0.16;
      headPivot.add(brim);

      const gLensMat = new THREE.MeshPhysicalMaterial({
        color: 0xffb703,
        emissive: 0x664000,
        emissiveIntensity: 0.35,
        metalness: 0.72,
        roughness: 0.14,
        clearcoat: 1.0,
      });
      gLensMat.userData.shared = false;
      privateMatsOut.push(gLensMat);
      for (const gx of [-0.145, 0.145]) {
        const housing = new THREE.Mesh(
          getSharedGeo('n_ghouse', () => new THREE.CylinderGeometry(0.108, 0.108, 0.075, 16)),
          mats.bronze
        );
        housing.rotation.x = Math.PI / 2;
        housing.position.set(gx, 0.2, 0.34);
        headPivot.add(housing);
        const lens = new THREE.Mesh(
          getSharedGeo('n_glens', () => new THREE.CylinderGeometry(0.082, 0.082, 0.08, 16)),
          gLensMat
        );
        lens.rotation.x = Math.PI / 2;
        lens.position.set(gx, 0.2, 0.348);
        headPivot.add(lens);
      }

      // Flared bronze mini-cannon built via LatheGeometry
      const barrelGeo = getSharedGeo('n_r_barrel', () => {
        const pts = [
          new THREE.Vector2(0.08, -0.1),
          new THREE.Vector2(0.17, -0.05),
          new THREE.Vector2(0.19, 0.08),
          new THREE.Vector2(0.155, 0.34),
          new THREE.Vector2(0.135, 0.50),
          new THREE.Vector2(0.17, 0.56),
          new THREE.Vector2(0.11, 0.56),
        ];
        return new THREE.LatheGeometry(pts, 20);
      });
      const barrel = new THREE.Mesh(barrelGeo, mats.bronze);
      barrel.rotation.x = Math.PI / 2 - 0.16;
      barrel.position.set(0, 0.12, 0.05);
      barrel.castShadow = true;
      weaponPivot.add(barrel);

      for (const bz of [0.14, 0.36]) {
        const band = new THREE.Mesh(
          getSharedGeo('n_r_band', () => new THREE.TorusGeometry(0.165, 0.024, 8, 20)),
          mats.gold
        );
        band.position.set(0, 0.1 + bz * 0.16, bz);
        weaponPivot.add(band);
      }

      const fuse = new THREE.Mesh(
        getSharedGeo('n_r_fuse', () => new THREE.CylinderGeometry(0.014, 0.014, 0.16, 6)),
        mats.white
      );
      fuse.position.set(0, 0.27, 0.04);
      fuse.rotation.x = -0.35;
      weaponPivot.add(fuse);

      const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffd43b });
      sparkMat.userData.shared = false;
      privateMatsOut.push(sparkMat);
      const spark = new THREE.Mesh(
        getSharedGeo('n_r_spark', () => new THREE.OctahedronGeometry(0.08, 0)),
        sparkMat
      );
      spark.position.set(0, 0.36, 0.01);
      weaponPivot.add(spark);
      animHooks.fuseSpark = spark;
    } else {
      // 黑包・陳資安砲手：連帽兜帽 + 發光青色護目鏡 + 三螢幕天線背包 + 電磁狙擊砲
      const hood = new THREE.Mesh(
        getSharedGeo(
          'n_cap',
          () => new THREE.SphereGeometry(0.385, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5)
        ),
        mats.darkGloss
      );
      hood.position.y = 0.11;
      headPivot.add(hood);

      const goggleStrip = new THREE.Mesh(
        getSharedGeo('n_b_gog', () => new RoundedBoxGeometry(0.56, 0.145, 0.12, 3, 0.045)),
        mats.techGlow
      );
      goggleStrip.position.set(0, 0.18, 0.34);
      headPivot.add(goggleStrip);

      // Antenna server backpack
      const pack = new THREE.Mesh(
        getSharedGeo('n_b_pack', () => new RoundedBoxGeometry(0.42, 0.38, 0.22, 3, 0.03)),
        mats.darkGloss
      );
      pack.position.set(0, 0.36, -0.35);
      pack.castShadow = true;
      bodyPivot.add(pack);
      const ant = new THREE.Mesh(
        getSharedGeo('n_b_ant', () => new THREE.CylinderGeometry(0.014, 0.014, 0.36, 8)),
        mats.accent
      );
      ant.position.set(0.14, 0.66, -0.35);
      bodyPivot.add(ant);
      const antTip = new THREE.Mesh(
        getSharedGeo('n_b_anttip', () => new THREE.SphereGeometry(0.032, 8, 8)),
        mats.techGlow
      );
      antTip.position.set(0.14, 0.85, -0.35);
      bodyPivot.add(antTip);

      // Futuristic electromagnetic rail-cannon
      const body = new THREE.Mesh(
        getSharedGeo('n_b_rail', () => new RoundedBoxGeometry(0.24, 0.2, 0.72, 3, 0.035)),
        mats.darkGloss
      );
      body.position.set(0, 0.14, 0.32);
      body.rotation.x = -0.1;
      body.castShadow = true;
      weaponPivot.add(body);

      const chargeRings: THREE.Mesh[] = [];
      for (const bz of [0.22, 0.44, 0.66]) {
        const ring = new THREE.Mesh(
          getSharedGeo('n_b_cring', () => new THREE.TorusGeometry(0.135, 0.02, 8, 20)),
          mats.techGlow
        );
        ring.position.set(0, 0.14 + (bz - 0.32) * 0.1, bz);
        weaponPivot.add(ring);
        chargeRings.push(ring);
      }
      animHooks.chargeRings = chargeRings;
    }
  } else {
    // Lv.1 Soldier (兵 / 卒)
    if (isRed) {
      // 紅兵・小王實習生：刺蝟髮型 + 飄動紅金頭帶 + 3D 藍汗滴 + 背後長槍 + 火漆「離職信」 + 冰美式
      const spikeGeo = getSharedGeo('s_r_spike', () => new THREE.ConeGeometry(0.115, 0.28, 8));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const sp = new THREE.Mesh(spikeGeo, mats.hair);
        sp.position.set(Math.sin(a) * 0.22, 0.35, Math.cos(a) * 0.2);
        sp.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
        headPivot.add(sp);
      }

      const band = new THREE.Mesh(
        getSharedGeo('s_band', () => new THREE.TorusGeometry(0.37, 0.048, 10, 24)),
        mats.accent
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.2;
      headPivot.add(band);

      const tails = new THREE.Group();
      tails.position.set(0, 0.2, -0.39);
      for (const tx of [-0.055, 0.055]) {
        const rib = new THREE.Mesh(
          getSharedGeo('s_rib', () => new RoundedBoxGeometry(0.072, 0.3, 0.025, 2, 0.008)),
          mats.accent
        );
        rib.position.set(tx, -0.1, -0.06);
        rib.rotation.x = 0.45;
        rib.rotation.z = tx < 0 ? 0.2 : -0.2;
        tails.add(rib);
      }
      headPivot.add(tails);
      animHooks.headbandTails = tails;

      // Iced coffee cup in left hand
      const coffeeMat = new THREE.MeshStandardMaterial({ color: 0x7b4f2f, roughness: 0.55 });
      coffeeMat.userData.shared = false;
      privateMatsOut.push(coffeeMat);
      const cup = new THREE.Mesh(
        getSharedGeo('s_r_cup', () => new THREE.CylinderGeometry(0.09, 0.068, 0.22, 14)),
        coffeeMat
      );
      cup.position.set(0, -0.26, 0.06);
      leftArm.add(cup);
      const lidMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.65,
        roughness: 0.1,
        clearcoat: 1.0,
      });
      lidMat.userData.shared = false;
      privateMatsOut.push(lidMat);
      const domeLid = new THREE.Mesh(
        getSharedGeo('s_r_lid', () => new THREE.SphereGeometry(0.092, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5)),
        lidMat
      );
      domeLid.position.set(0, -0.15, 0.06);
      leftArm.add(domeLid);
      const straw = new THREE.Mesh(
        getSharedGeo('s_r_straw', () => new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6)),
        mats.accent
      );
      straw.position.set(0.02, -0.09, 0.06);
      straw.rotation.z = -0.18;
      leftArm.add(straw);

      // Resignation Letter ("離職信") with red wax seal
      const letter = new THREE.Mesh(
        getSharedGeo('s_letter', () => new RoundedBoxGeometry(0.32, 0.21, 0.032, 2, 0.01)),
        mats.white
      );
      letter.position.set(0, 0.12, 0.1);
      weaponPivot.add(letter);
      const lMat = makeCanvasPropMat('resign_red', false);
      privateMatsOut.push(lMat);
      const lFace = new THREE.Mesh(
        getSharedGeo('s_lface', () => new THREE.PlaneGeometry(0.295, 0.185)),
        lMat
      );
      lFace.position.set(0, 0, 0.018);
      letter.add(lFace);
    } else {
      // 黑卒・阿強工讀生：反戴工讀生鴨舌帽 + 飄動青色頭帶 + 3D 藍汗滴 + 背後長槍 + 勞動部申訴書 + 能量飲料罐
      const cap = new THREE.Mesh(
        getSharedGeo(
          'n_cap',
          () => new THREE.SphereGeometry(0.385, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5)
        ),
        mats.darkGloss
      );
      cap.position.y = 0.11;
      headPivot.add(cap);
      // Backward brim!
      const brim = new THREE.Mesh(
        getSharedGeo('s_b_brim', () => new RoundedBoxGeometry(0.46, 0.042, 0.24, 2, 0.018)),
        mats.accent
      );
      brim.position.set(0, 0.16, -0.35);
      brim.rotation.x = -0.18;
      headPivot.add(brim);

      const band = new THREE.Mesh(
        getSharedGeo('s_band', () => new THREE.TorusGeometry(0.37, 0.048, 10, 24)),
        mats.techGlow
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = 0.18;
      headPivot.add(band);

      const tails = new THREE.Group();
      tails.position.set(0, 0.18, -0.39);
      for (const tx of [-0.055, 0.055]) {
        const rib = new THREE.Mesh(
          getSharedGeo('s_rib', () => new RoundedBoxGeometry(0.072, 0.3, 0.025, 2, 0.008)),
          mats.techGlow
        );
        rib.position.set(tx, -0.1, -0.06);
        rib.rotation.x = 0.45;
        rib.rotation.z = tx < 0 ? 0.2 : -0.2;
        tails.add(rib);
      }
      headPivot.add(tails);
      animHooks.headbandTails = tails;

      // Energy drink can in left hand
      const can = new THREE.Mesh(
        getSharedGeo('s_b_can', () => new THREE.CylinderGeometry(0.078, 0.078, 0.24, 14)),
        mats.techGlow
      );
      can.position.set(0, -0.26, 0.06);
      leftArm.add(can);
      const canTop = new THREE.Mesh(
        getSharedGeo('s_b_cantop', () => new THREE.CylinderGeometry(0.07, 0.076, 0.03, 14)),
        mats.white
      );
      canTop.position.set(0, -0.13, 0.06);
      leftArm.add(canTop);

      // Labor Complaint Letter ("勞動申訴書")
      const letter = new THREE.Mesh(
        getSharedGeo('s_letter', () => new RoundedBoxGeometry(0.32, 0.21, 0.032, 2, 0.01)),
        mats.white
      );
      letter.position.set(0, 0.12, 0.1);
      weaponPivot.add(letter);
      const lMat = makeCanvasPropMat('resign_black', false);
      privateMatsOut.push(lMat);
      const lFace = new THREE.Mesh(
        getSharedGeo('s_lface', () => new THREE.PlaneGeometry(0.295, 0.185)),
        lMat
      );
      lFace.position.set(0, 0, 0.018);
      letter.add(lFace);
    }

    // Shared blue cartoon sweat-drop & mini spear strapped on back
    const sweatMat = new THREE.MeshPhysicalMaterial({
      color: 0x5cc8ff,
      roughness: 0.1,
      clearcoat: 1.0,
    });
    sweatMat.userData.shared = false;
    privateMatsOut.push(sweatMat);
    const sweat = new THREE.Mesh(
      getSharedGeo('s_sweat', () => new THREE.ConeGeometry(0.038, 0.1, 10)),
      sweatMat
    );
    sweat.position.set(0.3, 0.12, 0.26);
    sweat.rotation.z = -0.35;
    headPivot.add(sweat);

    const spearShaft = new THREE.Mesh(
      getSharedGeo('s_spear_sh', () => new THREE.CylinderGeometry(0.022, 0.024, 0.96, 8)),
      mats.bronze
    );
    spearShaft.position.set(0, 0.44, -0.34);
    spearShaft.rotation.z = 0.48;
    bodyPivot.add(spearShaft);
    const spearTip = new THREE.Mesh(
      getSharedGeo('s_spear_tip', () => new THREE.ConeGeometry(0.062, 0.19, 8)),
      mats.accent
    );
    spearTip.position.set(-0.24, 0.88, -0.34);
    spearTip.rotation.z = 0.48;
    bodyPivot.add(spearTip);
  }
}
