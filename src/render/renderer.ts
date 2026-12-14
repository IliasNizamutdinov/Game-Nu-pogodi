import henUrl from '../assets/hen.png';
import wolfLowerUrl from '../assets/wolf-lower.png';
import wolfUpperUrl from '../assets/wolf-upper.png';
import { ANIM, SPECIAL } from '../game/config';
import {
  CHICKENS,
  CONTROLS,
  EGG_RADIUS,
  GROUND_Y,
  HOUSE,
  LANES,
  LCD,
  LOGICAL_H,
  LOGICAL_W,
  angleOnPath,
  catchPoint,
  isLaneControl,
  pointOnPath,
  type ControlId,
} from '../game/geometry';
import { inactiveLane } from '../game/lanes';
import { penaltySlots } from '../game/penalties';
import type { Session } from '../game/session';
import type { BonusColor, Egg, LaneId } from '../game/types';

export interface UiState {
  showRecord: boolean;
  soundOn: boolean;
  hapticOn: boolean;
  heldControl: ControlId | null;
  /** Wall-clock blink so a half-point chick stays readable while the game is paused. */
  blinkOn: boolean;
  showInfo: boolean;
  pausedByInfo: boolean;
}

const INK = '#1b2b22';

function loadSprite(url: string): HTMLImageElement {
  const image = new Image();
  image.src = url;
  return image;
}

const wolfUpperSprite = loadSprite(wolfUpperUrl);
const wolfLowerSprite = loadSprite(wolfLowerUrl);
const henSprite = loadSprite(henUrl);

function spriteReady(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth > 0;
}
const LCD_BG = '#c5ccbc';
const RED = '#e10600';

const SEGMENTS: ReadonlyArray<readonly [number, number, number, number, number, number, number]> = [
  [1, 1, 1, 1, 1, 1, 0],
  [0, 1, 1, 0, 0, 0, 0],
  [1, 1, 0, 1, 1, 0, 1],
  [1, 1, 1, 1, 0, 0, 1],
  [0, 1, 1, 0, 0, 1, 1],
  [1, 0, 1, 1, 0, 1, 1],
  [1, 0, 1, 1, 1, 1, 1],
  [1, 1, 1, 0, 0, 0, 0],
  [1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 0, 1, 1],
];

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function traceLane(ctx: CanvasRenderingContext2D, lane: LaneId): void {
  ctx.beginPath();
  for (let i = 0; i <= 24; i += 1) {
    const point = pointOnPath(lane, i / 24);
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  }
}

function closedLane(session: Session): LaneId | null {
  if (session.status === 'menu') return null;
  return inactiveLane(session.mode, session.penaltyHalves);
}

export function render(ctx: CanvasRenderingContext2D, session: Session, ui: UiState): void {
  ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
  drawShell(ctx);
  drawLcd(ctx, session, ui);
  const closed = closedLane(session);
  for (const lane of LANES) drawChute(ctx, lane, lane === closed);
  for (const lane of LANES) {
    if (lane === 'ul') continue;
    drawChicken(ctx, lane, session, lane === closed);
  }
  drawHouse(ctx, session);
  for (const egg of session.eggs) {
    if (egg.state === 'moving') drawMovingEgg(ctx, egg);
  }
  drawWolf(ctx, session);
  for (const egg of session.eggs) {
    if (egg.state === 'caught') drawCaughtEgg(ctx, egg);
    if (egg.state === 'missed') drawMissedEgg(ctx, egg);
    if (egg.state === 'exploded') drawExplosion(ctx, egg);
  }
  drawCatchFloater(ctx, session);
  drawHud(ctx, session, ui);
  drawDoubleTimer(ctx, session);
  drawControls(ctx, session, ui);
  drawOverlay(ctx, session, ui);
  if (ui.showInfo) drawInfoPanel(ctx);
}

