import { eyeOf, type Hall } from '../data/hall.ts';
import type { Seat } from '../data/types.ts';
import { SPEC } from '../hall/spec.ts';

export const lei = (n: number): string => `${n} lei`;

export function priceRange(min: number, max: number): string {
  return min === max ? lei(min) : `${min}–${max} lei`;
}

/** "1 loc liber" / "2 locuri libere" / "20 de locuri libere" (Romanian plural rules). */
export function freeSeats(n: number): string {
  if (n === 0) return 'niciun loc liber';
  if (n === 1) return '1 loc liber';
  const mod = n % 100;
  return mod >= 1 && mod <= 19 ? `${n} locuri libere` : `${n} de locuri libere`;
}

export interface SeatView {
  /** Straight-line distance from the eye to the middle of the stage (m). */
  distance: number;
  /** How far the spectator turns from their seat's own direction to face the stage centre (degrees). */
  side: number;
  /** How far down the spectator looks at the stage centre (degrees). */
  down: number;
  sideText: string;
}

/** What the geometry says about the view from a seat (estimates, from the model). */
export function seatView(seat: Seat): SeatView {
  const [x, y, z] = eyeOf(seat);
  const dx = SPEC.stageFocus.x - x;
  const dy = SPEC.stageFocus.y - y;
  const dz = SPEC.stageFocus.z - z;
  const plan = Math.hypot(dx, dz);
  // Seat facing (−sin yaw, −cos yaw) vs the direction to the stage centre, in plan.
  const fx = -Math.sin(seat.yaw);
  const fz = -Math.cos(seat.yaw);
  const cos = (fx * dx + fz * dz) / Math.max(1e-6, plan);
  const side = (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
  const down = Math.max(0, (-Math.atan2(dy, plan) * 180) / Math.PI);
  const sideText = side < 15 ? 'frontală' : side < 35 ? 'ușor laterală' : side < 55 ? 'laterală' : 'foarte laterală';
  return { distance: Math.hypot(dx, dy, dz), side, down, sideText };
}

/** Short notes about the view, for the seat card. */
export function seatNotes(hall: Hall, seat: Seat): string[] {
  const zone = hall.zoneById.get(seat.zone);
  const v = seatView(seat);
  const notes: string[] = [];
  if (zone?.kind === 'box' && seat.row === 2) notes.push('Rândul 2 al lojei: privești printre spectatorii din față.');
  if (zone?.kind === 'box' && zone.box !== undefined && zone.box <= 2) notes.push('Lojă aproape de scenă: o parte din scenă se vede din unghi.');
  if (zone?.kind === 'gallery') notes.push('Galerie laterală: unghi mare spre scenă, o parte din ea poate fi ascunsă.');
  if (zone?.kind === 'stalls' && seat.row >= 15) notes.push('Rândurile din spate sunt sub consola Rangului I.');
  if (v.down > 24) notes.push('Privești scena de sus.');
  return notes;
}
