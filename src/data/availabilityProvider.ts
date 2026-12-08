import type { Seat, SeatStatus } from './types.ts';

/**
 * ============================================================================
 *  Availability adapter: the ONE place where seat availability comes from.
 * ============================================================================
 *
 * The app asks a provider for the status of every seat of a performance and
 * never looks at where it came from. In the demo the statuses are the
 * SIMULATED ones stored in the seat data (public/data/sala-mare.json).
 *
 * Integrating a real ticketing system (Entertix for the theatre, Bilete.ro
 * for the Opera) means writing one provider that maps their answer to
 * `{ code, status }` and returning it from `getAvailabilityProvider()`.
 * The seat codes must match: either use their seat identifiers as `code` in
 * the seat data, or translate them in `parse`.
 */
export interface AvailabilityProvider {
  readonly id: string;
  /** Shown in the UI, e.g. "Disponibilitate simulată (demo)". */
  readonly label: string;
  /**
   * Status of the seats for one performance. Seats missing from the result
   * keep the status written in the seat data.
   */
  getAvailability(seats: readonly Seat[], performanceId?: string): Promise<Map<string, SeatStatus>>;
}

/** DEMO: the simulated statuses written in the seat data (deterministic, stable on reload). */
export const demoJsonProvider: AvailabilityProvider = {
  id: 'demo-json',
  label: 'Disponibilitate simulată (demo)',
  async getAvailability(seats) {
    return new Map(seats.map((s) => [s.code, s.status]));
  },
};

export interface HttpProviderOptions {
  id: string;
  label: string;
  /** Endpoint for one performance, e.g. (id) => `https://api.example/events/${id}/seats`. */
  url: (performanceId: string) => string;
  /** Map the provider's response to seat codes and statuses. */
  parse: (body: unknown) => { code: string; status: SeatStatus }[];
  headers?: Record<string, string>;
}

/**
 * Template for a real integration (not used by the demo). Credentials must
 * never ship in the browser: put a small server-side proxy in front of the
 * ticketing API and point `url` at it.
 */
export function createHttpProvider(opts: HttpProviderOptions): AvailabilityProvider {
  return {
    id: opts.id,
    label: opts.label,
    async getAvailability(seats, performanceId = 'default') {
      const res = await fetch(opts.url(performanceId), { headers: opts.headers });
      if (!res.ok) throw new Error(`${opts.id}: HTTP ${res.status}`);
      const known = new Set(seats.map((s) => s.code));
      const out = new Map<string, SeatStatus>();
      for (const { code, status } of opts.parse(await res.json())) if (known.has(code)) out.set(code, status);
      return out;
    },
  };
}

/** The provider in use. Swap this for a real one when integrating. */
export function getAvailabilityProvider(): AvailabilityProvider {
  return demoJsonProvider;
}
