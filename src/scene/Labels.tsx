import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';
import { Vector3 } from 'three';
import { SPEC } from '../hall/spec.ts';
import { appStore } from '../state/store.ts';
import { introDone } from './look.ts';

/**
 * Discreet names of the parts of the hall in the overview (SCENA, PARTER,
 * RANG I, RANG II, BALCON): DOM chips over the canvas, positioned from the
 * render loop through refs (no React re-render per frame).
 */
const back = SPEC.horseshoe.centerZ + SPEC.horseshoe.radius;
export const LABELS: { key: string; text: string; at: Vector3 }[] = [
  { key: 'scena', text: 'SCENA', at: new Vector3(0, SPEC.stage.floorY + 0.6, -6.5) },
  { key: 'parter', text: 'PARTER', at: new Vector3(0, 1.3, 13.5) },
  { key: 'r1', text: 'LOJE · RANG I', at: new Vector3(0, SPEC.tiers.R1.floorY + SPEC.parapetHeight + 0.35, back + 0.2) },
  { key: 'r2', text: 'LOJE · RANG II', at: new Vector3(0, SPEC.tiers.R2.floorY + SPEC.parapetHeight + 0.35, back + 0.3) },
  { key: 'b', text: 'BALCON · GALERIE', at: new Vector3(0, SPEC.tiers.B.floorY + SPEC.parapetHeight + 0.35, back + 0.5) },
];

export const labelEls: (HTMLDivElement | null)[] = LABELS.map(() => null);

export function LabelLayer() {
  return (
    <div className="labels" aria-hidden="true">
      {LABELS.map((l, i) => (
        <div
          key={l.key}
          className={`label label--${l.key}`}
          ref={(el) => {
            labelEls[i] = el;
          }}
        >
          {l.text}
        </div>
      ))}
    </div>
  );
}

export function LabelTracker() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const v = useRef(new Vector3());
  const fade = useRef(0);
  useFrame((_, delta) => {
    const s = appStore.get();
    const want = s.view === 'overview' && !s.inTransit && introDone() ? 1 : 0;
    fade.current += (want - fade.current) * Math.min(1, delta * 5);
    LABELS.forEach((l, i) => {
      const el = labelEls[i];
      if (!el) return;
      v.current.copy(l.at).project(camera);
      const visible = fade.current > 0.02 && v.current.z < 1;
      el.style.opacity = visible ? String(fade.current) : '0';
      if (!visible) return;
      const x = ((v.current.x + 1) / 2) * size.width;
      const y = ((1 - v.current.y) / 2) * size.height;
      el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    });
  });
  return null;
}
