import type { Category, HallData, Seat, SeatStatus, Side, Zone } from '../data/types.ts';
import { groundWallOffset, horseshoeAt, insideDistance, offsetLength, sAtOffsetLength } from './horseshoe.ts';
import { SPEC } from './spec.ts';
import { hashString, mulberry32 } from '../util/random.ts';

/**
 * Builds the seat data of Sala Mare from the estimated geometry (spec.ts).
 * Pure: numbers in, data out. Run by scripts/generate-seats.ts, which writes
 * public/data/sala-mare.json; the app only reads that JSON.
 *
 * Seat counts are not invented per row: they are what physically fits in the
 * estimated geometry (seat widths, aisles, walls). With real data, the JSON is
 * replaced and this file is no longer needed.
 */

/**
 * Price categories of the Romanian National Opera Cluj-Napoca, 2024–2025
 * season (operacluj.ro/en/tickets), standard cast (the higher price applies
 * for some casts). Used only as an EXAMPLE in the demo.
 */
export const CATEGORIES: Category[] = [
  {
    id: 'I',
    name: 'Categoria I',
    price: 120,
    backPrice: 90,
    color: '#e2873b',
    description: 'Loje Rang I centrale și 7; parter rândurile 1–3 și centrul rândurilor 4–6',
  },
  {
    id: 'II',
    name: 'Categoria a II-a',
    price: 90,
    backPrice: 75,
    color: '#e8c24c',
    description: 'Loje Rang I 1–6; loje Rang II centrale și 7; parter rândurile 4–8',
  },
  {
    id: 'III',
    name: 'Categoria a III-a',
    price: 75,
    backPrice: 60,
    color: '#86bd4f',
    description: 'Loje Rang II 1–6; parter rândurile 9–14; balcon central rândurile 1–3',
  },
  {
    id: 'IV',
    name: 'Categoria a IV-a',
    price: 60,
    color: '#3eadd0',
    description: 'Parter rândurile 15–17; balcon central rândurile 4–10; balcoane laterale rândurile 1–2',
  },
  {
    id: 'V',
    name: 'Categoria a V-a',
    price: 40,
    color: '#b78ad9',
    description: 'Balcoane laterale (de la rândul 3) și galerii laterale',
  },
];

const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<string, Category>;

const pad2 = (n: number) => String(n).padStart(2, '0');
const round = (v: number) => Math.round(v * 1000) / 1000;
const sideWord = (side: Side) => (side === 'S' ? 'stânga' : side === 'D' ? 'dreapta' : 'central');

/** Yaw (radians) of a facing direction (fx, fz) in plan; 0 = towards −z. */
export function yawOf(fx: number, fz: number): number {
  return Math.atan2(-fx, -fz);
}

/** Unit plan direction from (x, z) towards the stage focus. */
function towardsStage(x: number, z: number): [number, number] {
  const dx = SPEC.stageFocus.x - x;
  const dz = SPEC.stageFocus.z - z;
  const l = Math.hypot(dx, dz) || 1;
  return [dx / l, dz / l];
}

/** Blend the inward normal of a row with the direction to the stage. */
function blendedYaw(nx: number, nz: number, x: number, z: number, k: number): number {
  const [sx, sz] = towardsStage(x, z);
  const fx = -nx * (1 - k) + sx * k;
  const fz = -nz * (1 - k) + sz * k;
  return yawOf(fx, fz);
}

interface Draft extends Omit<Seat, 'status'> {}

function seat(zone: string, code: string, row: number, number: number, category: string, price: number, x: number, y: number, z: number, yaw: number): Draft {
  return { code, zone, row, number, category, price, position: [round(x), round(y), round(z)], yaw: round(yaw) };
}

// ---------------------------------------------------------------------------
// Stalls (parter)
// ---------------------------------------------------------------------------

function stallsCategory(row: number, number: number): string {
  if (row <= 3) return 'I';
  if (row <= 6) return number <= 6 ? 'I' : 'II';
  if (row <= 8) return 'II';
  if (row <= 14) return 'III';
  return 'IV';
}

