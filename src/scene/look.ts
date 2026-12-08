import { useFrame } from '@react-three/fiber';
import { appStore } from '../state/store.ts';

/**
 * The "look" of the hall: a few numbers every scene component reads in its own
 * useFrame, written once per frame by <LookDirector/> (priority −1, runs first).
 * Same idea as the Cluj Arena demo, retuned for a theatre:
 *
 *  house  house lights 0…1 (chandelier, box bulbs, fill). Full during the
 *         intro, then dimmed: brighter in the overview (you read the plan),
 *         darker in the seat view (the stage carries the picture).
 *  stage  stage lighting 0…1: comes up during the intro, stays up.
 *  intro  seconds since the intro started (≥ INTRO_SECONDS when done/skipped).
 */
export const look = {
  house: 1,
  stage: 0,
  intro: 0,
};

export const INTRO_SECONDS = 5.2;

let introStartMs: number | null = null;
let framesSeen = 0;

export function skipIntro(): void {
  look.intro = INTRO_SECONDS;
}

export const introDone = (): boolean => look.intro >= INTRO_SECONDS;

export function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

const HOUSE_LEVEL = { overview: 0.72, zone: 0.55, seat: 0.3 } as const;

export function LookDirector() {
  useFrame((_, delta) => {
    // Intro clock: wall-clock seconds since the second frame (the first one compiles shaders).
    if (look.intro < INTRO_SECONDS && ++framesSeen > 1) {
      const now = performance.now();
      if (introStartMs === null) introStartMs = now - look.intro * 1000;
      look.intro = Math.min(INTRO_SECONDS, (now - introStartMs) / 1000);
    }
    const t = look.intro;
    const target = HOUSE_LEVEL[appStore.get().view];
    // Intro: house lights full, then they dim while the stage comes up (≈ curtain-up).
    const introHouse = 1 - smoothstep(0.6, 2.4, t) * (1 - target);
    const k = Math.min(1, delta * 2.2);
    if (t < INTRO_SECONDS) look.house = introHouse;
    else look.house += (target - look.house) * k;
    look.stage = smoothstep(0.2, 1.8, t);
  }, -1);
  return null;
}
