import * as THREE from 'three';
import { BOARD_COLS, BOARD_ROWS, Side, TerrainTheme } from '../game/types';

export const TILE_SIZE = 1.68;
export const TILE_GAP = 0.08;
export const BOARD_WIDTH = BOARD_COLS * TILE_SIZE;
export const BOARD_DEPTH = BOARD_ROWS * TILE_SIZE;

/**
 * Deterministic terrain height function shared by terrain mesh, stone tiles,
 * props, pieces, and break areas so everything sits flush on the ground.
 */
export function getTerrainHeight(x: number, z: number, theme: TerrainTheme): number {
  const halfW = BOARD_WIDTH * 0.5;
  const halfD = BOARD_DEPTH * 0.5;

  // Distance outside playable board rectangle
  const dx = Math.max(0, Math.abs(x) - (halfW + 0.6));
  const dz = Math.max(0, Math.abs(z) - (halfD + 0.6));
  const outsideDist = Math.hypot(dx, dz);

  // Subtle natural micro-undulation inside board
  const micro =
    Math.sin(x * 0.55) * Math.cos(z * 0.65) * 0.055 +
    Math.sin(x * 1.1 + z * 0.9) * 0.025;

  // Shallow Chu-Han river trough along x = 0
  const riverDepth =
    theme === 'chibi'
      ? -0.34
      : theme === 'snow'
      ? -0.18
      : -0.26;
  const riverWidth = 1.05;
  const riverFactor = Math.exp(-(x * x) / (riverWidth * riverWidth * 0.35));
  // Flatten the river slightly under the playable stone tiles so tiles stay neat
  const inBoardZ = Math.abs(z) < halfD + 0.3;
  const river = riverFactor * (inBoardZ ? riverDepth * 0.32 : riverDepth);

  // Flat-ish cozy pads for Left (Red) & Right (Black) Off-Duty Break Areas
  const leftPadDist = Math.hypot((x + 9.4) * 0.65, z * 0.55);
  const rightPadDist = Math.hypot((x - 9.4) * 0.65, z * 0.55);
  const padFlatten = Math.min(1, Math.min(leftPadDist, rightPadDist) / 2.6);

  // Rolling hills / dramatic cliffs around the arena perimeter
  const edgeWave =
    Math.sin(x * 0.24 + (theme === 'chibi' ? 1.2 : 0)) *
      Math.cos(z * 0.28) *
      (theme === 'chibi' ? 1.45 : theme === 'snow' ? 1.2 : 0.9) +
    Math.cos(x * 0.13 - z * 0.17) * (theme === 'snow' ? 1.1 : 0.65);

  const hillLift =
    outsideDist > 0
      ? Math.pow(Math.min(outsideDist, 14) / 5.5, 1.55) *
        (theme === 'chibi' ? 2.1 : theme === 'snow' ? 1.7 : 1.15)
      : 0;

  // Keep front camera sightline (z > halfD) gently sloped down so hills never block view
  const frontSuppress = z > halfD + 1.5 ? Math.max(0.25, 1 - (z - halfD) * 0.08) : 1;

  // Back ridge slightly taller for cinematic framing
  const backBoost = z < -halfD - 1.2 ? Math.min(2.6, (-z - halfD - 1.2) * 0.22) : 0;

  const base = micro + river + (hillLift * frontSuppress + backBoost + Math.max(0, edgeWave) * Math.min(1, outsideDist / 3.5)) * padFlatten;

  // Ensure break pads sit comfortably slightly above 0
  if (Math.abs(x) > 7.4 && Math.abs(x) < 11.4 && Math.abs(z) < 4.5) {
    return THREE.MathUtils.lerp(0.18, base, padFlatten * 0.25);
  }

  return base;
}

export function boardToWorld(row: number, col: number, theme: TerrainTheme): THREE.Vector3 {
  const x = (col - (BOARD_COLS - 1) * 0.5) * TILE_SIZE;
  const z = (row - (BOARD_ROWS - 1) * 0.5) * TILE_SIZE;
  const y = getTerrainHeight(x, z, theme) + 0.16; // top surface of stone paver tile
  return new THREE.Vector3(x, y, z);
}

/**
 * 16 neat seated positions per faction in the left/right Off-Duty Break Areas.
 */
export function getBreakAreaSlot(
  side: Side,
  index: number,
  theme: TerrainTheme
): THREE.Vector3 {
  const clamped = Math.max(0, Math.min(15, index));
  const row = clamped % 8; // 0..7 along Z
  const col = Math.floor(clamped / 8); // 0..1

  const xBase = side === 'red' ? -8.6 : 8.6;
  const xDir = side === 'red' ? -1 : 1;
  const x = xBase + xDir * col * 1.35;
  const z = (row - 3.5) * 0.92;
  const y = getTerrainHeight(x, z, theme) + 0.08;
  return new THREE.Vector3(x, y, z);
}