function buildStalls(): { zones: Zone[]; seats: Draft[] } {
  const st = SPEC.stalls;
  const zones: Zone[] = (['S', 'D'] as const).map((side) => ({
    id: `PARTER-${side}`,
    name: `Parter ${sideWord(side)}`,
    short: `Parter ${side === 'S' ? 'St.' : 'Dr.'}`,
    group: 'parter',
    side,
    kind: 'stalls',
  }));
  const seats: Draft[] = [];
  const cz = SPEC.rowCenterZ;
  for (let r = 1; r <= st.rows; r++) {
    const radius = st.row1Radius + (r - 1) * st.rowPitch;
    const y = (r - 1) * st.risePerRow;
    for (const side of ['S', 'D'] as const) {
      const sx = side === 'D' ? 1 : -1;
      const placed: Draft[] = [];
      for (let n = 1; n <= 40; n++) {
        const arc = st.centralAisle / 2 + st.seatPitch / 2 + (n - 1) * st.seatPitch;
        const th = arc / radius;
        const x = sx * radius * Math.sin(th);
        const z = cz + radius * Math.cos(th);
        // Outer edge of the seat must stay a side aisle away from the ground wall.
        const xo = sx * radius * Math.sin(th + st.seatPitch / 2 / radius);
        const zo = cz + radius * Math.cos(th + st.seatPitch / 2 / radius);
        if (insideDistance(xo, zo, groundWallOffset) < st.sideAisle) break;
        const cap = st.maxSeatsPerBlock[r];
        if (cap !== undefined && n > cap) break;
        const cat = stallsCategory(r, n);
        // Seats face the centre of their row arc (gently towards the stage).
        const yaw = yawOf(-x, cz - z);
        placed.push(seat(`PARTER-${side}`, `PARTER-${side}-R${pad2(r)}-L${pad2(n)}`, r, n, cat, CAT[cat]!.price, x, y, z, yaw));
      }
      seats.push(...placed);
    }
  }
  return { zones, seats };
}

// ---------------------------------------------------------------------------
// Boxes (loje), two ranks
// ---------------------------------------------------------------------------

/** s-range of a box along the horseshoe (s > 0 = dreapta). Box 1 is next to the stage. */
export function boxRange(side: Side, box?: number): [number, number] {
  const b = SPEC.boxes;
  if (side === 'C') return [-b.centralHalfWidth, b.centralHalfWidth];
  const n = box!;
  const inner = b.centralHalfWidth + (b.perSide - n) * b.width;
  const outer = inner + b.width;
  return side === 'D' ? [inner, outer] : [-outer, -inner];
}

/** Places `count` seats centred on the offset-d curve between s0 and s1; returns their s and points. */
export function placeAlong(s0: number, s1: number, d: number, count: number, pitch: number): { s: number; x: number; z: number; nx: number; nz: number }[] {
  const L = offsetLength(s0, s1, d);
  const start = (L - (count - 1) * pitch) / 2;
  const out = [];
  for (let i = 0; i < count; i++) {
    const s = sAtOffsetLength(s0, start + i * pitch, d);
    const p = horseshoeAt(s, d);
    out.push({ s, x: p.x, z: p.z, nx: p.nx, nz: p.nz });
  }
  return out;
}

function boxCategory(rank: 1 | 2, side: Side, box?: number): string {
  const top = side === 'C' || box === 7;
  if (rank === 1) return top ? 'I' : 'II';
  return top ? 'II' : 'III';
}

function buildBoxes(): { zones: Zone[]; seats: Draft[] } {
  const b = SPEC.boxes;
  const zones: Zone[] = [];
  const seats: Draft[] = [];
  for (const rank of [1, 2] as const) {
    const tier = rank === 1 ? SPEC.tiers.R1 : SPEC.tiers.R2;
    const rankName = rank === 1 ? 'Rang I' : 'Rang II';
    const defs: { side: Side; box?: number }[] = [{ side: 'C' }];
    for (let n = 1; n <= b.perSide; n++) defs.push({ side: 'S', box: n }, { side: 'D', box: n });
    for (const def of defs) {
      const id = def.side === 'C' ? `LOJA-R${rank}-C` : `LOJA-R${rank}-${def.side}-${pad2(def.box!)}`;
      zones.push({
        id,
        name: def.side === 'C' ? `Loja centrală · ${rankName}` : `Loja ${def.box} ${sideWord(def.side)} · ${rankName}`,
        short: def.side === 'C' ? 'Centrală' : `${def.box} ${def.side === 'S' ? 'St.' : 'Dr.'}`,
        group: rank === 1 ? 'rang1' : 'rang2',
        side: def.side,
        ...(def.box !== undefined ? { box: def.box } : {}),
        kind: 'box',
      });
      const [s0, s1] = boxRange(def.side, def.box);
      const cat = CAT[boxCategory(rank, def.side, def.box)]!;
      const front = def.side === 'C' ? b.centralFrontSeats : b.frontSeats;
      const back = def.side === 'C' ? b.centralBackSeats : b.backSeats;
      const rows: { row: number; d: number; count: number; rise: number; price: number }[] = [
        { row: 1, d: tier.setback + b.frontRowOffset, count: front, rise: 0, price: cat.price },
        { row: 2, d: tier.setback + b.backRowOffset, count: back, rise: b.backRowRise, price: cat.backPrice ?? cat.price },
      ];
      let number = 1;
      for (const row of rows) {
        let pts = placeAlong(s0, s1, row.d, row.count, b.seatPitch);
        // Number seats starting next to the stage: on the right side the stage is at larger s.
        if (def.side === 'D') pts = pts.reverse();
        if (def.side === 'C') pts = pts.sort((p, q) => p.x - q.x); // centre box: from stânga to dreapta
        for (const p of pts) {
          const yaw = blendedYaw(p.nx, p.nz, p.x, p.z, 0.55);
          const code = def.side === 'C' ? `LOJA-R${rank}-C-L${number}` : `LOJA-R${rank}-${def.side}-${pad2(def.box!)}-L${number}`;
          seats.push(seat(id, code, row.row, number, cat.id, row.price, p.x, tier.floorY + row.rise, p.z, yaw));
          number++;
        }
      }
    }
  }
  return { zones, seats };
}

