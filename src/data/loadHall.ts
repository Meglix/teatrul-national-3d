import type { HallData, Seat } from './types.ts';

/**
 * Loads the seat data. It is a static file next to the app
 * (public/data/sala-mare.json), so it can be replaced — or served from an API
 * with the same shape — without rebuilding the code.
 */
export const HALL_DATA_URL = `${import.meta.env.BASE_URL}data/sala-mare.json`;

export class HallDataError extends Error {
  readonly problems: string[];
  constructor(problems: string[]) {
    super(`Datele sălii sunt invalide (${problems.length} probleme)`);
    this.problems = problems;
  }
}

export async function loadHallData(url = HALL_DATA_URL): Promise<HallData> {
  const res = await fetch(url);
  if (!res.ok) throw new HallDataError([`${url}: HTTP ${res.status}`]);
  return validateHallData(await res.json());
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Fail fast with a readable list of problems instead of a half-broken 3D scene. */
export function validateHallData(raw: unknown): HallData {
  const problems: string[] = [];
  const data = raw as Partial<HallData> | null;
  if (!data || typeof data !== 'object') throw new HallDataError(['fișierul nu conține un obiect JSON']);
  if (!Array.isArray(data.categories) || data.categories.length === 0) problems.push('categories: lipsesc');
  if (!Array.isArray(data.zones) || data.zones.length === 0) problems.push('zones: lipsesc');
  if (!Array.isArray(data.seats) || data.seats.length === 0) problems.push('seats: lipsesc');
  if (problems.length) throw new HallDataError(problems);

  const cats = new Set(data.categories!.map((c) => c.id));
  const zones = new Set(data.zones!.map((z) => z.id));
  const codes = new Set<string>();
  data.seats!.forEach((s: Seat, i) => {
    const where = `seats[${i}]${s && typeof s.code === 'string' ? ` (${s.code})` : ''}`;
    if (!s || typeof s.code !== 'string' || s.code === '') return problems.push(`${where}: cod lipsă`);
    if (codes.has(s.code)) problems.push(`${where}: cod duplicat`);
    codes.add(s.code);
    if (!zones.has(s.zone)) problems.push(`${where}: zonă necunoscută „${s.zone}”`);
    if (!cats.has(s.category)) problems.push(`${where}: categorie necunoscută „${s.category}”`);
    if (!isNum(s.row) || !isNum(s.number)) problems.push(`${where}: rând/loc invalid`);
    if (!isNum(s.price) || s.price < 0) problems.push(`${where}: preț invalid`);
    if (s.status !== 'available' && s.status !== 'unavailable') problems.push(`${where}: stare invalidă „${String(s.status)}”`);
    if (!Array.isArray(s.position) || s.position.length !== 3 || !s.position.every(isNum)) problems.push(`${where}: poziție 3D invalidă`);
    if (!isNum(s.yaw)) problems.push(`${where}: orientare (yaw) invalidă`);
  });
  if (problems.length) throw new HallDataError(problems.slice(0, 50));
  return data as HallData;
}
