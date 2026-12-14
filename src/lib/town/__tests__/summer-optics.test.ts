// @vitest-environment node
import { expect, it } from 'vitest';
import * as THREE from 'three';
import { installAerialPerspective } from '../atmosphere';
import { LIGHT_FRAME, shadowBasis, penumbraMetres, softenSunShadows } from '../summer-optics';

const sun = new THREE.Vector3(-290,118,-65);

it('marches through the same texels as the actual orthographic sun camera', () => {
  const { width, height, near, far } = LIGHT_FRAME;
  const camera = new THREE.OrthographicCamera(-width/2,width/2,height/2,-height/2,near,far);
  const target = new THREE.Vector3(-2823,37,919);
  camera.position.copy(target).add(sun);
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  const [x,y,z] = shadowBasis(sun);
  for (const v of [new THREE.Vector3(16,4,9),new THREE.Vector3(-11,0,23),sun.clone().normalize().multiplyScalar(85)]) {
    const end = target.clone().add(v);
    const actual = end.project(camera).sub(target.clone().project(camera)).multiplyScalar(.5);
    expect(actual.distanceTo(new THREE.Vector3(x.dot(v),y.dot(v),z.dot(v)))).toBeLessThan(1e-10);
  }
});

it('keeps foot contact crisp and broadens overhead shadows with bounded work', () => {
  expect(penumbraMetres(-1)).toBe(penumbraMetres(0));
  expect(penumbraMetres(0)).toBeLessThan(LIGHT_FRAME.width/LIGHT_FRAME.size);
  expect(penumbraMetres(25)).toBeGreaterThan(penumbraMetres(1)*2);
  expect(penumbraMetres(800)).toBeCloseTo(.235);
  const shader = softenSunShadows(THREE.ShaderChunk.shadowmap_pars_fragment);
  expect(shader.match(/texture2DCompare\(shadowMap,shadowCoord.xy \+ townKernel/g)).toHaveLength(12);
  expect(softenSunShadows('unrecognized revision')).toBe('unrecognized revision');
});

it('restores shader ownership across repeated navigation and guards the no shadow path', () => {
  const original = THREE.ShaderChunk.shadowmap_pars_fragment;
  for (let i=0;i<3;i++) {
    const restore = installAerialPerspective(sun);
    try {
      expect(THREE.ShaderChunk.shadowmap_pars_fragment).toContain('townBehind');
      expect(THREE.ShaderChunk.tonemapping_fragment).toContain('defined(STANDARD) && defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0');
    } finally { restore(); }
    expect(THREE.ShaderChunk.shadowmap_pars_fragment).toBe(original);
  }
});
