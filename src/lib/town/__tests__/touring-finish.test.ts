// @vitest-environment node
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { createTouringCar } from '../vehicle';
import { StreetMirror } from '../street-reflections';

it('shares the local roof field between the lacquer and windows and caches it through turns', () => {
  const car = createTouringCar(), mirror = new StreetMirror(car.root);
  const compile = (name: string) => {
    const mesh = car.root.getObjectByName('Touring | ' + name) as THREE.Mesh<THREE.BufferGeometry,THREE.MeshPhysicalMaterial>;
    const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
    mesh.material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    return shader;
  };
  const paint = compile('deep mineral teal metallic'), glass = compile('smoked automotive glass');
  expect(paint.vertexShader).toContain('touringPanelHeight = position.y');
  expect(paint.fragmentShader).toContain('touringFace');
  expect(glass.fragmentShader).toContain('touringGlassAngle');
  const field = glass.uniforms.streetHeights.value as THREE.DataTexture;
  expect(paint.uniforms.streetHeights.value).toBe(field);
  const scene = { root: new THREE.Group(), loaded: new Map() };
  const eye = new THREE.Vector3();
  mirror.update(scene, eye, 10, true, true);
  expect(glass.uniforms.streetActive.value).toBe(2);
  expect(glass.fragmentShader).toContain('mirrorQuick ? 4 : 14');
  const version = field.version;
  mirror.update(scene, eye.set(7,0,4), 405, true, true);
  expect(field.version).toBe(version);
  mirror.update(scene, eye, 406, true, false);
  expect(field.version).toBeGreaterThan(version);
  expect(paint.uniforms.streetActive.value).toBe(1);
  mirror.update(scene, eye, 407, false, false);
  expect(glass.uniforms.streetActive.value).toBe(0);
  car.dispose(); mirror.dispose();
});

it('keeps the rear lamp guides visible from the chase camera and the tyre grooves recessed', () => {
  const car = createTouringCar();
  car.root.updateMatrixWorld(true);
  const lamp = car.root.getObjectByName('Touring | ruby rear lamp') as THREE.Mesh;
  const from = new THREE.Vector3(0,3.6,8.8);
  for (const sign of [-1,1]) {
    const ray = new THREE.Raycaster(from, new THREE.Vector3(sign*.51,.814,2.218).sub(from).normalize());
    expect(ray.intersectObject(car.root,true)[0].object).toBe(lamp);
  }
  const tyre = car.wheels[0].getObjectByName('Touring | fine matte tyre rubber') as THREE.Mesh;
  const p = tyre.geometry.getAttribute('position');
  let groove = false;
  for (let i=0; i<p.count; i++) {
    if (Math.abs(p.getX(i))<.004 && Math.abs(Math.hypot(p.getY(i),p.getZ(i))-.330)<.0001) groove = true;
  }
  expect(groove).toBe(true);
  car.dispose();
});