function drawShell(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#178a34';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  ctx.strokeStyle = '#0c4e1e';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, LOGICAL_W - 4, LOGICAL_H - 4);

  const metal = ctx.createLinearGradient(8, 8, 8, LOGICAL_H - 8);
  metal.addColorStop(0, '#f2f4f6');
  metal.addColorStop(0.45, '#d5dbe1');
  metal.addColorStop(1, '#b7c0c8');
  roundRect(ctx, 8, 8, LOGICAL_W - 16, LOGICAL_H - 16, 8);
  ctx.fillStyle = metal;
  ctx.fill();

  ctx.save();
  roundRect(ctx, 8, 8, LOGICAL_W - 16, LOGICAL_H - 16, 8);
  ctx.clip();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let y = 16; y < LOGICAL_H; y += 7) {
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(LOGICAL_W - 10, y);
    ctx.stroke();
  }
  ctx.restore();

  for (const screw of [
    [130, 28],
    [LOGICAL_W - 22, 22],
    [22, LOGICAL_H - 22],
    [LOGICAL_W - 22, LOGICAL_H - 22],
  ]) {
    const sx = screw[0] ?? 0;
    const sy = screw[1] ?? 0;
    ctx.fillStyle = '#8d969e';
    ctx.beginPath();
    ctx.arc(sx, sy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5c656c';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx - 3, sy);
    ctx.lineTo(sx + 3, sy);
    ctx.stroke();
  }

  roundRect(ctx, 96, 16, 412, 304, 6);
  ctx.fillStyle = '#f4f7f8';
  ctx.fill();
  ctx.strokeStyle = '#9aa3aa';
  ctx.lineWidth = 2;
  ctx.stroke();

  roundRect(ctx, 102, 40, 400, 258, 3);
  ctx.fillStyle = '#146b32';
  ctx.fill();

  ctx.fillStyle = RED;
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WOLF CATCHES EGGS', 302, 32);

  ctx.fillStyle = '#111';
  ctx.font = 'bold 16px Verdana, sans-serif';
  ctx.fillText('WIDE SCREEN', 302, 342);
}

function drawLcd(ctx: CanvasRenderingContext2D, session: Session, ui: UiState): void {
  ctx.fillStyle = LCD_BG;
  ctx.fillRect(LCD.x, LCD.y, LCD.w, LCD.h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(LCD.x, LCD.y, LCD.w, LCD.h);
  ctx.clip();
  ctx.strokeStyle = 'rgba(80, 100, 70, 0.08)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(LCD.x + 20, LCD.y + LCD.h);
  ctx.quadraticCurveTo(LCD.x + 180, LCD.y + 80, LCD.x + LCD.w, LCD.y + 40);
  ctx.stroke();
  ctx.fillStyle = '#6f8f5a';
  for (let i = 0; i < 8; i += 1) {
    const x = LCD.x + 16 + i * 48;
    ctx.fillRect(x, GROUND_Y + 2, 3, 10);
    ctx.beginPath();
    ctx.moveTo(x - 6, GROUND_Y + 6);
    ctx.lineTo(x + 2, GROUND_Y - 2);
    ctx.lineTo(x + 10, GROUND_Y + 6);
    ctx.fill();
  }
  ctx.restore();

  const label = session.status === 'menu' ? 'GAME A' : `GAME ${session.mode}`;
  ctx.fillStyle = INK;
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, LCD.x + 8, LCD.y + LCD.h - 8);
  if (ui.showRecord) {
    ctx.textAlign = 'right';
    ctx.fillText(`BEST ${session.highScore.toString().padStart(3, '0')}`, LCD.x + LCD.w - 8, LCD.y + LCD.h - 8);
  }
}

