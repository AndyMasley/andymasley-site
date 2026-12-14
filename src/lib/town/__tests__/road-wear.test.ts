// @vitest-environment node
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { NetworkData, RoadEdge } from '../engine';
import { ROAD_LANE_ATTRIBUTE, RoadWear } from '../road-wear';

function edge(id: number, from: number, to: number, x1: number, x2: number, type = 5): RoadEdge {
  return { id, physical_id: id, from, to, points: [[x1, 0, 4], [x2, 0, 4]],
    name: 'SCHOOL STREET', width_m: 7, lane_offset_m: 1.75, road_type: type, direction: 1 };
}

function sample(network: NetworkData, xs: number[], originX = 0, materialName = 'Drive road | asphalt', civic = false) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial();
  material.name = materialName;
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute(xs.flatMap((x,i) => [x-originX,4,i===1 ? -1 : -2]), 3);
  geometry.setAttribute('position', positions);
  if (civic) geometry.setAttribute('townMainCoord', new THREE.Float32BufferAttribute(xs.flatMap(x => [x,0]),2));
  group.add(new THREE.Mesh(geometry, material));
  const source = positions.array.slice();
  const report = new RoadWear(network).apply(group,[originX,0,0]);
  expect(geometry.getAttribute('position')).toBe(positions);
  expect(positions.array).toEqual(source);
  expect(report.bytes).toBe(xs.length*16);
  return geometry.getAttribute(ROAD_LANE_ATTRIBUTE);
}

describe('street wear along connected road ribbons', () => {
  it('holds station, handedness and scale across a reversed source edge and tile boundary', () => {
    const edges = [edge(0,0,1,0,100), edge(1,2,1,200,100), edge(2,2,3,200,300)];
    const original = JSON.stringify(edges);
    const left = sample({edges},[92,96,100]);
    const right = sample({edges:[edges[1],edges[2],edges[0]]},[100,104,108],100);
    expect(left.getY(2)).toBe(right.getY(0));
    expect(right.getY(2)).toBe(108);
    expect(left.getX(2)).toBe(2);
    expect(right.getX(1)).toBe(1);
    expect(right.getW(1)).toBe(1);
    expect(JSON.stringify(edges)).toBe(original);
  });

  it('breaks the regular repair rhythm on disconnected roadways and preserves true distances', () => {
    const a = sample({edges:[edge(371,1,2,0,100)]}, [21,23,26]);
    const b = sample({edges:[edge(372,1,2,0,100)]}, [21,23,26]);
    expect(a.getY(0)).not.toBeCloseTo(b.getY(0));
    expect(a.getY(2)-a.getY(0)).toBeCloseTo(5,3);
    expect(b.getY(2)-b.getY(0)).toBeCloseTo(5,3);
  });

  it('marks the interstate and ramp as free of town utility castings and distinguishes their lane counts', () => {
    const interstate = sample({edges:[edge(0,0,1,0,100,1)]}, [32,33,34]);
    const ramp = sample({edges:[edge(0,0,1,0,100,7)]}, [32,33,34]);
    expect(interstate.getW(1)).toBe(-1);
    expect(ramp.getW(1)).toBe(-1);
    expect(interstate.getZ(1)).toBe(3.5);
    expect(ramp.getZ(1)).toBe(-3.5);
  });

  it('keeps Main Street tire wear but avoids drawing duplicate sidewalk seams', () => {
    const network = {edges:[edge(0,0,1,0,100)]};
    expect(sample(network,[30,32,34],0,'Drive road | asphalt',true).getW(1)).toBe(1);
    expect(sample(network,[30,32,34],0,'Streetscape | warm sidewalk concrete',true).getW(1)).toBe(0);
  });

  it('uses distinct road edges across unequal widths and multiple segments of one street', () => {
    const sidewalk = edge(0,0,1,0,100);
    sidewalk.points = [[0,0,4],[30,0,4],[31,0,4],[100,0,4]];
    const near = { ...edge(1,2,3,0,100), name: 'NEAR', points: [[0,10,4],[100,10,4]] };
    const wide = { ...edge(2,4,5,0,100), name: 'WIDE', width_m: 13, points: [[0,11,4],[100,11,4]] };
    const lane = sample({edges:[sidewalk,near,wide]},[30,31,32]);
    // The wide street has a more distant centre but a closer edge, 2.5 m
    // away at the first corner. Consecutive local segments count only once.
    expect(lane.getW(0)).toBeCloseTo((2.5-1)/6,6);
    expect(lane.getW(1)).toBeCloseTo((3.5-1)/6,6);
  });

  it('terminates on closed streets and avoids stretching all of a loop over its closing triangle', () => {
    const loop = edge(0,0,0,0,100);
    loop.points = [[0,0,0],[100,0,0],[100,80,0],[0,80,0],[0,0,0]];
    const lane = sample({edges:[loop]}, [0,5,10]);
    expect([lane.getY(0),lane.getY(1),lane.getY(2)]).toEqual([0,5,10]);
  });
});
