import * as THREE from 'three';
import {
  BOARD_COLS,
  BOARD_ROWS,
  GameVariant,
  Side,
  TerrainTheme,
  XIANGQI_COLS,
  XIANGQI_ROWS,
} from '../game/types';
import {
  BOARD_DEPTH,
  BOARD_WIDTH,
  boardToWorld,
  getTerrainHeight,
  TILE_GAP,
  TILE_SIZE,
  XIANGQI_BOARD_DEPTH,
  XIANGQI_BOARD_WIDTH,
  XIANGQI_TILE_SIZE,
} from './boardLayout';
import {
  getBumpTexture,
  getGroundTexture,
  getRiverTexture,
  getSignTexture,
  getTileTexture,
  getXiangqiBoardTexture,
} from './textures';

export interface TerrainRig {
  root: THREE.Group;
  tiles: THREE.Mesh[][];
  skyColor: THREE.Color;
  fogColor: THREE.Color;
  fogDensity: number;
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

export function buildTerrain(
  theme: TerrainTheme,
  variant: GameVariant = 'dark'
): TerrainRig {
  const isXiangqi = variant === 'xiangqi';
  const root = new THREE.Group();
  root.name = `terrain_${theme}_${variant}`;

  const rng = seededRand(
    (theme === 'valley' ? 101 : theme === 'chibi' ? 202 : 303) +
      (isXiangqi ? 1000 : 0)
  );
  const riverTex = getRiverTexture(theme);

  // Theme colors & atmosphere
  const palette = {
    valley: {
      sky: new THREE.Color('#8ec5e8'),
      fog: new THREE.Color('#b8daf0'),
      fogDensity: isXiangqi ? 0.01 : 0.015,
      hemiSky: 0xdff2ff,
      hemiGround: 0x4d6b34,
      hemiInt: 0.85,
      sunColor: 0xfff5de,
      sunInt: 1.9,
      sunPos: [14, 24, 16] as [number, number, number],
      rockColor: 0x7e837a,
      leafColor: 0x3b7c3e,
      leafAlt: 0x5ca148,
      particleColor: 0xfff4b2,
      particleSize: 0.12,
      breakWood: 0x7b5230,
      awningRed: 0xc93b3b,
      awningBlack: 0x22697d,
    },
    chibi: {
      sky: new THREE.Color('#2c1614'),
      fog: new THREE.Color('#4d1f18'),
      fogDensity: isXiangqi ? 0.013 : 0.02,
      hemiSky: 0xff9257,
      hemiGround: 0x241212,
      hemiInt: 0.74,
      sunColor: 0xffb17a,
      sunInt: 1.72,
      sunPos: [-12, 18, 12] as [number, number, number],
      rockColor: 0x3b2f2f,
      leafColor: 0x4a2924,
      leafAlt: 0x291a19,
      particleColor: 0xff7b29,
      particleSize: 0.16,
      breakWood: 0x46302a,
      awningRed: 0x992626,
      awningBlack: 0x1e4a5e,
    },
    snow: {
      sky: new THREE.Color('#c2daee'),
      fog: new THREE.Color('#d4e6f5'),
      fogDensity: isXiangqi ? 0.012 : 0.018,
      hemiSky: 0xeaf4ff,
      hemiGround: 0x6f8ea8,
      hemiInt: 0.95,
      sunColor: 0xf4f9ff,
      sunInt: 1.75,
      sunPos: [16, 22, 14] as [number, number, number],
      rockColor: 0x6e7f91,
      leafColor: 0x2f5a5c,
      leafAlt: 0xdcebf7,
      particleColor: 0xffffff,
      particleSize: 0.15,
      breakWood: 0x5c4a3c,
      awningRed: 0xb83838,
      awningBlack: 0x265c78,
    },
  }[theme];

  // Lighting
  const hemi = new THREE.HemisphereLight(
    palette.hemiSky,
    palette.hemiGround,
    palette.hemiInt
  );
  root.add(hemi);

  const sun = new THREE.DirectionalLight(palette.sunColor, palette.sunInt);
  sun.position.set(...palette.sunPos);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 70;
  const sBounds = isXiangqi ? 20 : 18;
  sun.shadow.camera.left = -sBounds;
  sun.shadow.camera.right = sBounds;
  sun.shadow.camera.top = sBounds;
  sun.shadow.camera.bottom = -sBounds;
  sun.shadow.bias = -0.0005;
  root.add(sun);

  // Subtle rim light for chibi silhouette pop
  const rim = new THREE.DirectionalLight(
    theme === 'chibi' ? 0xff5a1f : theme === 'snow' ? 0x99d6ff : 0xffe4b5,
    0.55
  );
  rim.position.set(-14, 9, -14);
  root.add(rim);

  // Extra lava glow lights for Chibi
  const lavaLights: THREE.PointLight[] = [];
  if (theme === 'chibi') {
    if (isXiangqi) {
      for (const x of [-10, 0, 10]) {
        const pl = new THREE.PointLight(0xff5e1a, 4.5, 18, 1.5);
        pl.position.set(x, 1.35, 0);
        root.add(pl);
        lavaLights.push(pl);
      }
    } else {
      for (const z of [-6, 0, 6]) {
        const pl = new THREE.PointLight(0xff5e1a, 4.5, 16, 1.5);
        pl.position.set(0, 1.2, z);
        root.add(pl);
        lavaLights.push(pl);
      }
    }
  }

  // Sky gradient dome
  const skyGeo = new THREE.SphereGeometry(isXiangqi ? 95 : 72, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: {
        value:
          theme === 'valley'
            ? new THREE.Color('#3e89c9')
            : theme === 'chibi'
            ? new THREE.Color('#190a0d')
            : new THREE.Color('#6a98c4'),
      },
      bottomColor: {
        value:
          theme === 'valley'
            ? new THREE.Color('#d8eef9')
            : theme === 'chibi'
            ? new THREE.Color('#8a2b14')
            : new THREE.Color('#e8f3fc'),
      },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        float t = clamp(pow(max(h, 0.0), 0.65), 0.0, 1.0);
        gl_FragColor = vec4(mix(bottomColor, topColor, t), 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyDome);

  // Displaced Terrain Mesh with vertex colors
  const terrainSizeX = isXiangqi ? 64 : 58;
  const terrainSizeZ = isXiangqi ? 60 : 48;
  const segX = isXiangqi ? 104 : 96;
  const segZ = isXiangqi ? 96 : 80;
  const groundGeo = new THREE.PlaneGeometry(terrainSizeX, terrainSizeZ, segX, segZ);
  groundGeo.rotateX(-Math.PI / 2);

  const posAttr = groundGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cTmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = getTerrainHeight(x, z, theme, variant);
    posAttr.setY(i, y);

    const isRiverBank = isXiangqi
      ? Math.abs(z) < 1.35 && Math.abs(x) > XIANGQI_BOARD_WIDTH * 0.46
      : Math.abs(x) < 1.2;

    if (theme === 'valley') {
      if (isRiverBank) {
        cTmp.setHex(0x8e7c58); // riverbank sand/soil
      } else if (y > 1.8) {
        cTmp.setHex(0x767c6b); // rocky ridge
      } else if (y > 0.65) {
        cTmp.setHex(0x5d8442); // hillside grass
      } else {
        cTmp.setHex(0x6da150); // meadow
      }
    } else if (theme === 'chibi') {
      if (isRiverBank) {
        cTmp.setHex(0x6e2a14); // heated bank
      } else if (y > 2.2) {
        cTmp.setHex(0x4b3b3b); // basalt peak
      } else {
        cTmp.setHex(0x2a2022); // volcanic ash
      }
    } else {
      if (isRiverBank) {
        cTmp.setHex(0x9ab8cf); // frosted edge
      } else if (y > 2.0) {
        cTmp.setHex(0x879cb0); // exposed slate
      } else {
        cTmp.setHex(0xf2f7fc); // crisp snow
      }
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  groundGeo.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({
    map: getGroundTexture(theme),
    bumpMap: getBumpTexture(theme),
    bumpScale: theme === 'chibi' ? 0.14 : 0.08,
    vertexColors: true,
    roughness: theme === 'snow' ? 0.62 : 0.88,
    metalness: 0.04,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  root.add(groundMesh);

  // River material shared between variants
  const riverMat = new THREE.MeshStandardMaterial({
    map: riverTex,
    roughness: theme === 'snow' ? 0.18 : 0.35,
    metalness: theme === 'snow' ? 0.3 : 0.1,
    emissive: theme === 'chibi' ? new THREE.Color(0xff4a0a) : new THREE.Color(0x000000),
    emissiveIntensity: theme === 'chibi' ? 0.85 : 0,
    transparent: theme === 'valley' || theme === 'snow',
    opacity: theme === 'valley' ? 0.86 : 0.92,
  });

  const tiles: THREE.Mesh[][] = [];

  if (isXiangqi) {
    // === Standard Xiangqi (9x10) Central 3D River along Z = 0 ===
    const riverGeo = new THREE.PlaneGeometry(1.9, 60, 1, 36);
    riverGeo.rotateX(-Math.PI / 2);
    riverGeo.rotateY(Math.PI / 2); // now runs along X at Z = 0, preserving UV bank & flow direction
    const rPos = riverGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < rPos.count; i++) {
      const rx = rPos.getX(i);
      const underBoard = Math.abs(rx) < XIANGQI_BOARD_WIDTH * 0.5;
      rPos.setY(
        i,
        underBoard
          ? -0.24
          : getTerrainHeight(rx, 0, theme, 'xiangqi') + 0.17
      );
    }
    riverGeo.computeVertexNormals();
    const riverMesh = new THREE.Mesh(riverGeo, riverMat);
    root.add(riverMesh);

    // Ancient Wooden Bridges flanking left & right edges of the 9x10 board over the z = 0 river
    for (const bx of [-7.28, 7.28]) {
      const bridge = createBridge(theme, palette.breakWood);
      bridge.rotation.y = Math.PI / 2;
      const by = Math.max(0.05, getTerrainHeight(bx, 0, theme, 'xiangqi') + 0.34);
      bridge.position.set(bx, by, 0);
      root.add(bridge);
    }

    // Sculpted 3D Xiangqi Wooden / Obsidian / Frost Board Pedestal & Tabletop
    const boardGroup = new THREE.Group();
    const sideColor =
      theme === 'chibi' ? 0x30201e : theme === 'snow' ? 0x6f8799 : 0x5e4124;
    const rimColor =
      theme === 'chibi' ? 0x452d28 : theme === 'snow' ? 0x8099ad : 0x734e2a;
    const claspColor =
      theme === 'chibi' ? 0xf0b84f : theme === 'snow' ? 0xb8dcf2 : 0xd9a84c;

    const slabSideMat = new THREE.MeshStandardMaterial({
      color: sideColor,
      roughness: 0.72,
      metalness: 0.1,
    });
    const boardTopMat = new THREE.MeshStandardMaterial({
      map: getXiangqiBoardTexture(theme),
      roughness: theme === 'snow' ? 0.52 : 0.64,
      metalness: theme === 'chibi' ? 0.12 : 0.05,
    });

    // Main tabletop slab: centered at y = 0, height = 0.36 -> top surface at exact y = +0.18
    const slabGeo = new THREE.BoxGeometry(
      XIANGQI_BOARD_WIDTH,
      0.36,
      XIANGQI_BOARD_DEPTH
    );
    const slabMesh = new THREE.Mesh(slabGeo, [
      slabSideMat,
      slabSideMat,
      boardTopMat,
      slabSideMat,
      slabSideMat,
      slabSideMat,
    ]);
    slabMesh.position.set(0, 0, 0);
    slabMesh.receiveShadow = true;
    slabMesh.castShadow = true;
    boardGroup.add(slabMesh);

    // Lower recessed plinth base anchoring the table to the terrain
    const plinthGeo = new THREE.BoxGeometry(
      XIANGQI_BOARD_WIDTH - 0.42,
      0.26,
      XIANGQI_BOARD_DEPTH - 0.42
    );
    const plinthMesh = new THREE.Mesh(plinthGeo, slabSideMat);
    plinthMesh.position.set(0, -0.25, 0);
    plinthMesh.receiveShadow = true;
    plinthMesh.castShadow = true;
    boardGroup.add(plinthMesh);

    // Carved outer molding rim (stays strictly within ±6.48 in X and ±7.17 in Z)
    const rimMat = new THREE.MeshStandardMaterial({
      color: rimColor,
      roughness: 0.65,
      metalness: 0.12,
    });
    const rimThick = 0.18;
    const rimH = 0.38;
    const rimY = 0.015; // top at +0.205, delicate 2.5cm frame lip
    const outerW = XIANGQI_BOARD_WIDTH + rimThick * 2; // 12.96
    const outerD = XIANGQI_BOARD_DEPTH + rimThick * 2; // 14.34

    const nRim = new THREE.Mesh(new THREE.BoxGeometry(outerW, rimH, rimThick), rimMat);
    nRim.position.set(0, rimY, -outerD * 0.5 + rimThick * 0.5);
    nRim.receiveShadow = true;
    nRim.castShadow = true;
    boardGroup.add(nRim);

    const sRim = new THREE.Mesh(new THREE.BoxGeometry(outerW, rimH, rimThick), rimMat);
    sRim.position.set(0, rimY, outerD * 0.5 - rimThick * 0.5);
    sRim.receiveShadow = true;
    sRim.castShadow = true;
    boardGroup.add(sRim);

    const wRim = new THREE.Mesh(new THREE.BoxGeometry(rimThick, rimH, outerD), rimMat);
    wRim.position.set(-outerW * 0.5 + rimThick * 0.5, rimY, 0);
    wRim.receiveShadow = true;
    wRim.castShadow = true;
    boardGroup.add(wRim);

    const eRim = new THREE.Mesh(new THREE.BoxGeometry(rimThick, rimH, outerD), rimMat);
    eRim.position.set(outerW * 0.5 - rimThick * 0.5, rimY, 0);
    eRim.receiveShadow = true;
    eRim.castShadow = true;
    boardGroup.add(eRim);

    // 4 metallic decorative corner clasps
    const claspMat = new THREE.MeshStandardMaterial({
      color: claspColor,
      roughness: 0.32,
      metalness: 0.65,
    });
    const claspGeo = new THREE.BoxGeometry(0.32, 0.41, 0.32);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const clasp = new THREE.Mesh(claspGeo, claspMat);
        clasp.position.set(
          sx * (outerW * 0.5 - 0.08),
          rimY + 0.01,
          sz * (outerD * 0.5 - 0.08)
        );
        clasp.castShadow = true;
        boardGroup.add(clasp);
      }
    }

    root.add(boardGroup);

    // 90 invisible raycastable intersection hit targets (visible: true + opacity: 0!)
    const hitGeo = new THREE.BoxGeometry(
      XIANGQI_TILE_SIZE * 0.96,
      0.06,
      XIANGQI_TILE_SIZE * 0.96
    );
    const hitMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    for (let r = 0; r < XIANGQI_ROWS; r++) {
      const rowArr: THREE.Mesh[] = [];
      for (let c = 0; c < XIANGQI_COLS; c++) {
        const wPos = boardToWorld(r, c, theme, 'xiangqi');
        const tile = new THREE.Mesh(hitGeo, hitMat);
        tile.position.set(wPos.x, wPos.y + 0.02, wPos.z);
        tile.receiveShadow = false;
        tile.castShadow = false;
        tile.userData = { kind: 'tile', row: r, col: c };
        root.add(tile);
        rowArr.push(tile);
      }
      tiles.push(rowArr);
    }
  } else {
    // === Original Dark Chess (4x8) Central River, Bridges, Frame & 32 Paver Tiles ===
    const riverGeo = new THREE.PlaneGeometry(1.75, 44, 1, 24);
    riverGeo.rotateX(-Math.PI / 2);
    const rPos = riverGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < rPos.count; i++) {
      const z = rPos.getZ(i);
      rPos.setY(
        i,
        getTerrainHeight(0, z, theme, 'dark') +
          (Math.abs(z) < BOARD_DEPTH * 0.52 ? 0.04 : 0.14)
      );
    }
    riverGeo.computeVertexNormals();
    const riverMesh = new THREE.Mesh(riverGeo, riverMat);
    root.add(riverMesh);

    // Bridges flanking the playable board over the river
    for (const bz of [-BOARD_DEPTH * 0.5 - 1.25, BOARD_DEPTH * 0.5 + 1.25]) {
      const bridge = createBridge(theme, palette.breakWood);
      bridge.position.set(0, getTerrainHeight(0, bz, theme, 'dark') + 0.18, bz);
      root.add(bridge);
    }

    // Board Wooden/Stone Perimeter Frame
    const frameGroup = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({
      color: theme === 'chibi' ? 0x3a2a26 : theme === 'snow' ? 0x7b8f9e : 0x6b5033,
      roughness: 0.78,
      metalness: 0.08,
    });
    const fThickness = 0.36;
    const fHeight = 0.24;
    const fW = BOARD_WIDTH + 0.78;
    const fD = BOARD_DEPTH + 0.78;

    const northBar = new THREE.Mesh(
      new THREE.BoxGeometry(fW, fHeight, fThickness),
      frameMat
    );
    northBar.position.set(0, 0.06, -fD * 0.5 + fThickness * 0.5);
    northBar.receiveShadow = true;
    northBar.castShadow = true;
    frameGroup.add(northBar);

    const southBar = new THREE.Mesh(
      new THREE.BoxGeometry(fW, fHeight, fThickness),
      frameMat
    );
    southBar.position.set(0, 0.06, fD * 0.5 - fThickness * 0.5);
    southBar.receiveShadow = true;
    southBar.castShadow = true;
    frameGroup.add(southBar);

    const westBar = new THREE.Mesh(
      new THREE.BoxGeometry(fThickness, fHeight, fD),
      frameMat
    );
    westBar.position.set(-fW * 0.5 + fThickness * 0.5, 0.06, 0);
    westBar.receiveShadow = true;
    westBar.castShadow = true;
    frameGroup.add(westBar);

    const eastBar = new THREE.Mesh(
      new THREE.BoxGeometry(fThickness, fHeight, fD),
      frameMat
    );
    eastBar.position.set(fW * 0.5 - fThickness * 0.5, 0.06, 0);
    eastBar.receiveShadow = true;
    eastBar.castShadow = true;
    frameGroup.add(eastBar);
    root.add(frameGroup);

    // 32 Beveled Stone Paver Tiles conformed to terrain height
    const tileGeo = new THREE.BoxGeometry(
      TILE_SIZE - TILE_GAP,
      0.16,
      TILE_SIZE - TILE_GAP
    );
    const matA = new THREE.MeshStandardMaterial({
      map: getTileTexture(theme, true),
      roughness: 0.72,
      metalness: 0.06,
    });
    const matB = new THREE.MeshStandardMaterial({
      map: getTileTexture(theme, false),
      roughness: 0.72,
      metalness: 0.06,
    });

    for (let r = 0; r < BOARD_ROWS; r++) {
      const rowArr: THREE.Mesh[] = [];
      for (let c = 0; c < BOARD_COLS; c++) {
        const x = (c - (BOARD_COLS - 1) * 0.5) * TILE_SIZE;
        const z = (r - (BOARD_ROWS - 1) * 0.5) * TILE_SIZE;
        const y = getTerrainHeight(x, z, theme, 'dark') + 0.08;
        const tile = new THREE.Mesh(tileGeo, (r + c) % 2 === 0 ? matA : matB);
        tile.position.set(x, y, z);
        tile.receiveShadow = true;
        tile.castShadow = false;
        tile.userData = { kind: 'tile', row: r, col: c };
        root.add(tile);
        rowArr.push(tile);
      }
      tiles.push(rowArr);
    }
  }

  // Cozy Off-Duty Break Areas (Left = Red, Right = Black)
  root.add(
    createBreakArea('red', theme, palette.breakWood, palette.awningRed, variant)
  );
  root.add(
    createBreakArea('black', theme, palette.breakWood, palette.awningBlack, variant)
  );

  // Decorative Environment Props (boulders, trees, war tents, banners)
  const flags: THREE.Mesh[] = [];
  const propSpots = isXiangqi
    ? [
        // Back scenic ridge pushed well behind Black's back rank (z < -9.2)
        ...Array.from({ length: 18 }, (_, i) => {
          const angle = (i / 17) * Math.PI;
          const rx = Math.cos(angle) * (15.5 + rng() * 6.5);
          const rz = -Math.sin(angle) * (6.2 + rng() * 5.2) - 9.0;
          return { x: rx, z: rz };
        }),
        // Outer flanks behind break areas (|x| > 12.2, keeping z = 0 river clear)
        { x: -13.8, z: -4.2 },
        { x: -14.2, z: -7.5 },
        { x: -13.6, z: 3.8 },
        { x: -13.2, z: 7.4 },
        { x: 13.8, z: -4.0 },
        { x: 14.2, z: -7.4 },
        { x: 13.6, z: 3.9 },
        { x: 13.2, z: 7.2 },
        { x: -5.2, z: -9.8 },
        { x: 5.2, z: -9.8 },
        { x: -1.8, z: -10.8 },
        { x: 2.0, z: -10.6 },
      ]
    : [
        // Back scenic ridge
        ...Array.from({ length: 18 }, (_, i) => {
          const angle = (i / 17) * Math.PI;
          const rx = Math.cos(angle) * (13 + rng() * 6);
          const rz = -Math.sin(angle) * (7.5 + rng() * 5.5) - 2.2;
          return { x: rx, z: rz };
        }),
        // Outer flanks behind break areas
        { x: -13.2, z: -2.2 },
        { x: -13.5, z: 2.5 },
        { x: -12.4, z: 5.8 },
        { x: 13.2, z: -2.0 },
        { x: 13.5, z: 2.6 },
        { x: 12.6, z: 5.6 },
        { x: -6.5, z: -6.2 },
        { x: 6.5, z: -6.4 },
        { x: -3.2, z: -7.1 },
        { x: 3.4, z: -7.0 },
      ];

  for (let i = 0; i < propSpots.length; i++) {
    const { x, z } = propSpots[i];
    if (isXiangqi) {
      // Keep the z = 0 river channel and playable board / break areas clear
      if (Math.abs(z) < 2.2) continue;
      if (Math.abs(x) < 11.6 && Math.abs(z) < 8.7) continue;
    } else {
      if (Math.abs(x) < 1.8) continue; // keep river clear
    }

    const y = getTerrainHeight(x, z, theme, variant);
    const roll = rng();

    if (roll < 0.48) {
      const tree = createTree(
        theme,
        palette.leafColor,
        palette.leafAlt,
        0.8 + rng() * 0.7
      );
      tree.position.set(x, y - 0.05, z);
      tree.rotation.y = rng() * Math.PI * 2;
      root.add(tree);
    } else if (roll < 0.82) {
      const rock = createBoulder(palette.rockColor, 0.6 + rng() * 0.9, theme);
      rock.position.set(x, y + 0.15, z);
      rock.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.4);
      root.add(rock);
    } else {
      const bannerSide: Side = x < 0 ? 'red' : 'black';
      const { group: bGroup, flag } = createBanner(bannerSide);
      bGroup.position.set(x, y, z);
      root.add(bGroup);
      flags.push(flag);
    }
  }