function drawChute(ctx: CanvasRenderingContext2D, lane: LaneId, closed: boolean): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = closed ? 0.35 : 1;
  traceLane(ctx, lane);
  ctx.strokeStyle = '#6d5840';
  ctx.lineWidth = 7;
  ctx.stroke();
  traceLane(ctx, lane);
  ctx.strokeStyle = closed ? '#8d8d78' : '#d7d2c4';
  ctx.lineWidth = 4;
  ctx.stroke();
  if (closed) {
    const mid = pointOnPath(lane, 0.55);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mid.x - 6, mid.y - 6);
    ctx.lineTo(mid.x + 6, mid.y + 6);
    ctx.moveTo(mid.x + 6, mid.y - 6);
    ctx.lineTo(mid.x - 6, mid.y + 6);
    ctx.stroke();
  }
  ctx.restore();
}

function drawChicken(ctx: CanvasRenderingContext2D, lane: LaneId, session: Session, dimmed: boolean): void {
  const anchor = CHICKENS[lane];
  const facing = lane === 'ul' || lane === 'll' ? 1 : -1;
  const bob = Math.sin(session.time * 3 + anchor.x) * 1;
  ctx.save();
  ctx.globalAlpha = dimmed ? 0.4 : 1;
  ctx.translate(anchor.x, anchor.y + bob);
  ctx.strokeStyle = '#6b4a2a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-18, 2);
  ctx.lineTo(18, 2);
  ctx.stroke();
  if (spriteReady(henSprite)) {
    const height = 40;
    const width = height * (henSprite.naturalWidth / henSprite.naturalHeight);
    ctx.scale(facing, 1);
    ctx.drawImage(henSprite, -width * 0.62, -height * 0.9, width, height);
  }
  ctx.restore();
}

function drawHouse(ctx: CanvasRenderingContext2D, session: Session): void {
  const { x, y, w, h } = HOUSE;
  ctx.fillStyle = '#f3f0e8';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.fillRect(x + 8, y + 16, w - 10, h - 16);
  ctx.strokeRect(x + 8, y + 16, w - 10, h - 16);
  ctx.fillStyle = '#d23a2a';
  ctx.beginPath();
  ctx.moveTo(x + 4, y + 18);
  ctx.lineTo(x + w / 2, y + 2);
  ctx.lineTo(x + w - 2, y + 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#6a3a28';
  ctx.fillRect(x + 16, y + h - 16, 10, 16);
  if (!session.hare.present) return;
  const hx = x + w - 4;
  const hy = y + 20;
  ctx.fillStyle = '#f7f4ee';
  ctx.beginPath();
  ctx.ellipse(hx - 6, hy - 14, 2.4, 8, -0.3, 0, Math.PI * 2);
  ctx.ellipse(hx + 2, hy - 14, 2.4, 8, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hx, hy, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(hx - 2, hy - 1, 0.8, 0, Math.PI * 2);
  ctx.arc(hx + 3, hy - 1, 0.8, 0, Math.PI * 2);
  ctx.fill();
}

const BONUS_FILL: Record<BonusColor, string> = {
  red: '#e23b3b',
  blue: '#2d6fe8',
  green: '#2f9d4f',
  gold: '#f2c14e',
  black: '#1a1a1a',
  life: '#fffaf0',
  double: '#6d4ad4',
  pearl: '#f7e8ff',
};

function eggScale(bonus: BonusColor | null): number {
  return bonus ? SPECIAL.scale : 1;
}

function drawEggShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rotation: number,
  scale: number,
  alpha = 1,
  bonus: BonusColor | null = null,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = bonus && bonus !== 'life' ? BONUS_FILL[bonus] : '#fffaf0';
  if (bonus === 'pearl') {
    const sheen = ctx.createLinearGradient(-6, -9, 7, 9);
    sheen.addColorStop(0, '#ffffff');
    sheen.addColorStop(0.32, '#f6c4e8');
    sheen.addColorStop(0.58, '#b9f4ff');
    sheen.addColorStop(1, '#efe4ff');
    ctx.fillStyle = sheen;
  }
  ctx.strokeStyle = bonus === 'gold' ? '#8a5a10' : bonus === 'pearl' ? '#8d6ea8' : bonus === 'life' ? '#8a3030' : bonus ? '#111' : '#8a7048';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, EGG_RADIUS * 0.9, EGG_RADIUS * 1.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = bonus === 'black' ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(-3, -3, 2.2, 3.2, -0.4, 0, Math.PI * 2);
  ctx.fill();
  if (bonus === 'life') {
    ctx.strokeStyle = '#d01212';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4.6, 0);
    ctx.lineTo(4.6, 0);
    ctx.moveTo(0, -5.4);
    ctx.lineTo(0, 5.4);
    ctx.stroke();
  }
  if (bonus === 'double') {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('2', 0.5, 1);
  }
  ctx.restore();
}

