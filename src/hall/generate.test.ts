import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateHall } from './generate.ts';

const hall = generateHall();
const byGroup = (g: string) => hall.seats.filter((s) => hall.zones.find((z) => z.id === s.zone)!.group === g);

describe('seat generator', () => {
  it('produces the documented seat counts', () => {
    expect(hall.seats.length).toBe(895);
    expect(byGroup('parter').length).toBe(368);
    expect(byGroup('rang1').length).toBe(94);
    expect(byGroup('rang2').length).toBe(94);
    expect(byGroup('balcon').length).toBe(339);
    expect(hall.meta.capacity).toBe(hall.seats.length);
  });

  it('gives every seat a unique code in the documented format', () => {
    const codes = new Set(hall.seats.map((s) => s.code));
    expect(codes.size).toBe(hall.seats.length);
    const formats = [
      /^PARTER-[SD]-R\d{2}-L\d{2}$/,
      /^LOJA-R[12]-C-L\d+$/,
      /^LOJA-R[12]-[SD]-0[1-7]-L\d+$/,
      /^BALCON-[CSD]-R\d{2}-L\d{2}$/,
      /^GALERIE-[SD]-R\d{2}-L\d{2}$/,
    ];
    for (const s of hall.seats) {
      expect(formats.some((f) => f.test(s.code)), s.code).toBe(true);
      expect(s.code.startsWith(s.zone)).toBe(true);
    }
    expect(codes.has('PARTER-S-R05-L06')).toBe(true);
    expect(codes.has('LOJA-R1-D-03-L2')).toBe(true);
    expect(codes.has('BALCON-C-R04-L08')).toBe(true);
  });

  it('references only known zones and categories, with prices from the category', () => {
    const zones = new Set(hall.zones.map((z) => z.id));
    const cats = new Map(hall.categories.map((c) => [c.id, c]));
    for (const s of hall.seats) {
      expect(zones.has(s.zone)).toBe(true);
      const c = cats.get(s.category)!;
      expect(c).toBeDefined();
      expect([c.price, c.backPrice]).toContain(s.price);
    }
  });

  it('places seats at finite positions, never on top of each other', () => {
    for (const s of hall.seats) {
      expect(s.position.every(Number.isFinite)).toBe(true);
      expect(Number.isFinite(s.yaw)).toBe(true);
    }
    let min = Infinity;
    for (let i = 0; i < hall.seats.length; i++) {
      const a = hall.seats[i]!.position;
      for (let j = i + 1; j < hall.seats.length; j++) {
        const b = hall.seats[j]!.position;
        min = Math.min(min, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
      }
    }
    expect(min).toBeGreaterThan(0.5);
  });

  it('mirrors the left and right sides (Stânga = −x, Dreapta = +x)', () => {
    const s = hall.seats.find((x) => x.code === 'PARTER-S-R05-L03')!;
    const d = hall.seats.find((x) => x.code === 'PARTER-D-R05-L03')!;
    expect(s.position[0]).toBeLessThan(0);
    expect(d.position[0]).toBeCloseTo(-s.position[0], 6);
    expect(d.position[2]).toBeCloseTo(s.position[2], 6);
  });

  it('simulates availability deterministically, at a plausible level', () => {
    const again = generateHall();
    expect(again.seats.map((s) => s.status)).toEqual(hall.seats.map((s) => s.status));
    const share = hall.seats.filter((s) => s.status === 'unavailable').length / hall.seats.length;
    expect(share).toBeGreaterThan(0.2);
    expect(share).toBeLessThan(0.5);
  });

  it('matches the committed JSON (run `npm run data` after changing the generator)', () => {
    const file = JSON.parse(readFileSync(new URL('../../public/data/sala-mare.json', import.meta.url), 'utf8'));
    expect(file).toEqual(JSON.parse(JSON.stringify(hall)));
  });
});