// ---------------------------------------------------------------------------
// Third tier: central balcony, side wings, side galleries
// ---------------------------------------------------------------------------

function buildBalcony(): { zones: Zone[]; seats: Draft[] } {
  const bc = SPEC.balcony;
  const tier = SPEC.tiers.B;
  const zones: Zone[] = [
    { id: 'BALCON-C', name: 'Balcon central', short: 'Central', group: 'balcon', side: 'C', kind: 'balcony' },
    { id: 'BALCON-S', name: 'Balcon lateral stânga', short: 'Lateral St.', group: 'balcon', side: 'S', kind: 'balcony' },
    { id: 'BALCON-D', name: 'Balcon lateral dreapta', short: 'Lateral Dr.', group: 'balcon', side: 'D', kind: 'balcony' },
    { id: 'GALERIE-S', name: 'Galerie stânga', short: 'Galerie St.', group: 'balcon', side: 'S', kind: 'gallery' },
    { id: 'GALERIE-D', name: 'Galerie dreapta', short: 'Galerie Dr.', group: 'balcon', side: 'D', kind: 'gallery' },
  ];
  const seats: Draft[] = [];

  /** Fill rows of a block between s0 and s1, numbering from `startAt` ('low' = smaller x first). */
  const block = (zoneId: string, s0: number, s1: number, rows: number, category: (row: number) => string, order: 'left-to-right' | 'from-axis', segments?: [number, number][]) => {
    for (let r = 1; r <= rows; r++) {
      const d = tier.setback + bc.firstRowOffset + (r - 1) * bc.rowPitch;
      const y = tier.floorY + (r - 1) * bc.risePerRow;
      const pieces = segments ?? [[s0, s1]];
      let all: { x: number; z: number; nx: number; nz: number; s: number }[] = [];
      for (const [a, b] of pieces) {
        const L = offsetLength(a, b, d) - 2 * bc.blockAisle;
        const count = Math.max(0, Math.floor(L / bc.seatPitch));
        all = all.concat(placeAlong(a, b, d, count, bc.seatPitch));
      }
      if (order === 'left-to-right') all.sort((p, q) => p.x - q.x);
      else all.sort((p, q) => Math.abs(p.s) - Math.abs(q.s));
      all.forEach((p, i) => {
        const cat = CAT[category(r)]!;
        const yaw = blendedYaw(p.nx, p.nz, p.x, p.z, 0.4);
        seats.push(seat(zoneId, `${zoneId}-R${pad2(r)}-L${pad2(i + 1)}`, r, i + 1, cat.id, cat.price, p.x, y, p.z, yaw));
      });
    }
  };

  block('BALCON-C', bc.central.from, bc.central.to, bc.central.rows, (r) => (r <= 3 ? 'III' : 'IV'), 'left-to-right');
  for (const side of ['S', 'D'] as const) {
    const sg = side === 'D' ? 1 : -1;
    const [w0, w1] = side === 'D' ? [bc.wing.from, bc.wing.to] : [-bc.wing.to, -bc.wing.from];
    block(`BALCON-${side}`, w0, w1, bc.wing.rows, (r) => (r <= 2 ? 'IV' : 'V'), 'from-axis');
    const g = bc.gallery;
    const segs: [number, number][] = [
      [g.from, g.exitFrom],
      [g.exitTo, g.to],
    ].map(([a, b]) => (sg > 0 ? [a!, b!] : [-b!, -a!]) as [number, number]);
    block(`GALERIE-${side}`, 0, 0, g.rows, () => 'V', 'from-axis', segs);
  }
  return { zones, seats };
}

