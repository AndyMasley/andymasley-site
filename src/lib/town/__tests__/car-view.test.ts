// @vitest-environment node
import { expect,it } from 'vitest';
import * as THREE from 'three';
import { chaseFraming } from '../drive-framing';
import { VehicleSun } from '../vehicle-sun';
import { applyArtMaterial } from '../art-materials';

it('keeps the chase car above portrait instruments without changing desktop composition',()=>{
  for(const aspect of [.49,.6,.72,.8]){
    const frame=chaseFraming(aspect);
    const camera=new THREE.PerspectiveCamera(55,aspect,.08,350000);
    camera.position.set(0,frame.up,frame.back);
    camera.lookAt(0,frame.lookHeight,-10.5);
    camera.updateMatrixWorld();
    const rear=new THREE.Vector3(.92,.20,2.26).project(camera);
    expect((1-rear.y)*.5).toBeLessThan(.71);
    expect(rear.x).toBeLessThan(.63);
    expect(new THREE.Vector3(0,1.5,1.).project(camera).y).toBeLessThan(.1);
  }
  expect(chaseFraming(1.6)).toEqual({back:7.35,up:3.13,lookHeight:1.08});
});
it('projects direct sun in the car frame through turns and on inclines, retaining indirect light',()=>{
  const shadow=new VehicleSun(), car=new THREE.Object3D(),sun=new THREE.Vector3(-291,79,124);
  const m=new THREE.MeshStandardMaterial();
  m.name='Drive road | asphalt';
  applyArtMaterial(m);shadow.bind(m);
  const s={...THREE.ShaderLib.standard,uniforms:{}} as Parameters<THREE.Material['onBeforeCompile']>[0];
  m.onBeforeCompile(s,{} as THREE.WebGLRenderer);
  const u=s.uniforms;
  expect(s.fragmentShader).toContain('reflectedLight.directDiffuse *= directTransmission');
  expect(s.fragmentShader).not.toContain('indirectDiffuse *= directTransmission');
  expect(s.fragmentShader).toContain('defined(SHADOWMAP_TYPE_PCF)');
  for(const theta of [-2,-1,0,1,2]){
    car.position.set(2,5,10);
    car.rotation.set(.07,theta,0,'YXZ');
    shadow.follow(car,sun,true);
    const beam=sun.clone().normalize().applyQuaternion(car.quaternion.clone().invert());
    expect(u.townCarRay.value.distanceTo(beam)).toBeLessThan(1e-6);
    expect(u.townCarOrigin.value.w).toBe(1);
    const hit=new THREE.Vector3(0,.63,0).addScaledVector(beam,-.63/beam.y);
    expect(hit.y).toBeCloseTo(0);
    expect(hit.length()).toBeLessThan(5);
  }
  shadow.follow(car,sun,false);
  expect(u.townCarOrigin.value.w).toBe(0);
  m.dispose();
});
