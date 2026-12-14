// @vitest-environment node
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { applyArtMaterial } from '../art-materials';
import { StreetMirror } from '../street-reflections';
import { wetness, twilight } from '../weather';
import { applyInventoryRoadAppearance } from '../road-inventory-material';

const gpu = (maxTextures = 16) => ({ capabilities: { maxTextures, isWebGL2:true } } as THREE.WebGLRenderer);
const road = 'Drive road | asphalt';
function compile(material: THREE.Material, renderer: THREE.WebGLRenderer) {
  const shader = { vertexShader:THREE.ShaderLib.standard.vertexShader,
    fragmentShader:THREE.ShaderLib.standard.fragmentShader, uniforms:{} } as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader,renderer);
  return shader;
}
function pavement(renderer:THREE.WebGLRenderer, name=road, loose?:1|2) {
  const m = new THREE.MeshStandardMaterial();
  m.name=name;
  applyArtMaterial(m);
  if (loose) {
    m.userData.townRoadSurfaceType=loose;
    applyInventoryRoadAppearance(m,loose);
  }
  const shader = compile(m,renderer);
  m.dispose();
  return shader;
}

it('shares a single live roof and canopy raster only with the active renderer and releases it', () => {
  const a=gpu(), b=gpu(), car=new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({clearcoat:1});
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(),paint);
  car.add(mesh);
  const mirror=new StreetMirror(car,a);
  const carShader=compile(paint,a), paving=pavement(a);
  expect(paving.uniforms.streetHeights.value).toBeInstanceOf(THREE.DataTexture);
  for (const key of ['streetHeights','streetActive','streetCenter']) expect(paving.uniforms[key]).toBe(carShader.uniforms[key]);
  expect(paving.uniforms.townPavementDusk).toBe(twilight);
  expect(paving.fragmentShader.match(/textureLod\(streetHeights/g)).toHaveLength(1);
  expect(paving.fragmentShader).toContain('townPool > .025 && townArtDistance < 32.');
  expect(paving.fragmentShader).toContain('if (margin <= 0.) break;');
  expect(pavement(b).uniforms.streetHeights).toBeUndefined();
  const world = { root:new THREE.Group(),loaded:new Map() };
  mirror.update(world,new THREE.Vector3(0,0,0),0,true,true);
  expect(paving.uniforms.streetActive.value).toBe(2);
  mirror.update(world,new THREE.Vector3(30,0,0),100,true,false);
  expect(paving.uniforms.streetActive.value).toBe(1);
  expect(paving.uniforms.streetCenter.value.x).toBe(30);
  mirror.dispose();
  expect(paving.uniforms.streetActive.value).toBe(0);
  expect(paving.uniforms.streetHeights.value).toBeNull();
  expect(StreetMirror.pavement(a)).toBeUndefined();
  paint.dispose(); mesh.geometry.dispose();
});

it('keeps wet shading on limited hardware without reserving a sampler or reloading a material', () => {
  const renderer=gpu(8), mirror=new StreetMirror(new THREE.Group(),renderer);
  const {fragmentShader:s,uniforms}=pavement(renderer);
  expect(s).not.toContain('streetHeights');
  expect(uniforms.townPavementWet).toBe(wetness);
  expect(s).toContain('if (townPavementWet > 0.)');
  expect(s.indexOf('float townPool')).toBeGreaterThan(s.indexOf('vec3 townArtDx'));
  expect(s.indexOf('float townPool')).toBeLessThan(s.indexOf('#include <lights_physical_fragment>'));
  expect(s.indexOf('vec3 lampRadiance')).toBeGreaterThan(s.indexOf('vec3 outgoingLight'));
  expect(s.match(/#include <opaque_fragment>/g)).toHaveLength(1);
  expect(s.slice(s.indexOf('float townPool'),s.indexOf('#include <lights_physical_fragment>'))).not.toMatch(/texture|townArtNoise|gl_FragCoord|townArtTime/);
  mirror.dispose();
});

it('keeps paint, sidewalks and loose road surfaces damp without tracing reflections on them', () => {
  const renderer=gpu(), mirror=new StreetMirror(new THREE.Group(),renderer);
  for (const name of ['Streetscape | warm sidewalk concrete','Streetscape | granite curb','Drive road | chalk white paint','Drive road | weathered shoulder']) {
    const shader=pavement(renderer,name);
    expect(shader.uniforms.townPavementWet).toBe(wetness);
    expect(shader.fragmentShader).not.toMatch(/streetHeights|float townPool|discard|gl_FragDepth/);
  }
  for (const code of [1,2] as const) {
    const shader=pavement(renderer,road,code);
    expect(shader.fragmentShader).not.toMatch(/streetHeights|float townPool/);
    expect(shader.fragmentShader).toContain('.76 + townMineralRoughness');
  }
  expect(pavement(renderer,'V2 inferred | brick').uniforms.townPavementWet).toBeUndefined();
  mirror.dispose();
});
