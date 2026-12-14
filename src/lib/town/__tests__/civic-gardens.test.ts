// @vitest-environment node
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { civicGardens } from '../civic-gardens';
import institutions from '../../../../data/derived/town/institutional-completion.json';

const frame=institutions.rows.find(r=>r.recipe==='post')!.frame;
const origin:[number,number,number]=[-3000,0,1000];
const flat=()=>({min:38.1,max:38.15});

describe('civic green and postal garden',()=>{
  it('removes unsupported or steep features and skips distant tiles',()=>{
    for (const test of [()=>undefined,()=>({min:38,max:38.4}),()=>({min:NaN,max:38}),()=>({min:4,max:4})]) {
      const group=new THREE.Group();
      expect(civicGardens(group,origin,0,test)).toBeUndefined();
      expect(group.children).toHaveLength(0);
      expect(group.userData.environmentGrassExclusions).toBeUndefined();
    }
    expect(civicGardens(new THREE.Group(),origin,2,flat)).toBeUndefined();
  });
  it('keeps the entire road, sidewalks, and postal door clear with one opaque draw',()=>{
    const counts:number[]=[];
    for (const level of [0,1]) {
      const group=new THREE.Group();
      const report=civicGardens(group,origin,level,flat)!;
      expect(report.ids).toContain('postal-flag');
      expect(report.ids).toContain('green-seat');
      expect(group.userData.environmentGrassExclusions.length).toBe(report.ids.length);
      counts.push(report.triangles);
      expect(group.children).toHaveLength(1);
      const mesh=group.children[0] as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
      expect(mesh.material.map).toBeNull();
      expect(mesh.material.transparent).toBe(false);
      const p=mesh.geometry.getAttribute('position'),n=mesh.geometry.getAttribute('normal');
      expect(p.count).toBe(report.triangles*3);
      const normal=new THREE.Vector3();
      let minNormal=1, touchesStreet=false, touchesDoor=false;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i)+origin[0]-frame.start[0], north=-p.getZ(i)-origin[2]-frame.start[1];
        const u=frame.tangent[0]*x+frame.tangent[1]*north,v=frame.outward[0]*x+frame.outward[1]*north;
        if(v>3.4&&v<25.8) touchesStreet=true;
        if(v<5&&u>14.8&&u<18.5) touchesDoor=true;
        minNormal=Math.min(minNormal,normal.fromBufferAttribute(n,i).length());
      }
      expect(minNormal).toBeGreaterThan(.99);
      expect(touchesStreet).toBe(false);
      expect(touchesDoor).toBe(false);
    }
    expect(counts[0]).toBeLessThan(6200);
    expect(counts[1]).toBeLessThan(counts[0]/2);
  });
});
