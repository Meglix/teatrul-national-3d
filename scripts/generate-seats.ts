/**
 * Writes public/data/sala-mare.json: every seat of Sala Mare with its code,
 * zone, row, number, category, price, (simulated) status and 3D position.
 *
 *   node scripts/generate-seats.ts
 *
 * The geometry is estimated (src/hall/spec.ts, ASSUMPTIONS.md). When the real
 * seat list arrives, replace the JSON (same format, src/data/types.ts) and
 * stop running this script.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateHall } from '../src/hall/generate.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'public/data/sala-mare.json');

const hall = generateHall();
mkdirSync(dirname(out), { recursive: true });
// One seat per line: readable diffs, still compact.
const json =
  '{\n' +
  `  "meta": ${JSON.stringify(hall.meta)},\n` +
  `  "categories": [\n${hall.categories.map((c) => '    ' + JSON.stringify(c)).join(',\n')}\n  ],\n` +
  `  "zones": [\n${hall.zones.map((z) => '    ' + JSON.stringify(z)).join(',\n')}\n  ],\n` +
  `  "seats": [\n${hall.seats.map((s) => '    ' + JSON.stringify(s)).join(',\n')}\n  ]\n` +
  '}\n';
JSON.parse(json); // sanity
writeFileSync(out, json);

const groups = new Map<string, { seats: number; unavailable: number }>();
for (const s of hall.seats) {
  const z = hall.zones.find((zz) => zz.id === s.zone)!;
  const key = z.group;
  const g = groups.get(key) ?? { seats: 0, unavailable: 0 };
  g.seats++;
  if (s.status === 'unavailable') g.unavailable++;
  groups.set(key, g);
}
console.log(`Wrote ${out}`);
for (const [k, v] of groups) console.log(`  ${k.padEnd(7)} ${String(v.seats).padStart(4)} seats  (${v.unavailable} unavailable)`);
console.log(`  total   ${String(hall.seats.length).padStart(4)} seats in ${hall.zones.length} zones`);
