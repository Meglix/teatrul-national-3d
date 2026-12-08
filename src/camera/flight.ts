import {
  add,
  anglesOf,
  clamp,
  directionOf,
  length,
  lerpNumber,
  normalize,
  scale,
  STAGE_FOCUS,
  sub,
  type CameraPose,
  type Vec3,
} from './cameraMath.ts';

/**
 * Camera flights: a cubic Bézier from the current pose to the destination.
 *
 * A seat sits inside a box, under an overhang or on a steep balcony, so the
 * camera enters and leaves a seat along the spectator's own sightline to the
 * stage: the one line that is clear of parapets, partitions and the tier
 * above, by construction. It arrives from in front and settles back into the
 * seat while turning to face the stage. Overview and zone poses are out in the
 * open air of the hall (or above it, in the cut-away overview), so their
 * handles simply follow the chord.
 *
 * Orientation interpolates the view DIRECTION (yaw on the shortest arc, pitch
 * linearly), not the look-at point, so the view never tips through the floor.
 */

export type PoseKind = 'orbit' | 'seat';

export interface Flight {
  sample(u: number): CameraPose;
  /** Control points (for tests). */
  controls: [Vec3, Vec3, Vec3, Vec3];
}

function bezier(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, t: number): Vec3 {
  const s = 1 - t;
  const a = s * s * s;
  const b = 3 * s * s * t;
  const c = 3 * s * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
    z: a * p0.z + b * p1.z + c * p2.z + d * p3.z,
  };
}

/** Unit vector along a seat's sightline (eye → middle of the stage). */
export function sightline(eye: Vec3): Vec3 {
  return normalize(sub(STAGE_FOCUS, eye));
}

export function planFlight(
  from: CameraPose,
  fromKind: PoseKind,
  to: CameraPose,
  toKind: PoseKind,
  handles?: { p1: Vec3; p2: Vec3 },
): Flight {
  const a = from.position;
  const b = to.position;
  const chord = sub(b, a);
  const dist = length(chord);
  const k = clamp(dist * 0.38, 1.5, 10);
  const p1 = handles?.p1 ?? (fromKind === 'seat' ? add(a, scale(sightline(a), k)) : add(a, scale(chord, 0.33)));
  const p2 = handles?.p2 ?? (toKind === 'seat' ? add(b, scale(sightline(b), k)) : sub(b, scale(chord, 0.33)));

  const look0 = anglesOf(from.position, from.target);
  const look1 = anglesOf(to.position, to.target);
  const dYaw = Math.atan2(Math.sin(look1.yaw - look0.yaw), Math.cos(look1.yaw - look0.yaw));
  const d0 = length(sub(from.target, from.position));
  const d1 = length(sub(to.target, to.position));

  return {
    controls: [a, p1, p2, b],
    sample(u: number): CameraPose {
      const t = clamp(u, 0, 1);
      if (t === 0) return from;
      if (t === 1) return to;
      const p = bezier(a, p1, p2, b, t);
      // Turn a little later than the move when diving into a seat: you see where you are going first.
      const tl = toKind === 'seat' && fromKind !== 'seat' ? clamp((t - 0.15) / 0.8, 0, 1) : t;
      const turn = tl * tl * (3 - 2 * tl);
      const look = { yaw: look0.yaw + dYaw * turn, pitch: lerpNumber(look0.pitch, look1.pitch, turn) };
      const target = add(p, scale(directionOf(look), Math.max(5, lerpNumber(d0, d1, turn))));
      return { position: p, target, fov: lerpNumber(from.fov, to.fov, t) };
    },
  };
}

/** Flight time (s): longer for a longer path, a little longer into a seat. */
export function flightSeconds(from: CameraPose, to: CameraPose, toKind: PoseKind): number {
  const d = length(sub(to.position, from.position));
  return clamp(1.1 + d * 0.022, 1.2, 2.0) + (toKind === 'seat' ? 0.35 : 0);
}
