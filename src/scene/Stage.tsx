import { PerformanceMonitor } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { type ReactNode, useMemo, useRef, useState } from 'react';
import { SRGBColorSpace } from 'three';
import type { Hall } from '../data/hall.ts';
import { actions } from '../state/store.ts';
import { Effects, type QualityTier } from './Effects.tsx';
import { EnvironmentSetup, HallMeshes, Lights } from './Hall.tsx';
import { LabelLayer, LabelTracker } from './Labels.tsx';
import { LookDirector } from './look.ts';
import { missHandler, Seats } from './Seats.tsx';
import { ZoneHits } from './ZoneHits.tsx';
import './scene.css';

/** Calls actions.markSceneReady() once, after the first frame has rendered. */
function FirstFrame() {
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    setTimeout(() => actions.markSceneReady(), 0);
  });
  return null;
}

const params = () => new URLSearchParams(window.location.search);

function pinnedDpr(): number | null {
  const v = Number(params().get('dpr'));
  return Number.isFinite(v) && v > 0 ? Math.min(3, Math.max(0.5, v)) : null;
}

function pinnedTier(): QualityTier | null {
  const q = params().get('quality');
  return q === 'high' || q === 'medium' || q === 'low' ? q : null;
}

/**
 * Adaptive quality (as in the Cluj Arena demo): drei's PerformanceMonitor
 * samples the frame rate and steps down a ladder (resolution first, then
 * effects) when a device can't hold it, and back up when there is headroom.
 */
function useAdaptiveQuality() {
  const dprPin = useMemo(pinnedDpr, []);
  const tierPin = useMemo(pinnedTier, []);
  const max = Math.min(2, window.devicePixelRatio || 1);
  const ladder = useMemo(
    () => [
      { dpr: max, tier: 'high' as const },
      { dpr: Math.max(1, max * 0.75), tier: 'high' as const },
      { dpr: 1, tier: 'medium' as const },
      { dpr: Math.min(1, Math.max(0.75, max * 0.5)), tier: 'low' as const },
    ],
    [max],
  );
  const [step, setStep] = useState(0);
  const pinned = dprPin !== null || tierPin !== null;
  const level = ladder[step]!;
  const monitor = pinned ? null : (
    <PerformanceMonitor
      flipflops={3}
      onDecline={() => setStep((s) => Math.min(ladder.length - 1, s + 1))}
      onIncline={() => setStep((s) => Math.max(0, s - 1))}
      onFallback={() => setStep(ladder.length - 2)}
    />
  );
  return { dpr: dprPin ?? level.dpr, tier: tierPin ?? level.tier, monitor };
}

export function Stage({ hall, children }: { hall: Hall; children?: ReactNode }) {
  const { dpr, tier, monitor } = useAdaptiveQuality();
  return (
    <div className="stage" data-quality={tier} data-dpr={dpr}>
      <Canvas
        dpr={dpr}
        gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
        camera={{ fov: 50, near: 0.08, far: 400, position: [0, 3, 17.5] }}
        onCreated={({ gl, scene, camera }) => {
          gl.outputColorSpace = SRGBColorSpace;
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            actions.failScene('context-lost');
          });
          Object.assign(window, { __stage: { gl, scene, camera } });
        }}
        onPointerMissed={(e) => missHandler.current?.(e)}
      >
        <color attach="background" args={['#050203']} />
        <LookDirector />
        <EnvironmentSetup />
        <Lights />
        <HallMeshes />
        <Seats hall={hall} />
        <ZoneHits hall={hall} />
        <LabelTracker />
        <FirstFrame />
        {monitor}
        {children}
        <Effects tier={tier} />
      </Canvas>
      <LabelLayer />
    </div>
  );
}
