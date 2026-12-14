// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Batch, type Frame } from '../crafted-frontages';
import { furnishPorch, openBays, supportPositions, type PorchFloor } from '../porch-life';

const porch: PorchFloor = {left:0,right:8,back:-1.8,front:0,y:12,passages:[4]};
const frame: Frame = {start:[50,20],tangent:[1,0],outward:[0,-1],structId:'porch',tileId:'0_0'};
const render = (id:string, floor=porch, level=0) => {
  const batch=new Batch(new Vector3(50,10,-20),level);
  furnishPorch(batch,{...frame,structId:id},floor);
  return [...batch.chunks.values()];
};

describe('street facing porch detail',()=>{
  it('leaves the center open between pillars at the stair',()=>{
    expect(supportPositions(.12,7.88,3,4)).toEqual([.12,4-.81,4+.81,7.88]);
    for(let width=2;width<12;width+=.5) {
      for(let door=.9;door<=width-.9;door+=.2) {
        const xs=supportPositions(.12,width-.12,Math.ceil(width/2.4)+1,door);
        for (let i=1;i<xs.length;i++) expect(xs[i]-xs[i-1]).toBeGreaterThan(.37);
        for (const x of xs.slice(1,-1)) expect(Math.abs(x-door)).toBeGreaterThan(.8);
      }
    }
  });
  it('excludes secondary doors, narrow steps and distant scenery',()=>{
    expect(openBays({...porch,passages:[6,2]})).toEqual([[.26,2-.92],[2+.92,6-.92],[6+.92,7.74]]);
    expect(openBays({...porch,left:3,right:5})).toEqual([]);
    for (let i=0;i<20;i++) {
      expect(render(String(i),porch,1)).toEqual([]);
      expect(render(String(i),{...porch,back:-.94})).toEqual([]);
    }
  });
  it('rests on the final recessed deck, facing outward, without passing through rails or doors',()=>{
    const seen=new Set<string>();
    for(let i=0;i<48;i++) {
      const chunks=render(String(i));
      const points=chunks.flatMap(c=>c.positions);
      if(!points.length){seen.add('empty');continue;}
      seen.add(chunks.some(c=>c.role==='leaf')?'plant':'chair');
      expect(points.length/9).toBeLessThan(540);
      let low=Infinity,clear=Infinity,side=Infinity,depth=Infinity;
      for(let k=0;k<points.length;k+=3){
        const x=points[k],y=points[k+1],z=points[k+2];
        low=Math.min(low,y); clear=Math.min(clear,Math.abs(x-4)); side=Math.min(side,x,8-x); depth=Math.min(depth,z+1.8,-z);
      }
      expect(low).toBeCloseTo(2);
      expect(clear).toBeGreaterThan(.91);
      expect(side).toBeGreaterThan(.25);
      expect(depth).toBeGreaterThan(.3);
    }
    expect(seen.size).toBe(3);
    expect(render('24')).toEqual(render('24'));
  });
});
