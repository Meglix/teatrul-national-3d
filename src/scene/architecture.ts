import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, SphereGeometry, Vector3 } from 'three';
import { boxRange } from '../hall/generate.ts';
import { groundWallOffset, horseshoeAt, insideDistance, S_END, sampleParams } from '../hall/horseshoe.ts';
import { SPEC } from '../hall/spec.ts';
import { arcWall, box, Bucket, column, grid as gridOf, quad, radialBox, sweep, type Profile } from './meshBuilder.ts';

/**
 * The whole auditorium, procedurally, grouped by material. All numbers come
 * from src/hall/spec.ts (estimates, see ASSUMPTIONS.md).
 */

export type MaterialKey =
  | 'parquet'
  | 'carpet'
  | 'damask'
  | 'frieze'
  | 'parapetR1'
  | 'parapetR2'
  | 'parapetB'
  | 'sofit'
  | 'gold'
  | 'velvet'
  | 'drape'
  | 'ceiling'
  | 'dark'
  | 'wood'
  | 'stageFloor'
  | 'black'
  | 'backdrop'
  | 'ivory'
  /** The gilded portal frame and its cartouche: hidden by the renderer when the camera is above the stage (cut-away). */
  | 'portalGold';

export interface Architecture {
  meshes: Partial<Record<MaterialKey, BufferGeometry>>;
  /** Warm lamp bulbs (sconces on the pilasters). */
  bulbs: Vector3[];
}

const T = SPEC.tiers;
const SLAB = SPEC.slabThickness;
const PH = SPEC.parapetHeight;
const PT = SPEC.parapetThickness;
const BOX_DEPTH = SPEC.boxes.depth;
const BOX_END = SPEC.boxes.centralHalfWidth + SPEC.boxes.perSide * SPEC.boxes.width; // 20.0
const COVE_Y = SPEC.ceiling.coveStartY;
const CEIL_Y = SPEC.ceiling.y;
const CZ = SPEC.rowCenterZ;
/** Depth behind the parapet where box partitions are only parapet-high (front row zone). */
const PARTITION_OPEN = 0.85;

