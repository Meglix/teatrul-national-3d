import { Component, type ErrorInfo, type ReactNode } from 'react';
import { actions, type AppState } from '../state/store.ts';
import { ArchMark } from './icons.tsx';

const FAILURE: Record<NonNullable<AppState['sceneFailure']>, { title: string; body: string }> = {
  'no-webgl': {
    title: 'Browserul nu poate afișa sala 3D',
    body: 'Vizualizarea are nevoie de WebGL. Încearcă un browser actualizat (Chrome, Safari, Firefox, Edge) sau activează accelerarea grafică.',
  },
  'context-lost': {
    title: 'Placa grafică a oprit vizualizarea',
    body: 'Se întâmplă uneori pe telefoane când memoria e plină. Reîncarcă pagina pentru a continua.',
  },
  crash: {
    title: 'Vizualizarea 3D s-a oprit',
    body: 'A apărut o eroare neașteptată. Reîncarcă pagina; dacă se repetă, încearcă alt browser.',
  },
};

export function SceneFailure({ reason }: { reason: NonNullable<AppState['sceneFailure']> }) {
  const t = FAILURE[reason];
  return <Screen title={t.title} body={t.body} />;
}

export function DataError({ problems }: { problems: string[] }) {
  return (
    <Screen title="Datele sălii nu au putut fi încărcate" body="Fișierul cu locuri lipsește sau nu are formatul așteptat.">
      {problems.length > 0 && (
        <ul className="ui-screen__problems">
          {problems.slice(0, 8).map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </Screen>
  );
}

function Screen({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <main className="ui-screen" role="alert">
      <div className="ui-screen__card">
        <ArchMark size={40} />
        <h1>{title}</h1>
        <p>{body}</p>
        {children}
        <button type="button" className="ui-btn ui-btn--gold" onClick={() => window.location.reload()}>
          Reîncarcă
        </button>
      </div>
    </main>
  );
}

export class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.warn('3D scene failed:', error, info.componentStack);
    actions.failScene('crash');
  }
  render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

export function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
