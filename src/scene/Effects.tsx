import { useFrame } from '@react-three/fiber';
import { Bloom, EffectComposer, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode, type BloomEffect } from 'postprocessing';
import { useRef } from 'react';
import { look } from './look.ts';

/**
 * Post-processing for the evening look (as in the Cluj Arena demo): the scene
 * renders into an HDR buffer, so only the bulbs, the chandelier and the gold
 * highlights pass the bloom threshold. bloom → ACES → SMAA → vignette.
 * Weak devices drop SMAA and bloom levels (see Stage.tsx).
 */
export type QualityTier = 'high' | 'medium' | 'low';

export function Effects({ tier }: { tier: QualityTier }) {
  const bloom = useRef<BloomEffect>(null);
  useFrame(() => {
    if (bloom.current) bloom.current.intensity = 0.55 + 0.45 * look.house;
  });
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <Bloom
        ref={bloom}
        mipmapBlur
        luminanceThreshold={1.0}
        luminanceSmoothing={0.15}
        intensity={0.9}
        levels={tier === 'low' ? 5 : tier === 'medium' ? 6 : 7}
        radius={0.7}
      />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      {tier !== 'low' ? <SMAA /> : <></>}
      <Vignette offset={0.3} darkness={0.62} eskil={false} />
    </EffectComposer>
  );
}
