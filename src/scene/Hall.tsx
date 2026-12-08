import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  type HemisphereLight,
  IcosahedronGeometry,
  type Group,
  type InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PMREMGenerator,
  type PointLight,
  type SpotLight,
  TorusGeometry,
  CylinderGeometry,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SPEC } from '../hall/spec.ts';
import { buildArchitecture, type MaterialKey } from './architecture.ts';
import { look } from './look.ts';
import { createMaterials } from './materials.ts';

/** The architecture: one mesh per material, built once. */
export function HallMeshes() {
  const arch = useMemo(buildArchitecture, []);
  const mats = useMemo(createMaterials, []);
  const bulbRef = useRef<InstancedMesh>(null);
  const bulbGeo = useMemo(() => new IcosahedronGeometry(0.07, 1), []);
  const bulbMat = useMemo(() => new MeshStandardMaterial({ color: '#000000', emissive: new Color('#ffd89a'), emissiveIntensity: 5, toneMapped: true }), []);

  useLayoutEffect(() => {
    const m = bulbRef.current;
    if (!m) return;
    const o = new Object3D();
    arch.bulbs.forEach((p, i) => {
      o.position.copy(p);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [arch]);

  // Cut-away: seen from above the stage (overview, stalls), the portal frame, its
  // cartouche and the curtain would stand between the camera and the hall. The
  // proscenium wall is already invisible from behind (back-face culling), so
  // they go too, like the front of a doll's house.
  const portal = useRef<Group>(null);
  const portalTop = SPEC.stage.floorY + SPEC.stage.portalHeight + 1;
  useFrame(({ camera }) => {
    bulbMat.emissiveIntensity = 1.2 + 4.5 * look.house;
    const ceil = mats.ceiling as MeshStandardMaterial;
    ceil.emissiveIntensity = 0.03 + 0.08 * look.house;
    if (portal.current) portal.current.visible = !(camera.position.z < -0.1 && camera.position.y > portalTop);
  });

  return (
    <group>
      {(Object.keys(arch.meshes) as MaterialKey[])
        .filter((k) => k !== 'portalGold')
        .map((k) => (
          <mesh key={k} geometry={arch.meshes[k]} material={mats[k]} matrixAutoUpdate={false} />
        ))}
      <instancedMesh ref={bulbRef} args={[bulbGeo, bulbMat, arch.bulbs.length]} frustumCulled={false} />
      <group ref={portal}>
        {arch.meshes.portalGold && <mesh geometry={arch.meshes.portalGold} material={mats.portalGold} matrixAutoUpdate={false} />}
        <Curtain />
      </group>
      <Chandelier />
    </group>
  );
}

/** The house curtain, open: two gathered side panels and a scalloped pelmet with a gold fringe. */
function Curtain() {
  const { panels, pelmet, fringe } = useMemo(() => {
    const st = SPEC.stage;
    const y0 = st.floorY;
    const top = st.floorY + st.portalHeight + 0.2;
    const z0 = -0.45;
    const build = (fn: (u: number, v: number) => [number, number, number], nu: number, nv: number) => {
      const pos: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i <= nu; i++)
        for (let j = 0; j <= nv; j++) {
          const p = fn(i / nu, j / nv);
          pos.push(p[0], p[1], p[2]);
        }
      for (let i = 0; i < nu; i++)
        for (let j = 0; j < nv; j++) {
          const a = i * (nv + 1) + j;
          const b = (i + 1) * (nv + 1) + j;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    const panel = (sx: number) =>
      build(
        (u, v) => {
          // u across the panel (inner → outer edge), v bottom → top. Gathered: deep folds,
          // tied back so the inner edge sweeps outwards near the bottom.
          const inner = st.portalHalfWidth - 1.55 + 0.75 * (1 - v) ** 2;
          const x = sx * (inner + u * (st.portalHalfWidth + 0.25 - inner));
          const fold = 0.16 * Math.sin(u * Math.PI * 9) * (0.6 + 0.4 * v);
          return [x, y0 + v * (top - y0), z0 + fold];
        },
        48,
        14,
      );
    const pelmetG = build(
      (u, v) => {
        const x = -st.portalHalfWidth - 0.3 + u * (2 * st.portalHalfWidth + 0.6);
        const scallop = 0.45 * Math.abs(Math.sin(u * Math.PI * 6));
        const bottom = top - 1.25 + scallop * 0.6;
        const y = bottom + v * (top + 0.3 - bottom);
        const fold = 0.08 * Math.sin(u * Math.PI * 60) * (1 - v * 0.5) + 0.12 * Math.sin(u * Math.PI * 6) ** 2;
        return [x, y, z0 + 0.15 + fold];
      },
      240,
      6,
    );
    const fringeG = build(
      (u, v) => {
        const x = -st.portalHalfWidth - 0.3 + u * (2 * st.portalHalfWidth + 0.6);
        const scallop = 0.45 * Math.abs(Math.sin(u * Math.PI * 6));
        const bottom = top - 1.25 + scallop * 0.6;
        const fold = 0.08 * Math.sin(u * Math.PI * 60) + 0.12 * Math.sin(u * Math.PI * 6) ** 2;
        return [x, bottom - 0.12 + v * 0.14, z0 + 0.17 + fold];
      },
      240,
      1,
    );
    return { panels: [panel(-1), panel(1)], pelmet: pelmetG, fringe: fringeG };
  }, []);
  const velvet = useMemo(() => new MeshStandardMaterial({ color: '#900f1b', roughness: 0.78, side: DoubleSide, envMapIntensity: 0.35 }), []);
  const gold = useMemo(() => new MeshStandardMaterial({ color: '#d4ad55', roughness: 0.35, metalness: 0.9, side: DoubleSide, envMapIntensity: 1.5 }), []);
  return (
    <group>
      {panels.map((g, i) => (
        <mesh key={i} geometry={g} material={velvet} />
      ))}
      <mesh geometry={pelmet} material={velvet} />
      <mesh geometry={fringe} material={gold} />
    </group>
  );
}

/** Central chandelier: gilded rings with candle bulbs and crystal drops. */
function Chandelier() {
  const { y, z } = { y: SPEC.ceiling.y, z: 9.6 };
  const bulbs = useRef<InstancedMesh>(null);
  const drops = useRef<InstancedMesh>(null);
  const light = useRef<PointLight>(null);
  const rings = useMemo(
    () => [
      { r: 1.35, y: y - 2.25, n: 24 },
      { r: 1.0, y: y - 1.85, n: 16 },
      { r: 0.62, y: y - 1.45, n: 10 },
    ],
    [y],
  );
  const total = rings.reduce((a, r) => a + r.n, 0);
  const goldMat = useMemo(() => new MeshStandardMaterial({ color: '#d6b25e', metalness: 0.95, roughness: 0.25, envMapIntensity: 1.8 }), []);
  const bulbMat = useMemo(() => new MeshStandardMaterial({ color: '#000', emissive: new Color('#ffe0a8'), emissiveIntensity: 6 }), []);
  const crystalMat = useMemo(
    () => new MeshStandardMaterial({ color: '#fff6e8', emissive: new Color('#ffd9a0'), emissiveIntensity: 1.2, roughness: 0.1, metalness: 0.3, envMapIntensity: 2 }),
    [],
  );
  const torus = useMemo(() => rings.map((r) => new TorusGeometry(r.r, 0.045, 6, 48)), [rings]);
  const stem = useMemo(() => new CylinderGeometry(0.06, 0.12, 2.4, 8), []);
  const bulbGeo = useMemo(() => new IcosahedronGeometry(0.06, 1), []);
  const dropGeo = useMemo(() => new OctahedronGeometry(0.07, 0), []);

  useLayoutEffect(() => {
    const m = new Matrix4();
    let i = 0;
    let k = 0;
    for (const r of rings) {
      for (let j = 0; j < r.n; j++) {
        const a = (j / r.n) * Math.PI * 2;
        bulbs.current?.setMatrixAt(i++, m.makeTranslation(Math.cos(a) * r.r, r.y + 0.12, z + Math.sin(a) * r.r));
        drops.current?.setMatrixAt(k++, m.makeScale(0.8, 2.2, 0.8).setPosition(Math.cos(a + 0.13) * r.r, r.y - 0.2, z + Math.sin(a + 0.13) * r.r));
      }
    }
    if (bulbs.current) {
      bulbs.current.instanceMatrix.needsUpdate = true;
      bulbs.current.computeBoundingSphere();
    }
    if (drops.current) {
      drops.current.instanceMatrix.needsUpdate = true;
      drops.current.computeBoundingSphere();
    }
  }, [rings, z]);

  useFrame(() => {
    bulbMat.emissiveIntensity = 2 + 5 * look.house;
    crystalMat.emissiveIntensity = 0.3 + 1.2 * look.house;
    if (light.current) light.current.intensity = 40 + 260 * look.house;
  });

  return (
    <group>
      <mesh geometry={stem} material={goldMat} position={[0, y - 1.1, z]} />
      {torus.map((g, i) => (
        <mesh key={i} geometry={g} material={goldMat} position={[0, rings[i]!.y, z]} rotation={[Math.PI / 2, 0, 0]} />
      ))}
      <instancedMesh ref={bulbs} args={[bulbGeo, bulbMat, total]} frustumCulled={false} />
      <instancedMesh ref={drops} args={[dropGeo, crystalMat, total]} frustumCulled={false} />
      <pointLight ref={light} position={[0, y - 2.0, z]} color="#ffd39a" intensity={200} distance={0} decay={2} />
    </group>
  );
}

/** Soft procedural environment for reflections on gold and stucco (no HDR file download). */
export function EnvironmentSetup() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const tex = pmrem.fromScene(room, 0.04).texture;
    scene.environment = tex;
    scene.environmentIntensity = 0.5;
    return () => {
      scene.environment = null;
      tex.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

/** House and stage lighting, driven by look.house / look.stage. */
export function Lights() {
  const hemi = useRef<HemisphereLight>(null);
  const spots = useRef<(SpotLight | null)[]>([]);
  const targets = useMemo(() => {
    const mk = (x: number, y: number, z: number) => {
      const o = new Object3D();
      o.position.set(x, y, z);
      return o;
    };
    return [mk(0, 1.1, -5.5), mk(-1.5, 1.1, -6.5), mk(1.5, 1.1, -6.5), mk(0, 1.1, -7)];
  }, []);
  const base = [3200, 1700, 1700, 900];
  useFrame(() => {
    if (hemi.current) hemi.current.intensity = 0.25 + 0.85 * look.house;
    spots.current.forEach((s, i) => {
      if (s) s.intensity = base[i]! * look.stage;
    });
  });
  return (
    <group>
      <hemisphereLight ref={hemi} args={['#ffe1b8', '#3b0d10', 1]} />
      {targets.map((t, i) => (
        <primitive key={`t${i}`} object={t} />
      ))}
      <spotLight
        ref={(el) => {
          spots.current[0] = el;
        }}
        position={[0, 15.5, 11]}
        target={targets[0]}
        angle={0.36}
        penumbra={0.55}
        decay={2}
        distance={0}
        color="#fff1d6"
      />
      <spotLight
        ref={(el) => {
          spots.current[1] = el;
        }}
        position={[7.5, 13, 5]}
        target={targets[1]}
        angle={0.4}
        penumbra={0.6}
        decay={2}
        distance={0}
        color="#ffd2a1"
      />
      <spotLight
        ref={(el) => {
          spots.current[2] = el;
        }}
        position={[-7.5, 13, 5]}
        target={targets[2]}
        angle={0.4}
        penumbra={0.6}
        decay={2}
        distance={0}
        color="#c9d8ff"
      />
      <spotLight
        ref={(el) => {
          spots.current[3] = el;
        }}
        position={[0, 18, -6]}
        target={targets[3]}
        angle={0.7}
        penumbra={0.8}
        decay={2}
        distance={0}
        color="#ffe7c2"
      />
    </group>
  );
}
