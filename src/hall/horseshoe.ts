import { DEG, SPEC } from './spec.ts';

/**
 * The horseshoe curve in plan (x, z), parameterised by a signed arc length s
 * along the reference line: s = 0 at the back on the axis, s > 0 towards
 * DREAPTA (+x), s < 0 towards STÂNGA (−x), |s| = sEnd at the proscenium plane.
 *
 * A point can be pushed outwards (away from the hall) by an offset d along
 * the outward normal. Offsetting an arc gives an arc of radius R + d, and
 * offsetting a line gives a parallel line, so every offset curve is exact.
 */

const R = SPEC.horseshoe.radius;
const ZC = SPEC.horseshoe.centerZ;
const GAMMA = SPEC.horseshoe.convergeDeg * DEG;
/** End angle of the arc part (measured from +z). */
const PHI1 = Math.PI / 2 + GAMMA;
/** Arc length of the arc part, per side. */
export const ARC_LENGTH = R * PHI1;
/** Where the arc joins the straight side (right side). */
const XA = R * Math.sin(PHI1);
const ZA = ZC + R * Math.cos(PHI1);
/** Arc length per side from the axis to the proscenium plane (z = 0). */
export const S_END = ARC_LENGTH + ZA / Math.cos(GAMMA);

export interface PlanPoint {
  x: number;
  z: number;
  /** Outward unit normal (away from the hall). */
  nx: number;
  nz: number;
  /** Unit tangent in the direction of increasing s. */
  tx: number;
  tz: number;
}

/** Point of the horseshoe at signed arc length s, pushed outwards by d. */
export function horseshoeAt(s: number, d = 0): PlanPoint {
  const sign = s < 0 ? -1 : 1;
  const a = Math.abs(s);
  let x: number;
  let z: number;
  let nx: number;
  let nz: number;
  if (a <= ARC_LENGTH) {
    const phi = a / R;
    nx = Math.sin(phi);
    nz = Math.cos(phi);
    x = (R + d) * nx;
    z = ZC + (R + d) * nz;
  } else {
    const t = a - ARC_LENGTH;
    nx = Math.cos(GAMMA);
    nz = -Math.sin(GAMMA);
    x = XA - t * Math.sin(GAMMA) + d * nx;
    z = ZA - t * Math.cos(GAMMA) + d * nz;
  }
  if (sign < 0) {
    x = -x;
    nx = -nx;
  }
  // With the final (mirrored) normal, the tangent towards increasing s is (nz, −nx) on both sides.
  return { x, z, nx, nz, tx: nz, tz: -nx };
}

/** Length of the offset curve between s0 and s1 (s0 < s1) at offset d. */
export function offsetLength(s0: number, s1: number, d: number): number {
  // Split at the arc/line joins (±ARC_LENGTH) and at 0 (no join there, but symmetric).
  const cuts = [s0, s1, -ARC_LENGTH, ARC_LENGTH].filter((v) => v >= s0 && v <= s1).sort((a, b) => a - b);
  let total = 0;
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i]!;
    const b = cuts[i + 1]!;
    const mid = Math.abs((a + b) / 2);
    total += mid <= ARC_LENGTH ? ((b - a) * (R + d)) / R : b - a;
  }
  return total;
}

/**
 * The reference parameter s reached after travelling `len` metres along the
 * offset-d curve, starting at s0 (towards increasing s).
 */
export function sAtOffsetLength(s0: number, len: number, d: number): number {
  const knots = [-S_END, -ARC_LENGTH, ARC_LENGTH, Infinity];
  let s = s0;
  let left = len;
  for (let i = 0; i < knots.length - 1 && left > 1e-12; i++) {
    const lo = knots[i]!;
    const hi = knots[i + 1]!;
    if (s >= hi) continue;
    const onArc = lo === -ARC_LENGTH; // the middle segment is the arc
    const k = onArc ? (R + d) / R : 1; // metres of offset curve per metre of s
    const room = (hi - s) * k;
    if (room >= left) return s + left / k;
    left -= room;
    s = hi;
  }
  return s;
}

/** Offset of the ground-floor wall around the stalls at parameter s. */
export function groundWallOffset(s: number): number {
  const a = Math.abs(s);
  const { side, backExtra } = SPEC.groundWall;
  if (a >= ARC_LENGTH) return side;
  const phi = a / R;
  return side + backExtra * Math.cos(phi) ** 2;
}

/**
 * Signed horizontal distance from (x, z) to a curve given as offset(s) from the
 * horseshoe: positive inside the hall. Numeric (dense sampling); used by the
 * seat generator and tests, not per frame.
 */
export function insideDistance(x: number, z: number, offset: (s: number) => number = () => 0): number {
  let best = Infinity;
  let bestSigned = 0;
  const N = 1600;
  for (let i = 0; i <= N; i++) {
    const s = -S_END + (2 * S_END * i) / N;
    const p = horseshoeAt(s, offset(s));
    const dx = x - p.x;
    const dz = z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist < best) {
      best = dist;
      bestSigned = -(dx * p.nx + dz * p.nz) >= 0 ? dist : -dist;
    }
  }
  return bestSigned;
}

/** Sample the offset curve between s0 and s1 as a polyline (for meshes). */
export function sampleCurve(s0: number, s1: number, d: number | ((s: number) => number), stepDeg = 3): PlanPoint[] {
  const off = typeof d === 'number' ? () => d : d;
  const pts: PlanPoint[] = [];
  const stepArc = R * stepDeg * DEG;
  const knots = new Set<number>([s0, s1]);
  for (const j of [-ARC_LENGTH, ARC_LENGTH]) if (j > s0 && j < s1) knots.add(j);
  const sorted = [...knots].sort((a, b) => a - b);
  for (let k = 0; k < sorted.length - 1; k++) {
    const a = sorted[k]!;
    const b = sorted[k + 1]!;
    const onArc = Math.abs((a + b) / 2) < ARC_LENGTH;
    // Lines need few samples unless the offset varies along them.
    const n = onArc || typeof d !== 'number' ? Math.max(1, Math.ceil((b - a) / stepArc)) : 1;
    for (let i = 0; i < n; i++) {
      const s = a + ((b - a) * i) / n;
      pts.push(horseshoeAt(s, off(s)));
    }
  }
  pts.push(horseshoeAt(s1, off(s1)));
  return pts;
}

/** Same as sampleCurve but also returns the s of every sample. */
export function sampleParams(s0: number, s1: number, varying: boolean, stepDeg = 3): number[] {
  const stepArc = R * stepDeg * DEG;
  const knots = new Set<number>([s0, s1]);
  for (const j of [-ARC_LENGTH, ARC_LENGTH]) if (j > s0 && j < s1) knots.add(j);
  const sorted = [...knots].sort((a, b) => a - b);
  const out: number[] = [];
  for (let k = 0; k < sorted.length - 1; k++) {
    const a = sorted[k]!;
    const b = sorted[k + 1]!;
    const onArc = Math.abs((a + b) / 2) < ARC_LENGTH;
    const n = onArc || varying ? Math.max(1, Math.ceil((b - a) / stepArc)) : 1;
    for (let i = 0; i < n; i++) out.push(a + ((b - a) * i) / n);
  }
  out.push(s1);
  return out;
}
