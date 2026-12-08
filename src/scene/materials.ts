import { Color, DoubleSide, type Material, MeshStandardMaterial, RepeatWrapping } from 'three';
import type { MaterialKey } from './architecture.ts';
import {
  backdropTexture,
  balustradeTexture,
  ceilingTexture,
  damaskTexture,
  festoonTexture,
  friezeTexture,
  parquetTexture,
  reliefTexture,
  sofitTexture,
} from './textures.ts';

/**
 * Materials of the hall: red velvet, gold, ivory stucco, dark wood. Gold and
 * stucco pick up a soft procedural environment (see Lights.tsx), so they have
 * a sheen even in the dimmed house.
 */
export const VELVET = '#7d0f18';
export const GOLD = '#c9a24a';

export function createMaterials(): Record<MaterialKey, Material> {
  const parquet = parquetTexture();
  const damask = damaskTexture();
  const frieze = friezeTexture();
  frieze.wrapT = RepeatWrapping;
  const ceiling = ceilingTexture();
  const backdrop = backdropTexture();
  const std = (p: ConstructorParameters<typeof MeshStandardMaterial>[0]) => new MeshStandardMaterial(p);
  const gold = std({ color: GOLD, roughness: 0.32, metalness: 0.92, envMapIntensity: 1.2 });
  return {
    parquet: std({ map: parquet, roughness: 0.42, metalness: 0, envMapIntensity: 0.5 }),
    carpet: std({ color: '#6a0e15', roughness: 1, envMapIntensity: 0.2 }),
    damask: std({ map: damask, roughness: 0.92, envMapIntensity: 0.25 }),
    frieze: std({ map: frieze, roughness: 0.55, metalness: 0.15, envMapIntensity: 0.8 }),
    parapetR1: std({ map: balustradeTexture(), roughness: 0.5, metalness: 0.2, envMapIntensity: 0.9 }),
    parapetR2: std({ map: reliefTexture(), roughness: 0.5, metalness: 0.2, envMapIntensity: 0.9 }),
    parapetB: std({ map: festoonTexture(), roughness: 0.5, metalness: 0.2, envMapIntensity: 0.9 }),
    sofit: std({ map: sofitTexture(), roughness: 0.7, metalness: 0.08, envMapIntensity: 0.6 }),
    gold,
    velvet: std({ color: VELVET, roughness: 0.85, envMapIntensity: 0.3 }),
    drape: std({ color: '#8a121c', roughness: 0.8, envMapIntensity: 0.3, side: DoubleSide }),
    ceiling: std({
      map: ceiling,
      emissiveMap: ceiling,
      emissive: new Color('#ffffff'),
      emissiveIntensity: 0.06,
      roughness: 0.75,
      metalness: 0.1,
      envMapIntensity: 0.7,
    }),
    dark: std({ color: '#140708', roughness: 1, envMapIntensity: 0 }),
    wood: std({ color: '#3b2216', roughness: 0.5, envMapIntensity: 0.5 }),
    stageFloor: std({ color: '#2b211b', roughness: 0.65, envMapIntensity: 0.3 }),
    black: std({ color: '#09090b', roughness: 1, envMapIntensity: 0 }),
    backdrop: std({ map: backdrop, emissiveMap: backdrop, emissive: new Color('#ffffff'), emissiveIntensity: 0.55, roughness: 1 }),
    ivory: std({ color: '#e8dcc2', roughness: 0.55, envMapIntensity: 0.7 }),
    portalGold: gold,
  };
}
