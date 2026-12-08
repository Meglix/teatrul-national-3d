import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { PerspectiveCamera } from 'three';
import type { Hall } from '../data/hall.ts';
import { INTRO_SECONDS, introDone, look, skipIntro } from '../scene/look.ts';
import { actions, appStore, type AppState } from '../state/store.ts';
import {
  add,
  anglesOf,
  clamp,
  clampLook,
  clampOrbit,
  defaultOverview,
  deg,
  directionOf,
  easeInOutCubic,
  hallOutline,
  isPortrait,
  length,
  orbitPose,
  overviewLimits,
  scale,
  seatPose,
  STAGE_FOCUS,
  sub,
  vec,
  wrapAngle,
  zoneLimits,
  zoneOrbit,
  type CameraPose,
  type LookAngles,
  type Orbit,
  type OrbitLimits,
} from './cameraMath.ts';
import { flightSeconds, planFlight, type Flight, type PoseKind } from './flight.ts';

/**
 * Drives the single camera (same structure as the Cluj Arena demo):
 *
 *   intro ──► orbit (overview / zone) ◄──► flying ◄──► seat
 *
 * - The store says where the camera should be (view + zone + seat). When that
 *   changes, a new flight starts FROM THE CURRENT POSE, so rapid taps simply
 *   re-target; nothing is queued or snapped.
 * - Orbit (overview, zone): drag = rotate, wheel / pinch = zoom, within limits.
 * - Seat: drag = turn your head (±80°), wheel / pinch = zoom (field of view).
 * - The frame loop reads appStore.get() directly: moving the camera never
 *   re-renders React.
 */

/** A pointer that moves less than this (CSS px) is a tap, not a drag. */
export const TAP_SLOP_PX = 7;
const ORBIT_SPEED = 0.0055;
const TILT_SPEED = 0.004;

/**
 * Intro: from the back of the stalls, the curtain is up and the stage lights
 * come on; then the camera rises over the chandelier, through the (cut-away)
 * ceiling, and turns round to the overview above the stage.
 */
const INTRO_FROM: CameraPose = { position: vec(0, 3.0, 17.5), target: vec(0, 4.2, -4), fov: 50 };
const INTRO_HOLD = 1.5;
const introHandles = (to: CameraPose) => ({ p1: vec(0, 20, 16.5), p2: add(to.position, vec(0, 0, 20)) });

type Mode = 'intro' | 'flying' | 'orbit' | 'seat';

interface Rig {
  mode: Mode;
  key: string;
  aspect: number;
  pose: CameraPose;
  orbit: Orbit;
  limits: OrbitLimits;
  look: LookAngles;
  lookBase: LookAngles;
  fov: number;
  baseFov: number;
  recentering: boolean;
  recenterSeen: number;
  flight: Flight | null;
  flightStart: number;
  flightDur: number;
  dest: { kind: PoseKind; pose: CameraPose; orbit?: Orbit; limits?: OrbitLimits } | null;
  dragging: boolean;
}

const reducedMotion = (): boolean =>
  typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function stateKey(s: AppState): string {
  return `${s.view}|${s.view === 'overview' ? '' : s.selectedZone}|${s.view === 'seat' ? s.seatCode : ''}`;
}

