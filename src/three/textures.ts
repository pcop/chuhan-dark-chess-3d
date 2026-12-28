import * as THREE from 'three';
import {
  PieceType,
  Side,
  TerrainTheme,
  XIANGQI_COLS,
  XIANGQI_ROWS,
} from '../game/types';
import {
  XIANGQI_BOARD_DEPTH,
  XIANGQI_BOARD_MARGIN,
  XIANGQI_BOARD_WIDTH,
  XIANGQI_TILE_SIZE,
} from './boardLayout';

export type BadgeState = 'normal' | 'selected' | 'target';

const cache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function toTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, isSrgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isSrgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export function getGroundTexture(theme: TerrainTheme): THREE.CanvasTexture {
  const key = `ground_${theme}`;
  if (cache.has(key)) return cache.get(key)!;

  const [c, ctx] = makeCanvas(512, 512);
  if (theme === 'valley') {
    ctx.fillStyle = '#537b3f';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = 1 + Math.random() * 5;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(116,162,76,0.28)' : i % 3 === 1 ? 'rgba(62,98,44,0.32)' : 'rgba(138,125,84,0.16)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (theme === 'chibi') {
    ctx.fillStyle = '#2d2424';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = 1 + Math.random() * 6;
      ctx.fillStyle =
        i % 5 === 0 ? 'rgba(92,50,38,0.28)' : i % 2 === 0 ? 'rgba(26,20,22,0.45)' : 'rgba(68,58,56,0.25)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Subtle glowing basalt fissures
    ctx.strokeStyle = 'rgba(255, 92, 24, 0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      ctx.beginPath();
      let x = Math.random() * 512;
      let y = Math.random() * 512;
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (Math.random() - 0.5) * 44;
        y += (Math.random() - 0.5) * 44;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#dde9f4';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5500; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = 1.5 + Math.random() * 6;
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(255,255,255,0.42)' : i % 3 === 1 ? 'rgba(182,208,232,0.28)' : 'rgba(150,180,210,0.18)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = toTexture(c, 5, 5, true);
  cache.set(key, tex);
  return tex;
}

export function getBumpTexture(theme: TerrainTheme): THREE.CanvasTexture {
  const key = `bump_${theme}`;
  if (cache.has(key)) return cache.get(key)!;
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3500; i++) {
    const v = Math.floor(85 + Math.random() * 110);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 4, 2 + Math.random() * 4);
  }
  const tex = toTexture(c, 6, 6, false);
  cache.set(key, tex);
  return tex;
}

