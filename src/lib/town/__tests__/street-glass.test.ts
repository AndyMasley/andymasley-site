// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Batch, type Frame } from '../crafted-frontages';
import { INSTITUTIONAL_COMPLETION_ROWS } from '../institutional-completion';
import { materialIdentity } from '../material-identity';
import { OPENING_ATTRIBUTE, prepareOpenings, WINDOW_INTERIOR_GLSL } from '../opening-detail';
import civic from '../../../../data/derived/town/civic-details.json';

const postal = INSTITUTIONAL_COMPLETION_ROWS.find(r => r.recipe === 'post')!;
const f: Frame = { ...postal.frame, structId: postal.id, tileId: postal.tileId, paneStyle: 'display' };

describe('street level reflections and the Main Street lobby', () => {
  it('keeps front lights, shopfronts and secondary windows distinct with the same glass finish', () => {
    const batch = new Batch(new THREE.Vector3().fromArray(postal.origin), 0);
    const frames: Frame[] = [f, { ...f, structId: 'MS-N-016' }, { ...f, paneStyle: undefined }];
    frames.forEach((frame,i) => batch.box(frame,'glass',2+i*3,40,.127,2,3,.035,'#354e52'));
    const {group} = batch.finish();
    const meshes = group.children as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[];
    expect(meshes.length).toBe(3);
    expect(new Set(meshes.map(m => materialIdentity(m.material,[]))).size).toBe(3);
    expect(meshes.map(m => m.material.defines?.TOWN_POST_LOBBY)).toEqual([1, undefined, undefined]);
    expect(meshes.map(m => m.material.userData.glazing)).toEqual(['display','display',undefined]);
    for (const mesh of meshes) {
      const s = THREE.ShaderLib.standard;
      const shader = {vertexShader:s.vertexShader,fragmentShader:s.fragmentShader,uniforms:THREE.UniformsUtils.clone(s.uniforms)};
      mesh.material.onBeforeCompile(shader as Parameters<THREE.Material['onBeforeCompile']>[0],{} as THREE.WebGLRenderer);
      expect(shader.fragmentShader).toContain('vec3 townMirror = reflect(');
      expect(shader.fragmentShader.indexOf('fwidth(townMirrorSlope)')).toBeLessThan(shader.fragmentShader.indexOf('if (townOpenKnown && townMirrorWeight'));
      expect(shader.fragmentShader.match(/#include <opaque_fragment>/g)).toHaveLength(1);
      expect(Object.keys(shader.uniforms)).toEqual(Object.keys(s.uniforms));
      mesh.material.dispose();mesh.geometry.dispose();
    }
  });

  it('aligns all fourteen openings with one lobby floor and the mapped Town Hall opposite', () => {
    const batch = new Batch(new THREE.Vector3().fromArray(postal.origin),0);
    const pitch=(postal.frame.width-1.42)/14;
    for(let i=0;i<14;i++) {
      const bottom=.665+(i===7?.02:.68);
      batch.box(f,'glass',.71+(i+.5)*pitch,postal.floor+(bottom+4.61)/2,.127,pitch-.047,4.61-bottom,.035);
    }
    const {group}=batch.finish();
    expect(prepareOpenings(group,postal.origin).openings).toBe(14);
    const mesh=group.children[0] as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
    const p=mesh.geometry.getAttribute('position'),a=mesh.geometry.getAttribute(OPENING_ATTRIBUTE);
    const frame=WINDOW_INTERIOR_GLSL.match(/float townMailU = dot\(vTownArtWorld.xz,vec2\(([^,]+),([^)]+)\)\)\+([\d.]+);/)!;
    const project=(x:number,z:number)=>x*Number(frame[1])+z*Number(frame[2])+Number(frame[3]);
    const head=Number(WINDOW_INTERIOR_GLSL.match(/townSill = ([\d.]+)-townPaneSize.y;/)![1]);
    for(let i=0;i<p.count;i++) {
      const height=Math.floor(a.getW(i)*100+.0005)/100;
      const walkHeight=p.getY(i)+postal.origin[1]-(a.getY(i)*height+head-height);
      // Packed heights are rounded to centimetres. Allow half a centimetre
      // plus the position attribute's floating point quantization.
      expect(Math.abs(walkHeight-postal.floor-.665)).toBeLessThan(.0051);
      const u=project(p.getX(i)+postal.origin[0],p.getZ(i)+postal.origin[2]);
      const expected=.71+(Math.floor(i/36)+.5)*pitch;
      expect(Math.abs(u-expected)).toBeCloseTo((pitch-.047)/2,3);
    }
    const front=civic.outline.filter(([x,n])=>(x-f.start[0])*f.outward[0]+(n-f.start[1])*f.outward[1]<45).map(([x,n])=>project(x,-n));
    expect(Math.min(...front)).toBeCloseTo(6.7,1);
    expect(Math.max(...front)).toBeCloseTo(46.6,1);
    mesh.material.dispose();mesh.geometry.dispose();
  });
});
