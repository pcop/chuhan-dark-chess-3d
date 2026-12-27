import * as THREE from 'three';
import { PieceType, Side } from '../../game/types';
import { ExpressionState } from './types';

const cache = new Map<string, THREE.CanvasTexture>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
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

function drawSparkleStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.22, y - r * 0.22, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.22, y + r * 0.22, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.22, y + r * 0.22, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.22, y - r * 0.22, x, y - r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawNendoroidEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  isRed: boolean,
  opts: {
    side: 'left' | 'right';
    pupilScale?: number;
    slant?: number;
    lookOffsetX?: number;
    intense?: boolean;
  }
) {
  const ox = opts.lookOffsetX ?? 0;
  const pupilScale = opts.pupilScale ?? 1;

  ctx.save();
  ctx.translate(cx, cy);
  if (opts.slant) ctx.rotate(opts.slant);

  // Soft upper sclera shadow arc
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.98, ry * 0.94, 0, 0, Math.PI * 2);
  ctx.fill();

  // Clip iris inside sclera
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.92, ry * 0.88, 0, 0, Math.PI * 2);
  ctx.clip();

  // Rich anime iris vertical gradient
  const irisGrad = ctx.createLinearGradient(0, -ry, 0, ry);
  if (isRed) {
    irisGrad.addColorStop(0, '#3a1410');
    irisGrad.addColorStop(0.45, opts.intense ? '#c92a2a' : '#8e2a1e');
    irisGrad.addColorStop(0.82, '#e86f3a');
    irisGrad.addColorStop(1, '#ffd070');
  } else {
    irisGrad.addColorStop(0, '#0d1b2a');
    irisGrad.addColorStop(0.45, opts.intense ? '#00a6c7' : '#1b5f7a');
    irisGrad.addColorStop(0.82, '#45d4e6');
    irisGrad.addColorStop(1, '#aef7ff');
  }
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.ellipse(ox, 2, rx * 0.78 * pupilScale, ry * 0.86 * pupilScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Deep central pupil
  ctx.fillStyle = isRed ? '#240b08' : '#08121c';
  ctx.beginPath();
  ctx.ellipse(ox, -2, rx * 0.36 * pupilScale, ry * 0.42 * pupilScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bright lower crescent rim light
  ctx.fillStyle = isRed ? 'rgba(255, 224, 130, 0.72)' : 'rgba(176, 250, 255, 0.78)';
  ctx.beginPath();
  ctx.ellipse(ox, ry * 0.42, rx * 0.5 * pupilScale, ry * 0.24 * pupilScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Upper dark eyelid ambient shadow
  const lidShadow = ctx.createLinearGradient(0, -ry, 0, -ry * 0.1);
  lidShadow.addColorStop(0, 'rgba(38, 18, 22, 0.55)');
  lidShadow.addColorStop(1, 'rgba(38, 18, 22, 0)');
  ctx.fillStyle = lidShadow;
  ctx.fillRect(-rx, -ry, rx * 2, ry);

  ctx.restore();

  // Thick glossy curved upper eyelash (signature Nendoroid look)
  ctx.strokeStyle = isRed ? '#2c1412' : '#111622';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const wingDir = opts.side === 'left' ? -1 : 1;
  ctx.moveTo(-rx * 0.96, -ry * 0.12);
  ctx.quadraticCurveTo(0, -ry * 1.18, rx * 0.96, -ry * 0.12);
  ctx.stroke();

  // Outer wing flick
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(wingDir * rx * 0.85, -ry * 0.28);
  ctx.lineTo(wingDir * rx * 1.12, -ry * 0.52);
  ctx.stroke();

  // Subtle lower lash line
  ctx.strokeStyle = 'rgba(42, 24, 24, 0.42)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 4, rx * 0.72, Math.PI * 0.22, Math.PI * 0.78);
  ctx.stroke();

  // Dual specular highlights
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-rx * 0.28 + ox * 0.4, -ry * 0.34, rx * 0.24, ry * 0.2, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(rx * 0.26 + ox * 0.4, ry * 0.26, rx * 0.11, 0, Math.PI * 2);
  ctx.fill();

  if (opts.intense) {
    drawSparkleStar(ctx, ox + rx * 0.12, -ry * 0.1, rx * 0.24, 'rgba(255,255,255,0.9)');
  }

  ctx.restore();
}

function drawBlush(ctx: CanvasRenderingContext2D, strength = 1) {
  for (const cx of [118, 394]) {
    const g = ctx.createRadialGradient(cx, 316, 6, cx, 316, 56);
    g.addColorStop(0, `rgba(255, 118, 146, ${0.58 * strength})`);
    g.addColorStop(0.55, `rgba(255, 142, 168, ${0.28 * strength})`);
    g.addColorStop(1, 'rgba(255, 142, 168, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, 316, 56, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cute diagonal anime blush ticks
    ctx.strokeStyle = `rgba(235, 86, 116, ${0.42 * strength})`;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * 16 - 4, 309);
      ctx.lineTo(cx + i * 16 + 4, 323);
      ctx.stroke();
    }
  }
}

function drawBrow(
  ctx: CanvasRenderingContext2D,
  side: 'left' | 'right',
  y: number,
  angle: number,
  color: string,
  thickness = 12
) {
  const cx = side === 'left' ? 164 : 348;
  ctx.save();
  ctx.translate(cx, y);
  ctx.rotate(side === 'left' ? angle : -angle);
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-36, 4);
  ctx.quadraticCurveTo(0, -10, 36, 4);
  ctx.stroke();
  ctx.restore();
}