export function getTileTexture(theme: TerrainTheme, alt: boolean): THREE.CanvasTexture {
  const key = `tile_${theme}_${alt ? 'a' : 'b'}`;
  if (cache.has(key)) return cache.get(key)!;

  const [c, ctx] = makeCanvas(256, 256);
  const bg =
    theme === 'valley'
      ? alt
        ? '#d7c8a6'
        : '#c9b791'
      : theme === 'chibi'
      ? alt
        ? '#685751'
        : '#554641'
      : alt
      ? '#cfdce8'
      : '#b9cbdc';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle carved border
  ctx.strokeStyle =
    theme === 'chibi' ? 'rgba(255, 130, 72, 0.25)' : theme === 'snow' ? 'rgba(110, 150, 190, 0.35)' : 'rgba(98, 82, 54, 0.3)';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 236, 236);

  // Stone speckle grain
  for (let i = 0; i < 1100; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const alpha = Math.random() * 0.14;
    ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(20,20,20,${alpha})`;
    ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }

  // Subtle crosshair corner ticks
  ctx.strokeStyle = theme === 'chibi' ? 'rgba(255,190,120,0.22)' : 'rgba(70,60,45,0.18)';
  ctx.lineWidth = 3;
  const pad = 26;
  const arm = 18;
  const corners = [
    [pad, pad, 1, 1],
    [256 - pad, pad, -1, 1],
    [pad, 256 - pad, 1, -1],
    [256 - pad, 256 - pad, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * arm);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * arm, cy);
    ctx.stroke();
  }

  const tex = toTexture(c, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(key, tex);
  return tex;
}

export function getXiangqiBoardTexture(theme: TerrainTheme): THREE.CanvasTexture {
  const key = `xiangqi_board_${theme}`;
  if (cache.has(key)) return cache.get(key)!;

  const W = 1024;
  const H = 1152;
  const [c, ctx] = makeCanvas(W, H);

  // Exact UV-to-canvas coordinate mappers matching BoxGeometry +Y / PlaneGeometry(-PI/2):
  // u = (wx + boardW/2) / boardW -> cx = u * W
  // cy = (wz + boardD/2) / boardD * H  (row 0 at top / -Z, row 9 at bottom / +Z)
  const colX = (col: number) =>
    ((XIANGQI_BOARD_MARGIN + col * XIANGQI_TILE_SIZE) / XIANGQI_BOARD_WIDTH) * W;
  const rowY = (row: number) =>
    ((XIANGQI_BOARD_MARGIN + row * XIANGQI_TILE_SIZE) / XIANGQI_BOARD_DEPTH) * H;

  const style = {
    valley: {
      bgCenter: '#ead09d',
      bgMid: '#dcb87b',
      bgEdge: '#c59858',
      grainDark: 'rgba(92, 54, 22, 0.085)',
      grainLight: 'rgba(255, 244, 214, 0.14)',
      riverWash: 'rgba(72, 138, 156, 0.12)',
      riverWave: 'rgba(54, 108, 126, 0.22)',
      line: '#3a2110',
      outerBorder: '#4c2b14',
      accent: 'rgba(135, 62, 24, 0.45)',
      text: '#38200f',
      textShadow: 'rgba(255, 242, 212, 0.55)',
    },
    chibi: {
      bgCenter: '#382826',
      bgMid: '#2a1e1e',
      bgEdge: '#1c1314',
      grainDark: 'rgba(10, 6, 8, 0.28)',
      grainLight: 'rgba(255, 118, 52, 0.07)',
      riverWash: 'rgba(255, 88, 22, 0.15)',
      riverWave: 'rgba(255, 148, 56, 0.28)',
      line: '#eab95c',
      outerBorder: '#f0c770',
      accent: 'rgba(255, 118, 48, 0.52)',
      text: '#f8cf76',
      textShadow: 'rgba(255, 78, 18, 0.55)',
    },
    snow: {
      bgCenter: '#e4f0f9',
      bgMid: '#d2e4f2',
      bgEdge: '#b7cfe3',
      grainDark: 'rgba(42, 86, 116, 0.08)',
      grainLight: 'rgba(255, 255, 255, 0.26)',
      riverWash: 'rgba(96, 174, 220, 0.18)',
      riverWave: 'rgba(255, 255, 255, 0.42)',
      line: '#1f4c68',
      outerBorder: '#193f57',
      accent: 'rgba(66, 134, 176, 0.5)',
      text: '#1b4661',
      textShadow: 'rgba(255, 255, 255, 0.65)',
    },
  }[theme];

  // Deterministic RNG so texture pattern is consistent across rebuilds
  let seed = theme === 'valley' ? 7711 : theme === 'chibi' ? 8822 : 9933;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  // Base wood / obsidian / frost gradient
  const rad = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.08, W * 0.5, H * 0.5, H * 0.68);
  rad.addColorStop(0, style.bgCenter);
  rad.addColorStop(0.65, style.bgMid);
  rad.addColorStop(1, style.bgEdge);
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, W, H);

  // Fine natural horizontal wood/stone grain lines
  for (let i = 0; i < 420; i++) {
    const y = rand() * H;
    const h = 1 + rand() * 3.2;
    ctx.fillStyle = i % 3 === 0 ? style.grainLight : style.grainDark;
    ctx.fillRect(0, y, W, h);
  }
  // Subtle organic speckle / mineral texture
  for (let i = 0; i < 2400; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const w = 2 + rand() * 8;
    const h = 1 + rand() * 2;
    ctx.fillStyle = i % 2 === 0 ? style.grainDark : style.grainLight;
    ctx.fillRect(x, y, w, h);
  }

  // Extra subtle ember veins on Chibi volcanic board
  if (theme === 'chibi') {
    ctx.strokeStyle = 'rgba(255, 92, 28, 0.14)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      let x = rand() * W;
      let y = rand() * H;
      ctx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (rand() - 0.5) * 90;
        y += (rand() - 0.5) * 90;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  const leftX = colX(0);
  const rightX = colX(XIANGQI_COLS - 1);
  const topY = rowY(0);
  const bottomY = rowY(XIANGQI_ROWS - 1);
  const riverTopY = rowY(4);
  const riverBottomY = rowY(5);
  const riverMidY = (riverTopY + riverBottomY) * 0.5;

  // Subtle Chu-Han river band wash & decorative ripples inside row 4..5
  ctx.fillStyle = style.riverWash;
  ctx.fillRect(leftX, riverTopY, rightX - leftX, riverBottomY - riverTopY);

  ctx.save();
  ctx.strokeStyle = style.riverWave;
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 14; i++) {
    const rx = leftX + 24 + ((rightX - leftX - 48) * (i + 0.5)) / 14;
    const ry = riverMidY + ((i % 2 === 0 ? -1 : 1) * (riverBottomY - riverTopY)) * 0.26;
    ctx.beginPath();
    ctx.moveTo(rx - 22, ry);
    ctx.quadraticCurveTo(rx - 10, ry - 6, rx, ry);
    ctx.quadraticCurveTo(rx + 10, ry + 6, rx + 22, ry);
    ctx.stroke();
  }
  ctx.restore();

  // Outer double ornamental frame outside the 9x10 grid
  const outerPad = 20;
  const innerPad = 10;
  ctx.strokeStyle = style.outerBorder;
  ctx.lineWidth = 7;
  ctx.strokeRect(
    leftX - outerPad,
    topY - outerPad,
    rightX - leftX + outerPad * 2,
    bottomY - topY + outerPad * 2
  );

  ctx.strokeStyle = style.accent;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(
    leftX - innerPad,
    topY - innerPad,
    rightX - leftX + innerPad * 2,
    bottomY - topY + innerPad * 2
  );

  // Decorative traditional corner brackets
  ctx.strokeStyle = style.outerBorder;
  ctx.lineWidth = 4;
  const cArm = 26;
  const corners = [
    [leftX - outerPad - 8, topY - outerPad - 8, 1, 1],
    [rightX + outerPad + 8, topY - outerPad - 8, -1, 1],
    [leftX - outerPad - 8, bottomY + outerPad + 8, 1, -1],
    [rightX + outerPad + 8, bottomY + outerPad + 8, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * cArm);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * cArm, cy);
    ctx.stroke();
  }

  // Main 9x10 Xiangqi grid lines
  ctx.strokeStyle = style.line;
  ctx.lineCap = 'square';

  // 10 horizontal lines (row 0..9)
  for (let r = 0; r < XIANGQI_ROWS; r++) {
    const y = rowY(r);
    ctx.lineWidth = r === 0 || r === XIANGQI_ROWS - 1 ? 4.6 : 3.4;
    ctx.beginPath();
    ctx.moveTo(leftX, y);
    ctx.lineTo(rightX, y);
    ctx.stroke();
  }

  // 9 vertical lines (col 0..8): edges full length, interior cols 1..7 split by Chu-Han river
  for (let col = 0; col < XIANGQI_COLS; col++) {
    const x = colX(col);
    if (col === 0 || col === XIANGQI_COLS - 1) {
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(x, topY);
      ctx.lineTo(x, bottomY);
      ctx.stroke();
    } else {
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(x, topY);
      ctx.lineTo(x, riverTopY);
      ctx.moveTo(x, riverBottomY);
      ctx.lineTo(x, bottomY);
      ctx.stroke();
    }
  }

  // 3x3 Palace diagonal X lines (Black top: col 3..5, row 0..2; Red bottom: col 3..5, row 7..9)
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  // Black palace
  ctx.moveTo(colX(3), rowY(0));
  ctx.lineTo(colX(5), rowY(2));
  ctx.moveTo(colX(5), rowY(0));
  ctx.lineTo(colX(3), rowY(2));
  // Red palace
  ctx.moveTo(colX(3), rowY(7));
  ctx.lineTo(colX(5), rowY(9));
  ctx.moveTo(colX(5), rowY(7));
  ctx.lineTo(colX(3), rowY(9));
  ctx.stroke();

  // Star-point L-shaped corner markers for cannons & soldiers
  const drawStarMarker = (row: number, col: number) => {
    const cx = colX(col);
    const cy = rowY(row);
    const gap = 9;
    const arm = 18;
    const drawLeft = col > 0;
    const drawRight = col < XIANGQI_COLS - 1;

    ctx.lineWidth = 3.2;
    ctx.beginPath();
    for (const dy of [-1, 1]) {
      if (drawLeft) {
        ctx.moveTo(cx - gap - arm, cy + dy * gap);
        ctx.lineTo(cx - gap, cy + dy * gap);
        ctx.lineTo(cx - gap, cy + dy * (gap + arm));
      }
      if (drawRight) {
        ctx.moveTo(cx + gap + arm, cy + dy * gap);
        ctx.lineTo(cx + gap, cy + dy * gap);
        ctx.lineTo(cx + gap, cy + dy * (gap + arm));
      }
    }
    ctx.stroke();
  };

  // Cannon star points
  drawStarMarker(2, 1);
  drawStarMarker(2, 7);
  drawStarMarker(7, 1);
  drawStarMarker(7, 7);

  // Soldier star points
  for (const col of [0, 2, 4, 6, 8]) {
    drawStarMarker(3, col);
    drawStarMarker(6, col);
  }

  // Chu-Han River calligraphy: 「楚 河」「漢 界」
  ctx.save();
  ctx.fillStyle = style.text;
  ctx.shadowColor = style.textShadow;
  ctx.shadowBlur = theme === 'chibi' ? 10 : 3;
  ctx.shadowOffsetY = 1.5;
  ctx.font =
    '700 66px "Noto Serif TC", "Kaiti TC", "DFKai-SB", "PingFang TC", "Microsoft JhengHei", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillText('楚', colX(1.65), riverMidY + 2);
  ctx.fillText('河', colX(2.85), riverMidY + 2);
  ctx.fillText('漢', colX(5.15), riverMidY + 2);
  ctx.fillText('界', colX(6.35), riverMidY + 2);
  ctx.restore();

  const tex = toTexture(c, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  cache.set(key, tex);
  return tex;
}

export function getRiverTexture(theme: TerrainTheme): THREE.CanvasTexture {
  const key = `river_${theme}`;
  if (cache.has(key)) return cache.get(key)!;

  const [c, ctx] = makeCanvas(256, 256);
  if (theme === 'valley') {
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, '#2c7e9b');
    g.addColorStop(0.5, '#4fb3cc');
    g.addColorStop(1, '#2c7e9b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(230,250,255,0.38)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 28; i++) {
      const y = (i / 28) * 256;
      const x = 35 + Math.random() * 186;
      ctx.beginPath();
      ctx.moveTo(x - 16, y);
      ctx.quadraticCurveTo(x, y + 6, x + 16, y);
      ctx.stroke();
    }
  } else if (theme === 'chibi') {
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, '#a82208');
    g.addColorStop(0.5, '#ff8d1a');
    g.addColorStop(1, '#a82208');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,235,120,0.48)' : 'rgba(90,18,6,0.42)';
      ctx.beginPath();
      ctx.ellipse(Math.random() * 256, Math.random() * 256, 14 + Math.random() * 22, 6 + Math.random() * 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const g = ctx.createLinearGradient(0, 0, 256, 0);
    g.addColorStop(0, '#7eb4d9');
    g.addColorStop(0.5, '#cde8fa');
    g.addColorStop(1, '#7eb4d9');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.random() * 256, Math.random() * 256);
      ctx.lineTo(Math.random() * 256, Math.random() * 256);
      ctx.stroke();
    }
  }

  const tex = toTexture(c, 1, 4, true);
  cache.set(key, tex);
  return tex;
}

export function getHiddenDiscTexture(): THREE.CanvasTexture {
  const key = 'hidden_disc';
  if (cache.has(key)) return cache.get(key)!;

  const [c, ctx] = makeCanvas(256, 256);
  const rad = ctx.createRadialGradient(128, 128, 14, 128, 128, 124);
  rad.addColorStop(0, '#62472d');
  rad.addColorStop(0.75, '#432e1d');
  rad.addColorStop(1, '#26180d');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 256, 256);

  // Gold rings
  ctx.strokeStyle = '#e5bd6c';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(229, 189, 108, 0.72)';
  ctx.beginPath();
  ctx.arc(128, 128, 92, 0, Math.PI * 2);
  ctx.stroke();

  // Embossed question mark / seal emblem
  ctx.fillStyle = '#f3d48c';
  ctx.font = 'bold 98px "Noto Serif TC", "Microsoft JhengHei", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('暗', 128, 134);

  const tex = toTexture(c, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(key, tex);
  return tex;
}

export function getOverheadBadgeTexture(
  char: string,
  side: Side,
  rank: number,
  state: BadgeState = 'normal'
): THREE.CanvasTexture {
  const key = `badge_${side}_${char}_${rank}_${state}`;
  if (cache.has(key)) return cache.get(key)!;

  const [c, ctx] = makeCanvas(256, 256);
  const cx = 128;
  const cy = 128;
  const isRed = side === 'red';

  // Soft outer drop shadow / glow halo for legibility over any terrain
  ctx.save();
  if (state === 'selected') {
    const glow = ctx.createRadialGradient(cx, cy, 62, cx, cy, 124);
    glow.addColorStop(0, 'rgba(255, 222, 89, 0.92)');
    glow.addColorStop(0.58, 'rgba(255, 198, 46, 0.55)');
    glow.addColorStop(1, 'rgba(255, 198, 46, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 124, 0, Math.PI * 2);
    ctx.fill();
  } else if (state === 'target') {
    const glow = ctx.createRadialGradient(cx, cy, 62, cx, cy, 124);
    glow.addColorStop(0, 'rgba(255, 82, 54, 0.96)');
    glow.addColorStop(0.58, 'rgba(255, 52, 32, 0.58)');
    glow.addColorStop(1, 'rgba(255, 52, 32, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, 124, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const shadow = ctx.createRadialGradient(cx, cy + 4, 72, cx, cy + 4, 118);
    shadow.addColorStop(0, 'rgba(8, 12, 18, 0.72)');
    shadow.addColorStop(1, 'rgba(8, 12, 18, 0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 118, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Outer metallic rim ring
  const outerRingColor =
    state === 'selected'
      ? '#ffd84d'
      : state === 'target'
      ? '#ff4d36'
      : isRed
      ? '#e8b64a'
      : '#56dceb';
  ctx.fillStyle = outerRingColor;
  ctx.beginPath();
  ctx.arc(cx, cy, 94, 0, Math.PI * 2);
  ctx.fill();

  // Crisp contrast inner bevel ring
  ctx.fillStyle = isRed ? '#7f1616' : '#0f2836';
  ctx.beginPath();
  ctx.arc(cx, cy, 85, 0, Math.PI * 2);
  ctx.fill();

  // Main carved medallion face
  const face = ctx.createRadialGradient(cx - 18, cy - 22, 8, cx, cy, 80);
  if (isRed) {
    face.addColorStop(0, '#fffdf7');
    face.addColorStop(0.68, '#fcf0d5');
    face.addColorStop(1, '#e8cfa0');
  } else {
    face.addColorStop(0, '#2a3d52');
    face.addColorStop(0.65, '#192636');
    face.addColorStop(1, '#0c131d');
  }
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.fill();

  // Inner double-ring Xiangqi line
  ctx.strokeStyle =
    state === 'selected'
      ? '#ff9f1a'
      : state === 'target'
      ? '#ff3b30'
      : isRed
      ? 'rgba(184, 24, 24, 0.52)'
      : 'rgba(116, 232, 248, 0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 67, 0, Math.PI * 2);
  ctx.stroke();

  // Large high-contrast Chinese character
  ctx.save();
  ctx.fillStyle = isRed ? '#b81818' : '#7ef4ff';
  ctx.font = '900 96px "Noto Serif TC", "PingFang TC", "Microsoft JhengHei", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = isRed ? 'rgba(255, 255, 255, 0.4)' : 'rgba(69, 212, 230, 0.42)';
  ctx.shadowBlur = isRed ? 2 : 8;
  ctx.fillText(char, cx, cy + 5);
  ctx.restore();

  // Circular rank pip anchored on top-right rim
  const px = 192;
  const py = 62;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(px, py, 30, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle =
    state === 'target'
      ? '#e03131'
      : state === 'selected'
      ? '#d98a00'
      : isRed
      ? '#c92a2a'
      : '#0f7a8d';
  ctx.beginPath();
  ctx.arc(px, py, 25, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px system-ui, "PingFang TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${rank}`, px, py + 2);

  const tex = toTexture(c, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(key, tex);
  return tex;
}

