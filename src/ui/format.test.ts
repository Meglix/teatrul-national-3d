import { describe, expect, it } from 'vitest';
import { generateHall } from '../hall/generate.ts';
import { freeSeats, priceRange, seatView } from './format.ts';

describe('format', () => {
  it('uses Romanian plurals', () => {
    expect(freeSeats(0)).toBe('niciun loc liber');
    expect(freeSeats(1)).toBe('1 loc liber');
    expect(freeSeats(5)).toBe('5 locuri libere');
    expect(freeSeats(19)).toBe('19 locuri libere');
    expect(freeSeats(20)).toBe('20 de locuri libere');
    expect(freeSeats(101)).toBe('101 locuri libere');
    expect(freeSeats(599)).toBe('599 de locuri libere');
  });

  it('formats prices', () => {
    expect(priceRange(60, 60)).toBe('60 lei');
    expect(priceRange(60, 120)).toBe('60–120 lei');
  });

  it('central stalls seats face the stage; side galleries do not', () => {
    const seats = generateHall().seats;
    const central = seatView(seats.find((s) => s.code === 'PARTER-S-R08-L01')!);
    const gallery = seatView(seats.find((s) => s.code === 'GALERIE-D-R01-L05')!);
    expect(central.sideText).toBe('frontală');
    expect(gallery.side).toBeGreaterThan(central.side + 30);
  });
});
