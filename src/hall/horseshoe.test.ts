import { describe, expect, it } from 'vitest';
import { horseshoeAt, insideDistance, offsetLength, S_END, sAtOffsetLength } from './horseshoe.ts';
import { SPEC } from './spec.ts';

describe('horseshoe curve', () => {
  it('starts at the back on the axis and ends at the proscenium plane', () => {
    const back = horseshoeAt(0);
    expect(back.x).toBeCloseTo(0, 9);
    expect(back.z).toBeCloseTo(SPEC.horseshoe.centerZ + SPEC.horseshoe.radius, 9);
    expect(horseshoeAt(S_END).z).toBeCloseTo(0, 6);
    expect(horseshoeAt(-S_END).z).toBeCloseTo(0, 6);
  });

  it('is symmetric: s > 0 is Dreapta (+x)', () => {
    for (const s of [3, 10, 18, 24]) {
      const a = horseshoeAt(s, 0.5);
      const b = horseshoeAt(-s, 0.5);
      expect(a.x).toBeGreaterThan(0);
      expect(b.x).toBeCloseTo(-a.x, 9);
      expect(b.z).toBeCloseTo(a.z, 9);
    }
  });

  it('offsets outwards, and arc length on an offset curve inverts', () => {
    const p0 = horseshoeAt(5, 0);
    const p1 = horseshoeAt(5, 1);
    expect(Math.hypot(p1.x - p0.x, p1.z - p0.z)).toBeCloseTo(1, 6);
    expect(insideDistance(p0.x - p0.nx * 0.5, p0.z - p0.nz * 0.5)).toBeGreaterThan(0);
    const len = offsetLength(-4, 12, 1.4);
    expect(sAtOffsetLength(-4, len, 1.4)).toBeCloseTo(12, 4);
  });
});