function drawEyebags(ctx: CanvasRenderingContext2D) {
  ctx.save();
  for (const cx of [164, 348]) {
    ctx.strokeStyle = 'rgba(102, 76, 134, 0.52)';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, 250, 44, Math.PI * 0.22, Math.PI * 0.78);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(102, 76, 134, 0.26)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, 264, 38, Math.PI * 0.26, Math.PI * 0.74);
    ctx.stroke();
  }
  ctx.restore();
}

export function getFaceTexture(
  side: Side,
  type: PieceType,
  expression: ExpressionState
): THREE.CanvasTexture {
  const key = `face_${side}_${type}_${expression}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  const isRed = side === 'red';
  const browColor =
    type === 'elephant'
      ? '#dce3ea'
      : isRed
      ? '#3d2219'
      : '#1a202c';

  const leftEyeX = 162;
  const rightEyeX = 350;
  const eyeY = 248;

  if (expression === 'happy') {
    drawBlush(ctx, 1.25);
    // Joyful curved '^ ^' eyes
    ctx.strokeStyle = isRed ? '#2c1412' : '#111622';
    ctx.lineWidth = 17;
    ctx.lineCap = 'round';
    for (const ex of [leftEyeX, rightEyeX]) {
      ctx.beginPath();
      ctx.arc(ex, eyeY + 26, 48, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    drawSparkleStar(ctx, 108, 198, 22, '#ffd43b');
    drawSparkleStar(ctx, 404, 198, 22, '#ffd43b');
    drawBrow(ctx, 'left', 162, -0.18, browColor, 11);
    drawBrow(ctx, 'right', 162, -0.18, browColor, 11);

    // Big cheerful open laugh mouth
    ctx.fillStyle = '#a82a38';
    ctx.beginPath();
    ctx.arc(256, 342, 48, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff99a8';
    ctx.beginPath();
    ctx.ellipse(256, 378, 26, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4a181e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(256, 342, 48, 0, Math.PI);
    ctx.closePath();
    ctx.stroke();
  } else if (expression === 'sleepy') {
    drawBlush(ctx, 0.9);
    if (type === 'soldier') drawEyebags(ctx);
    // Closed relaxed 'u u' dozing eyes
    ctx.strokeStyle = isRed ? '#38201c' : '#162030';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    for (const ex of [leftEyeX, rightEyeX]) {
      ctx.beginPath();
      ctx.arc(ex, eyeY - 6, 44, Math.PI * 0.16, Math.PI * 0.84);
      ctx.stroke();
    }
    drawBrow(ctx, 'left', 186, -0.1, browColor, 10);
    drawBrow(ctx, 'right', 186, -0.1, browColor, 10);

    // Peaceful sleepy 'o' / tiny smile
    ctx.fillStyle = '#d46a79';
    ctx.beginPath();
    ctx.ellipse(256, 358, 16, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4d2026';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Cute tiny snot/zzz bubble shimmer on right cheek
    ctx.fillStyle = 'rgba(180, 232, 255, 0.72)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(286, 344, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'shocked') {
    // Pale cold sweat tint near top
    const pale = ctx.createLinearGradient(0, 40, 0, 200);
    pale.addColorStop(0, 'rgba(130, 175, 230, 0.42)');
    pale.addColorStop(1, 'rgba(130, 175, 230, 0)');
    ctx.fillStyle = pale;
    ctx.fillRect(0, 0, 512, 210);

    // Wide panicked eyes with tiny pupils!
    for (const [ex, s] of [
      [leftEyeX, 'left'],
      [rightEyeX, 'right'],
    ] as const) {
      drawNendoroidEye(ctx, ex, eyeY, 54, 62, isRed, {
        side: s,
        pupilScale: 0.46,
      });
    }
    drawBrow(ctx, 'left', 152, -0.32, browColor, 12);
    drawBrow(ctx, 'right', 152, -0.32, browColor, 12);

    // Vertical comic dread lines on forehead
    ctx.strokeStyle = 'rgba(72, 92, 148, 0.52)';
    ctx.lineWidth = 6;
    for (const lx of [102, 122, 390, 410]) {
      ctx.beginPath();
      ctx.moveTo(lx, 112);
      ctx.lineTo(lx, 176);
      ctx.stroke();
    }

    // Wide shouting oval mouth
    ctx.fillStyle = '#8e2030';
    ctx.beginPath();
    ctx.ellipse(256, 366, 38, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#381216';
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(230, 326, 52, 16);
  } else if (expression === 'attack') {
    drawBlush(ctx, 0.65);
    if (type === 'soldier') drawEyebags(ctx);
    for (const [ex, s] of [
      [leftEyeX, 'left'],
      [rightEyeX, 'right'],
    ] as const) {
      drawNendoroidEye(ctx, ex, eyeY, 52, 54, isRed, {
        side: s,
        slant: s === 'left' ? 0.14 : -0.14,
        pupilScale: 0.88,
        intense: true,
      });
    }
    drawBrow(ctx, 'left', 178, 0.36, browColor, 15);
    drawBrow(ctx, 'right', 178, 0.36, browColor, 15);

    // Fierce battle-cry mouth
    ctx.fillStyle = '#9b2232';
    roundRect(ctx, 212, 336, 88, 52, 22);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, 224, 340, 64, 15, 6);
    ctx.fill();
    ctx.strokeStyle = '#381216';
    ctx.lineWidth = 7;
    roundRect(ctx, 212, 336, 88, 52, 22);
    ctx.stroke();
  } else {
    // 'normal' — distinct charming Nendoroid expression per archetype
    drawBlush(ctx, type === 'soldier' ? 0.55 : 0.95);
    if (type === 'soldier') drawEyebags(ctx);

    if (type === 'elephant') {
      // Benevolent elder smiling '^ ^' squinting eyes
      ctx.strokeStyle = isRed ? '#341e18' : '#182433';
      ctx.lineWidth = 15;
      ctx.lineCap = 'round';
      for (const ex of [leftEyeX, rightEyeX]) {
        ctx.beginPath();
        ctx.arc(ex, eyeY + 18, 44, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      drawBrow(ctx, 'left', 172, -0.06, browColor, 15);
      drawBrow(ctx, 'right', 172, -0.06, browColor, 15);
    } else {
      const lookX = type === 'horse' ? 9 : 0;
      const slantL =
        type === 'general' ? 0.08 : type === 'chariot' ? 0.12 : type === 'soldier' ? -0.14 : 0;
      const slantR =
        type === 'general' ? -0.08 : type === 'chariot' ? -0.12 : type === 'soldier' ? 0.14 : 0;

      drawNendoroidEye(ctx, leftEyeX, eyeY, 50, 56, isRed, {
        side: 'left',
        slant: slantL,
        lookOffsetX: lookX,
        intense: type === 'cannon' || type === 'general',
      });
      drawNendoroidEye(ctx, rightEyeX, eyeY, 50, 56, isRed, {
        side: 'right',
        slant: slantR,
        lookOffsetX: lookX,
        intense: type === 'cannon' || type === 'general',
      });

      if (type === 'general') {
        drawBrow(ctx, 'left', 176, 0.24, browColor, 14);
        drawBrow(ctx, 'right', 176, 0.10, browColor, 14);
      } else if (type === 'chariot') {
        drawBrow(ctx, 'left', 176, 0.30, browColor, 15);
        drawBrow(ctx, 'right', 176, 0.30, browColor, 15);
      } else if (type === 'soldier') {
        drawBrow(ctx, 'left', 180, -0.28, browColor, 12);
        drawBrow(ctx, 'right', 180, -0.28, browColor, 12);
      } else if (type === 'horse') {
        drawBrow(ctx, 'left', 174, 0.20, browColor, 12);
        drawBrow(ctx, 'right', 166, -0.14, browColor, 12);
      } else {
        drawBrow(ctx, 'left', 176, 0.08, browColor, 12);
        drawBrow(ctx, 'right', 176, 0.08, browColor, 12);
      }
    }

    // Archetype signature mouth
    ctx.strokeStyle = '#3a1a1d';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    if (type === 'soldier') {
      // Stressed wavy mouth
      ctx.beginPath();
      ctx.moveTo(222, 360);
      ctx.quadraticCurveTo(239, 344, 256, 360);
      ctx.quadraticCurveTo(273, 376, 290, 358);
      ctx.stroke();
    } else if (type === 'chariot') {
      // Wide confident grin
      ctx.fillStyle = '#ffffff';
      roundRect(ctx, 212, 338, 88, 36, 16);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(216, 356);
      ctx.lineTo(296, 356);
      ctx.stroke();
    } else if (type === 'general') {
      // Smug slight smirk
      ctx.beginPath();
      ctx.moveTo(222, 358);
      ctx.quadraticCurveTo(262, 374, 294, 346);
      ctx.stroke();
    } else if (type === 'horse') {
      // Playful cat-smirk
      ctx.beginPath();
      ctx.moveTo(218, 352);
      ctx.quadraticCurveTo(238, 374, 256, 352);
      ctx.quadraticCurveTo(274, 374, 294, 352);
      ctx.stroke();
    } else {
      // Warm gentle smile
      ctx.beginPath();
      ctx.arc(256, 336, 34, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
    }
  }

  const tex = finalizeTexture(c);
  cache.set(key, tex);
  return tex;
}

/**
 * Tilted front pedestal chess medallion plaque for crisp pure-3D readability.
 */
export function getPedestalPlateTexture(
  char: string,
  side: Side,
  rank: number
): THREE.CanvasTexture {
  const key = `ped_plate_${side}_${char}_${rank}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(256, 128);
  const isRed = side === 'red';

  // Rich carved metallic plaque background
  const bg = ctx.createLinearGradient(0, 0, 0, 128);
  if (isRed) {
    bg.addColorStop(0, '#fff7e6');
    bg.addColorStop(1, '#e8cfa0');
  } else {
    bg.addColorStop(0, '#22364a');
    bg.addColorStop(1, '#0d1824');
  }
  ctx.fillStyle = bg;
  roundRect(ctx, 8, 8, 240, 112, 24);
  ctx.fill();

  ctx.lineWidth = 10;
  ctx.strokeStyle = isRed ? '#c92a2a' : '#45e0f0';
  roundRect(ctx, 8, 8, 240, 112, 24);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.strokeStyle = isRed ? '#f4c542' : '#9cf4ff';
  roundRect(ctx, 18, 18, 220, 92, 16);
  ctx.stroke();

  // Large high-contrast Chinese character
  ctx.fillStyle = isRed ? '#b01818' : '#85f6ff';
  ctx.font = '900 78px "Noto Serif TC", "PingFang TC", "Microsoft JhengHei", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char, 108, 67);

  // Rank pip pill
  ctx.fillStyle = isRed ? '#b81d1d' : '#0f7a8d';
  roundRect(ctx, 174, 34, 52, 60, 14);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px system-ui, sans-serif';
  ctx.fillText(`${rank}`, 200, 66);

  const tex = finalizeTexture(c);
  cache.set(key, tex);
  return tex;
}

