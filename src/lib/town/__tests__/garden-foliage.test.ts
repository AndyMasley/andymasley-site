// @vitest-environment node
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { civicGardens } from '../civic-gardens';
import { plantGardenShrub, type GardenBuffers } from '../garden-foliage';
import { tuftGeometry } from '../grass';

describe('Sculpted civic gardens', () => {
  it.each([0,1])('retains the checked footprints and points every leaf outward at LOD %i', level => {
    const origin = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
    const c = new THREE.Vector3(), normal = new THREE.Vector3();
    for (const sign of [-1,1]) {
      let minFacing = 1, reach = 0, lowest = Infinity, highest = -Infinity;
      for (let seed=1; seed<=29; seed++) {
        const data: GardenBuffers={positions:[],colors:[],normals:[],foliage:[]};
        const frame={start:[0,0],tangent:[1,0],outward:[0,sign],min:38.1,max:38.15,tileId:'test',structId:'garden'};
        plantGardenShrub(data,origin,frame,.56,seed,level);
        const {positions:p,normals:n,colors,foliage}=data;
        expect(n.length).toBe(p.length); expect(colors.length).toBe(p.length);
        expect(foliage.length*3).toBe(p.length);
        expect(foliage.includes(135)).toBe(seed%4===1 || seed%4===2);
        for(let i=0;i<p.length;i+=9) {
          a.fromArray(p,i); b.fromArray(p,i+3); c.fromArray(p,i+6);
          b.sub(a).cross(c.sub(a)).normalize(); normal.set(0,0,0);
          for(let k=i;k<i+9;k+=3) {
            normal.add(a.fromArray(n,k));
            reach=Math.max(reach,Math.hypot(p[k],p[k+2]));
            lowest=Math.min(lowest,p[k+1]); highest=Math.max(highest,p[k+1]);
          }
          minFacing=Math.min(minFacing,b.dot(normal.normalize()));
        }
      }
      expect(minFacing).toBeGreaterThan(.35);
      expect(reach).toBeLessThan(.56); expect(lowest).toBeLessThan(38.1);
      expect(highest).toBeGreaterThan(38.65);
    }
  });
  it('filters the foliage without retexturing the flag and street furniture', () => {
    const group = new THREE.Group();
    const report = civicGardens(group,[-3000,0,1000],0,()=>({min:38.1,max:38.15}))!;
    const mesh = group.children[0] as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
    const g=mesh.geometry, m=mesh.material, leaf=g.getAttribute('townGardenLeaf');
    expect(leaf.normalized).toBe(true);
    expect(new Set(leaf.array)).toEqual(new Set([0,135,255]));
    expect(report.geometryBytes).toBe(Object.values(g.attributes).reduce((s,v)=>s+v.array.byteLength,0));
    const standard=THREE.ShaderLib.standard;
    const shader={vertexShader:standard.vertexShader,fragmentShader:standard.fragmentShader,uniforms:THREE.UniformsUtils.clone(standard.uniforms)};
    m.onBeforeCompile(shader as Parameters<THREE.Material['onBeforeCompile']>[0],{} as THREE.WebGLRenderer);
    expect(shader.vertexShader).toContain('vGarden=vec4(position,townGardenLeaf)');
    expect(shader.fragmentShader).toContain('if(vGarden.w>.25)');
    expect(shader.fragmentShader).toContain('dFdx(gardenRelief)');
    expect(shader.fragmentShader).not.toMatch(/texture2D|textureGrad|discard/);
    g.dispose(); m.dispose();
  });
  it('varies the brightness across folded grass blades while keeping the same vertex budget',()=>{
    const g=tuftGeometry(),c=g.getAttribute('color'), p=g.getAttribute('position');
    expect(c.count).toBe(60);
    const tips=new Set<number>();
    for(let i=0;i<p.count;i+=5){
      expect(c.getY(i+3)).toBeGreaterThan(1.4*c.getY(i+2));
      expect(c.getY(i)).toBeLessThan(c.getY(i+2));
      tips.add(Math.round(c.getY(i+4)*100));
    }
    expect(tips.size).toBeGreaterThan(3); g.dispose();
  });
});
