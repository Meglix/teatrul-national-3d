import { SPEC } from '../hall/spec.ts';
import { horseshoeAt, S_END } from '../hall/horseshoe.ts';
import type { ZoneInfo } from '../data/hall.ts';
import { eyeOf, type Hall } from '../data/hall.ts';
import type { Seat } from '../data/types.ts';

/** Pure camera maths (no three.js objects), shared by the rig and the tests. */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}
export const vec = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export const add = (a: Vec3, b: Vec3): Vec3 => vec(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a: Vec3, b: Vec3): Vec3 => vec(a.x - b.x, a.y - b.y, a.z - b.z);
export const scale = (a: Vec3, k: number): Vec3 => vec(a.x * k, a.y * k, a.z * k);
export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: Vec3, b: Vec3): Vec3 => vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const length = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
export const normalize = (a: Vec3): Vec3 => {
  const l = length(a);
  return l > 1e-9 ? scale(a, 1 / l) : vec(0, 0, -1);
};
export const lerpNumber = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const deg = (r: number): number => (r * 180) / Math.PI;
export const rad = (d: number): number => (d * Math.PI) / 180;
export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
export const easeInOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export interface CameraPose {
  position: Vec3;
  target: Vec3;
  /** Vertical field of view (degrees). */
  fov: number;
}

/** View direction as angles. yaw 0 = towards −z (the stage); pitch > 0 = up. */
export interface LookAngles {
  yaw: number;
  pitch: number;
}

export function anglesOf(from: Vec3, to: Vec3): LookAngles {
  const d = sub(to, from);
  return { yaw: Math.atan2(-d.x, -d.z), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) };
}

export function directionOf(a: LookAngles): Vec3 {
  const c = Math.cos(a.pitch);
  return vec(-Math.sin(a.yaw) * c, Math.sin(a.pitch), -Math.cos(a.yaw) * c);
}

export const isPortrait = (aspect: number): boolean => aspect < 0.9;

// ---------------------------------------------------------------------------
// Orbit (overview and zone view)
// ---------------------------------------------------------------------------

/**
 * The camera orbits a target. azimuth 0 puts the camera on the +z side of the
 * target (behind the audience), π on the stage side; elevation is the angle
 * above the horizontal.
 */
export interface Orbit {
  target: Vec3;
  azimuth: number;
  elevation: number;
  distance: number;
  fov: number;
}

export interface OrbitLimits {
  azimuth: [number, number];
  elevation: [number, number];
  distance: [number, number];
}

export function orbitOffset(azimuth: number, elevation: number): Vec3 {
  const c = Math.cos(elevation);
  return vec(Math.sin(azimuth) * c, Math.sin(elevation), Math.cos(azimuth) * c);
}

export function orbitPose(o: Orbit): CameraPose {
  return { position: add(o.target, scale(orbitOffset(o.azimuth, o.elevation), o.distance)), target: o.target, fov: o.fov };
}

export function clampOrbit(o: Orbit, l: OrbitLimits): Orbit {
  return {
    ...o,
    azimuth: clamp(o.azimuth, l.azimuth[0], l.azimuth[1]),
    elevation: clamp(o.elevation, l.elevation[0], l.elevation[1]),
    distance: clamp(o.distance, l.distance[0], l.distance[1]),
  };
}

/**
 * Smallest distance at which every point fits in the view (with a margin, as a
 * fraction of the half-screen), looking at `target` from direction `offsetDir`.
 */