// ---------------------------------------------------------------------------
// DEMO availability: deterministic fake sales, stable across reloads
// ---------------------------------------------------------------------------

/**
 * Marks a share of seats as unavailable: per zone 25–45 %, sold in groups of
 * 1–4 adjacent seats of a row, front rows and seats near the aisle first, as
 * in a real sale. Boxes are often sold whole. Seeded, so every load shows the
 * same picture.
 */
export function simulateAvailability(seats: Draft[], seed = 1906): SeatStatus[] {
  const status: SeatStatus[] = seats.map(() => 'available');
  const byZone = new Map<string, number[]>();
  seats.forEach((s, i) => {
    const list = byZone.get(s.zone) ?? [];
    list.push(i);
    byZone.set(s.zone, list);
  });
  for (const [zone, idx] of byZone) {
    const rnd = mulberry32(seed ^ hashString(zone));
    if (zone.startsWith('LOJA')) {
      // A box is sold whole (≈25 %), partly (≈35 %) or not at all.
      const u = rnd();
      if (u < 0.25) idx.forEach((i) => (status[i] = 'unavailable'));
      else if (u < 0.6) {
        const k = 1 + Math.floor(rnd() * Math.max(1, idx.length - 2));
        // Front seats go first.
        idx.slice(0, k).forEach((i) => (status[i] = 'unavailable'));
      }
      continue;
    }
    const target = Math.round(idx.length * (0.25 + rnd() * 0.2));
    const rows = new Map<number, number[]>();
    for (const i of idx) {
      const r = seats[i]!.row;
      const list = rows.get(r) ?? [];
      list.push(i);
      rows.set(r, list);
    }
    const maxRow = Math.max(...rows.keys());
    let sold = 0;
    let guard = 0;
    while (sold < target && guard++ < 5000) {
      const i = idx[Math.floor(rnd() * idx.length)]!;
      const s = seats[i]!;
      // Front rows and low seat numbers (near the aisle / centre) sell first.
      const w = 0.25 + 0.75 * (1 - (s.row - 1) / Math.max(1, maxRow)) * (1 - Math.min(1, (s.number - 1) / 14) * 0.6);
      if (rnd() > w || status[i] === 'unavailable') continue;
      const row = rows.get(s.row)!;
      const at = row.indexOf(i);
      const size = 1 + Math.floor(rnd() * 4);
      for (let k = 0; k < size && at + k < row.length && sold < target; k++) {
        const j = row[at + k]!;
        if (status[j] === 'unavailable') break;
        status[j] = 'unavailable';
        sold++;
      }
    }
  }
  return status;
}

// ---------------------------------------------------------------------------

export function generateHall(): HallData {
  const parts = [buildStalls(), buildBoxes(), buildBalcony()];
  const zones = parts.flatMap((p) => p.zones);
  const drafts = parts.flatMap((p) => p.seats);
  const status = simulateAvailability(drafts);
  const seats: Seat[] = drafts.map((d, i) => ({ ...d, status: status[i]! }));
  return {
    meta: {
      venue: 'Teatrul Național „Lucian Blaga” Cluj-Napoca',
      hall: 'Sala Mare',
      usedBy: ['Teatrul Național „Lucian Blaga” Cluj-Napoca', 'Opera Națională Română Cluj-Napoca'],
      version: '0.1.0-demo',
      generatedBy: 'scripts/generate-seats.ts (geometrie estimată, vezi ASSUMPTIONS.md)',
      capacity: seats.length,
      priceNote:
        'Prețuri orientative: categoriile Operei Naționale Române Cluj-Napoca, stagiunea 2024–2025, distribuție standard. Exemplu pentru demo.',
      availabilityNote: 'Disponibilitate SIMULATĂ (demo), generată determinist; nu provine dintr-un sistem de ticketing.',
      disclaimer: 'Demo – vizualizare orientativă, neafiliată oficial.',
    },
    categories: CATEGORIES,
    zones,
    seats,
  };
}