  // Two cute War Tents framing the back corners
  const tentX = isXiangqi ? 8.8 : 7.6;
  const tentZ = isXiangqi ? -9.6 : -6.2;

  const redTent = createTent('red');
  redTent.position.set(-tentX, getTerrainHeight(-tentX, tentZ, theme, variant), tentZ);
  redTent.rotation.y = 0.42;
  root.add(redTent);

  const blackTent = createTent('black');
  blackTent.position.set(tentX, getTerrainHeight(tentX, tentZ, theme, variant), tentZ);
  blackTent.rotation.y = -0.42;
  root.add(blackTent);

  // Theme Ambient Particle System (leaves/pollen, embers, snowflakes)
  const pCount = theme === 'valley' ? 95 : 150;
  const pSpanX = isXiangqi ? 32 : 28;
  const pSpanZ = isXiangqi ? 26 : 18;
  const pPositions = new Float32Array(pCount * 3);
  const pSpeeds = new Float32Array(pCount);
  for (let i = 0; i < pCount; i++) {
    pPositions[i * 3] = (rng() - 0.5) * pSpanX;
    pPositions[i * 3 + 1] = rng() * 10 + 0.4;
    pPositions[i * 3 + 2] = (rng() - 0.5) * pSpanZ;
    pSpeeds[i] = 0.5 + rng() * 0.9;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
  const pMat = new THREE.PointsMaterial({
    color: palette.particleColor,
    size: palette.particleSize,
    transparent: true,
    opacity: theme === 'chibi' ? 0.92 : 0.78,
    depthWrite: false,
    blending: theme === 'chibi' ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const particles = new THREE.Points(pGeo, pMat);
  root.add(particles);

  function update(dt: number, elapsed: number): void {
    // Animate river flow
    riverTex.offset.y -= dt * (theme === 'chibi' ? 0.22 : theme === 'snow' ? 0.03 : 0.16);

    // Subtle banner sway
    for (let i = 0; i < flags.length; i++) {
      flags[i].rotation.y = Math.sin(elapsed * 2.6 + i * 1.1) * 0.18;
    }

    // Flicker lava lights
    if (theme === 'chibi') {
      for (let i = 0; i < lavaLights.length; i++) {
        lavaLights[i].intensity = 4.2 + Math.sin(elapsed * 5.2 + i * 1.8) * 1.1;
      }
    }

    // Drift particles
    const pos = pGeo.attributes.position as THREE.BufferAttribute;
    const halfSpanX = pSpanX * 0.5;
    for (let i = 0; i < pCount; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const sp = pSpeeds[i];

      if (theme === 'chibi') {
        y += dt * sp * 1.8;
        x += Math.sin(elapsed * 1.8 + i) * dt * 0.35;
        if (y > 10.5) {
          y = 0.2;
          x = (Math.random() - 0.5) * (pSpanX - 2);
        }
      } else if (theme === 'snow') {
        y -= dt * sp * 1.25;
        x += Math.sin(elapsed * 0.9 + i * 0.7) * dt * 0.5;
        z += Math.cos(elapsed * 0.6 + i) * dt * 0.25;
        if (y < 0.1) {
          y = 10.5;
          x = (Math.random() - 0.5) * pSpanX;
        }
      } else {
        // Gentle golden pollen / drifting breeze
        x += dt * sp * 0.55;
        y += Math.sin(elapsed * 1.4 + i) * dt * 0.28;
        if (x > halfSpanX) x = -halfSpanX;
      }

      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
  }

  function dispose(): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        if (!disposedGeos.has(obj.geometry)) {
          obj.geometry.dispose();
          disposedGeos.add(obj.geometry);
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!disposedMats.has(m)) {
            m.dispose();
            disposedMats.add(m);
          }
        }
      }
    });
  }

  return {
    root,
    tiles,
    skyColor: palette.sky,
    fogColor: palette.fog,
    fogDensity: palette.fogDensity,
    update,
    dispose,
  };
}

