import { BONUS, SPECIAL } from './config';
import type { BonusColor } from './types';

const BLACK_END = Math.round(SPECIAL.black * 100);
const COLOR_END = BLACK_END + Math.round(SPECIAL.colored * 100);
const GOLD_END = COLOR_END + Math.round(SPECIAL.gold * 100);
const LIFE_END = GOLD_END + Math.round(SPECIAL.life * 100);
const DOUBLE_END = LIFE_END + Math.round(SPECIAL.double * 100);
const PEARL_END = DOUBLE_END + Math.round(SPECIAL.pearl * 100);

function bucket(roll: number): number {
  return Math.floor(roll * 100 + 1e-6);
}

/** True when this egg roll lands in the colored range and needs a color pick. */
export function isColoredRoll(roll: number): boolean {
  const value = bucket(roll);
  return value >= BLACK_END && value < COLOR_END;
}

/**
 * One roll picks the egg. Ranges are black 10%, colored 20%, gold 15%, life 10%, double 10%, pearl 5%, then white.
 * colorRoll is used only inside the colored range.
 */
export function rollEggBonus(roll: number, colorRoll: number): BonusColor | null {
  const value = bucket(roll);
  if (value < BLACK_END) return 'black';
  if (value < COLOR_END) {
    const index = Math.floor(colorRoll * BONUS.colors.length) % BONUS.colors.length;
    return BONUS.colors[index] ?? 'red';
  }
  if (value < GOLD_END) return 'gold';
  if (value < LIFE_END) return 'life';
  if (value < DOUBLE_END) return 'double';
  if (value < PEARL_END) return 'pearl';
  return null;
}
