import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry,
  type BufferGeometry,
  CapsuleGeometry,
  Color,
  InstancedBufferAttribute,
  type InstancedMesh,
  Matrix4,
  type Mesh,
  type PointLight,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TAP_SLOP_PX } from '../camera/CameraRig.tsx';
import type { Hall } from '../data/hall.ts';
import type { Seat } from '../data/types.ts';
import { actions, appStore, useAppState } from '../state/store.ts';
import { look, smoothstep } from './look.ts';
import { GOLD, VELVET } from './materials.ts';

/**
 * Every seat, instanced, in two levels of detail:
 *
 *   far     pan + backrest as two plain boxes (20 triangles)   overview
 *   detail  moulded velvet cushions + wooden arms and shell     zone and seat views
 *
 * One colour per instance = state: overview → price category (and the seats
 * glow a little, so the plan reads in the dimmed hall); zone view → available
 * (category colour), unavailable (grey); other zones dimmed. Flying into a
 * seat, a shader uniform crossfades every seat to its real red velvet.
 * Occupied seats get a dark seated silhouette in the seat view: the heads in
 * front of you are part of what you see from a seat.
 */

const UP = new Vector3(0, 1, 0);
const q = new Quaternion();
const p = new Vector3();
const ONE = new Vector3(1, 1, 1);

export function seatMatrix(seat: Seat, out: Matrix4, lift = 0, s = 1): Matrix4 {
  q.setFromAxisAngle(UP, seat.yaw);
  p.set(seat.position[0], seat.position[1] + lift, seat.position[2]);
  return out.compose(p, q, s === 1 ? ONE : new Vector3(s, s, s));
}

function flat(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(
    parts.map((x) => {
      const n = x.index ? x.toNonIndexed() : x;
      n.deleteAttribute('uv');
      return n;
    }),
  );
  if (!g) throw new Error('seat geometry merge failed');
  return g;
}

/** A box with welded corners and averaged normals: reads as a soft cushion. */
function cushion(w: number, h: number, d: number): BufferGeometry {
  const b = new BoxGeometry(w, h, d, 2, 1, 2);
  b.deleteAttribute('normal');
  b.deleteAttribute('uv');
  const g = mergeVertices(b, 1e-4);
  g.computeVertexNormals();
  return g;
}

/** Seat geometry; the spectator faces local −z, the floor point is the origin. */
function makeGeometry() {
  const pan = cushion(0.46, 0.1, 0.44);
  pan.translate(0, 0.45, -0.05);
  const back = cushion(0.44, 0.5, 0.08);
  back.rotateX(0.2);
  back.translate(0, 0.8, 0.2);
  const velvetDetail = flat([pan, back]);

  const shell = new BoxGeometry(0.5, 0.6, 0.035);
  shell.rotateX(0.2);
  shell.translate(0, 0.78, 0.25);
  const arms = [-1, 1].flatMap((sx) => {
    const arm = new BoxGeometry(0.055, 0.05, 0.42);
    arm.translate(sx * 0.255, 0.65, -0.02);
    const post = new BoxGeometry(0.05, 0.62, 0.05);
    post.translate(sx * 0.255, 0.33, 0.08);
    return [arm, post];
  });
  const wood = flat([shell, ...arms]);

  const fPan = new BoxGeometry(0.46, 0.1, 0.44);
  fPan.translate(0, 0.45, -0.05);
  const fBack = new BoxGeometry(0.46, 0.52, 0.1);
  fBack.rotateX(0.2);
  fBack.translate(0, 0.8, 0.21);
  const velvetFar = flat([fPan, fBack]);

  const pick = new BoxGeometry(0.52, 0.95, 0.58);
  pick.translate(0, 0.5, 0);

  const torso = new CapsuleGeometry(0.17, 0.34, 3, 8);
  torso.scale(1.1, 1, 0.7);
  torso.translate(0, 0.86, 0.1);
  const head = new SphereGeometry(0.105, 10, 8);
  head.scale(1, 1.15, 1.05);
  head.translate(0, 1.36, 0.06);
  const person = flat([torso, head]);

  const pin = new SphereGeometry(0.11, 16, 12);
  return { velvetDetail, velvetFar, wood, pick, person, pin };
}