/** s boundaries between boxes on both sides, including the outer ends. */
function boxBoundaries(): number[] {
  const out = new Set<number>();
  out.add(-SPEC.boxes.centralHalfWidth);
  out.add(SPEC.boxes.centralHalfWidth);
  for (let n = 1; n <= SPEC.boxes.perSide; n++) {
    for (const side of ['S', 'D'] as const) {
      const [a, b] = boxRange(side, n);
      out.add(Math.round(a * 1e6) / 1e6);
      out.add(Math.round(b * 1e6) / 1e6);
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** Floor height of the stalls at plan point (x, z): a gentle rake following the rows. */
export function stallsFloorY(x: number, z: number): number {
  const rho = Math.hypot(x, z - CZ);
  const r = (rho - SPEC.stalls.row1Radius) / SPEC.stalls.rowPitch;
  return Math.max(0, Math.min(SPEC.stalls.rows - 1, r)) * SPEC.stalls.risePerRow;
}

function buildStallsFloor(b: Record<MaterialKey, Bucket>) {
  const step = 0.35;
  const x0 = -10.6;
  const z0 = 0;
  const nx = Math.ceil(21.2 / step);
  const nz = Math.ceil(24.5 / step);
  const pos: number[] = [];
  const uv: number[] = [];
  const pit = SPEC.pit;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const xa = x0 + i * step;
      const za = z0 + j * step;
      const cx = xa + step / 2;
      const cz = za + step / 2;
      const rho = Math.hypot(cx, cz - CZ);
      if (rho < pit.railRadius + 0.2 && Math.abs(cx) < pit.halfWidth) continue; // pit + rail
      if (rho < pit.apronRadius) continue; // under the apron
      if (insideDistance(cx, cz, groundWallOffset) < -0.2) continue;
      const corners: [number, number][] = [
        [xa, za + step],
        [xa + step, za + step],
        [xa + step, za],
        [xa, za],
      ];
      const v = corners.map(([x, z]) => [x, stallsFloorY(x, z), z] as const);
      // Two triangles facing up: (0,1,2), (0,2,3) with corners ordered counter-clockwise from above.
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const p = v[k]!;
        pos.push(p[0], p[1], p[2]);
        uv.push(p[0] / 2, p[2] / 2);
      }
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  b.parquet.add(g);

  // Red carpet in the central aisle, from the pit rail to behind the last row.
  const half = SPEC.stalls.centralAisle / 2 - 0.08;
  const zStart = CZ + pit.railRadius + 0.25;
  const zEnd = CZ + SPEC.stalls.row1Radius + (SPEC.stalls.rows - 1) * SPEC.stalls.rowPitch + 1.4;
  const n = Math.ceil((zEnd - zStart) / 0.5);
  const pts: Vector3[][] = [];
  const uvs: [number, number][][] = [];
  for (let k = 0; k <= n; k++) {
    const z = zStart + ((zEnd - zStart) * k) / n;
    const y = stallsFloorY(0, z) + 0.012;
    pts.push([new Vector3(-half, y, z), new Vector3(half, y, z)]);
    uvs.push([
      [0, z],
      [1, z],
    ]);
  }
  // Rows run towards +z, columns towards +x: (+z) × (+x) = +y → faces up.
  b.carpet.add(gridOf(pts, uvs));
}


function buildPit(b: Record<MaterialKey, Bucket>) {
  const pit = SPEC.pit;
  const th = (r: number) => Math.asin(Math.min(1, pit.halfWidth / r));
  // Pit floor (polar strip between the apron edge and the rail).
  const n = 40;
  const pts: Vector3[][] = [];
  const uvs: [number, number][][] = [];
  const t1 = th(pit.railRadius);
  for (let i = 0; i <= n; i++) {
    const t = -t1 + (2 * t1 * i) / n;
    const ri = pit.apronRadius - 0.3;
    const ro = pit.railRadius;
    pts.push([
      new Vector3(ro * Math.sin(t), pit.floorY, CZ + ro * Math.cos(t)),
      new Vector3(ri * Math.sin(t), pit.floorY, CZ + ri * Math.cos(t)),
    ]);
    uvs.push([
      [t * 10, 1],
      [t * 10, 0],
    ]);
  }
  b.dark.add(gridOf(pts, uvs));
  // Rail: wall facing the pit (inwards), top, and the face towards the audience.
  arcWall(b.wood, CZ, pit.railRadius, -t1, t1, pit.floorY, 0.95, false);
  arcWall(b.wood, CZ, pit.railRadius + 0.18, -t1, t1, 0, 0.95, true);
  // rail cap
  const cap: Vector3[][] = [];
  const capUv: [number, number][][] = [];
  for (let i = 0; i <= n; i++) {
    const t = -t1 + (2 * t1 * i) / n;
    const r0 = pit.railRadius - 0.02;
    const r1 = pit.railRadius + 0.2;
    cap.push([new Vector3(r1 * Math.sin(t), 0.97, CZ + r1 * Math.cos(t)), new Vector3(r0 * Math.sin(t), 0.97, CZ + r0 * Math.cos(t))]);
    capUv.push([
      [t * 20, 1],
      [t * 20, 0],
    ]);
  }
  b.velvet.add(gridOf(cap, capUv));
  // Stage front (apron edge) facing the pit and the audience.
  const ta = th(pit.apronRadius);
  arcWall(b.wood, CZ, pit.apronRadius, -ta, ta, pit.floorY, SPEC.stage.floorY, true);
  // Pit side walls.
  for (const sx of [-1, 1]) {
    const x = sx * pit.halfWidth;
    const za = CZ + Math.sqrt(pit.apronRadius ** 2 - x * x);
    const zb = CZ + Math.sqrt(pit.railRadius ** 2 - x * x);
    const A = new Vector3(x, pit.floorY, za);
    const B = new Vector3(x, pit.floorY, zb);
    const C = new Vector3(x, 0, zb);
    const D = new Vector3(x, 0, za);
    // Face the inside of the pit.
    if (sx > 0) quad(b.wood, A, B, C, D);
    else quad(b.wood, A, D, C, B);
  }
  // A few music stands and chairs in the pit (tiny, they only read as "orchestra").
  for (let i = 0; i < 26; i++) {
    const t = -t1 * 0.85 + (1.7 * t1 * (i % 13)) / 12;
    const r = pit.apronRadius + 0.7 + (i < 13 ? 0 : 1.1);
    const x = r * Math.sin(t);
    const z = CZ + r * Math.cos(t);
    box(b.black, x - 0.2, x + 0.2, pit.floorY, pit.floorY + 0.45, z - 0.2, z + 0.2);
    box(b.black, x - 0.22, x + 0.22, pit.floorY + 0.95, pit.floorY + 1.25, z - 0.5, z - 0.47);
  }
}

function buildStage(b: Record<MaterialKey, Bucket>) {
  const st = SPEC.stage;
  const y = st.floorY;
  const hw = st.halfWidth;
  // Stage floor behind the portal (faces up).
  quad(b.stageFloor, new Vector3(-hw, y, 0), new Vector3(hw, y, 0), new Vector3(hw, y, -st.depth), new Vector3(-hw, y, -st.depth), [
    [0, 0],
    [8, 0],
    [8, 6],
    [0, 6],
  ]);
  // Apron in front of the portal: between z = 0 and the apron arc.
  const ta = Math.asin(SPEC.pit.halfWidth / SPEC.pit.apronRadius);
  const pts: Vector3[][] = [];
  const uvs: [number, number][][] = [];
  const n = 30;
  for (let i = 0; i <= n; i++) {
    const t = -ta + (2 * ta * i) / n;
    const x = SPEC.pit.apronRadius * Math.sin(t);
    const z = CZ + SPEC.pit.apronRadius * Math.cos(t);
    pts.push([new Vector3(x, y, z), new Vector3(x, y, 0)]);
    uvs.push([
      [x / 2.5, z / 2.5],
      [x / 2.5, 0],
    ]);
  }
  b.stageFloor.add(gridOf(pts, uvs));
  // Stage house walls (black, facing the stage).
  const H = st.houseHeight;
  quad(b.black, new Vector3(-hw, y, -st.depth), new Vector3(hw, y, -st.depth), new Vector3(hw, H, -st.depth), new Vector3(-hw, H, -st.depth));
  quad(b.black, new Vector3(hw, y, 0), new Vector3(hw, H, 0), new Vector3(hw, H, -st.depth), new Vector3(hw, y, -st.depth));
  quad(b.black, new Vector3(-hw, y, -st.depth), new Vector3(-hw, H, -st.depth), new Vector3(-hw, H, 0), new Vector3(-hw, y, 0));
  // Wings (masking flats) and borders.
  for (const z of [-2.6, -5.6, -8.6, -11.6]) {
    for (const sx of [-1, 1]) {
      const xi = sx * (st.portalHalfWidth + 0.6 + (-z / 15) * 0.8);
      const xo = sx * hw;
      if (sx > 0) quad(b.black, new Vector3(xi, y, z), new Vector3(xo, y, z), new Vector3(xo, 10, z), new Vector3(xi, 10, z));
      else quad(b.black, new Vector3(xo, y, z), new Vector3(xi, y, z), new Vector3(xi, 10, z), new Vector3(xo, 10, z));
    }
    quad(b.black, new Vector3(-hw, 8.9, z), new Vector3(hw, 8.9, z), new Vector3(hw, 12, z), new Vector3(-hw, 12, z));
  }
  // Painted backdrop.
  quad(b.backdrop, new Vector3(-10, y, -13.4), new Vector3(10, y, -13.4), new Vector3(10, y + 10, -13.4), new Vector3(-10, y + 10, -13.4));
  // A simple, generic set: a wide platform with steps, and two columns.
  box(b.wood, -4.5, 4.5, y, y + 0.6, -11.5, -8.0);
  box(b.wood, -3.2, 3.2, y, y + 0.3, -8.0, -7.4);
  for (const sx of [-1, 1]) {
    const c = new CylinderGeometry(0.32, 0.36, 5.6, 16);
    c.translate(sx * 3.4, y + 0.6 + 2.8, -9.6);
    b.ivory.add(c);
    box(b.gold, sx * 3.4 - 0.45, sx * 3.4 + 0.45, y + 0.6 + 5.6, y + 0.6 + 5.9, -10.05, -9.15);
  }
  box(b.ivory, -3.85, 3.85, y + 6.5, y + 7.1, -10.0, -9.2);
}

function buildProscenium(b: Record<MaterialKey, Bucket>) {
  const st = SPEC.stage;
  const hw = st.portalHalfWidth;
  const top = st.floorY + st.portalHeight;
  const W = 8.6;
  const z = 0;
  const u = (x: number, y: number): [number, number] => [x / 4, y / 4];
  // Wall around the portal, facing the audience (+z). Counter-clockwise seen from +z.
  const face = (x0: number, x1: number, y0: number, y1: number) =>
    quad(b.frieze, new Vector3(x0, y0, z), new Vector3(x1, y0, z), new Vector3(x1, y1, z), new Vector3(x0, y1, z), [u(x0, y0), u(x1, y0), u(x1, y1), u(x0, y1)]);
  face(-W, -hw, -0.3, CEIL_Y + 0.3);
  face(hw, W, -0.3, CEIL_Y + 0.3);
  face(-hw, hw, top, CEIL_Y + 0.3);
  // Gilded portal frame.
  const f = 0.55;
  const dz = 0.4;
  box(b.portalGold, -hw - f, -hw, st.floorY - 0.05, top + f, z, z + dz);
  box(b.portalGold, hw, hw + f, st.floorY - 0.05, top + f, z, z + dz);
  box(b.portalGold, -hw - f, hw + f, top, top + f, z, z + dz);
  // Cartouche above the portal.
  const cart = new SphereGeometry(0.9, 18, 10);
  cart.scale(1.4, 1, 0.25);
  cart.translate(0, top + f + 0.9, z + 0.1);
  b.portalGold.add(cart);
}

/** Box tiers R1 and R2: slab front, parapet, floor, back wall, ceiling, partitions, pilasters, drapes. */
function buildBoxTier(b: Record<MaterialKey, Bucket>, which: 'R1' | 'R2', bulbs: Vector3[]) {
  const tier = T[which];
  const above = which === 'R1' ? T.R2 : T.B;
  const f = tier.floorY;
  const sb = tier.setback;
  const ceil = above.floorY - SLAB; // underside of the tier above
  const back = sb + BOX_DEPTH;
  const parapetMat = which === 'R1' ? b.parapetR1 : b.parapetR2;
  const s0 = -BOX_END;
  const s1 = BOX_END;
  // Slab fascia (front face below the parapet) — wall seen from the hall: profile goes down.
  sweep(b.gold, s0, s1, [
    [sb - 0.03, f + 0.02],
    [sb - 0.03, f - 0.08],
  ]);
  sweep(b.frieze, s0, s1, [
    [sb, f - 0.08],
    [sb, f - SLAB],
  ], { uMetres: 3, vFromY: { y0: f - SLAB - 0.3, y1: f + 0.2 } });
  // Parapet: front (texture), top (velvet), back (into the box).
  sweep(parapetMat, s0, s1, [
    [sb, f + PH],
    [sb, f],
  ], { uMetres: 1.3, vFromY: { y0: f, y1: f + PH } });
  sweep(b.velvet, s0, s1, [
    [sb + PT, f + PH],
    [sb - 0.03, f + PH],
  ]);
  sweep(b.gold, s0, s1, [
    [sb - 0.03, f + PH],
    [sb - 0.03, f + PH - 0.05],
  ]);
  sweep(b.damask, s0, s1, [
    [sb + PT, f],
    [sb + PT, f + PH],
  ], { uMetres: 0.8, vMetres: 0.8 });
  // Box floor (up), back wall (seen from inside the box: profile down), ceiling (down).
  sweep(b.carpet, s0, s1, [
    [back, f + 0.005],
    [sb + PT, f + 0.005],
  ]);
  sweep(b.damask, s0, s1, [
    [back, ceil],
    [back, f],
  ], { uMetres: 0.8, vMetres: 0.8 });
  sweep(b.sofit, s0, s1, [
    [sb - 0.05, ceil],
    [back, ceil],
  ], { uMetres: 2.6, vMetres: 2.4 });
  // Back-row step in each box.
  sweep(b.carpet, s0, s1, [
    [back, f + SPEC.boxes.backRowRise],
    [sb + SPEC.boxes.backRowOffset - 0.4, f + SPEC.boxes.backRowRise],
    [sb + SPEC.boxes.backRowOffset - 0.4, f],
  ]);
  // End walls at both ends of the box run.
  for (const s of [s0, s1]) radialBox(b.damask, s, sb, back + 0.05, f - SLAB, ceil, 0.15);
  // Partitions + gilded pilasters + lamps.
  for (const s of boxBoundaries()) {
    // Full height at the back; in front (where the front row sits) only a low
    // screen, so a front-row spectator can see past it (estimate, ASSUMPTIONS.md).
    radialBox(b.damask, s, sb + PT + PARTITION_OPEN, back, f, ceil, 0.1);
    radialBox(b.damask, s, sb + PT, sb + PT + PARTITION_OPEN, f, f + PH + 0.15, 0.1);
    radialBox(b.gold, s, sb - 0.08, sb + PT, f + PH, ceil, 0.17);
    const p = horseshoeAt(s, sb - 0.2);
    bulbs.push(new Vector3(p.x, f + PH + 1.0, p.z));
  }
  // Drapes: a sagging valance and two side panels per box opening.
  const ranges: [number, number][] = [[-SPEC.boxes.centralHalfWidth, SPEC.boxes.centralHalfWidth]];
  for (let n = 1; n <= SPEC.boxes.perSide; n++) ranges.push(boxRange('S', n), boxRange('D', n));
  for (const [a, c] of ranges) {
    const w = c - a;
    const d = sb + 0.12;
    const ss = sampleParams(a + 0.09, c - 0.09, true, 2);
    const pts: Vector3[][] = [];
    const uvs: [number, number][][] = [];
    for (const s of ss) {
      const t = (s - a) / w;
      const p = horseshoeAt(s, d + 0.03 * Math.sin(t * Math.PI * 7));
      const sag = 0.28 + 0.3 * Math.sin(Math.PI * t);
      pts.push([new Vector3(p.x, ceil, p.z), new Vector3(p.x, ceil - sag, p.z)]);
      uvs.push([
        [t * 4, 1],
        [t * 4, 0],
      ]);
    }
    b.drape.add(gridOf(pts, uvs));
    for (const [e0, e1] of [
      [a + 0.09, a + 0.36],
      [c - 0.36, c - 0.09],
    ] as const) {
      const ps: Vector3[][] = [];
      const us: [number, number][][] = [];
      for (const s of sampleParams(e0, e1, true, 0.6)) {
        const t = (s - e0) / (e1 - e0);
        const p = horseshoeAt(s, d + 0.04 * Math.sin(t * Math.PI * 3));
        ps.push([new Vector3(p.x, ceil - 0.05, p.z), new Vector3(p.x, f + PH + 0.35, p.z)]);
        us.push([
          [t, 1],
          [t, 0],
        ]);
      }
      b.drape.add(gridOf(ps, us));
    }
  }
}

/** Proscenium boxes (avanscenă) and the wall between the last box and the portal. */
function buildProsceniumSides(b: Record<MaterialKey, Bucket>, bulbs: Vector3[]) {
  const { prosceniumFrom: p0, prosceniumTo: p1 } = SPEC.boxes;
  for (const sg of [-1, 1]) {
    const range = (a: number, c: number): [number, number] => (sg > 0 ? [a, c] : [-c, -a]);
    // Solid wall from the end of the boxes to the portal, from the ground wall top to the cove.
    const [w0, w1] = range(BOX_END, S_END);
    sweep(b.frieze, w0, w1, [
      [0.25, COVE_Y],
      [0.25, T.R1.floorY - SLAB],
    ], { uMetres: 2.6, vFromY: { y0: 2, y1: COVE_Y } });
    // Between the third tier gallery end and the wall.
    for (const which of ['R1', 'R2'] as const) {
      const f = T[which].floorY;
      const [a, c] = range(p0, p1);
      const bulge = (s: number) => {
        const t = (Math.abs(s) - p0) / (p1 - p0);
        return -0.55 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
      };
      // Dark opening on the wall.
      sweep(b.dark, a + 0.25, c - 0.25, [
        [0.23, f + 2.5],
        [0.23, f],
      ]);
      // Bulging balconette: front face, top, underside.
      sweep(b.parapetR2, a, c, [
        [0.05, f + PH + 0.05],
        [0.05, f - 0.35],
      ], { offset: bulge, uMetres: 1.3, vFromY: { y0: f - 0.35, y1: f + PH + 0.05 } });
      sweep(b.velvet, a, c, [
        [0.25, f + PH + 0.05],
        [0.03, f + PH + 0.05],
      ], { offset: (s) => bulge(s) * 0.9 });
      sweep(b.sofit, a, c, [
        [0.05, f - 0.35],
        [0.25, f - 0.35],
      ], { offset: (s) => bulge(s) });
      // Columns and a valance.
      for (const s of [a, c]) {
        column(b.gold, s, -0.05, f + PH, f + 2.9, 0.14);
        const p = horseshoeAt(s, -0.3);
        bulbs.push(new Vector3(p.x, f + 1.9, p.z));
      }
      const ss = sampleParams(a + 0.2, c - 0.2, true, 2);
      const pts: Vector3[][] = [];
      const uvs: [number, number][][] = [];
      for (const s of ss) {
        const t = (s - a - 0.2) / (c - a - 0.4);
        const p = horseshoeAt(s, 0.15);
        pts.push([new Vector3(p.x, f + 2.75, p.z), new Vector3(p.x, f + 2.75 - 0.3 - 0.35 * Math.sin(Math.PI * t), p.z)]);
        uvs.push([
          [t * 4, 1],
          [t * 4, 0],
        ]);
      }
      b.drape.add(gridOf(pts, uvs));
    }
  }
}

/** Third tier: parapet, stepped floors of the central balcony, wings and galleries, walls and recess ceilings. */
function buildThirdTier(b: Record<MaterialKey, Bucket>, bulbs: Vector3[]) {
  const bc = SPEC.balcony;
  const f = T.B.floorY;
  const sb = T.B.setback;
  const end = bc.gallery.to;
  // Fascia + parapet along the whole tier.
  sweep(b.frieze, -end, end, [
    [sb, f - 0.06],
    [sb, f - SLAB],
  ], { uMetres: 3, vFromY: { y0: f - SLAB - 0.3, y1: f + 0.2 } });
  sweep(b.gold, -end, end, [
    [sb - 0.03, f + 0.02],
    [sb - 0.03, f - 0.08],
  ]);
  sweep(b.parapetB, -end, end, [
    [sb, f + PH],
    [sb, f],
  ], { uMetres: 1.3, vFromY: { y0: f, y1: f + PH } });
  sweep(b.velvet, -end, end, [
    [sb + PT, f + PH],
    [sb - 0.03, f + PH],
  ]);
  sweep(b.damask, -end, end, [
    [sb + PT, f],
    [sb + PT, f + PH],
  ], { uMetres: 0.8, vMetres: 0.8 });

  type Block = { a: number; c: number; rows: number; recess: boolean };
  const blocks: Block[] = [];
  const mirror = (a: number, c: number, rows: number, recess: boolean) => {
    blocks.push({ a, c, rows, recess }, { a: -c, c: -a, rows, recess });
  };
  blocks.push({ a: bc.central.from, c: bc.central.to, rows: bc.central.rows, recess: true });
  mirror(bc.central.to, bc.wing.from, 0, false); // exits
  mirror(bc.wing.from, bc.wing.to, bc.wing.rows, true);
  mirror(bc.wing.to, bc.gallery.from, 0, false);
  mirror(bc.gallery.from, bc.gallery.to, bc.gallery.rows, false);

  const rowD = (k: number) => sb + bc.firstRowOffset + (k - 1) * bc.rowPitch;
  const rowY = (k: number) => f + (k - 1) * bc.risePerRow;
  const LOW_CEIL = 12.9;

  for (const blk of blocks) {
    const N = Math.max(1, blk.rows);
    const dBack = blk.rows === 0 ? sb + 2.0 : rowD(N) + 0.55;
    const topY = rowY(N);
    // Stepped floor: from the back, inwards, down each riser.
    const prof: Profile = [[dBack, topY]];
    for (let k = N; k >= 1; k--) {
      const dFront = k === 1 ? sb + PT : rowD(k) - bc.rowPitch / 2;
      prof.push([dFront, rowY(k)]);
      if (k > 1) prof.push([dFront, rowY(k - 1)]);
    }
    sweep(b.carpet, blk.a, blk.c, prof, { uMetres: 1, vMetres: 1 });
    // Back wall and ceiling.
    const ceilBack = blk.recess ? topY + 2.6 : LOW_CEIL;
    sweep(b.damask, blk.a, blk.c, [
      [dBack, ceilBack],
      [dBack, topY],
    ], { uMetres: 0.8, vMetres: 0.8 });
    if (blk.rows === 0) {
      // Exit doorway (dark) in the back wall.
      const mid = (blk.a + blk.c) / 2;
      sweep(b.dark, mid - 0.45, mid + 0.45, [
        [dBack - 0.02, topY + 2.1],
        [dBack - 0.02, topY],
      ]);
    }
    if (blk.recess) {
      sweep(b.sofit, blk.a, blk.c, [
        [sb - 0.05, COVE_Y],
        [dBack, ceilBack],
      ], { uMetres: 2.6, vMetres: 2.4 });
    } else {
      sweep(b.sofit, blk.a, blk.c, [
        [sb - 0.05, LOW_CEIL],
        [dBack, LOW_CEIL],
      ], { uMetres: 2.6, vMetres: 2.4 });
      // Frieze wall above the opening, up to the cove.
      sweep(b.frieze, blk.a, blk.c, [
        [sb, COVE_Y],
        [sb, LOW_CEIL],
      ], { uMetres: 2.6, vFromY: { y0: LOW_CEIL - 1, y1: COVE_Y } });
    }
    // Side walls of the block (thin slabs across the curve).
    for (const s of [blk.a, blk.c]) {
      radialBox(b.damask, s, sb + PT + PARTITION_OPEN, dBack, f - SLAB, blk.recess ? COVE_Y : LOW_CEIL, 0.12);
      radialBox(b.damask, s, sb + PT, sb + PT + PARTITION_OPEN, f - SLAB, f + PH + 0.15, 0.12);
    }
  }
  // Pilasters along the arcade (not across the central balcony and wings).
  const pil = [bc.central.to, bc.wing.from, bc.wing.to, bc.gallery.from, 12.4, bc.gallery.exitFrom, bc.gallery.exitTo, 17.2, bc.gallery.to];
  for (const s0 of pil)
    for (const s of [s0, -s0]) {
      radialBox(b.gold, s, sb - 0.1, sb + 0.2, f + PH, s0 === bc.central.to || s0 === bc.wing.from || s0 === bc.wing.to ? COVE_Y : LOW_CEIL, 0.22);
      const p = horseshoeAt(s, sb - 0.22);
      bulbs.push(new Vector3(p.x, f + PH + 1.1, p.z));
    }
  // End walls where the tier meets the proscenium wall.
  for (const s of [-end, end]) radialBox(b.damask, s, sb, sb + 2.6, f - SLAB, COVE_Y, 0.2);
}

/** Ground floor wall around the stalls, the underside of the first tier, and doors. */
function buildGroundLevel(b: Record<MaterialKey, Bucket>) {
  const yTop = T.R1.floorY - SLAB;
  sweep(b.damask, -S_END, S_END, [
    [0, yTop],
    [0, -0.3],
  ], { offset: groundWallOffset, uMetres: 0.8, vMetres: 0.8, stepDeg: 2 });
  // Ceiling over the stalls' back rows (the overhang of the first tier).
  const ss = sampleParams(-S_END, S_END, true, 2);
  const pts: Vector3[][] = [];
  const uvs: [number, number][][] = [];
  for (const s of ss) {
    const a = horseshoeAt(s, -0.05);
    const c = horseshoeAt(s, groundWallOffset(s));
    pts.push([new Vector3(a.x, yTop, a.z), new Vector3(c.x, yTop, c.z)]);
    uvs.push([
      [s / 2.6, 0],
      [s / 2.6, groundWallOffset(s) / 2.4],
    ]);
  }
  b.sofit.add(gridOf(pts, uvs));
  // Doors with gilded frames every few metres around the back and sides.
  for (let s = -16.5; s <= 16.6; s += 3.3) {
    if (Math.abs(s) < 0.5) continue;
    const half = 0.6;
    const d = (t: number) => groundWallOffset(t) - 0.03;
    const sA = s - half;
    const sC = s + half;
    sweep(b.wood, sA, sC, [
      [0, 2.45],
      [0, stallsFloorAt(s)],
    ], { offset: d });
    sweep(b.gold, sA - 0.08, sC + 0.08, [
      [-0.01, 2.6],
      [-0.01, 2.45],
    ], { offset: d });
  }
}

/** Floor height near the ground wall at parameter s (for door sills). */
function stallsFloorAt(s: number): number {
  const p = horseshoeAt(s, groundWallOffset(s));
  return stallsFloorY(p.x, p.z) - 0.02;
}

/** Cove and the painted ceiling. */
function buildCeiling(b: Record<MaterialKey, Bucket>) {
  const inset = SPEC.ceiling.coveInset;
  const sb = T.B.setback;
  const prof: Profile = [];
  const n = 8;
  for (let i = n; i >= 0; i--) {
    const th = (i / n) * (Math.PI / 2);
    prof.push([sb - (inset + sb) * Math.sin(th), COVE_Y + (CEIL_Y - COVE_Y) * (1 - Math.cos(th))]);
  }
  // One strip per segment is fine here (smooth enough with 8 segments).
  sweep(b.frieze, -S_END, S_END, prof, { uMetres: 2.6, vMetres: 3.2 });
  // Flat ceiling: fan from the centre of the ceiling outline.
  const ss = sampleParams(-S_END, S_END, false, 2.5);
  const ring = ss.map((s) => horseshoeAt(s, -inset));
  const centre = new Vector3(0, CEIL_Y, 9.6);
  const pos: number[] = [];
  const uv: number[] = [];
  const U = (x: number, z: number) => [0.5 + x / 21, 0.5 - (z - 9.6) / 21];
  const ringPts = [...ring.map((p) => [p.x, p.z] as [number, number])];
  // close along the proscenium wall
  for (let i = 0; i < ringPts.length; i++) {
    const a = ringPts[i]!;
    const c = ringPts[(i + 1) % ringPts.length]!;
    // Facing down: (centre, c, a) is clockwise seen from below? Order chosen so the normal points −y.
    for (const p of [
      [centre.x, centre.z],
      a,
      c,
    ] as [number, number][]) {
      pos.push(p[0], CEIL_Y, p[1]);
      const t = U(p[0], p[1]);
      uv.push(t[0]!, t[1]!);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  // Make sure it faces down.
  const nrm = g.getAttribute('normal');
  if (nrm.getY(0) > 0) {
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i += 3) {
      for (const attr of [p, g.getAttribute('uv')]) {
        const size = attr.itemSize;
        for (let k = 0; k < size; k++) {
          const t1 = attr.getComponent(i + 1, k);
          attr.setComponent(i + 1, k, attr.getComponent(i + 2, k));
          attr.setComponent(i + 2, k, t1);
        }
      }
    }
    g.computeVertexNormals();
  }
  b.ceiling.add(g);
}

export function buildArchitecture(): Architecture {
  const keys: MaterialKey[] = [
    'parquet',
    'carpet',
    'damask',
    'frieze',
    'parapetR1',
    'parapetR2',
    'parapetB',
    'sofit',
    'gold',
    'velvet',
    'drape',
    'ceiling',
    'dark',
    'wood',
    'stageFloor',
    'black',
    'backdrop',
    'ivory',
    'portalGold',
  ];
  const b = Object.fromEntries(keys.map((k) => [k, new Bucket()])) as Record<MaterialKey, Bucket>;
  const bulbs: Vector3[] = [];
  buildStallsFloor(b);
  buildPit(b);
  buildStage(b);
  buildProscenium(b);
  buildGroundLevel(b);
  buildBoxTier(b, 'R1', bulbs);
  buildBoxTier(b, 'R2', bulbs);
  buildProsceniumSides(b, bulbs);
  buildThirdTier(b, bulbs);
  buildCeiling(b);
  const meshes: Partial<Record<MaterialKey, BufferGeometry>> = {};
  for (const k of keys) {
    const g = b[k].build();
    if (g) meshes[k] = g;
  }
  return { meshes, bulbs };
}
