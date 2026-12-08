import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Matrix4, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { horseshoeAt, offsetLength, sampleParams } from '../hall/horseshoe.ts';

/**
 * Small helpers to build the hall as plain BufferGeometries, grouped by
 * material so the whole architecture is a handful of draw calls.
 *
 * Sweeps follow the horseshoe: a 2D profile of (d, y) points — d = offset
 * outwards from the horseshoe line, y = height — is swept along the curve
 * between two arc-length parameters. Face orientation follows one rule
 * (normal = curve tangent × profile direction), so:
 *   - a wall seen from the hall:  profile goes DOWN
 *   - a floor (faces up):         profile goes INWARDS (decreasing d)
 *   - a ceiling (faces down):     profile goes OUTWARDS (increasing d)
 */

export type Profile = [d: number, y: number][];

export class Bucket {
  private parts: BufferGeometry[] = [];
  add(g: BufferGeometry): void {
    const ng = g.index ? g.toNonIndexed() : g;
    if (!ng.getAttribute('uv')) {
      const n = ng.getAttribute('position').count;
      ng.setAttribute('uv', new Float32BufferAttribute(new Float32Array(n * 2), 2));
    }
    for (const name of Object.keys(ng.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') ng.deleteAttribute(name);
    if (!ng.getAttribute('normal')) ng.computeVertexNormals();
    this.parts.push(ng);
  }
  build(): BufferGeometry | null {
    if (this.parts.length === 0) return null;
    const g = mergeGeometries(this.parts, false);
    g.computeBoundingSphere();
    return g;
  }
}

/** A grid of points (rows × cols) → triangles; normal = (row direction) × (col direction). */
export function grid(points: Vector3[][], uvs: [number, number][][]): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const rows = points.length;
  const cols = points[0]!.length;
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const p = points[i]![j]!;
      pos.push(p.x, p.y, p.z);
      const t = uvs[i]![j]!;
      uv.push(t[0], t[1]);
    }
  for (let i = 0; i < rows - 1; i++)
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = i * cols + j + 1;
      const d = (i + 1) * cols + j + 1;
      idx.push(a, b, c, b, d, c);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export interface SweepOptions {
  /** Extra offset as a function of s (e.g. a bulge or the ground wall line). */
  offset?: (s: number) => number;
  /** Metres of curve per texture repeat along the sweep. */
  uMetres?: number;
  /** Metres of profile per texture repeat; or 'y' to map v from the height (walls). */
  vMetres?: number;
  vFromY?: { y0: number; y1: number };
  stepDeg?: number;
}

/**
 * Sweep each SEGMENT of the profile as its own strip (crisp edges between
 * segments), smooth along the curve.
 */
export function sweep(bucket: Bucket, s0: number, s1: number, profile: Profile, opt: SweepOptions = {}): void {
  if (s1 - s0 < 1e-4) return;
  const off = opt.offset ?? (() => 0);
  const ss = sampleParams(s0, s1, !!opt.offset, opt.stepDeg ?? 3);
  const uM = opt.uMetres ?? 1;
  const vM = opt.vMetres ?? 1;
  for (let k = 0; k < profile.length - 1; k++) {
    const a = profile[k]!;
    const b = profile[k + 1]!;
    const pts: Vector3[][] = [];
    const uvs: [number, number][][] = [];
    const dRef = (a[0] + b[0]) / 2;
    const lenAB = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let vStart = 0;
    for (let m = 0; m < k; m++) vStart += Math.hypot(profile[m + 1]![0] - profile[m]![0], profile[m + 1]![1] - profile[m]![1]);
    for (const s of ss) {
      const o = off(s);
      const pa = horseshoeAt(s, a[0] + o);
      const pb = horseshoeAt(s, b[0] + o);
      const u = (Math.sign(s) * offsetLength(Math.min(0, s), Math.max(0, s), dRef + o)) / uM;
      pts.push([new Vector3(pa.x, a[1], pa.z), new Vector3(pb.x, b[1], pb.z)]);
      if (opt.vFromY) {
        const { y0, y1 } = opt.vFromY;
        uvs.push([
          [u, (a[1] - y0) / (y1 - y0)],
          [u, (b[1] - y0) / (y1 - y0)],
        ]);
      } else {
        uvs.push([
          [u, vStart / vM],
          [u, (vStart + lenAB) / vM],
        ]);
      }
    }
    bucket.add(grid(pts, uvs));
  }
}

/** Local frame at parameter s and offset d: x = tangent, y = up, z = outward normal. */
export function frameAt(s: number, d: number): Matrix4 {
  const p = horseshoeAt(s, d);
  const t = new Vector3(p.tx, 0, p.tz);
  const n = new Vector3(p.nx, 0, p.nz);
  const m = new Matrix4().makeBasis(t, new Vector3(0, 1, 0), n);
  m.setPosition(p.x, 0, p.z);
  return m;
}

/** A box standing across the curve at s: `thick` along the tangent, from d0 to d1 outwards, y0 to y1. */
export function radialBox(bucket: Bucket, s: number, d0: number, d1: number, y0: number, y1: number, thick: number): void {
  const g = new BoxGeometry(thick, y1 - y0, d1 - d0);
  const local = new Matrix4().makeTranslation(0, (y0 + y1) / 2, (d0 + d1) / 2);
  g.applyMatrix4(local);
  g.applyMatrix4(frameAt(s, 0));
  // frameAt places the origin on the curve at d = 0 and z = outward, so the box spans d0…d1. On the arc
  // part the true offset curve bends away, but partitions are short enough for the straight box.
  bucket.add(g);
}

/** Vertical cylinder (column) at curve position s, offset d. */
export function column(bucket: Bucket, s: number, d: number, y0: number, y1: number, r: number, segments = 10): void {
  const p = horseshoeAt(s, d);
  const g = new CylinderGeometry(r, r * 1.08, y1 - y0, segments, 1, true);
  g.translate(p.x, (y0 + y1) / 2, p.z);
  bucket.add(g);
}

/** Axis-aligned box. */
export function box(bucket: Bucket, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
  const g = new BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  bucket.add(g);
}

/** Planar quad from 4 corners (counter-clockwise seen from the side it faces). */
export function quad(bucket: Bucket, a: Vector3, b: Vector3, c: Vector3, d: Vector3, uv: [number, number][] = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
]): void {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([a, b, c, a, c, d].flatMap((v) => [v.x, v.y, v.z]), 3));
  const [u0, u1, u2, u3] = uv as [[number, number], [number, number], [number, number], [number, number]];
  g.setAttribute('uv', new Float32BufferAttribute([...u0, ...u1, ...u2, ...u0, ...u2, ...u3], 2));
  g.computeVertexNormals();
  bucket.add(g);
}

/** Arc ribbon around the stalls' row centre (0, rowCenterZ): a vertical band at `radius` between angles. */
export function arcWall(bucket: Bucket, cz: number, radius: number, th0: number, th1: number, /* th0 < th1 */ y0: number, y1: number, facingOut: boolean, uMetres = 1): void {
  const n = Math.max(2, Math.ceil(Math.abs(th1 - th0) / 0.04));
  const pts: Vector3[][] = [];
  const uvs: [number, number][][] = [];
  for (let i = 0; i <= n; i++) {
    const th = th0 + ((th1 - th0) * i) / n;
    const x = radius * Math.sin(th);
    const z = cz + radius * Math.cos(th);
    // Column order decides the facing: (row dir) × (col dir), rows run towards +x (th0 < th1).
    pts.push(facingOut ? [new Vector3(x, y0, z), new Vector3(x, y1, z)] : [new Vector3(x, y1, z), new Vector3(x, y0, z)]);
    const u = (radius * th) / uMetres;
    uvs.push(facingOut ? [[u, 0], [u, 1]] : [[u, 1], [u, 0]]);
  }
  bucket.add(grid(pts, uvs));
}
