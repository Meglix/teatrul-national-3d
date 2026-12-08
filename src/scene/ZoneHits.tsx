import { useMemo } from 'react';
import { BoxGeometry, EdgesGeometry, LineBasicMaterial, MeshBasicMaterial } from 'three';
import { TAP_SLOP_PX } from '../camera/CameraRig.tsx';
import type { Hall } from '../data/hall.ts';
import { actions, appStore, useAppState } from '../state/store.ts';
import { GOLD } from './materials.ts';

/**
 * Overview: one invisible box per zone (oriented around its seats). Hover
 * (mouse) highlights the zone and outlines it in gold; a tap flies to it.
 * The nearest box under the pointer wins, so the tier you can see in front
 * is the one you get.
 */
export function ZoneHits({ hall }: { hall: Hall }) {
  const view = useAppState((s) => s.view);
  const hovered = useAppState((s) => s.hoveredZone);
  const box = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const edges = useMemo(() => new EdgesGeometry(box), [box]);
  const hitMat = useMemo(() => new MeshBasicMaterial({ colorWrite: false, depthWrite: false }), []);
  const lineMat = useMemo(() => new LineBasicMaterial({ color: GOLD, transparent: true, opacity: 0.9 }), []);
  if (view !== 'overview') return null;
  const hz = hovered ? hall.zoneById.get(hovered) : undefined;
  return (
    <group>
      {hall.zones.map((z) => (
        <mesh
          key={z.id}
          geometry={box}
          material={hitMat}
          position={z.hit.center}
          rotation={[0, z.hit.yaw, 0]}
          scale={[z.hit.half[0] * 2, z.hit.half[1] * 2, z.hit.half[2] * 2]}
          onPointerMove={(e) => {
            if (e.pointerType !== 'mouse') return;
            e.stopPropagation();
            if (appStore.get().hoveredZone !== z.id) actions.hoverZone(z.id);
            document.body.style.cursor = 'pointer';
          }}
          onPointerOut={() => {
            if (appStore.get().hoveredZone === z.id) actions.hoverZone(null);
            document.body.style.cursor = '';
          }}
          onClick={(e) => {
            e.stopPropagation();
            const s = appStore.get();
            if (e.delta > TAP_SLOP_PX || s.introPlaying || s.view !== 'overview') return;
            document.body.style.cursor = '';
            actions.focusZone(z.id);
          }}
        />
      ))}
      {hz && (
        <lineSegments
          geometry={edges}
          material={lineMat}
          position={hz.hit.center}
          rotation={[0, hz.hit.yaw, 0]}
          scale={[hz.hit.half[0] * 2, hz.hit.half[1] * 2, hz.hit.half[2] * 2]}
        />
      )}
    </group>
  );
}
