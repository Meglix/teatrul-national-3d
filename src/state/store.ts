import { useSyncExternalStore } from 'react';

/**
 * The single source of UI/camera state (same idea as the Cluj Arena demo):
 * React components subscribe with `useAppState(selector)`; the camera loop
 * reads `appStore.get()` every frame without re-rendering. All changes go
 * through the named actions below.
 *
 *   overview ──tap a zone──► zone ──tap a free seat──► seat
 *      ▲                      │ ▲                       │
 *      └──── back / Esc ──────┘ └──── back / Esc ───────┘
 */
export type View = 'overview' | 'zone' | 'seat';

export const viewDepth = (v: View): number => (v === 'overview' ? 0 : v === 'zone' ? 1 : 2);

export interface CartItem {
  code: string;
  addedAt: number;
}

export interface AppState {
  view: View;
  inTransit: boolean;
  hoveredZone: string | null;
  selectedZone: string | null;
  seatCode: string | null;
  hoveredSeat: string | null;
  cart: CartItem[];
  cartOpen: boolean;
  zoneListOpen: boolean;
  toast: { text: string; id: number } | null;
  sceneReady: boolean;
  introPlaying: boolean;
  sceneFailure: 'no-webgl' | 'context-lost' | 'crash' | null;
  /** Bumped to ask the camera to look at the stage again in the seat view. */
  recenter: number;
}

const initialState: AppState = {
  view: 'overview',
  inTransit: false,
  hoveredZone: null,
  selectedZone: null,
  seatCode: null,
  hoveredSeat: null,
  cart: [],
  cartOpen: false,
  zoneListOpen: false,
  toast: null,
  sceneReady: false,
  introPlaying: true,
  sceneFailure: null,
  recenter: 0,
};

type Listener = () => void;
let state: AppState = initialState;
const listeners = new Set<Listener>();

function set(patch: Partial<AppState>): void {
  const next = { ...state, ...patch };
  const changed = (Object.keys(patch) as (keyof AppState)[]).some((k) => next[k] !== state[k]);
  if (!changed) return;
  state = next;
  listeners.forEach((l) => l());
}

export const appStore = {
  get: (): AppState => state,
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

let toastId = 0;

export const actions = {
  hoverZone(id: string | null): void {
    set({ hoveredZone: id });
  },
  hoverSeat(code: string | null): void {
    set({ hoveredSeat: code });
  },
  /** Fly to a zone. Safe mid-flight: the camera re-targets from where it is. */
  focusZone(id: string): void {
    const keepSeat = state.selectedZone === id ? state.seatCode : null;
    set({
      view: 'zone',
      selectedZone: id,
      seatCode: keepSeat,
      hoveredSeat: null,
      hoveredZone: null,
      inTransit: true,
      zoneListOpen: false,
      cartOpen: false,
    });
  },
  /** Choose a seat and fly into it. */
  selectSeat(zoneId: string, code: string): void {
    set({ view: 'seat', selectedZone: zoneId, seatCode: code, hoveredSeat: null, hoveredZone: null, inTransit: true, cartOpen: false });
  },
  back(): void {
    if (state.cartOpen) return set({ cartOpen: false });
    if (state.zoneListOpen) return set({ zoneListOpen: false });
    if (state.view === 'seat' && state.selectedZone) actions.focusZone(state.selectedZone);
    else if (state.view !== 'overview') actions.goToOverview();
  },
  goToOverview(): void {
    set({ view: 'overview', selectedZone: null, seatCode: null, hoveredSeat: null, inTransit: true, cartOpen: false });
  },
  arrive(): void {
    set({ inTransit: false });
  },
  openZoneList(open: boolean): void {
    set({ zoneListOpen: open, cartOpen: false });
  },
  openCart(open: boolean): void {
    set({ cartOpen: open, zoneListOpen: false });
  },
  addToCart(code: string): void {
    if (state.cart.some((c) => c.code === code)) {
      set({ toast: { text: 'Locul este deja în coș.', id: ++toastId } });
      return;
    }
    set({ cart: [...state.cart, { code, addedAt: Date.now() }], toast: { text: 'Adăugat în coș (simulare demo).', id: ++toastId } });
  },
  removeFromCart(code: string): void {
    set({ cart: state.cart.filter((c) => c.code !== code) });
  },
  clearToast(id: number): void {
    if (state.toast?.id === id) set({ toast: null });
  },
  showToast(text: string): void {
    set({ toast: { text, id: ++toastId } });
  },
  recenter(): void {
    set({ recenter: state.recenter + 1 });
  },
  markSceneReady(): void {
    set({ sceneReady: true });
  },
  endIntro(): void {
    set({ introPlaying: false });
  },
  failScene(reason: AppState['sceneFailure']): void {
    if (state.sceneFailure === null) set({ sceneFailure: reason });
  },
};

export function useAppState<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(appStore.subscribe, () => selector(state), () => selector(initialState));
}
