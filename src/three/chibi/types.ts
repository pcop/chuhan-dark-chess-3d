import * as THREE from 'three';
import { Piece } from '../../game/types';
import { BadgeState } from '../textures';

export type PieceVisualState = 'hidden' | 'board' | 'selected' | 'break';
export type PieceDisplayMode = 'badge' | 'tactical' | 'pure';
export type ExpressionState = 'normal' | 'attack' | 'shocked' | 'sleepy' | 'happy';

export interface AnimHooks {
  wheels?: THREE.Group[];
  steamPuffs?: THREE.Mesh[];
  fuseSpark?: THREE.Mesh;
  chargeRings?: THREE.Mesh[];
  headbandTails?: THREE.Group;
  cape?: THREE.Mesh;
  glowPanels?: THREE.Mesh[];
}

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
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  weaponPivot: THREE.Group;
  visualState: PieceVisualState;
  displayMode: PieceDisplayMode;
  badgeState: BadgeState;
  expression: ExpressionState;
  hovered: boolean;
  phase: number;
  emoteTime: number;
  victoryMode: boolean;
  setVisualState(state: PieceVisualState): void;
  setDisplayMode(mode: PieceDisplayMode): void;
  setBadgeState(state: BadgeState): void;
  setExpression(expr: ExpressionState): void;
  setHovered(hovered: boolean): void;
  triggerEmote(): void;
  triggerVictory(): void;
  updateIdle(dt: number, elapsed: number): void;
  getHeadWorldPosition(out: THREE.Vector3): THREE.Vector3;
  dispose(): void;
}
