import { describe, expect, it } from 'vitest';
import { generateHall } from '../hall/generate.ts';
import { createHall } from './hall.ts';
import { HallDataError, validateHallData } from './loadHall.ts';
import { demoJsonProvider } from './availabilityProvider.ts';

const clone = () => JSON.parse(JSON.stringify(generateHall()));

describe('validateHallData', () => {
  it('accepts the generated data', () => {
    expect(() => validateHallData(clone())).not.toThrow();
  });

  it('rejects duplicate codes, unknown zones and bad statuses (in Romanian)', () => {
    const d = clone();
    d.seats[1].code = d.seats[0].code;
    d.seats[2].zone = 'NU-EXISTA';
    d.seats[3].status = 'maybe';
    try {
      validateHallData(d);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(HallDataError);
      expect((e as HallDataError).problems.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('rejects something that is not hall data at all', () => {
    expect(() => validateHallData(null)).toThrow(HallDataError);
    expect(() => validateHallData({ seats: 3 })).toThrow(HallDataError);
  });
});

describe('availability provider and hall index', () => {
  it('the demo provider returns the JSON statuses; the hall counts free seats per zone', async () => {
    const data = generateHall();
    const statuses = await demoJsonProvider.getAvailability(data.seats);
    expect(statuses.size).toBe(data.seats.length);
    const hall = createHall(data, statuses, demoJsonProvider.label);
    const free = hall.zones.reduce((a, z) => a + z.free, 0);
    expect(free).toBe(data.seats.filter((s) => s.status === 'available').length);
    for (const z of hall.zones) {
      expect(z.total).toBe(z.seatIdx.length);
      expect(z.hit.half.every((h) => h > 0)).toBe(true);
    }
  });

  it('a provider can override the JSON status', () => {
    const data = generateHall();
    const first = data.seats.find((s) => s.status === 'available')!;
    const hall = createHall(data, new Map([[first.code, 'unavailable']]), 'test');
    expect(hall.unavailable[hall.seatByCode.get(first.code)!]).toBe(1);
  });
});
