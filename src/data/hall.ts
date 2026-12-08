import { SPEC } from '../hall/spec.ts';
import type { Category, HallData, Seat, SeatStatus, Zone } from './types.ts';

/** Indexes and derived numbers over the seat data, built once after loading. */

export interface ZoneInfo extends Zone {
  index: number;
  /** Indices into Hall.seats. */
  seatIdx: number[];
  total: number;
  free: number;
  minPrice: number;
  maxPrice: number;
  /** Category ids present in the zone, best first. */
  categories: string[];
  /** Centroid of the seated eye points. */
  center: [number, number, number];
  /** Radius of the zone around its centre (eye points). */
  radius: number;
  /** Mean facing yaw of the zone's seats. */
  yaw: number;
  /** Oriented box used to tap the zone in the overview: centre, half extents (local x, y, z) and yaw. */
  hit: { center: [number, number, number]; half: [number, number, number]; yaw: number };
}

export interface Hall {
  data: HallData;
  seats: Seat[];
  /** Live status per seat index (from the availability provider). */
  unavailable: Uint8Array;
  zones: ZoneInfo[];
  zoneById: Map<string, ZoneInfo>;
  /** Zone index of each seat. */
  seatZone: Uint16Array;
  seatByCode: Map<string, number>;
  categoryById: Map<string, Category>;
  providerLabel: string;
}

/** Eye point of a seat: above the floor point, a little behind the seat centre. */
export function eyeOf(seat: Seat): [number, number, number] {
  const [x, y, z] = seat.position;
  const back = 0.08;
  return [x + Math.sin(seat.yaw) * back, y + SPEC.eyeHeight, z + Math.cos(seat.yaw) * back];
}

/** Unit facing vector of a seat (plan). */
export function facingOf(seat: Seat): [number, number] {
  return [-Math.sin(seat.yaw), -Math.cos(seat.yaw)];
}

const CATEGORY_ORDER = ['I', 'II', 'III', 'IV', 'V'];

export function createHall(data: HallData, statuses: Map<string, SeatStatus>, providerLabel: string): Hall {
  const seats = data.seats;
  const zoneIndex = new Map(data.zones.map((z, i) => [z.id, i]));
  const unavailable = new Uint8Array(seats.length);
  const seatZone = new Uint16Array(seats.length);
  const seatByCode = new Map<string, number>();
  const groups: number[][] = data.zones.map(() => []);
  seats.forEach((s, i) => {
    const st = statuses.get(s.code) ?? s.status;
    unavailable[i] = st === 'unavailable' ? 1 : 0;
    const zi = zoneIndex.get(s.zone)!;
    seatZone[i] = zi;
    groups[zi]!.push(i);
    seatByCode.set(s.code, i);
  });

  const zones: ZoneInfo[] = data.zones.map((z, index) => {
    const idx = groups[index]!;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    let sx = 0;
    let sz = 0;
    let minPrice = Infinity;
    let maxPrice = 0;
    let free = 0;
    const cats = new Set<string>();
    for (const i of idx) {
      const s = seats[i]!;
      const [ex, ey, ez] = eyeOf(s);
      cx += ex;
      cy += ey;
      cz += ez;
      sx += Math.sin(s.yaw);
      sz += Math.cos(s.yaw);
      minPrice = Math.min(minPrice, s.price);
      maxPrice = Math.max(maxPrice, s.price);
      cats.add(s.category);
      if (!unavailable[i]) free++;
    }
    const n = Math.max(1, idx.length);
    const center: [number, number, number] = [cx / n, cy / n, cz / n];
    const yaw = Math.atan2(sx, sz);
    let radius = 0;
    // Oriented extents in the zone frame (local z = facing reversed, i.e. towards the back).
    const c = Math.cos(yaw);
    const sn = Math.sin(yaw);
    let lx0 = Infinity;
    let lx1 = -Infinity;
    let lz0 = Infinity;
    let lz1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const i of idx) {
      const s = seats[i]!;
      const [ex, ey, ez] = eyeOf(s);
      radius = Math.max(radius, Math.hypot(ex - center[0], ey - center[1], ez - center[2]));
      const dx = s.position[0] - center[0];
      const dz = s.position[2] - center[2];
      // Rotate by −yaw: local x across the zone, local z depth.
      const lx = dx * c - dz * sn;
      const lz = dx * sn + dz * c;
      lx0 = Math.min(lx0, lx);
      lx1 = Math.max(lx1, lx);
      lz0 = Math.min(lz0, lz);
      lz1 = Math.max(lz1, lz);
      y0 = Math.min(y0, s.position[1]);
      y1 = Math.max(y1, s.position[1]);
    }
    const isBox = z.kind === 'box';
    const padX = isBox ? 0.35 : 0.45;
    const padFront = 0.45;
    const padBack = isBox ? 0.9 : 0.5;
    const lcx = (lx0 + lx1) / 2;
    const lcz = (lz0 - padFront + lz1 + padBack) / 2;
    const hx = (lx1 - lx0) / 2 + padX;
    const hz = (lz1 + padBack - (lz0 - padFront)) / 2;
    const hy0 = y0 - 0.1;
    const hy1 = y1 + (isBox ? 2.2 : 1.3);
    // Back to world.
    const wx = center[0] + lcx * c + lcz * sn;
    const wz = center[2] - lcx * sn + lcz * c;
    const sortedCats = [...cats].sort((a, b) => CATEGORY_ORDER.indexOf(a) - CATEGORY_ORDER.indexOf(b));
    return {
      ...z,
      index,
      seatIdx: idx,
      total: idx.length,
      free,
      minPrice: Number.isFinite(minPrice) ? minPrice : 0,
      maxPrice,
      categories: sortedCats,
      center,
      radius,
      yaw,
      hit: { center: [wx, (hy0 + hy1) / 2, wz], half: [hx, (hy1 - hy0) / 2, hz], yaw },
    };
  });

  return {
    data,
    seats,
    unavailable,
    zones,
    zoneById: new Map(zones.map((z) => [z.id, z])),
    seatZone,
    seatByCode,
    categoryById: new Map(data.categories.map((c) => [c.id, c])),
    providerLabel,
  };
}
