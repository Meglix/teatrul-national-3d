import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { actions, appStore } from './state/store.ts';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element in index.html');

// A small handle for the smoke test and for anyone exploring the demo from the console.
Object.assign(window, { __demo: { actions, appStore } });

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
