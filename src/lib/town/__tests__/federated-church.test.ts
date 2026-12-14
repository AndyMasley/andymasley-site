// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import data from '../../../../data/derived/town/church-roof-finish.json';
import { finishFederatedChurch } from '../federated-church';

function fixture() {
  const group=new THREE.Group(),parts=new THREE.Group();
  parts.name='landmarks';group.add(parts);
  for (const role of ['red brick','white trim','window glass','dark reveal','stone steps','pale metal spire','gray roof']) {
    const m=new THREE.MeshStandardMaterial();
    m.name='Reference | church '+role;
    parts.add(new THREE.Mesh(new THREE.BufferGeometry(),m));
  }
  return {group,parts};
}
const [tx,tn]=data.tangent;
const at=(u:number,h:number,v:number)=>new THREE.Vector3(data.center[0]+tx*u+tn*v-data.origin[0],h-data.origin[1],-data.center[1]-tn*u+tx*v-data.origin[2]);
describe('UCC Federated at 4 Church Street',()=>{
  it('requires every authored component before adjusting the mixed winding',()=>{
    const {group,parts}=fixture();parts.remove(parts.children[2]);
    finishFederatedChurch(group,0);
    expect(group.children.length).toBe(1);
    for(const mesh of parts.children as THREE.Mesh<THREE.BufferGeometry,THREE.Material>[])expect(mesh.material.side).toBe(THREE.FrontSide);
  });
  it.each([0,1,2])('keeps the five lights, entry landing and Main Street cross visible at level %i',level=>{
    const {group,parts}=fixture();
    finishFederatedChurch(group,level);finishFederatedChurch(group,level);
    expect(group.children.length).toBe(2);
    for(const mesh of parts.children as THREE.Mesh<THREE.BufferGeometry,THREE.Material>[])expect(mesh.material.side).toBe(mesh.material.name.endsWith('roof')?THREE.FrontSide:THREE.DoubleSide);
    const details=group.children[1];
    expect(details.children).toHaveLength(3);
    expect(details.userData.triangles).toBeLessThan(3200);
    details.updateMatrixWorld(true);
    const east=new THREE.Vector3(-tn,0,-tx),north=new THREE.Vector3(-tx,0,tn);
    const ray=(u:number,h:number,v:number,d=east)=>new THREE.Raycaster(at(u,h,v),d,0,6).intersectObject(details,true)[0];
    for(const x of [6.2,10.6,15,19.4,23.8]){
      expect(ray(x+.16,40.45,2).object.name).toBe('Federated Church | glass');
      expect(ray(x+.16,40.7-4.1/6,2).object.name).toBe('Federated Church | trim');
    }
    expect(ray(29,40.84,-7.02,north).distance).toBeCloseTo(29-28.115,3);
    expect(ray(.35,40.53,5).distance).toBeLessThan(1.85);
    const down=new THREE.Vector3(0,-1,0);
    for(let i=0;i<=6;i++){
      const v=i===0?4.981:5.385+(i-1)*.34;
      expect(ray(0,41.01,v,down).point.y).toBeCloseTo(39.225-i*.154,3);
    }
    const bounds=new THREE.Box3().setFromObject(details);
    expect(bounds.max.y).toBeCloseTo(65.9,3);
    for(const mesh of details.children as THREE.Mesh<THREE.BufferGeometry,THREE.Material>[]){
      const p=mesh.geometry.getAttribute('position'),normal=mesh.geometry.getAttribute('normal');
      let worst=1;
      for(let i=0;i<p.count;i+=3){
        const a=new THREE.Vector3().fromBufferAttribute(p,i),b=new THREE.Vector3().fromBufferAttribute(p,i+1),c=new THREE.Vector3().fromBufferAttribute(p,i+2);
        worst=Math.min(worst,b.sub(a).cross(c.sub(a)).normalize().dot(new THREE.Vector3().fromBufferAttribute(normal,i)));
      }
      expect(worst).toBeGreaterThan(.9999);
    }
  });
});
