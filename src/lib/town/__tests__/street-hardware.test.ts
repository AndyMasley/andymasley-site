// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { StreetDressing, releaseTileTerrain } from '../street-dressing';
import type { NetworkData } from '../engine';

describe('curb and overhead equipment',()=>{
  it('keeps street furniture, conductors and pole tops coincident in a raised tile',()=>{
    const network:NetworkData={edges:[{id:1,physical_id:1,from:1,to:2,road_type:5,width_m:8,lane_offset_m:2,direction:1,name:'SCHOOL STREET',points:[[5,100,23],[245,100,23]]}]};
    const dressing=new StreetDressing(network);
    const scene=(height:number)=>{
      const group=new THREE.Group();
      const origin=[125,height,-125];
      group.position.fromArray(origin);
      const report=dressing.apply(group,'0_0',origin,0,[])!;
      expect(dressing.apply(group,'0_0',origin,0,[])).toBe(report);
      expect(report.poles).toBeGreaterThan(3);
      expect(report.hydrants).toBeGreaterThan(0);
      expect(report.spans).toBe(report.poles-1);
      const extents=new Map<string,number[]>();
      group.traverse(mesh=>{
        if(!(mesh instanceof THREE.Mesh))return;
        const box=mesh.geometry.boundingBox as THREE.Box3;
        expect(mesh.geometry.getAttribute('position').array.every(Number.isFinite)).toBe(true);
        extents.set(mesh.name,[box.min.y+height,box.max.y+height]);
        mesh.geometry.dispose();
      });
      releaseTileTerrain();
      return extents;
    };
    const world=scene(0),relative=scene(23);
    for (const [name,[bottom,top]] of world){
      const other=relative.get(name)!;
      expect(bottom).toBeCloseTo(other[0],4);
      expect(top).toBeCloseTo(other[1],4);
    }
    expect(world.get('Street dressing | wood')![1]).toBeCloseTo(32.4);
    expect(world.get('Street dressing | hydrant')![0]).toBeCloseTo(22.95);
    expect(world.get('Street dressing | overhead wires')![1]).toBeCloseTo(32.15);
    // Registered sidewalk tops can be higher than the terrain under a slab.
    type Anchor = {sidewalkTop?: number};
    const anchors = dressing as unknown as {poles: Anchor[]; hydrants: Anchor[]};
    for(const p of [...anchors.poles,...anchors.hydrants]) p.sidewalkTop = 23.18;
    const paved=scene(20);
    expect(paved.get('Street dressing | wood')![0]).toBeCloseTo(22.58);
    expect(paved.get('Street dressing | hydrant')![0]).toBeCloseTo(23.13);
    dressing.dispose();
  });
});