function createBridge(theme: TerrainTheme, woodHex: number): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: theme === 'snow' ? 0x9ab0c4 : woodHex,
    roughness: 0.82,
  });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 1.3), mat);
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  for (const rz of [-0.6, 0.6]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 0.1), mat);
    rail.position.set(0, 0.36, rz);
    g.add(rail);
    for (const rx of [-1.0, 0, 1.0]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.11), mat);
      post.position.set(rx, 0.2, rz);
      g.add(post);
    }
  }
  return g;
}

function createBreakArea(
  side: Side,
  theme: TerrainTheme,
  woodHex: number,
  awningHex: number,
  variant: GameVariant = 'dark'
): THREE.Group {
  const g = new THREE.Group();
  const isXiangqi = variant === 'xiangqi';
  const xCenter = isXiangqi
    ? side === 'red'
      ? -9.58
      : 9.58
    : side === 'red'
    ? -9.25
    : 9.25;
  const yBase = isXiangqi
    ? 0.22
    : getTerrainHeight(xCenter, 0, theme, 'dark');

  // Cozy wooden deck platform for captured chibis ("已下班摸魚區")
  const deckW = isXiangqi ? 3.0 : 3.2;
  const deckGeo = new THREE.BoxGeometry(deckW, 0.14, 8.2);
  const deckMat = new THREE.MeshStandardMaterial({
    color: woodHex,
    roughness: 0.85,
  });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.set(xCenter, yBase + 0.02, 0);
  deck.receiveShadow = true;
  deck.castShadow = true;
  g.add(deck);

  // Pier stilts in Xiangqi mode so the terrace spans neatly above the z = 0 stream
  if (isXiangqi) {
    const stiltGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.9, 8);
    for (const sx of [-1.2, 1.2]) {
      for (const sz of [-3.6, -1.3, 1.3, 3.6]) {
        const stilt = new THREE.Mesh(stiltGeo, deckMat);
        stilt.position.set(xCenter + sx, yBase - 0.42, sz);
        stilt.castShadow = true;
        g.add(stilt);
      }
    }
  }

  // Colored rug/mat accent
  const rugGeo = new THREE.BoxGeometry(isXiangqi ? 2.68 : 2.85, 0.04, 7.6);
  const rugMat = new THREE.MeshStandardMaterial({
    color: side === 'red' ? 0x8f2d2d : 0x1c596b,
    roughness: 0.92,
  });
  const rug = new THREE.Mesh(rugGeo, rugMat);
  rug.position.set(xCenter, yBase + 0.1, 0);
  rug.receiveShadow = true;
  g.add(rug);

  // Little Signpost facing the camera
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.85 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.5, 8), poleMat);
  pole.position.set(xCenter, yBase + 0.78, -4.35);
  pole.castShadow = true;
  g.add(pole);

  const label = side === 'red' ? '紅方下班區' : '黑方下班區';
  const signTex = getSignTexture(
    label,
    side === 'red' ? '#6e1c1c' : '#133e4d',
    '#fff2d1'
  );
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    roughness: 0.5,
  });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.78, 0.1), signMat);
  signBoard.position.set(xCenter, yBase + 1.52, -4.35);
  signBoard.castShadow = true;
  g.add(signBoard);

  // Mini parasol awning on outer edge
  const umbOffset = side === 'red' ? -1.35 : 1.35;
  const umbZ = isXiangqi ? 3.0 : 2.6;
  const umbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 8), poleMat);
  umbPole.position.set(xCenter + umbOffset, yBase + 1.15, umbZ);
  umbPole.castShadow = true;
  g.add(umbPole);

  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(1.45, 0.65, 8),
    new THREE.MeshStandardMaterial({ color: awningHex, roughness: 0.65 })
  );
  canopy.position.set(xCenter + umbOffset, yBase + 2.35, umbZ);
  canopy.castShadow = true;
  g.add(canopy);

  return g;
}