export function fitDistance(target: Vec3, offsetDir: Vec3, fovDeg: number, aspect: number, points: Vec3[], margin = 0.06): number {
  const w = normalize(offsetDir);
  const f = scale(w, -1);
  let r = cross(f, vec(0, 1, 0));
  if (length(r) < 1e-6) r = vec(1, 0, 0);
  r = normalize(r);
  const u = cross(r, f);
  const tanV = Math.tan(rad(fovDeg) / 2) * (1 - margin);
  const tanH = tanV * aspect;
  const fits = (d: number): boolean => {
    const c = add(target, scale(w, d));
    for (const p of points) {
      const v = sub(p, c);
      const z = dot(v, f);
      if (z < 0.5) return false;
      if (Math.abs(dot(v, r)) > z * tanH || Math.abs(dot(v, u)) > z * tanV) return false;
    }
    return true;
  };
  let lo = 0.5;
  let hi = 400;
  if (!fits(hi)) return hi;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** Points that outline what the overview must show: every seat, the parapet line and the stage front. */
export function hallOutline(hall: Hall): Vec3[] {
  const pts: Vec3[] = [];
  for (const s of hall.seats) pts.push(vec(s.position[0], s.position[1] + 1.0, s.position[2]));
  for (let i = 0; i <= 16; i++) {
    const s = -S_END + (2 * S_END * i) / 16;
    const p = horseshoeAt(s, 0);
    pts.push(vec(p.x, 0.2, p.z));
  }
  const hw = SPEC.stage.portalHalfWidth;
  pts.push(vec(-hw, SPEC.stage.floorY, -2.5), vec(hw, SPEC.stage.floorY, -2.5));
  return pts;
}

export const OVERVIEW_TARGET = vec(0, 4.2, 10.2);

export function overviewFov(aspect: number): number {
  return isPortrait(aspect) ? 52 : 40;
}

/** Default overview: from above the stage, looking at the horseshoe (like the official map, Stânga on the screen's right). */
export function defaultOverview(aspect: number, outline: Vec3[]): Orbit {
  const azimuth = Math.PI;
  const elevation = rad(isPortrait(aspect) ? 46 : 36);
  const fov = overviewFov(aspect);
  const distance = fitDistance(OVERVIEW_TARGET, orbitOffset(azimuth, elevation), fov, aspect, outline, isPortrait(aspect) ? 0.04 : 0.1);
  return { target: OVERVIEW_TARGET, azimuth, elevation, distance, fov };
}

export function overviewLimits(base: Orbit): OrbitLimits {
  return {
    azimuth: [base.azimuth - rad(100), base.azimuth + rad(100)],
    elevation: [rad(10), rad(80)],
    distance: [base.distance * 0.45, base.distance * 1.35],
  };
}

// ---------------------------------------------------------------------------
// Zone view
// ---------------------------------------------------------------------------

const ZONE_ELEVATION: Record<ZoneInfo['kind'], number> = { stalls: 42, box: 25, balcony: 14, gallery: 14 };
const ZONE_DISTANCE: Record<ZoneInfo['kind'], [number, number]> = {
  stalls: [9, 40],
  box: [5.5, 8.5],
  balcony: [7, 22],
  gallery: [7, 15],
};
/**
 * The camera must stay below the ceiling cove when it looks at the third tier:
 * from above, the cove (correctly) hides the balcony behind it.
 */
const UNDER_COVE_Y = SPEC.ceiling.coveStartY - 0.5;

export function zoneOrbit(hall: Hall, zone: ZoneInfo, aspect: number): Orbit {
  const fov = isPortrait(aspect) ? 58 : 44;
  const target = vec(zone.center[0], zone.center[1] - 0.55, zone.center[2]);
  const azimuth = zone.yaw + Math.PI;
  const elevation = rad(ZONE_ELEVATION[zone.kind]);
  const pts: Vec3[] = [];
  for (const i of zone.seatIdx) {
    const s = hall.seats[i]!;
    pts.push(vec(s.position[0], s.position[1] + 0.2, s.position[2]), vec(s.position[0], s.position[1] + 1.0, s.position[2]));
  }
  const [dMin, dMax] = ZONE_DISTANCE[zone.kind];
  // On a phone the zone card covers the lower part of the screen: frame a little wider.
  const margin = isPortrait(aspect) ? 0.18 : 0.12;
  const fit = (e: number) => clamp(fitDistance(target, orbitOffset(azimuth, e), fov, aspect, pts, margin), dMin, dMax);
  let e = elevation;
  let distance = fit(e);
  if (zone.kind === 'balcony' || zone.kind === 'gallery') {
    for (let k = 0; k < 4 && target.y + distance * Math.sin(e) > UNDER_COVE_Y; k++) {
      e = Math.asin(clamp((UNDER_COVE_Y - target.y) / distance, -0.3, 1));
      distance = fit(e);
    }
  }
  return { target, azimuth, elevation: e, distance, fov };
}

export function zoneLimits(base: Orbit, kind: ZoneInfo['kind']): OrbitLimits {
  const swing = kind === 'box' ? 22 : 35;
  if (kind === 'balcony' || kind === 'gallery') {
    return {
      azimuth: [base.azimuth - rad(swing), base.azimuth + rad(swing)],
      elevation: [base.elevation - rad(12), base.elevation + rad(2)],
      distance: [base.distance * 0.55, base.distance * 1.08],
    };
  }
  return {
    azimuth: [base.azimuth - rad(swing), base.azimuth + rad(swing)],
    elevation: [Math.max(rad(2), base.elevation - rad(14)), Math.min(rad(78), base.elevation + rad(22))],
    distance: [base.distance * 0.55, base.distance * 1.3],
  };
}

// ---------------------------------------------------------------------------
// Seat view
// ---------------------------------------------------------------------------

export const STAGE_FOCUS = vec(SPEC.stageFocus.x, SPEC.stageFocus.y, SPEC.stageFocus.z);

/** Wider on a phone held upright, so the whole portal stays in view. */
export function seatFov(aspect: number): number {
  return isPortrait(aspect) ? 72 : 52;
}

/**
 * Front-row spectators at a parapet (boxes, balcony, galleries) lean forward a
 * little, as people do: the camera sits 0.3 m (galleries 0.35 m) ahead of the
 * upright eye point and 8 cm higher. Estimate, see ASSUMPTIONS.md.
 */
export function leanOf(seat: Seat, kind: ZoneInfo['kind'] | undefined): { forward: number; up: number } {
  if (seat.row !== 1 || !kind || kind === 'stalls') return { forward: 0, up: 0 };
  return { forward: kind === 'gallery' ? 0.35 : 0.3, up: 0.08 };
}

export function seatPose(seat: Seat, aspect: number, kind?: ZoneInfo['kind']): CameraPose {
  const [x, y, z] = eyeOf(seat);
  const lean = leanOf(seat, kind);
  const fx = -Math.sin(seat.yaw);
  const fz = -Math.cos(seat.yaw);
  return { position: vec(x + fx * lean.forward, y + lean.up, z + fz * lean.forward), target: STAGE_FOCUS, fov: seatFov(aspect) };
}

/** How far a seated spectator may turn their head from the stage. */
export const LOOK_LIMITS = { yaw: rad(80), pitchDown: rad(-45), pitchUp: rad(40) };

export function clampLook(base: LookAngles, look: LookAngles): LookAngles {
  const dy = clamp(wrapAngle(look.yaw - base.yaw), -LOOK_LIMITS.yaw, LOOK_LIMITS.yaw);
  return {
    yaw: base.yaw + dy,
    pitch: clamp(look.pitch, base.pitch + LOOK_LIMITS.pitchDown, Math.min(rad(80), base.pitch + LOOK_LIMITS.pitchUp)),
  };
}