export function CameraRig({ hall }: { hall: Hall }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const outline = useRef(hallOutline(hall));
  const rig = useRef<Rig | null>(null);
  if (!rig.current) {
    rig.current = {
      mode: 'intro',
      key: stateKey(appStore.get()),
      aspect: 1,
      pose: INTRO_FROM,
      orbit: { target: vec(0, 0, 0), azimuth: 0, elevation: 0, distance: 1, fov: 45 },
      limits: { azimuth: [0, 0], elevation: [0, 0], distance: [1, 1] },
      look: { yaw: 0, pitch: 0 },
      lookBase: { yaw: 0, pitch: 0 },
      fov: 52,
      baseFov: 52,
      recentering: false,
      recenterSeen: appStore.get().recenter,
      flight: null,
      flightStart: 0,
      flightDur: 1,
      dest: null,
      dragging: false,
    };
  }

  /** Where the store says the camera should be. */
  const destination = (s: AppState, aspect: number): NonNullable<Rig['dest']> => {
    if (s.view === 'seat' && s.seatCode) {
      const i = hall.seatByCode.get(s.seatCode);
      if (i !== undefined) {
        const seat = hall.seats[i]!;
        return { kind: 'seat', pose: seatPose(seat, aspect, hall.zoneById.get(seat.zone)?.kind) };
      }
    }
    if (s.view !== 'overview' && s.selectedZone) {
      const z = hall.zoneById.get(s.selectedZone);
      if (z) {
        const orbit = zoneOrbit(hall, z, aspect);
        return { kind: 'orbit', pose: orbitPose(orbit), orbit, limits: zoneLimits(orbit, z.kind) };
      }
    }
    const orbit = defaultOverview(aspect, outline.current);
    return { kind: 'orbit', pose: orbitPose(orbit), orbit, limits: overviewLimits(orbit) };
  };

  const settle = (r: Rig): void => {
    const d = r.dest!;
    if (d.kind === 'seat') {
      r.mode = 'seat';
      r.lookBase = anglesOf(d.pose.position, d.pose.target);
      r.look = { ...r.lookBase };
      r.fov = r.baseFov = d.pose.fov;
    } else {
      r.mode = 'orbit';
      r.orbit = d.orbit!;
      r.limits = d.limits!;
    }
  };

  const startFlight = (r: Rig, now: number): void => {
    const s = appStore.get();
    const dest = destination(s, r.aspect);
    const fromKind: PoseKind = r.mode === 'seat' || (r.mode === 'flying' && r.dest?.kind === 'seat' && length(sub(r.pose.position, r.dest.pose.position)) < 0.3) ? 'seat' : 'orbit';
    r.dest = dest;
    if (length(sub(dest.pose.position, r.pose.position)) < 0.02 && Math.abs(dest.pose.fov - r.pose.fov) < 0.1) {
      settle(r); // already there (e.g. the intro just ended on the overview pose)
      if (s.inTransit) actions.arrive();
      return;
    }
    r.flight = planFlight(r.pose, fromKind, dest.pose, dest.kind);
    r.flightDur = reducedMotion() ? 0.35 : flightSeconds(r.pose, dest.pose, dest.kind);
    r.flightStart = now;
    r.mode = 'flying';
  };

  // Input ------------------------------------------------------------------
  useEffect(() => {
    const el = gl.domElement;
    const r = rig.current!;
    el.style.touchAction = 'none';
    const pointers = new Map<number, { x: number; y: number }>();
    let downAt: { x: number; y: number } | null = null;
    let pinch: { dist: number; distance: number; fov: number } | null = null;
    let swallowClick = false;

    const pointerDistance = (): number => {
      const [a, b] = [...pointers.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 1;
    };
    const endIntro = (): void => {
      if (r.mode === 'intro') skipIntro();
    };
    const onClickCapture = (e: MouseEvent): void => {
      if (!swallowClick) return;
      swallowClick = false;
      e.stopPropagation();
    };
    const zoom = (factor: number): void => {
      if (r.mode === 'orbit') r.orbit = clampOrbit({ ...r.orbit, distance: r.orbit.distance * factor }, r.limits);
      else if (r.mode === 'seat') r.fov = clamp(r.fov * factor, Math.max(22, r.baseFov * 0.45), Math.min(85, r.baseFov * 1.25));
    };

    const onDown = (e: PointerEvent): void => {
      swallowClick = r.mode === 'intro';
      endIntro();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        downAt = { x: e.clientX, y: e.clientY };
        r.dragging = false;
      } else if (pointers.size === 2) {
        pinch = { dist: Math.max(1, pointerDistance()), distance: r.orbit.distance, fov: r.fov };
        r.dragging = true;
      }
    };
    const onMove = (e: PointerEvent): void => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const cur = { x: e.clientX, y: e.clientY };
      pointers.set(e.pointerId, cur);
      if (pointers.size >= 2) {
        if (pinch) {
          const f = pinch.dist / Math.max(1, pointerDistance());
          if (r.mode === 'orbit') r.orbit = clampOrbit({ ...r.orbit, distance: pinch.distance * f }, r.limits);
          else if (r.mode === 'seat') r.fov = clamp(pinch.fov * f, Math.max(22, r.baseFov * 0.45), Math.min(85, r.baseFov * 1.25));
        }
        return;
      }
      if (!downAt) return;
      if (!r.dragging) {
        if (Math.hypot(cur.x - downAt.x, cur.y - downAt.y) < TAP_SLOP_PX) return;
        r.dragging = true;
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          /* pointer already gone */
        }
        el.style.cursor = 'grabbing';
      }
      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      if (r.mode === 'orbit') {
        r.orbit = clampOrbit(
          { ...r.orbit, azimuth: r.orbit.azimuth - dx * ORBIT_SPEED, elevation: r.orbit.elevation + dy * TILT_SPEED },
          r.limits,
        );
      } else if (r.mode === 'seat') {
        r.recentering = false;
        const k = (r.fov * Math.PI) / 180 / Math.max(1, el.clientHeight);
        r.look = clampLook(r.lookBase, { yaw: r.look.yaw + dx * k, pitch: r.look.pitch + dy * k });
      }
    };
    const onUp = (e: PointerEvent): void => {
      pointers.delete(e.pointerId);
      if (el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 0) {
        downAt = null;
        r.dragging = false;
        el.style.cursor = '';
      } else downAt = [...pointers.values()][0] ?? null;
    };
    const onWheel = (e: WheelEvent): void => {
      endIntro();
      e.preventDefault();
      zoom(Math.exp(e.deltaY * 0.0012));
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      const s = appStore.get();
      if (s.cartOpen || s.zoneListOpen) {
        actions.back();
        return;
      }
      if (s.view !== 'overview') actions.back();
    };

    el.addEventListener('pointerdown', onDown);
    window.addEventListener('click', onClickCapture, true);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('keydown', onKey);
    if (reducedMotion()) skipIntro();
    return () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('click', onClickCapture, true);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
    };
  }, [gl]);

  // Frame loop -------------------------------------------------------------
  useFrame((state) => {
    const r = rig.current!;
    const now = state.clock.elapsedTime;
    const aspect = state.size.width / Math.max(1, state.size.height);
    const s = appStore.get();

    // Screen shape changed: re-frame for the new shape (keeps the user's rotation in orbit views).
    if (Math.abs(aspect - r.aspect) > 0.01) {
      const flipped = isPortrait(aspect) !== isPortrait(r.aspect);
      r.aspect = aspect;
      if (r.mode === 'orbit' || r.mode === 'seat') {
        const d = destination(s, aspect);
        if (d.kind === 'orbit' && r.mode === 'orbit') {
          const da = flipped ? 0 : r.orbit.azimuth - (r.dest?.orbit?.azimuth ?? r.orbit.azimuth);
          const de = flipped ? 0 : r.orbit.elevation - (r.dest?.orbit?.elevation ?? r.orbit.elevation);
          r.dest = d;
          r.orbit = clampOrbit({ ...d.orbit!, azimuth: d.orbit!.azimuth + da, elevation: d.orbit!.elevation + de }, d.limits!);
          r.limits = d.limits!;
        } else if (d.kind === 'seat' && r.mode === 'seat') {
          r.dest = d;
          r.fov = r.baseFov = d.pose.fov;
        }
      }
    }

    // Intro: on the stage, facing the house; then up and back to the overview.
    if (r.mode === 'intro') {
      const t = look.intro;
      if (!r.dest) {
        r.dest = destination(s, aspect);
        r.flight = planFlight(INTRO_FROM, 'orbit', r.dest.pose, 'orbit', introHandles(r.dest.pose));
      }
      if (introDone()) {
        // Finished (or skipped): fly the rest of the way from wherever the camera is.
        startFlight(r, now);
      } else {
        const u = clamp((t - INTRO_HOLD) / (INTRO_SECONDS - INTRO_HOLD), 0, 1);
        r.pose = r.flight!.sample(easeInOutCubic(u));
      }
      r.key = stateKey(s);
    } else {
      const key = stateKey(s);
      if (key !== r.key) {
        r.key = key;
        startFlight(r, now);
      }
    }
    if (look.intro >= INTRO_SECONDS && s.introPlaying) actions.endIntro();

    if (r.mode === 'flying' && r.flight) {
      const t = clamp((now - r.flightStart) / r.flightDur, 0, 1);
      r.pose = r.flight.sample(easeInOutCubic(t));
      if (t >= 1) {
        settle(r);
        if (appStore.get().inTransit) actions.arrive();
      }
    }

    if (r.mode === 'orbit') {
      r.pose = orbitPose(r.orbit);
    } else if (r.mode === 'seat') {
      if (s.recenter !== r.recenterSeen) {
        r.recenterSeen = s.recenter;
        r.recentering = true;
      }
      if (r.recentering) {
        const dy = wrapAngle(r.lookBase.yaw - r.look.yaw);
        const dp = r.lookBase.pitch - r.look.pitch;
        r.look = { yaw: r.look.yaw + dy * 0.12, pitch: r.look.pitch + dp * 0.12 };
        r.fov += (r.baseFov - r.fov) * 0.12;
        if (Math.abs(dy) + Math.abs(dp) < 0.002 && Math.abs(r.fov - r.baseFov) < 0.05) r.recentering = false;
      }
      const p = r.dest!.pose.position;
      r.pose = { position: p, target: add(p, scale(directionOf(r.look), 20)), fov: r.fov };
    } else if (s.recenter !== r.recenterSeen) r.recenterSeen = s.recenter;

    // Apply.
    const { position, target, fov } = r.pose;
    camera.position.set(position.x, position.y, position.z);
    camera.lookAt(target.x, target.y, target.z);
    if (Math.abs(camera.fov - fov) > 1e-3) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }, -2);

  return null;
}

/** Degrees between the seat's view and the stage centre (for "looking away" hints). */
export function offStageDegrees(camPos: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }): number {
  const toStage = sub(STAGE_FOCUS, vec(camPos.x, camPos.y, camPos.z));
  const c = (toStage.x * dir.x + toStage.y * dir.y + toStage.z * dir.z) / Math.max(1e-6, length(toStage));
  return deg(Math.acos(clamp(c, -1, 1)));
}