function createTree(
  theme: TerrainTheme,
  leafHex: number,
  leafAltHex: number,
  scale: number
): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: theme === 'chibi' ? 0x2a1b18 : 0x5c3d28,
    roughness: 0.9,
  });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.1, 7), trunkMat);
  trunk.position.y = 0.55;
  trunk.castShadow = true;
  g.add(trunk);

  if (theme === 'chibi') {
    // Scorched twisted volcanic tree
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 0.9, 6), trunkMat);
    branch.position.set(0.24, 1.05, 0);
    branch.rotation.z = -0.65;
    branch.castShadow = true;
    g.add(branch);
  } else if (theme === 'snow') {
    // Layered snowy pine
    const pineMat = new THREE.MeshStandardMaterial({ color: leafHex, roughness: 0.85 });
    const snowMat = new THREE.MeshStandardMaterial({ color: leafAltHex, roughness: 0.65 });
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.88 - i * 0.2, 0.95, 7), pineMat);
      cone.position.y = 1.05 + i * 0.62;
      cone.castShadow = true;
      g.add(cone);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.76 - i * 0.18, 0.42, 7), snowMat);
      cap.position.y = 1.32 + i * 0.62;
      g.add(cap);
    }
  } else {
    // Lush stylized valley tree
    const lMat1 = new THREE.MeshStandardMaterial({ color: leafHex, roughness: 0.78 });
    const lMat2 = new THREE.MeshStandardMaterial({ color: leafAltHex, roughness: 0.78 });
    const puff1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), lMat1);
    puff1.position.set(0, 1.45, 0);
    puff1.castShadow = true;
    g.add(puff1);
    const puff2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), lMat2);
    puff2.position.set(0.32, 1.85, 0.15);
    puff2.castShadow = true;
    g.add(puff2);
  }

  g.scale.setScalar(scale);
  return g;
}