export function getPropTexture(
  kind: 'phone_plus1' | 'ppt_tablet' | 'server_led' | 'spec_board' | 'resign_red' | 'resign_black'
): THREE.CanvasTexture {
  const key = `prop_${kind}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(256, 160);
  if (kind === 'phone_plus1') {
    ctx.fillStyle = '#0e1726';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#1b2c46';
    roundRect(ctx, 12, 14, 232, 34, 10);
    ctx.fill();
    ctx.fillStyle = '#5af2ff';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('02:13 全員群組', 128, 39);
    ctx.fillStyle = '#00c4d4';
    roundRect(ctx, 24, 64, 208, 76, 14);
    ctx.fill();
    ctx.fillStyle = '#06141f';
    ctx.font = '900 44px sans-serif';
    ctx.fillText('收到 +1', 128, 117);
  } else if (kind === 'ppt_tablet') {
    ctx.fillStyle = '#122233';
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = '#7ceef8';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Q4 負成長潛力↑', 18, 34);
    const cols = ['#ff6b6b', '#ffd43b', '#38d9a9', '#45e0f0'];
    cols.forEach((col, i) => {
      const h = 34 + i * 20;
      ctx.fillStyle = col;
      ctx.fillRect(26 + i * 54, 138 - h, 36, h);
    });
  } else if (kind === 'server_led') {
    ctx.fillStyle = '#121821';
    ctx.fillRect(0, 0, 256, 160);
    for (let r = 0; r < 4; r++) {
      ctx.fillStyle = '#253140';
      roundRect(ctx, 14, 14 + r * 35, 228, 26, 6);
      ctx.fill();
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i === 0 && r === 2 ? '#ff4d4d' : i % 2 === 0 ? '#38d9a9' : '#45e0f0';
        ctx.beginPath();
        ctx.arc(36 + i * 22, 27 + r * 35, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#718096';
      ctx.fillRect(178, 22 + r * 35, 48, 10);
    }
  } else if (kind === 'spec_board') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 152);
    ctx.fillStyle = '#e03131';
    ctx.font = '900 32px "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('臨時改規格!', 128, 56);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(32, 92);
    ctx.lineTo(224, 92);
    ctx.moveTo(32, 122);
    ctx.lineTo(176, 122);
    ctx.stroke();
  } else if (kind === 'resign_red') {
    ctx.fillStyle = '#fff8eb';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = '#d63a3a';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 144);
    ctx.fillStyle = '#b01818';
    ctx.font = '900 56px "Noto Serif TC", "Microsoft JhengHei", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('離職信', 128, 82);
  } else {
    ctx.fillStyle = '#eefaff';
    ctx.fillRect(0, 0, 256, 160);
    ctx.strokeStyle = '#0b7285';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 144);
    ctx.fillStyle = '#0b4f61';
    ctx.font = '900 44px "Noto Serif TC", "Microsoft JhengHei", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('勞動申訴書', 128, 82);
  }

  const tex = finalizeTexture(c);
  cache.set(key, tex);
  return tex;
}
