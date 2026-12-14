// @vitest-environment node
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { applyCommercialCompletion, COMMERCIAL_COMPLETION } from '../commercial-completion';
import { holdenBays } from '../holden-block';

const row = COMMERCIAL_COMPLETION.rows.find(r => r.id === '168378_866662')!;
const f = row.frames.find(s => s.id === 'MS-N-016')!;
const bays = holdenBays(f.width);
const at = (u: number, y: number, v: number) => new THREE.Vector3(
  f.start[0] + f.tangent[0]*u + f.outward[0]*v - row.origin[0], y - row.origin[1],
  -f.start[1] - f.tangent[1]*u - f.outward[1]*v - row.origin[2],
);
const down = new THREE.Vector3(0,-1,0);
const inside = new THREE.Vector3(-f.outward[0],0,f.outward[1]);
const role = (hit: THREE.Intersection) => (hit.object as THREE.Mesh<THREE.BufferGeometry,THREE.Material>).material.userData.surfaceRole;

describe('Holden Block on the sloping Main Street walk', () => {
  it('fits a larger central bay and eight shop bays to the registered interval', () => {
    expect(bays).toHaveLength(9);
    expect(bays[4].entry).toBeCloseTo(f.width/2);
    expect(bays[4].span).toBeGreaterThan(bays[3].span);
    for (const [i,bay] of bays.entries()) {
      expect(bay.left+bay.span).toBeCloseTo(bays[i+1]?.left ?? f.width);
      expect(bay.centre+bays[8-i].centre).toBeCloseTo(f.width);
    }
  });
  it.each([0,1,2])('grounds each threshold, clears the walk and retains arched lights at level %s', level => {
    const group = new THREE.Group();
    const material = new THREE.MeshStandardMaterial();
    material.name = 'V2 inferred | siding';
    const geometry = new THREE.BufferGeometry().setFromPoints([at(1,f.floor,0),at(2,f.floor,0),at(1,f.floor+1,0)]);
    group.add(new THREE.Mesh(geometry,material));
    const result = applyCommercialCompletion(group,row.tileId,row.origin,level,row.lods[level].sha256)!;
    expect(result.status).toBe('applied');
    const frontage = group.getObjectByName('Commercial research completion')!;
    frontage.updateMatrixWorld(true);
    const ray = (p: THREE.Vector3, d: THREE.Vector3) => new THREE.Raycaster(p,d,0,2.5).intersectObject(frontage,true)[0];
    let count = 0;
    for (const [i,bay] of bays.entries()) {
      const walk = ray(at(bay.entry,f.floor+1.9,.84),down);
      expect(role(walk)).toBe('paving');
      const h = walk.point.y + row.origin[1];
      const door = ray(at(bay.entry+.19,h+1.28,1.55),inside);
      expect(role(door)).toBe('glass');
      if (i !== 4) {
        const threshold = ray(at(bay.entry,h+.18,.474),down);
        expect(role(threshold)).toBe('metal');
        expect(threshold.point.y-walk.point.y).toBeCloseTo(.047,3);
        const cover = ray(at(bay.centre,f.floor+4.42,.91),down);
        if (cover) {
          ++count;
          expect(cover.point.y-walk.point.y).toBeGreaterThan(2.12);
          expect(role(cover)).toBe('trim');
        }
      }
      const crown = f.top - (i === 4 ? .76 : 1);
      const high = ray(at(bay.centre+.24,crown-.17,1.1),inside);
      expect(role(high)).toBe('glass');
      const key = ray(at(bay.centre,crown+.08,1.1),inside);
      expect(role(key)).toBe('stone');
    }
    expect(count).toBe(4);
    group.traverse(o => {
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); o.material.dispose(); }
    });
  });
});