/** Instance colours also emit (uGlow) and can be faded to real velvet (uReal). */
function seatMaterial(u: { glow: { value: number }; real: { value: number } }) {
  const m = new MeshStandardMaterial({ roughness: 0.82, metalness: 0, envMapIntensity: 0.25 });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uGlow = u.glow;
    shader.uniforms.uReal = u.real;
    shader.uniforms.uRealColor = { value: new Color(VELVET) };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlow;\nuniform float uReal;\nuniform vec3 uRealColor;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uRealColor, uReal);')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n#if defined( USE_INSTANCING_COLOR ) || defined( USE_COLOR )\n totalEmissiveRadiance += vColor.rgb * uGlow * (1.0 - uReal);\n#endif',
      );
  };
  return m;
}

const GREY = new Color('#55555c');
const WHITE = new Color('#ffffff');
const DIM = new Color('#1a0d10');
const GOLD_C = new Color(GOLD);

/** Set by <SeatPicker/>: a tap that missed every seat may still mean the nearest free one (touch). */
export const missHandler: { current: ((e: MouseEvent) => void) | null } = { current: null };

export function Seats({ hall }: { hall: Hall }) {
  const count = hall.seats.length;
  const geo = useMemo(makeGeometry, []);
  const glow = useMemo(() => ({ value: 0.5 }), []);
  const real = useMemo(() => ({ value: 0 }), []);
  const mats = useMemo(
    () => ({
      velvet: seatMaterial({ glow, real }),
      wood: new MeshStandardMaterial({ color: '#2a160c', roughness: 0.55, metalness: 0.05 }),
      chosen: new MeshStandardMaterial({ color: GOLD_C, emissive: GOLD_C, emissiveIntensity: 0.7, roughness: 0.5 }),
      hover: new MeshStandardMaterial({ color: '#fff4dc', emissive: '#ffe2a8', emissiveIntensity: 0.6, roughness: 0.5 }),
      person: new MeshStandardMaterial({ color: '#2a1c1e', roughness: 0.9, metalness: 0 }),
      pin: new MeshBasicMaterial({ color: new Color(GOLD).multiplyScalar(2.4), toneMapped: true }),
    }),
    [glow, real],
  );
  const detailRef = useRef<InstancedMesh>(null);
  const farRef = useRef<InstancedMesh>(null);
  const woodRef = useRef<InstancedMesh>(null);
  const peopleRef = useRef<InstancedMesh>(null);
  const chosenRef = useRef<Mesh>(null);
  const hoverRef = useRef<Mesh>(null);
  const pinRef = useRef<Mesh>(null);
  const colors = useMemo(() => new InstancedBufferAttribute(new Float32Array(count * 3), 3), [count]);
  const catColor = useMemo(() => new Map(hall.data.categories.map((c) => [c.id, new Color(c.color)])), [hall]);
  const occupied = useMemo(() => hall.seats.map((_, i) => i).filter((i) => hall.unavailable[i]), [hall]);

  const view = useAppState((s) => s.view);
  const zone = useAppState((s) => (s.view === 'overview' ? null : s.selectedZone));
  const seatCode = useAppState((s) => s.seatCode);
  const hoveredSeat = useAppState((s) => s.hoveredSeat);
  const hoveredZone = useAppState((s) => s.hoveredZone);

  useLayoutEffect(() => {
    const m = new Matrix4();
    for (const ref of [detailRef, farRef, woodRef]) {
      const mesh = ref.current;
      if (!mesh) continue;
      hall.seats.forEach((s, i) => mesh.setMatrixAt(i, seatMatrix(s, m)));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    if (detailRef.current) detailRef.current.instanceColor = colors;
    if (farRef.current) farRef.current.instanceColor = colors;
    const people = peopleRef.current;
    if (people) {
      occupied.forEach((idx, k) => people.setMatrixAt(k, seatMatrix(hall.seats[idx]!, m)));
      people.instanceMatrix.needsUpdate = true;
      people.computeBoundingSphere();
    }
  }, [hall, colors, occupied]);

  // Colours from state (one pass over ~900 seats, only when the state changes).
  useLayoutEffect(() => {
    const arr = colors.array as Float32Array;
    const c = new Color();
    hall.seats.forEach((s, i) => {
      const base = catColor.get(s.category) ?? WHITE;
      const zid = hall.zones[hall.seatZone[i]!]!.id;
      if (view === 'overview' || !zone) {
        c.copy(base);
        if (hoveredZone && zid === hoveredZone) c.lerp(WHITE, 0.45);
        else if (hoveredZone) c.lerp(DIM, 0.35);
      } else if (zid === zone) {
        if (s.code === seatCode) c.copy(GOLD_C);
        else if (hall.unavailable[i]) c.copy(GREY);
        else if (s.code === hoveredSeat) c.copy(base).lerp(WHITE, 0.55);
        else c.copy(base);
      } else c.copy(base).lerp(DIM, 0.86);
      c.toArray(arr, i * 3);
    });
    colors.needsUpdate = true;
  }, [hall, colors, catColor, view, zone, seatCode, hoveredSeat, hoveredZone]);

  const chosen = seatCode ? hall.seats[hall.seatByCode.get(seatCode) ?? -1] : undefined;
  const hovered = hoveredSeat && hoveredSeat !== seatCode ? hall.seats[hall.seatByCode.get(hoveredSeat) ?? -1] : undefined;
  useLayoutEffect(() => {
    const place = (mesh: Mesh | null, seat: Seat | undefined, s: number, lift: number) => {
      if (!mesh) return;
      mesh.visible = !!seat && view !== 'overview';
      if (!seat) return;
      seatMatrix(seat, mesh.matrix, lift, s);
      mesh.matrixAutoUpdate = false;
      mesh.matrixWorldNeedsUpdate = true;
    };
    place(chosenRef.current, chosen, 1.04, 0);
    place(hoverRef.current, hovered, 1.1, 0.04);
    if (pinRef.current && chosen) pinRef.current.position.set(chosen.position[0], chosen.position[1] + 1.7, chosen.position[2]);
  }, [chosen, hovered, view]);

  const center = useMemo(() => new Vector3(0, 4, 10), []);
  const hiddenSeat = useRef(-1);
  const fillRef = useRef<PointLight>(null);
  const tmp = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    const far = camera.position.distanceTo(center) > 34;
    if (detailRef.current) detailRef.current.visible = !far;
    if (woodRef.current) woodRef.current.visible = !far;
    if (farRef.current) farRef.current.visible = far;
    const s = appStore.get();
    const dist = chosen ? camera.position.distanceTo(tmp.set(chosen.position[0], chosen.position[1] + 1.15, chosen.position[2])) : Infinity;
    // Into a seat: every seat fades to its real velvet; the occupied ones fill with people.
    const seated = s.view === 'seat' && chosen ? 1 - smoothstep(1.5, 14, dist) : 0;
    real.value = seated;
    glow.value = (s.view === 'overview' ? 0.42 : 0.22) * (0.5 + 0.5 * look.stage) * (1 - seated);
    if (peopleRef.current) peopleRef.current.visible = seated > 0.35;
    // Sitting in it: your own seat (armrests right under the eye) leaves the picture.
    const own = s.view === 'seat' && chosen && dist < 0.6 ? hall.seatByCode.get(chosen.code)! : -1;
    if (own !== hiddenSeat.current) {
      const m = new Matrix4();
      for (const ref of [detailRef, woodRef, farRef]) {
        const mesh = ref.current;
        if (!mesh) continue;
        if (hiddenSeat.current >= 0) mesh.setMatrixAt(hiddenSeat.current, seatMatrix(hall.seats[hiddenSeat.current]!, m));
        if (own >= 0) mesh.setMatrixAt(own, m.makeScale(0, 0, 0));
        mesh.instanceMatrix.needsUpdate = true;
      }
      hiddenSeat.current = own;
    }
    if (chosenRef.current && own >= 0) chosenRef.current.visible = false;
    // A soft fill from behind the spectator: the backs of the rows in front face away
    // from the stage light and would otherwise read as black slabs.
    if (fillRef.current) {
      fillRef.current.position.copy(camera.position);
      fillRef.current.position.y += 0.5;
      fillRef.current.intensity = 2.2 * seated;
    }
    const pulse = Math.sin(performance.now() / 360);
    mats.chosen.emissiveIntensity = (0.25 + 0.5 * smoothstep(2, 10, dist)) * (1 + 0.25 * pulse);
    const pin = pinRef.current;
    if (pin) {
      pin.visible = !!chosen && s.view !== 'overview' && dist > 3.5;
      if (chosen) pin.position.y = chosen.position[1] + 1.75 + 0.08 * pulse;
    }
  });

  useEffect(
    () => () => {
      Object.values(geo).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
    },
    [geo, mats],
  );

  return (
    <group>
      <instancedMesh ref={detailRef} args={[geo.velvetDetail, mats.velvet, count]} frustumCulled={false} />
      <instancedMesh ref={farRef} args={[geo.velvetFar, mats.velvet, count]} frustumCulled={false} visible={false} />
      <instancedMesh ref={woodRef} args={[geo.wood, mats.wood, count]} frustumCulled={false} />
      <instancedMesh ref={peopleRef} args={[geo.person, mats.person, Math.max(1, occupied.length)]} frustumCulled={false} visible={false} />
      <mesh ref={chosenRef} geometry={geo.velvetDetail} material={mats.chosen} visible={false} />
      <mesh ref={hoverRef} geometry={geo.velvetDetail} material={mats.hover} visible={false} />
      <mesh ref={pinRef} geometry={geo.pin} material={mats.pin} visible={false} />
      <pointLight ref={fillRef} color="#ffe2c4" intensity={0} distance={7} decay={2} />
      {zone && view !== 'overview' && <SeatPicker hall={hall} zoneId={zone} pickGeo={geo.pick} />}
    </group>
  );
}

