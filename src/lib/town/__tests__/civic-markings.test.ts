// @vitest-environment node
import * as THREE from 'three';
import { describe,expect,it } from 'vitest';
import crossing from '../../../../data/derived/town/main-street-crossing.json';
import { churchStopStencil, apronOffset, CIVIC_PARKING_GLSL } from '../civic-markings';
import { applyMainStreetCrossing } from '../main-street-crossing';

const area = (p:number[], q:number[], r:number[]) =>
  Math.abs((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]))/2;
const along = (point:number[], axis:number[]) =>
  point.reduce((n,x,i)=>n+(x-crossing.center[i])*axis[i],0);
describe('Davis, Main and Church pavement',()=>{
  it('keeps all four stencilled letters in the inbound lane behind the stop bar and crossing',()=>{
    const [bar,...letters]=churchStopStencil();
    expect(bar).toHaveLength(4);
    expect(letters.length).toBeGreaterThan(30);
    const cells=new Set<number>();
    for(const face of letters) {
      expect(area(face[0],face[1],face[2])).toBeGreaterThan(.001);
      const bins=face.map(p=>{
        const u=along(p,crossing.tangent), v=along(p,crossing.roadAxis);
        expect(u).toBeGreaterThan(.25);
        expect(u).toBeLessThan(5);
        expect(v).toBeGreaterThan(Math.max(...bar.map(q=>along(q,crossing.roadAxis))));
        return Math.round(1.5+(u-2.4)/.82);
      });
      expect(new Set(bins).size).toBe(1);
      cells.add(bins[0]);
    }
    expect([...cells]).toEqual([0,1,2,3]);
    for(const p of bar)expect(along(p,crossing.roadAxis)).toBeGreaterThan(crossing.stripeLengthM/2);
  });

  it.each([false,true])('shares the ladder draw and rolls back the stencil on partial support (%s)',partial=>{
    const group=new THREE.Group(), origin=crossing.origin;
    const g=new THREE.BufferGeometry();
    const pts=[[-8,-3],[8,-3],[8,partial?4:7],[-8,partial?4:7]].map(([u,v])=>{
      const [x,n]=crossing.center.map((s,k)=>s+u*crossing.tangent[k]+v*crossing.roadAxis[k]);
      return [x-origin[0],crossing.baseHeight+.02*u,-n-origin[2]];
    });
    g.setAttribute('position',new THREE.Float32BufferAttribute(pts.flat(),3));
    g.setIndex([0,2,1,2,0,3]);
    const m=new THREE.MeshStandardMaterial();
    m.name='Drive road | asphalt';
    const mesh=new THREE.Mesh(g,m);
    mesh.name='roads';
    group.add(mesh);
    const report=applyMainStreetCrossing(group,crossing.tileId,origin,0,crossing.lods[0].sha256)!;
    expect(report.status).toBe('applied');
    expect(report.stripes).toBe(15);
    expect(group.children.length).toBe(2);
    const paint=group.children[1] as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
    expect(paint.geometry.getAttribute('position').count/3).toBe(report.triangles+report.stopTriangles!);
    expect(paint.material.name).toBe('Streetscape | inferred crossing paint');
    if(partial)expect(report.stopTriangles).toBe(0);
    else expect(report.stopTriangles).toBeGreaterThan(30);
    g.dispose();m.dispose();paint.geometry.dispose();paint.material.dispose();
  });

  it('keeps the gutter on the curb side when authored apron panels reverse winding',()=>{
    for(const [face,inner] of [[9,0],[73,-2.51],[127,0],[221,-2.51],[265,0],[267,-2.51]]) {
      const outer=-2.51-inner;
      expect([0,1,2].map(i=>apronOffset(face,i))).toEqual([inner,inner,outer]);
      expect([0,1,2].map(i=>apronOffset(face+1,i))).toEqual([inner,outer,outer]);
    }
    expect(CIVIC_PARKING_GLSL).not.toMatch(/texture2D|textureGrad|discard|gl_FragCoord/);
    expect(CIVIC_PARKING_GLSL).toContain('fwidth(vTownMainCoord)');
  });
});
