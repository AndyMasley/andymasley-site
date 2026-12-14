// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HumanoidBatch, humanoidAppearance } from '../humanoid';

describe('Sidewalk gait and shared figure meshes', () => {
  it('plants the stance shoe through a speed change and swings the opposite shoe clear', () => {
    const batch = new HumanoidBatch(1), appearance = humanoidAppearance(6);
    const foot = (phase:number, speed:number, slot:number) => {
      const distance = phase*1.09*appearance.height;
      batch.begin();
      batch.set({position:new THREE.Vector3(0,0,-distance), yaw:0, speed, distance, time:phase, appearance});
      batch.commit();
      const matrix = new THREE.Matrix4();
      batch.meshes[4].getMatrixAt(slot,matrix);
      return new THREE.Vector3().setFromMatrixPosition(matrix);
    };
    const planted = foot(.16,.84,1);
    expect(foot(.4,1.18,1).distanceTo(planted)).toBeLessThan(.001);
    expect(foot(.28,1.12,0).y).toBeGreaterThan(.09);
    batch.dispose();
  });

  it('fits a rising sidewalk and drops only small personal details at distance', () => {
    const batch = new HumanoidBatch(1), grade = .12;
    for (const far of [false,true]) {
      batch.begin();
      batch.set({position:new THREE.Vector3(),yaw:0,speed:0,time:0,appearance:humanoidAppearance(7),grade,far});
      batch.commit();
      const shoes = batch.meshes[4], p = new THREE.Vector3(), matrix = new THREE.Matrix4();
      const vertices = shoes.geometry.getAttribute('position');
      for (let i=0; i<shoes.count; i++) {
        shoes.getMatrixAt(i,matrix);
        let nearest = Infinity;
        for (let j=0; j<vertices.count; j++) {
          p.fromBufferAttribute(vertices,j).applyMatrix4(matrix);
          nearest = Math.min(nearest,p.y+grade*p.z);
        }
        expect(Math.abs(nearest)).toBeLessThan(.005);
      }
      expect(batch.meshes.map(m=>m.count)).toEqual([1,12,1,1,2,far ? 0 : 3]);
      const triangles = batch.meshes.reduce((sum,m)=>sum+m.count*m.geometry.index!.count/3,0);
      expect(triangles).toBeLessThan(3850);
      for (const mesh of batch.meshes) {
        expect(mesh.geometry.getAttribute('color').count).toEqual(mesh.geometry.getAttribute('position').count);
        expect(Array.from(mesh.geometry.getAttribute('normal').array).every(Number.isFinite)).toBe(true);
      }
    }
    batch.dispose();
  });
});