function drawGrenade(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#3d6b32';
  ctx.strokeStyle = '#142014';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(0, 2, 7, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#6d8a48';
  ctx.fillRect(-4, -6, 8, 4);
  ctx.strokeRect(-4, -6, 8, 4);
  ctx.strokeStyle = '#d7c15a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(3, -8, 3, 0, Math.PI * 1.4);
  ctx.stroke();
  ctx.restore();
}

function drawExplosion(ctx: CanvasRenderingContext2D, egg: Egg): void {
  const t = Math.min(1, egg.animTime / ANIM.explode);
  const point = catchPoint(egg.lane);
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.globalAlpha = 1 - t * 0.85;
  const rings: Array<[string, number]> = [
    ['#5a120c', 10 + t * 34],
    ['#e23b12', 7 + t * 24],
    ['#ffb703', 4 + t * 14],
    ['#fff3c4', 2 + t * 6],
  ];
  for (const [color, radius] of rings) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#2a140c';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i += 1) {
    const angle = (Math.PI * 2 * i) / 8 + t;
    const inner = 6 + t * 8;
    const outer = 14 + t * 26;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMovingEgg(ctx: CanvasRenderingContext2D, egg: Egg): void {
  const point = pointOnPath(egg.lane, egg.progress);
  if (egg.kind === 'grenade') {
    drawGrenade(ctx, point.x, point.y);
    return;
  }
  const roll = angleOnPath(egg.lane, egg.progress) + egg.progress * 6;
  drawEggShape(ctx, point.x, point.y, roll, eggScale(egg.bonus), 1, egg.bonus);
}

function drawCaughtEgg(ctx: CanvasRenderingContext2D, egg: Egg): void {
  const t = Math.min(1, egg.animTime / ANIM.catch);
  const point = catchPoint(egg.lane);
  drawEggShape(ctx, point.x, point.y - t * 8, 0, eggScale(egg.bonus) - t * 0.8, 1 - t * 0.2, egg.bonus);
}

function drawMissedEgg(ctx: CanvasRenderingContext2D, egg: Egg): void {
  if (egg.kind === 'grenade') {
    const t = Math.min(1, egg.animTime / ANIM.miss);
    const start = catchPoint(egg.lane);
    const y = start.y + (GROUND_Y - start.y) * Math.min(1, t / 0.45);
    drawGrenade(ctx, start.x, y, 1 - t * 0.35);
    return;
  }
  const duration = egg.hareWasPresent ? ANIM.missWithChick : ANIM.miss;
  const t = Math.min(1, egg.animTime / duration);
  const start = catchPoint(egg.lane);
  const fall = 0.32;
  if (t < fall) {
    const k = t / fall;
    const y = start.y + (GROUND_Y - start.y) * k * k;
    drawEggShape(ctx, start.x, y, k, eggScale(egg.bonus), 1, egg.bonus);
    return;
  }
  const phase = (t - fall) / (1 - fall);
  ctx.save();
  ctx.globalAlpha = 1 - phase * 0.4;
  ctx.fillStyle = '#f2e2a8';
  ctx.beginPath();
  ctx.ellipse(start.x, GROUND_Y, 8, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e2b13a';
  ctx.beginPath();
  ctx.arc(start.x, GROUND_Y - 1, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (egg.hareWasPresent) {
    const cx = start.x + 8 + phase * 28;
    ctx.fillStyle = '#f0c84a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, GROUND_Y - 6, 5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 4, GROUND_Y - 9, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawWolf(ctx: CanvasRenderingContext2D, session: Session): void {
  const upper = session.wolfLane === 'ul' || session.wolfLane === 'ur';
  const sprite = upper ? wolfLowerSprite : wolfUpperSprite;
  if (!spriteReady(sprite)) return;
  const facing = session.wolfLane === 'ul' || session.wolfLane === 'll' ? -1 : 1;
  const { x, y } = session.wolfVisual;
  const bump = Math.sin(Math.min(1, session.catchPulse / ANIM.catchPulse) * Math.PI) * 2;
  const height = upper ? 100 : 96;
  const width = height * (sprite.naturalWidth / sprite.naturalHeight);
  const basketX = upper ? 0.74 : 0.7;
  const basketY = upper ? 0.5 : 0.6;
  ctx.save();
  ctx.translate(x, y + bump);
  ctx.scale(facing, 1);
  ctx.drawImage(sprite, -width * basketX, -height * basketY, width, height);
  ctx.restore();
}

function drawCatchFloater(ctx: CanvasRenderingContext2D, session: Session): void {
  if (session.catchPulse <= 0) return;
  const alpha = Math.max(0, session.catchPulse / ANIM.catchPulse);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = INK;
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(session.lastCatchLabel, session.wolfVisual.x, session.wolfVisual.y - 48);
  ctx.restore();
}

function drawDoubleTimer(ctx: CanvasRenderingContext2D, session: Session): void {
  if (session.doubleSeconds <= 0 || session.status === 'menu') return;
  const seconds = Math.max(1, Math.ceil(session.doubleSeconds));
  const label = `x2  ${seconds}`;
  const x = LCD.x + LCD.w - 70;
  const y = LCD.y + 4;
  ctx.save();
  roundRect(ctx, x, y, 58, 18, 5);
  ctx.fillStyle = 'rgba(12, 28, 18, 0.55)';
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 29, y + 9);
  ctx.restore();
}

function drawHud(ctx: CanvasRenderingContext2D, session: Session, ui: UiState): void {
  drawDigits(ctx, session.displayScore, 248, 56, ui.showRecord ? '#8a1a12' : INK);
  const slots = penaltySlots(session.penaltyHalves);
  slots.forEach((slot, index) => {
    drawPenaltySlot(ctx, 360 + index * 18, 54, slot, ui.blinkOn);
  });
}

function drawDigits(ctx: CanvasRenderingContext2D, value: number, x: number, y: number, color: string): void {
  const text = Math.max(0, Math.min(999, Math.floor(value))).toString().padStart(4, '0');
  for (let i = 0; i < 4; i += 1) {
    drawDigit(ctx, Number(text[i] ?? '0'), x + i * 14, y, 12, 22, color, 'rgba(27,43,34,0.12)');
  }
}

function drawDigit(
  ctx: CanvasRenderingContext2D,
  digit: number,
  x: number,
  y: number,
  w: number,
  h: number,
  on: string,
  off: string,
): void {
  const mask = SEGMENTS[digit] ?? SEGMENTS[0];
  const thickness = 2;
  const gap = 1;
  const innerW = w - thickness * 2;
  const half = (h - thickness * 3 - gap * 2) / 2;
  const bars: Array<[number, number, number, number]> = [
    [x + thickness, y, innerW, thickness],
    [x + w - thickness, y + thickness + gap, thickness, half],
    [x + w - thickness, y + thickness + half + thickness + gap * 2, thickness, half],
    [x + thickness, y + h - thickness, innerW, thickness],
    [x, y + thickness + half + thickness + gap * 2, thickness, half],
    [x, y + thickness + gap, thickness, half],
    [x + thickness, y + thickness + half + gap, innerW, thickness],
  ];
  bars.forEach((bar, index) => {
    ctx.fillStyle = mask?.[index] ? on : off;
    ctx.fillRect(bar[0], bar[1], Math.max(1, bar[2]), Math.max(1, bar[3]));
  });
}

function drawPenaltySlot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  slot: 'empty' | 'solid' | 'blink',
  blinkOn: boolean,
): void {
  const show = slot === 'solid' || (slot === 'blink' && blinkOn);
  ctx.fillStyle = show ? '#e2b423' : 'rgba(27,43,34,0.15)';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x + 6, y + 10, 5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  if (show) ctx.stroke();
  if (!show) return;
  ctx.beginPath();
  ctx.arc(x + 9, y + 6, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawControls(ctx: CanvasRenderingContext2D, session: Session, ui: UiState): void {
  drawExitButton(ctx, ui.heldControl === 'exit');
  drawInfoButton(ctx, ui.heldControl === 'info', ui.showInfo);
  drawSpeedSwitch(ctx, session, ui.heldControl);
  drawSwitch(ctx, 'sound', ui.soundOn ? 'Sound' : 'Muted', ui.soundOn, ui);
  drawSwitch(ctx, 'haptic', 'Vib', ui.hapticOn, ui);
  drawSwitch(ctx, 'gameA', 'Game A', session.status !== 'menu' && session.mode === 'A', ui);
  drawSwitch(ctx, 'gameB', 'Game B', session.status !== 'menu' && session.mode === 'B', ui);
  drawSwitch(ctx, 'pause', session.status === 'paused' ? 'Resume' : 'Pause', session.status === 'paused', ui);
  for (const lane of LANES) {
    if (!isLaneControl(lane)) continue;
    drawRedButton(ctx, lane, session.wolfLane === lane, ui.heldControl === lane);
  }
}

function drawExitButton(ctx: CanvasRenderingContext2D, held: boolean): void {
  const rect = CONTROLS.exit;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2 + (held ? 1 : 0);
  ctx.fillStyle = held ? '#ffd0cc' : '#fff';
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#c41212';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy - 6);
  ctx.lineTo(cx + 6, cy + 6);
  ctx.moveTo(cx + 6, cy - 6);
  ctx.lineTo(cx - 6, cy + 6);
  ctx.stroke();
}

function drawInfoButton(ctx: CanvasRenderingContext2D, held: boolean, open: boolean): void {
  const rect = CONTROLS.info;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2 + (held ? 1 : 0);
  ctx.fillStyle = open ? '#fff4d2' : '#f7f8f8';
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#111';
  ctx.font = 'italic bold 16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('i', cx, cy + 1);
  ctx.textBaseline = 'alphabetic';
}

function drawInfoPanel(ctx: CanvasRenderingContext2D): void {
  roundRect(ctx, 118, 50, 376, 242, 12);
  ctx.fillStyle = '#178a34';
  ctx.fill();
  ctx.strokeStyle = '#0c4e1e';
  ctx.lineWidth = 3;
  ctx.stroke();
  roundRect(ctx, 126, 58, 360, 226, 8);
  const metal = ctx.createLinearGradient(126, 58, 126, 284);
  metal.addColorStop(0, '#f4f6f8');
  metal.addColorStop(1, '#c5ced6');
  ctx.fillStyle = metal;
  ctx.fill();
  roundRect(ctx, 138, 78, 336, 198, 6);
  ctx.fillStyle = '#f7f4ea';
  ctx.fill();
  ctx.strokeStyle = '#9aa3aa';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8d1d16';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText('INFO', 306, 74);
  const rules: Array<{ label: string; icon: 'plain' | 'colored' | BonusColor | 'grenade' }> = [
    { label: 'Plain egg — 1 point', icon: 'plain' },
    { label: 'Colored egg — 5 points', icon: 'colored' },
    { label: 'Golden egg — 10 points', icon: 'gold' },
    { label: 'Pearl egg — 15 points', icon: 'pearl' },
    { label: 'Life egg — +1 life', icon: 'life' },
    { label: 'x2 egg — double for 10s', icon: 'double' },
    { label: 'Grenade — −1 life', icon: 'grenade' },
    { label: 'Black egg — score halved', icon: 'black' },
  ];
  rules.forEach((rule, index) => {
    const y = 86 + index * 16;
    drawInfoIcon(ctx, rule.icon, 168, y);
    ctx.fillStyle = '#1c241c';
    ctx.font = '11px Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(rule.label, rule.icon === 'colored' ? 210 : 188, y);
  });
  ctx.strokeStyle = '#c5bba8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(160, 214);
  ctx.lineTo(452, 214);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#1c241c';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.fillText('Ilyas Nizamutdinov', 306, 228);
  ctx.font = '10px Verdana, sans-serif';
  ctx.fillText('MIT License', 306, 242);
  ctx.fillText('Cooperation: signum2009@mail.ru', 306, 256);
}

function drawInfoIcon(
  ctx: CanvasRenderingContext2D,
  icon: 'plain' | 'colored' | BonusColor | 'grenade',
  x: number,
  y: number,
): void {
  if (icon === 'grenade') {
    drawGrenade(ctx, x, y, 0.85);
    return;
  }
  if (icon === 'colored') {
    drawEggShape(ctx, x - 14, y, 0, 0.62, 1, 'red');
    drawEggShape(ctx, x, y, 0, 0.62, 1, 'blue');
    drawEggShape(ctx, x + 14, y, 0, 0.62, 1, 'green');
    return;
  }
  const bonus = icon === 'plain' ? null : icon;
  drawEggShape(ctx, x, y, 0, 0.75, 1, bonus);
}

function drawSpeedSwitch(ctx: CanvasRenderingContext2D, session: Session, held: ControlId | null): void {
  const levels: Array<{
    id: 'speedLow' | 'speedMid' | 'speedHigh';
    label: string;
    difficulty: Session['difficulty'];
    fill: string;
    idle: string;
  }> = [
    { id: 'speedLow', label: 'Low', difficulty: 'low', fill: '#2f9d4f', idle: '#e5f3e8' },
    { id: 'speedMid', label: 'Mid', difficulty: 'medium', fill: '#2d6fe8', idle: '#e4edfb' },
    { id: 'speedHigh', label: 'High', difficulty: 'high', fill: '#d6453d', idle: '#fbeceb' },
  ];
  const top = CONTROLS.speedLow.y - 16;
  const bottom = CONTROLS.speedHigh.y + CONTROLS.speedHigh.h + 4;
  ctx.fillStyle = '#f4f7f4';
  ctx.strokeStyle = '#314238';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 4, top, 88, bottom - top, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#314238';
  ctx.font = 'bold 9px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Level', 48, top + 9);
  for (const level of levels) {
    const rect = CONTROLS[level.id];
    const selected = session.difficulty === level.difficulty;
    const pressed = held === level.id;
    ctx.fillStyle = selected ? level.fill : level.idle;
    roundRect(ctx, rect.x, rect.y + (pressed ? 1 : 0), rect.w, rect.h - 2, 10);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = selected ? '#fff' : level.fill;
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(level.label, rect.x + rect.w / 2, rect.y + rect.h / 2 + (pressed ? 1 : 0));
  }
  ctx.textBaseline = 'alphabetic';
}

function drawSwitch(
  ctx: CanvasRenderingContext2D,
  id: 'sound' | 'haptic' | 'gameA' | 'gameB' | 'pause',
  label: string,
  lit: boolean,
  ui: UiState,
): void {
  const rect = CONTROLS[id];
  const held = ui.heldControl === id;
  ctx.fillStyle = held ? '#c9d4c4' : '#e7eee4';
  ctx.strokeStyle = '#314238';
  ctx.lineWidth = 1.4;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = lit ? '#ff9a1a' : '#6d7270';
  ctx.beginPath();
  ctx.arc(rect.x + rect.w - 12, rect.y + rect.h / 2, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1c241c';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rect.x + 8, rect.y + rect.h / 2 + (held ? 1 : 0));
  ctx.textBaseline = 'alphabetic';
}

function drawRedButton(ctx: CanvasRenderingContext2D, id: LaneId, active: boolean, held: boolean): void {
  const rect = CONTROLS[id];
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2 + (held ? 1 : 0);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.arc(cx, cy + 3, 24, 0, Math.PI * 2);
  ctx.fill();
  const gloss = ctx.createRadialGradient(cx - 6, cy - 8, 4, cx, cy, 26);
  gloss.addColorStop(0, '#ff5a4a');
  gloss.addColorStop(0.55, RED);
  gloss.addColorStop(1, '#8d120c');
  ctx.fillStyle = gloss;
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = active ? '#ffe08a' : '#5a100c';
  ctx.lineWidth = active ? 4 : 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx - 6, cy - 8, 8, 5, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawOverlay(ctx: CanvasRenderingContext2D, session: Session, ui: UiState): void {
  if (session.status === 'playing' && session.notice) {
    ctx.fillStyle = 'rgba(20, 40, 24, 0.88)';
    roundRect(ctx, LCD.x + 90, LCD.y + 8, 220, 22, 4);
    ctx.fill();
    ctx.fillStyle = '#f3f6ea';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(session.notice.text, LCD.x + 200, LCD.y + 23);
    return;
  }
  if (session.status === 'playing') return;

  ctx.fillStyle = 'rgba(27, 43, 34, 0.78)';
  ctx.fillRect(LCD.x, LCD.y, LCD.w, LCD.h);
  ctx.fillStyle = '#f4f7ef';
  ctx.textAlign = 'center';
  const cx = LCD.x + LCD.w / 2;
  if (session.status === 'menu') {
    ctx.font = 'bold 16px Verdana, sans-serif';
    ctx.fillText('CATCH THE EGGS', cx, LCD.y + 78);
    ctx.font = '12px Verdana, sans-serif';
    const lines = [
      'Move the wolf with the red buttons.',
      'Three penalties end the run.',
      'Game A uses three chutes.',
      'Game B uses all four.',
      'Hold Game A or Game B to see the record.',
      'Do not catch grenades.',
    ];
    lines.forEach((line, index) => ctx.fillText(line, cx, LCD.y + 108 + index * 18));
    if (ui.showRecord) {
      ctx.font = 'bold 13px Verdana, sans-serif';
      ctx.fillStyle = '#ffe08a';
      ctx.fillText(`RECORD ${session.highScore.toString().padStart(3, '0')}`, cx, LCD.y + 214);
    }
  } else if (session.status === 'paused') {
    ctx.font = 'bold 22px Verdana, sans-serif';
    ctx.fillText('PAUSED', cx, LCD.y + 110);
    ctx.font = '13px Verdana, sans-serif';
    ctx.fillText('Eggs stay where they are.', cx, LCD.y + 140);
    ctx.fillText('Press Pause to continue.', cx, LCD.y + 160);
  } else {
    ctx.font = 'bold 22px Verdana, sans-serif';
    ctx.fillText('GAME OVER', cx, LCD.y + 90);
    ctx.font = 'bold 16px Verdana, sans-serif';
    ctx.fillStyle = '#d6ff6a';
    ctx.fillText(`SCORE ${session.displayScore.toString().padStart(3, '0')}`, cx, LCD.y + 124);
    ctx.fillStyle = '#ffe08a';
    ctx.fillText(`BEST ${session.highScore.toString().padStart(3, '0')}`, cx, LCD.y + 148);
    ctx.fillStyle = '#f4f7ef';
    ctx.font = '13px Verdana, sans-serif';
    ctx.fillText('Press Game A or Game B', cx, LCD.y + 182);
  }
}
