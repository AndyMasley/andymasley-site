// @vitest-environment node
import {describe,expect,it} from 'vitest';
import * as THREE from 'three';
import {applyInstitutionalCompletion,INSTITUTIONAL_COMPLETION_ROWS} from '../institutional-completion';
import {planDistanceSquared} from '../evidence-buildings';
import {applyCraftedFrontages} from '../crafted-frontages';
function fixture(row:typeof INSTITUTIONAL_COMPLETION_ROWS[number],inferred=true){
 const group=new THREE.Group(),mat=new THREE.MeshStandardMaterial();mat.name=inferred?'V2 inferred | roof':'Observed source roof';
 const p=row.outline[0],g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([p[0]-row.origin[0],row.eave-row.origin[1],-p[1]-row.origin[2],p[0]+.01-row.origin[0],row.eave-row.origin[1],-p[1]-row.origin[2],p[0]-row.origin[0],row.eave+.01-row.origin[1],-p[1]-row.origin[2]],3));g.computeVertexNormals();group.add(new THREE.Mesh(g,mat));return group;
}
function dispose(group:THREE.Object3D){const gs=new Set<THREE.BufferGeometry>(),ms=new Set<THREE.Material>();group.traverse(o=>{if(o instanceof THREE.Mesh){gs.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])ms.add(m);}});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());}
describe('institutional source-constrained reconstruction',()=>{
 it('exposes the Main Street lobby, handles and individual letters to the street at every distance',()=>{
  const r=INSTITUTIONAL_COMPLETION_ROWS.find(row=>row.recipe==='post')!;
  const f=r.frame, pitch=(f.width-1.42)/14, entrance=.71+7.5*pitch;
  for(let level=0;level<3;level++){
   const group=fixture(r);
   applyInstitutionalCompletion(group,r.tileId,r.origin,level,r.lods[level].sha256);
   group.updateMatrixWorld(true);
   function first(u:number,y:number){
    const x=f.start[0]+u*f.tangent[0]+3*f.outward[0];
    const n=f.start[1]+u*f.tangent[1]+3*f.outward[1];
    const ray=new THREE.Raycaster(new THREE.Vector3(x-r.origin[0],r.floor+y-r.origin[1],-n-r.origin[2]),new THREE.Vector3(-f.outward[0],0,f.outward[1]),0,3.1);
    const hit=ray.intersectObject(group,true)[0];
    return (hit.object as THREE.Mesh<THREE.BufferGeometry,THREE.Material>).material.userData;
   }
   expect(first(entrance+.4,1.8)).toMatchObject({surfaceRole:'glass',glazing:'display'});
   expect(first(entrance+.147,1.62).surfaceRole).toBe('metal');
   expect(first(entrance+pitch,3.8).glazing).toBe('display');
   expect(first(1.56,5.55).surfaceRole).toBe('trim');
   expect(first(1.714,5.55).surfaceRole).toBe('brick');
   const approach=new THREE.Vector3(f.start[0]+entrance*f.tangent[0]+2*f.outward[0]-r.origin[0],r.floor+1.1-r.origin[1],-f.start[1]-entrance*f.tangent[1]-2*f.outward[1]-r.origin[2]);
   const walk=new THREE.Raycaster(approach,new THREE.Vector3(0,-1,0),0,1).intersectObject(group,true)[0];
   expect((walk.object as THREE.Mesh<THREE.BufferGeometry,THREE.Material>).material.userData.surfaceRole).toBe('paving');
   dispose(group);
  }
 });
 it('builds each matched institution at every LOD without touching an observed source mesh',()=>{
  for(const row of INSTITUTIONAL_COMPLETION_ROWS)for(let level=0;level<3;level++){
   const group=fixture(row),protectedMesh=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial());protectedMesh.userData.townCrafted=true;group.add(protectedMesh);const geometry=protectedMesh.geometry;
   const result=applyInstitutionalCompletion(group,row.tileId,row.origin,level,row.lods[level].sha256)!;
   expect(result.ids).toEqual([row.id]);expect(result.removedTriangles).toBe(1);expect(result.triangles).toBeGreaterThan(250);expect(result.triangles).toBeLessThan(26000);expect(result.meshes).toBeLessThanOrEqual(13);expect(protectedMesh.geometry).toBe(geometry);expect(protectedMesh.parent).toBe(group);
   expect(applyInstitutionalCompletion(group,row.tileId,row.origin,level,row.lods[level].sha256)).toBe(result);dispose(group);
  }
 });
 it('fails closed on wrong SHA/origin and does not claim an unmatched observed body',()=>{
  const row=INSTITUTIONAL_COMPLETION_ROWS[0];for(const bad of['sha','origin']){const group=fixture(row),before=[...group.children];const result=applyInstitutionalCompletion(group,row.tileId,bad==='origin'?[0,0,0]:row.origin,0,bad==='sha'?'wrong':row.lods[0].sha256);expect(result?.ids).toEqual([]);expect(result?.status).toBe('source-mismatch');expect(group.children).toEqual(before);dispose(group);}
  const group=fixture(row,false),before=[...group.children];expect(applyInstitutionalCompletion(group,row.tileId,row.origin,0,row.lods[0].sha256)?.ids).toEqual([]);expect(group.children).toEqual(before);dispose(group);
 });
 it('keeps entrances facing the exterior and all roof zones inside their source height ceiling',()=>{
  expect(INSTITUTIONAL_COMPLETION_ROWS).toHaveLength(16);
  for(const r of INSTITUTIONAL_COMPLETION_ROWS){const f=r.frame,u=f.width/2,x=f.start[0]+f.tangent[0]*u,n=f.start[1]+f.tangent[1]*u;
   expect(planDistanceSquared(r.outline,x+f.outward[0]*.35,n+f.outward[1]*.35)).toBeGreaterThan(.08);expect(planDistanceSquared(r.outline,x-f.outward[0]*.35,n-f.outward[1]*.35)).toBe(0);
   for(const part of r.parts){expect(part.peak).toBeLessThanOrEqual(r.sourcePeak);expect(part.eave).toBeGreaterThan(r.floor+3);}
   expect(r.observed.length).toBeGreaterThan(0);expect(r.inferred.length).toBeGreaterThan(0);
  }
 });
 it('excludes only successfully replaced commercial fronts without changing default calls',()=>{
  const r=INSTITUTIONAL_COMPLETION_ROWS.find(r=>r.recipe==='post')!;
  const unchanged=fixture(r,false);expect(applyCraftedFrontages(unchanged,r.tileId,r.origin,0)?.commercialIds).toContain(r.id);dispose(unchanged);
  const replaced=fixture(r);const institutional=applyInstitutionalCompletion(replaced,r.tileId,r.origin,0,r.lods[0].sha256)!;const crafted=applyCraftedFrontages(replaced,r.tileId,r.origin,0,institutional.ids);expect(crafted?.commercialIds).not.toContain(r.id);expect(crafted?.commercialIds.length).toBeGreaterThan(0);dispose(replaced);
 });
});