/** Invisible pick boxes over the selected zone's seats (zone view). */
function SeatPicker({ hall, zoneId, pickGeo }: { hall: Hall; zoneId: string; pickGeo: BufferGeometry }) {
  const ref = useRef<InstancedMesh>(null);
  const zone = hall.zoneById.get(zoneId)!;
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const mat = useMemo(() => new MeshBasicMaterial({ colorWrite: false, depthWrite: false }), []);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    zone.seatIdx.forEach((idx, k) => mesh.setMatrixAt(k, seatMatrix(hall.seats[idx]!, m)));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.computeBoundingBox();
  }, [hall, zone]);

  const choose = (idx: number) => {
    const seat = hall.seats[idx]!;
    if (hall.unavailable[idx]) {
      actions.showToast(`Locul ${seat.number}, rândul ${seat.row} este indisponibil.`);
      return;
    }
    actions.selectSeat(zoneId, seat.code);
  };

  // Touch forgiveness: a tap between seats takes the nearest free seat on screen (≤ 28 px).
  useEffect(() => {
    const v = new Vector3();
    missHandler.current = (e: MouseEvent) => {
      const s = appStore.get();
      if (s.view !== 'zone' || s.inTransit) return;
      const rect = (e.target as HTMLElement | null)?.getBoundingClientRect?.();
      const px = e.clientX - (rect?.left ?? 0);
      const py = e.clientY - (rect?.top ?? 0);
      let best = -1;
      let bestD = 28 * 28;
      for (const idx of zone.seatIdx) {
        if (hall.unavailable[idx]) continue;
        const st = hall.seats[idx]!;
        v.set(st.position[0], st.position[1] + 0.6, st.position[2]).project(camera);
        if (v.z > 1) continue;
        const sx = ((v.x + 1) / 2) * size.width;
        const sy = ((1 - v.y) / 2) * size.height;
        const d = (sx - px) ** 2 + (sy - py) ** 2;
        if (d < bestD) {
          bestD = d;
          best = idx;
        }
      }
      if (best >= 0) choose(best);
    };
    return () => {
      missHandler.current = null;
    };
  });

  const idxOf = (e: ThreeEvent<PointerEvent | MouseEvent>): number | null =>
    e.instanceId === undefined ? null : (zone.seatIdx[e.instanceId] ?? null);

  return (
    <instancedMesh
      ref={ref}
      args={[pickGeo, mat, zone.seatIdx.length]}
      frustumCulled={false}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || appStore.get().inTransit) return;
        e.stopPropagation();
        const i = idxOf(e);
        const code = i !== null ? hall.seats[i]!.code : null;
        if (appStore.get().hoveredSeat !== code) actions.hoverSeat(code);
        document.body.style.cursor = i !== null && !hall.unavailable[i] ? 'pointer' : 'not-allowed';
      }}
      onPointerOut={() => {
        actions.hoverSeat(null);
        document.body.style.cursor = '';
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta > TAP_SLOP_PX || appStore.get().inTransit) return;
        const i = idxOf(e);
        if (i !== null) choose(i);
      }}
    />
  );
}