function createBoulder(colorHex: number, scale: number, theme: TerrainTheme): THREE.Mesh {
  const geo = new THREE.DodecahedronGeometry(0.65, 0);
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: theme === 'snow' ? 0.7 : 0.92,
    flatShading: true,
  });
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(scale * 1.15, scale * 0.75, scale);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function createBanner(side: Side): { group: THREE.Group; flag: THREE.Mesh } {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.06, 2.8, 7),
    new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.8 })
  );
  pole.position.y = 1.4;
  pole.castShadow = true;
  group.add(pole);

  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 1.15, 0.04),
    new THREE.MeshStandardMaterial({
      color: side === 'red' ? 0xc92c2c : 0x1c758a,
      roughness: 0.7,
    })
  );
  flag.position.set(0.48, 2.15, 0);
  flag.castShadow = true;
  group.add(flag);

  return { group, flag };
}

function createTent(side: Side): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 1.45, 1.35, 8),
    new THREE.MeshStandardMaterial({
      color: side === 'red' ? 0xd9c2a3 : 0xb8c5cf,
      roughness: 0.85,
    })
  );
  body.position.y = 0.68;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(1.58, 0.95, 8),
    new THREE.MeshStandardMaterial({
      color: side === 'red' ? 0xb52b2b : 0x1c596b,
      roughness: 0.72,
    })
  );
  roof.position.y = 1.78;
  roof.castShadow = true;
  g.add(roof);

  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xf2c14e, metalness: 0.65, roughness: 0.3 })
  );
  finial.position.y = 2.32;
  g.add(finial);
  return g;
}
