// @vitest-environment node
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DriveOrbit } from '../drive-orbit';
import { StreetLight,weatherFrom,nextWeather,twilight,wetness,installRoadLights,mainLamps,lightFixture } from '../weather';
import { createSummerSky,createSummerHaze,SUMMER_LIGHT,installAerialPerspective } from '../atmosphere';

function rig() {
  const sun = new THREE.DirectionalLight(), fill = new THREE.HemisphereLight();
  const haze = createSummerHaze(), sky = createSummerSky(new THREE.Vector3(-291,79,124));
  const light = new StreetLight(sun,fill,haze,sky.material);
  return {light,sun,fill,haze,sky,close(){light.dispose(); sky.material.dispose();sky.geometry.dispose();}};
}
const standard = () => ({ ...THREE.ShaderLib.standard,uniforms:{} } as Parameters<THREE.Material['onBeforeCompile']>[0]);

describe('weather and dusk',()=>{
  it('cycles continuously, safely defaults and does not restore foreign keys',()=>{
    expect(weatherFrom('none')).toBe('Daylight');
    expect(weatherFrom(null)).toBe('Daylight');
    expect(weatherFrom('Blue hour')).toBe('Blue hour');
    expect(nextWeather('After rain')).toBe('Blue hour');
    expect(nextWeather('Blue hour')).toBe('Golden hour');
    expect(nextWeather('Golden hour')).toBe('Summer rain');
    expect(nextWeather('Summer rain')).toBe('Daylight');
    expect(nextWeather('Daylight')).toBe('After rain');
  });
  it('transitions without changing the sky program, then restores the dry preset',()=>{
    const r=rig();
    try {
      const ver=r.sky.material.version;
      r.light.set('After rain',0,false);
      expect(wetness.value).toBe(1); expect(twilight.value).toBe(0);
      r.light.set('Blue hour',.14,false);
      expect(twilight.value).toBeGreaterThan(.1);expect(twilight.value).toBeLessThan(.9);
      for(let f=0;f<130;f++)r.light.set('Blue hour',1/60,false);
      expect(twilight.value).toBe(1);expect(r.haze.far).toBe(1150);
      expect(r.sky.material.uniforms.townTwilight.value).toBe(1);
      expect(r.light.set('Blue hour',.1,false)).toBe(false);
      expect(r.sun.intensity).toBeLessThan(1);
      r.light.set('Golden hour',0,true);
      expect(wetness.value).toBe(0);expect(twilight.value).toBe(0);
      expect(r.sun.intensity).toBeCloseTo(SUMMER_LIGHT.sunIntensity);
      expect([r.haze.near,r.haze.far]).toEqual([380,2400]);
      expect(r.sky.material.version).toBe(ver);
    } finally {r.close();}
  });
  it('keeps beams attached on a bank and a grade with a distinct brake state',()=>{
    const r=rig(), car=new THREE.Object3D(),shader=standard();
    try {
      installRoadLights(shader);
      expect(shader.fragmentShader.match(/#include <opaque_fragment>/g)).toHaveLength(1);
      expect(shader.uniforms.townLanterns.value.length).toBe(7);
      expect(mainLamps.every(v=>v.z>900 && v.x < -2800 && v.y>39)).toBe(true);
      r.light.set('Blue hour',0,true);
      for (const angle of [-3,-1,0,.15,2.8]) {
        car.position.set(-2847,38.9,934);car.rotation.set(.15,angle,-.05,'YXZ');
        r.light.follow(car,true,true);
        const u=shader.uniforms;
        const loc = new THREE.Vector3(-.62,.1,-11);
        const world=loc.clone().applyQuaternion(car.quaternion).add(car.position);
        expect(world.sub(new THREE.Vector3().copy(u.townBeamOrigin.value)).applyMatrix3(u.townBeamBasis.value).distanceTo(loc)).toBeLessThan(.00001);
        expect(u.townBeamOrigin.value.w).toBe(2);
        r.light.follow(car,false,true);expect(u.townBeamOrigin.value.w).toBe(1);
        r.light.follow(car,false,false);expect(u.townBeamOrigin.value.w).toBe(0);
      }
    } finally {r.close();}
    expect(twilight.value).toBe(0);
  });
  it('retains the old fixture shader and restores shared light code at disposal',()=>{
    const mat=new THREE.MeshStandardMaterial(), sh=standard();
    let called=0;
    mat.onBeforeCompile=()=>{called++;};
    const base=THREE.ShaderChunk.lights_fragment_end;
    const release=installAerialPerspective(new THREE.Vector3(-291,79,124));
    try {
      lightFixture(mat);
      mat.onBeforeCompile(sh,{} as THREE.WebGLRenderer);
      expect(called).toBe(1);expect(sh.uniforms.townGlow).toBe(twilight);
      expect(sh.fragmentShader).toContain('townLampTint * (townGlow');
      expect(THREE.ShaderChunk.lights_fragment_end).toContain('townSkyFade');
    } finally {release();mat.dispose();}
    expect(THREE.ShaderChunk.lights_fragment_end).toBe(base);
  });
});
it('keeps the side view centred and resets without altering the road pose',()=>{
  const orbit = new DriveOrbit();
  const car=new THREE.Vector3(2,30,3), front=new THREE.Vector3(0,0,-1), right=new THREE.Vector3(1,0,0);
  const eye=new THREE.Vector3(2,33,10),at=new THREE.Vector3(2,31,-7);
  orbit.drag(250,-320,1000,500);orbit.apply(car,front,right,eye,at);
  expect(eye.x).toBeCloseTo(-5);expect(eye.z).toBeCloseTo(3);
  expect(eye.y).toBeGreaterThan(31);expect(at.distanceTo(car)).toBeLessThan(1.3);
  expect(car.toArray()).toEqual([2,30,3]);
  for(let i=0;i<160;i++)orbit.release(1/60);
  expect(orbit.active).toBe(false);
  orbit.drag(1,1,0,10);expect(orbit.active).toBe(false);
});