export function getTacticalDiscTexture(
  char: string,
  side: Side,
  rank: number
): THREE.CanvasTexture {
  const key = `tactical_${side}_${char}_${rank}`;
  if (cache.has(key)) return cache.get(key)!;

  const [c, ctx] = makeCanvas(256, 256);
  const cx = 128;
  const cy = 128;
  const isRed = side === 'red';

  const bg = ctx.createRadialGradient(cx - 24, cy - 28, 12, cx, cy, 126);
  if (isRed) {
    bg.addColorStop(0, '#fff9ec');
    bg.addColorStop(0.72, '#ecd6b0');
    bg.addColorStop(1, '#c89d60');
  } else {
    bg.addColorStop(0, '#32485f');
    bg.addColorStop(0.7, '#1b2838');
    bg.addColorStop(1, '#0e1620');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Carved double ring
  ctx.strokeStyle = isRed ? '#b31f1f' : '#58dced';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = isRed ? 'rgba(179, 31, 31, 0.5)' : 'rgba(124, 240, 255, 0.45)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 94, 0, Math.PI * 2);
  ctx.stroke();

  // Centered calligraphy character
  ctx.fillStyle = isRed ? '#b31717' : '#80f5ff';
  ctx.font = '900 124px "Noto Serif TC", "PingFang TC", "Microsoft JhengHei", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char, cx, cy - 2);

  // Small rank numeral at bottom edge
  ctx.fillStyle = isRed ? '#9e1919' : '#0f7a8d';
  roundRect(ctx, cx - 22, 190, 44, 34, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px system-ui, sans-serif';
  ctx.fillText(`${rank}`, cx, 208);

  const tex = toTexture(c, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(key, tex);
  return tex;
}

export function getArmorTexture(side: Side, type: PieceType): THREE.CanvasTexture {
  const key = `armor_${side}_${type}`;
  if (cache.has(key)) return cache.get(key)!;

  const [c, ctx] = makeCanvas(256, 256);
  const isRed = side === 'red';
  const base = isRed ? '#b82424' : '#162536';
  const dark = isRed ? '#751212' : '#0b1420';
  const trim = isRed ? '#f5c542' : '#45e0f0';
  const sash = isRed ? '#f7d574' : '#7ae7f5';

  // Rich fabric / lacquer gradient base
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, base);
  bg.addColorStop(0.55, base);
  bg.addColorStop(1, dark);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  if (isRed) {
    // Traditional golden scale-armor pattern for 霸王集團
    ctx.strokeStyle = 'rgba(244, 197, 66, 0.38)';
    ctx.lineWidth = 3;
    for (let row = 0; row < 5; row++) {
      const y = 132 + row * 24;
      const offset = row % 2 === 0 ? 0 : 16;
      for (let x = -16 + offset; x < 272; x += 32) {
        ctx.beginPath();
        ctx.arc(x, y, 16, 0, Math.PI, false);
        ctx.stroke();
      }
    }
  } else {
    // Cyber hex/circuit panel lines for 漢王科技
    ctx.strokeStyle = 'rgba(69, 224, 240, 0.32)';
    ctx.lineWidth = 2.5;
    for (let y = 136; y < 252; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    for (let x = 24; x < 256; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 128);
      ctx.lineTo(x + 12, 164);
      ctx.lineTo(x - 10, 220);
      ctx.stroke();
      ctx.fillStyle = 'rgba(90, 242, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(x + 12, 164, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Embroidered chest sash / gold braid trim
  ctx.fillStyle = trim;
  ctx.fillRect(0, 122, 256, 12);
  ctx.fillStyle = dark;
  ctx.fillRect(0, 126, 256, 4);

  // Corporate suit lapels + white shirt V + faction necktie (front centered around x=128)
  ctx.fillStyle = '#f8f9fa';
  ctx.beginPath();
  ctx.moveTo(92, 0);
  ctx.lineTo(164, 0);
  ctx.lineTo(128, 96);
  ctx.closePath();
  ctx.fill();

  // Suit lapel shading
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(76, 0);
  ctx.lineTo(94, 0);
  ctx.lineTo(128, 104);
  ctx.lineTo(96, 104);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(180, 0);
  ctx.lineTo(162, 0);
  ctx.lineTo(128, 104);
  ctx.lineTo(160, 104);
  ctx.closePath();
  ctx.fill();

  // Necktie knot + blade
  ctx.fillStyle = type === 'general' ? '#ffd43b' : sash;
  ctx.beginPath();
  ctx.moveTo(118, 6);
  ctx.lineTo(138, 6);
  ctx.lineTo(134, 24);
  ctx.lineTo(122, 24);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(122, 24);
  ctx.lineTo(134, 24);
  ctx.lineTo(140, 86);
  ctx.lineTo(128, 106);
  ctx.lineTo(116, 86);
  ctx.closePath();
  ctx.fill();

  // Miniature employee ID badge on left chest
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 166, 60, 26, 32, 4);
  ctx.fill();
  ctx.fillStyle = isRed ? '#c92a2a' : '#0f7a8d';
  ctx.fillRect(166, 60, 26, 8);
  ctx.fillStyle = '#adb5bd';
  ctx.fillRect(171, 74, 16, 3);
  ctx.fillRect(171, 80, 12, 3);

  const tex = toTexture(c, 1, 1, true);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(key, tex);
  return tex;
}

export function getNameplateTexture(char: string, side: Side, rank: number): THREE.CanvasTexture {
  const key = `plate_${side}_${char}_${rank}`;
  if (cache.has(key)) return cache.get(key)!;

  const [c, ctx] = makeCanvas(256, 160);
  // Rich ivory/obsidian backing for super fast reading
  ctx.fillStyle = side === 'red' ? '#fff7e8' : '#1b2430';
  roundRect(ctx, 8, 8, 240, 144, 26);
  ctx.fill();

  // Border
  ctx.lineWidth = 10;
  ctx.strokeStyle = side === 'red' ? '#c92a2a' : '#2fb6c8';
  roundRect(ctx, 8, 8, 240, 144, 26);
  ctx.stroke();

  // Inner gold trim
  ctx.lineWidth = 3;
  ctx.strokeStyle = side === 'red' ? '#f2c14e' : '#7ae7f5';
  roundRect(ctx, 18, 18, 220, 124, 18);
  ctx.stroke();

  // Large crisp Chinese character
  ctx.fillStyle = side === 'red' ? '#b81d1d' : '#7ceef8';
  ctx.font = '900 100px "Noto Serif TC", "PingFang TC", "Microsoft JhengHei", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char, 114, 84);

  // Rank badge pill on right side
  ctx.fillStyle = side === 'red' ? '#c92a2a' : '#168d9e';
  roundRect(ctx, 182, 28, 46, 46, 14);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`${rank}`, 205, 53);

  const tex = toTexture(c, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(key, tex);
  return tex;
}

export function getSignTexture(text: string, bgColor: string, textColor: string): THREE.CanvasTexture {
  const key = `sign_${text}_${bgColor}`;
  if (cache.has(key)) return cache.get(key)!;

  const [c, ctx] = makeCanvas(256, 96);
  ctx.fillStyle = bgColor;
  roundRect(ctx, 4, 4, 248, 88, 14);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#f2cf7e';
  roundRect(ctx, 4, 4, 248, 88, 14);
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.font = 'bold 38px "PingFang TC", "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 50);

  const tex = toTexture(c, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cache.set(key, tex);
  return tex;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
