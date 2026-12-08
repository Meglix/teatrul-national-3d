import { useEffect, useState } from 'react';
import { CameraRig } from './camera/CameraRig.tsx';
import { getAvailabilityProvider } from './data/availabilityProvider.ts';
import { createHall, type Hall } from './data/hall.ts';
import { HallDataError, loadHallData } from './data/loadHall.ts';
import { Stage } from './scene/Stage.tsx';
import { installHistorySync } from './state/history.ts';
import { useAppState } from './state/store.ts';
import { Overlay } from './ui/Overlay.tsx';
import { DataError, SceneBoundary, SceneFailure, webglAvailable } from './ui/Screens.tsx';

/**
 * Composition root:
 *
 *   public/data/sala-mare.json ──loadHallData──► validated HallData
 *        └─ availabilityProvider (demo: the JSON's own simulated statuses)
 *             └─ createHall ──► Stage (3D, src/scene) + CameraRig (src/camera)
 *                              Overlay (Romanian DOM UI, src/ui)
 */
type Load = { state: 'loading' } | { state: 'ready'; hall: Hall } | { state: 'error'; problems: string[] };

export function App() {
  const failure = useAppState((s) => s.sceneFailure);
  const [load, setLoad] = useState<Load>({ state: 'loading' });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await loadHallData();
        const provider = getAvailabilityProvider();
        const statuses = await provider.getAvailability(data.seats);
        if (alive) setLoad({ state: 'ready', hall: createHall(data, statuses, provider.label) });
      } catch (error) {
        const problems = error instanceof HallDataError ? error.problems : [String(error instanceof Error ? error.message : error)];
        if (alive) setLoad({ state: 'error', problems });
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (failure) return <SceneFailure reason={failure} />;
  if (!webglAvailable()) return <SceneFailure reason="no-webgl" />;
  if (load.state === 'error') return <DataError problems={load.problems} />;
  if (load.state === 'loading')
    return (
      <div className="app">
        <div className="ui-loader">
          <p>Se încarcă planul sălii…</p>
        </div>
      </div>
    );
  return <HallApp hall={load.hall} />;
}

function HallApp({ hall }: { hall: Hall }) {
  useEffect(installHistorySync, []);
  return (
    <div className="app">
      <SceneBoundary>
        <Stage hall={hall}>
          <CameraRig hall={hall} />
        </Stage>
      </SceneBoundary>
      <Overlay hall={hall} />
    </div>
  );
}
