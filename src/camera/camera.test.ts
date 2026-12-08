import { describe, expect, it } from 'vitest';
import { createHall } from '../data/hall.ts';
import { generateHall } from '../hall/generate.ts';
import { SPEC } from '../hall/spec.ts';
import {
  anglesOf,
  clampLook,
  defaultOverview,
  directionOf,
  fitDistance,
  hallOutline,
  orbitPose,
  rad,
  seatPose,
  STAGE_FOCUS,
  sub,
  vec,
  zoneOrbit,
} from './cameraMath.ts';
import { planFlight, sightline } from './flight.ts';

const data = generateHall();
const hall = createHall(data, new Map(), 'test');

describe('camera maths', () => {
  it('angles and directions round-trip', () => {
    const a = vec(1, 2, 3);
    const b = vec(-4, 0.5, -9);
    const d = directionOf(anglesOf(a, b));
    const e = sub(b, a);
    const l = Math.hypot(e.x, e.y, e.z);
    expect(d.x).toBeCloseTo(e.x / l, 9);
    expect(d.y).toBeCloseTo(e.y / l, 9);
    expect(d.z).toBeCloseTo(e.z / l, 9);
  });

  it('fitDistance frames every point', () => {
    const pts = [vec(-10, 0, 0), vec(10, 0, 0), vec(0, 5, 8)];
    const d = fitDistance(vec(0, 0, 0), vec(0, 0.5, 1), 40, 1.6, pts, 0);
    const bigger = fitDistance(vec(0, 0, 0), vec(0, 0.5, 1), 40, 0.5, pts, 0);
    expect(d).toBeGreaterThan(10);
    expect(bigger).toBeGreaterThan(d); // a portrait screen needs more distance
  });

  it('the overview looks at the hall from the stage side (Stânga on the screen right, as on the map)', () => {
    const o = orbitPose(defaultOverview(16 / 9, hallOutline(hall)));
    expect(o.position.z).toBeLessThan(0);
    expect(o.target.z).toBeGreaterThan(o.position.z);
  });

  it('a seat view looks at the middle of the stage, from the eye point', () => {
    const seat = data.seats.find((s) => s.code === 'BALCON-C-R04-L08')!;
    const pose = seatPose(seat, 16 / 9, 'balcony');
    expect(pose.target).toEqual(STAGE_FOCUS);
    expect(pose.position.y).toBeCloseTo(seat.position[1] + SPEC.eyeHeight, 6);
  });

  it('looking around is limited', () => {
    const base = { yaw: 0, pitch: -0.1 };
    const l = clampLook(base, { yaw: 3, pitch: 2 });
    expect(l.yaw).toBeCloseTo(rad(80), 9);
    expect(l.pitch).toBeLessThanOrEqual(base.pitch + rad(40) + 1e-9);
  });

  it('third-tier zone views stay below the ceiling cove', () => {
    for (const id of ['BALCON-C', 'BALCON-S', 'GALERIE-D']) {
      const p = orbitPose(zoneOrbit(hall, hall.zoneById.get(id)!, 16 / 9));
      expect(p.position.y).toBeLessThan(SPEC.ceiling.coveStartY);
    }
  });
});

describe('flights', () => {
  it('start and end exactly at the two poses', () => {
    const a = orbitPose(defaultOverview(1.6, hallOutline(hall)));
    const b = seatPose(data.seats[10]!, 1.6, 'stalls');
    const f = planFlight(a, 'orbit', b, 'seat');
    expect(f.sample(0).position).toEqual(a.position);
    expect(f.sample(1).position).toEqual(b.position);
  });

  it('enter a seat along its sightline (from in front, clear of the parapet)', () => {
    const seat = data.seats.find((s) => s.code === 'LOJA-R1-D-03-L2')!;
    const b = seatPose(seat, 1.6, 'box');
    const a = orbitPose(zoneOrbit(hall, hall.zoneById.get('LOJA-R1-D-03')!, 1.6));
    const f = planFlight(a, 'orbit', b, 'seat');
    const p2 = f.controls[2];
    const dir = sightline(b.position);
    const d = sub(p2, b.position);
    const l = Math.hypot(d.x, d.y, d.z);
    expect((d.x * dir.x + d.y * dir.y + d.z * dir.z) / l).toBeCloseTo(1, 6);
  });
});
