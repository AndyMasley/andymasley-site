// @vitest-environment node
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { compactRenderer, drivingFov, DriveBudget } from '../drive-budget';
import { weatherFrom, solarBearing, StreetLight, twilight, daylight, wetness } from '../weather';
import { createSummerHaze, createSummerSky, createShadowAnchor, installAerialPerspective } from '../atmosphere';
it('keeps detailed desktop shading in a narrow window and honours coarse pointer hardware',()=>{
  expect(compactRenderer(false,true,0,475)).toBe(false);
  expect(compactRenderer(true,false,5,1024)).toBe(true);
  expect(compactRenderer(false,false,5,400)).toBe(true);
  const b = new DriveBudget();
  b.reset(0,1.6,475,678);
  expect(b.ratio).toBeCloseTo(1.6);
  const t=b.ratio;
  for(let n=0;n<50;n++)b.sample(n*33,33);
  expect(b.ratio).toBeLessThan(t);
  expect(drivingFov(55,.7)).toBeGreaterThan(65);
  expect(drivingFov(55,1.5)).toBe(55);
});
it('moves the sun above the street while keeping the sky, haze and shadow frame in sync',()=>{
  const mode=weatherFrom(null), late=solarBearing('After rain');
  const source=solarBearing(mode),sun=new THREE.DirectionalLight(), fill=new THREE.HemisphereLight();
  const sky=createSummerSky(source),haze=createSummerHaze();
  const light=new StreetLight(sun,fill,haze,sky.material);
  const restore=installAerialPerspective(late);
  try {
    expect(mode).toBe('Daylight');
    expect(solarBearing('Golden hour')).toBe(late);
    expect(sky.material.uniforms.sunPosition.value.y).toBeGreaterThan(.7);
    const p=new THREE.Vector3(-2810,39,915);
    const anchor=createShadowAnchor(source,250,2048,170);
    expect(anchor(p,new THREE.Vector3()).distanceTo(p)).toBeLessThan(.08);
    light.set(mode,0,true);
    expect(daylight.value).toBe(1);expect(wetness.value).toBe(0);expect(twilight.value).toBe(0);
    expect(sun.color.b).toBeGreaterThan(.7);
    expect(haze.far).toBe(2800);
    expect(THREE.ShaderChunk.tonemapping_fragment).toContain('townSkyBearing');
    expect(light.set('Golden hour',0,true)).toBe(true);
    expect(daylight.value).toBe(0);
    expect(haze.far).toBe(2400);
    expect(light.set(mode,0,true)).toBe(true);
  } finally { light.dispose();restore();sky.material.dispose();sky.geometry.dispose(); }
  expect(daylight.value).toBe(0);
});

import { StreetMirror } from '../street-reflections';
import { installOpeningMaterial } from '../opening-detail';
import { applyArtMaterial } from '../art-materials';
it('renders the mapped block across house and shop windows without another camera or atlas',()=>{
  const renderer={capabilities:{isWebGL2:true,maxTextures:16}} as THREE.WebGLRenderer;
  const mirror=new StreetMirror(new THREE.Group(),renderer);
  const field=StreetMirror.pavement(renderer)!;
  const house = new THREE.MeshStandardMaterial(), shop=new THREE.MeshStandardMaterial();
  house.name='V2 inferred | glass'; applyArtMaterial(house); installOpeningMaterial(shop,'glass');
  try {
    for(const m of [house,shop]){
      const program = {...THREE.ShaderLib.standard, uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
      m.onBeforeCompile(program,renderer);
      expect(program.uniforms.streetHeights).toBe(field.streetHeights);
      expect(program.fragmentShader.match(/uniform sampler2D streetHeights/g)).toHaveLength(1);
      expect(program.fragmentShader).toContain('#define TOWN_BLOCK_GLASS');
      expect(program.fragmentShader.indexOf('blockStart =')).toBeLessThan(program.fragmentShader.indexOf('float townSeal ='));
      const simple = {...THREE.ShaderLib.standard, uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
      m.onBeforeCompile(simple,{} as THREE.WebGLRenderer);
      expect(simple.uniforms.streetHeights).toBeUndefined();
      expect(simple.fragmentShader).not.toContain('#define TOWN_BLOCK_GLASS');
    }
  } finally {mirror.dispose();house.dispose();shop.dispose();}
  expect(field.streetHeights.value).toBeNull();
});
