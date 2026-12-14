// @vitest-environment node
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { StreetLight, rainfall, twilight, wetness, weatherFrom } from '../weather';
import { StreetRain, rippleShader } from '../rain';
import { createSummerSky, createSummerHaze } from '../atmosphere';
import { DRIVE_LENS_FRAGMENT } from '../drive-lens';
import { WINDOW_INTERIOR_GLSL } from '../opening-detail';

describe('a passing shower',()=>{
  it('keeps the weather choice, sets the covered sky and clears both light and motion on exit',()=>{
    const sky=createSummerSky(new THREE.Vector3(-291,79,124)), haze=createSummerHaze();
    const light = new StreetLight(new THREE.DirectionalLight(),new THREE.HemisphereLight(),haze,sky.material);
    try {
      light.set(weatherFrom('Summer rain'),0,true);
      expect(rainfall.value).toBe(1);
      expect(sky.material.uniforms.townShower.value).toBe(1);
      expect(haze.near).toBe(20);
      expect(twilight.value).toBeGreaterThan(.55);
      expect(wetness.value).toBe(1);
      light.set('After rain',.11,false);
      expect(rainfall.value).toBeGreaterThan(0);
      expect(rainfall.value).toBeLessThan(1);
      for(let i=0;i<130;i++)light.set('After rain',1/60,false);
      expect(rainfall.value).toBe(0);
      expect(haze.near).toBe(125);
      expect(sky.material.uniforms.townShower.value).toBe(0);
      light.set('Golden hour',0,true);
      expect(wetness.value).toBe(0);
    } finally {light.dispose();sky.geometry.dispose();sky.material.dispose();}
  });
  it('submits one immutable depth tested batch at wheel height only when needed',()=>{
    const rain=new StreetRain(),car=new THREE.Group(), mesh=rain.mesh;
    const update=(v:number,low=false,still=false,alt=0)=>rain.update(car,2,v,720,low,still,alt);
    const seed=mesh.geometry.getAttribute('seed');
    const shader={uniforms:{},fragmentShader:'#include <lights_physical_fragment>'} as THREE.WebGLProgramParametersWithUniforms;
    rippleShader(shader);
    try {
      expect(mesh.material.depthTest).toBe(true);
      expect(mesh.material.depthWrite).toBe(false);
      expect(shader.uniforms.townRain).toBe(rainfall);
      car.rotation.set(.08,.76,.02,'YXZ');
      car.position.set(-2847,38.9,934);
      wetness.value=1; rainfall.value=0;
      update(0);expect(mesh.visible).toBe(false);
      update(11);expect(mesh.visible).toBe(true);
      const n=mesh.geometry.instanceCount, u=mesh.material.uniforms;
      expect(n).toBeLessThan(300);
      expect(u.axleOrigin.value.toArray()).toEqual(car.position.toArray());
      const test=new THREE.Vector3(.814,.08,1.325);
      expect(test.clone().applyMatrix3(u.vehicleBasis.value).distanceTo(test.applyQuaternion(car.quaternion))).toBeLessThan(1e-6);
      rainfall.value=1;
      update(0,true);
      const low=mesh.geometry.instanceCount;
      expect(low).toBeGreaterThan(n);
      update(0);expect(mesh.geometry.instanceCount).toBe(seed.count);
      expect(mesh.geometry.instanceCount).toBeGreaterThan(low);
      expect(mesh.geometry.getAttribute('seed')).toBe(seed);
      update(0,false,false,400);expect(mesh.visible).toBe(false);
      update(12,false,true);expect(mesh.visible).toBe(false);
      expect(shader.uniforms.townRainMotion.value).toBe(0);
      expect(shader.uniforms.townRainTime.value).toBe(2);
    } finally {rain.dispose();wetness.value=rainfall.value=0;}
  });
  it('presents a front face to the camera for upright and slanting drops',()=>{
    const rain=new StreetRain();
    try {
      const src=rain.mesh.material.vertexShader;
      const expr=src.match(/vec2 across = vec2\(([^,]+),([^)]+)\)/)!;
      const across = new Function('axis','return ['+expr[1]+','+expr[2]+']');
      for (const [x,y] of [[0,-1],[.3,-.7],[-5,2],[3,0]]) {
        const [a,b]=across({x,y});
        expect(a*y-b*x).toBeGreaterThan(0);
      }
      expect(rain.mesh.material.side).toBe(THREE.FrontSide);
    } finally { rain.dispose(); }
  });
  it('keeps fine edges bounded, separate from the exposure of the sun',()=>{
    expect(DRIVE_LENS_FRAGMENT).toContain('clamp(expandPrint(mix(compressed(clean),guided,edge)),lo,hi)');
    expect(WINDOW_INTERIOR_GLSL.indexOf('vec2 atLamp')).toBeGreaterThan(WINDOW_INTERIOR_GLSL.indexOf('townHit ='));
    expect(WINDOW_INTERIOR_GLSL.indexOf('vec2 atLamp')).toBeLessThan(WINDOW_INTERIOR_GLSL.indexOf('townSlatResolved'));
    expect(WINDOW_INTERIOR_GLSL).toContain('step(lampZ,townHit.z)');
  });
});
