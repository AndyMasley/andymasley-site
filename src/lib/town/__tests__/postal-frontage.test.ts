// @vitest-environment node
import {describe, it, expect} from 'vitest';
import * as THREE from 'three';
import {Batch} from '../crafted-frontages';
import {postOfficeFront, finishPostalGlass} from '../postal-frontage';
import {prepareOpenings} from '../opening-detail';
import {INSTITUTIONAL_COMPLETION_ROWS} from '../institutional-completion';

const post=INSTITUTIONAL_COMPLETION_ROWS.find(r=>r.recipe==='post')!;
const f={...post.frame,structId:post.id,tileId:post.tileId};
function front(level:number) {
  const b=new Batch(new THREE.Vector3().fromArray(post.origin),level);
  postOfficeFront(b,f,f.width,post.floor,post.eave);
  return b;
}

describe('Webster postal elevation',()=>{
  it.each([0,1,2])('keeps 22 separated casts with three visible word gaps at detail %i',level=>{
    const b=front(level);
    const trim=b.chunks.get('trim:#e7e6d9')!;
    const intervals:number[][]=[];
    for(let i=0;i<trim.positions.length;i+=9){
      if(trim.positions[i+1]+post.origin[1]<post.floor+5)continue;
      const us=[0,3,6].map(k=>{
        const x=trim.positions[i+k]+post.origin[0]-f.start[0];
        const n=-trim.positions[i+k+2]-post.origin[2]-f.start[1];
        return x*f.tangent[0]+n*f.tangent[1];
      });
      const facing=f.outward[0]*trim.normals[i]-f.outward[1]*trim.normals[i+2];
      expect(facing).toBeGreaterThan(.99);
      intervals.push([Math.min(...us),Math.max(...us)]);
    }
    let end=-Infinity;
    const gaps:number[]=[];
    for(const [l,r] of intervals.sort((a,b)=>a[0]-b[0])){
      if(Number.isFinite(end)&&l>end+.001)gaps.push(l-end);
      end=Math.max(end,r);
    }
    expect(gaps).toHaveLength(21);
    expect(Math.min(...gaps)).toBeGreaterThan(.16);
    expect(gaps.filter(gap=>gap>.55)).toHaveLength(3);
    expect(end).toBeLessThan(f.width*.55);
  });
  it('keeps the approach and fourteen panes in one lobby without extra draws or textures',()=>{
    const b=front(0);
    expect(b.groundExclusions).toHaveLength(2);
    const {group}=b.finish();
    expect(group.children.length).toBeLessThanOrEqual(7);
    expect(prepareOpenings(group,post.origin).openings).toBe(14);
    let count=0;
    for(const obj of group.children){
      const mesh=obj as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
      const mat=mesh.material;
      finishPostalGlass(mat);
      if(mat.defines?.TOWN_POST_LOBBY){
        count++;
        const shader={...THREE.ShaderLib.standard,uniforms:{}};
        mat.onBeforeCompile(shader as Parameters<THREE.Material['onBeforeCompile']>[0],{} as THREE.WebGLRenderer);
        expect(shader.fragmentShader).toContain('float postalVisible');
        expect(shader.fragmentShader).toContain('float postalLouver');
        expect(mat.customProgramCacheKey()).toContain('postal-entry-v1');
        expect(mat.map).toBeNull();
      }else expect(mat.userData.postalInterior).toBeUndefined();
      mesh.geometry.dispose();
      mat.dispose();
    }
    expect(count).toBe(1);
  });
});
