// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { DriveEngine, RoadGraph, type Vec3 } from '../engine';
import { Traffic } from '../traffic';
import { TownWorld } from '../world';
import type { WorldManifest, V3 } from '../contracts';
import type { StreetDressing } from '../street-dressing';
import type { HouseDressing } from '../house-dressing';

function junction() {
  return new RoadGraph({ edges: [
    { id: 1, from: 0, to: 1, points: [[0, 0], [100, 0]], name: 'Main' },
    { id: 2, from: 1, to: 2, points: [[100, 0], [200, 0]], name: 'Main' },
    { id: 3, from: 1, to: 3, points: [[100, 0], [100, 100]], name: 'Church' },
  ] });
}

describe('Drive frame pacing', () => {
  it('shares junction geometry without sharing a driver’s route choice or progress', () => {
    const graph = junction(), first = new DriveEngine(graph, 1), second = new DriveEngine(graph, 1);
    const straight = first.plan()!;
    expect(straight.nextId).toBe(2);
    expect(second.plan()!.path).toBe(straight.path);
    expect(first.queueChoice(3)).toBe(true);
    const left = first.plan()!;
    expect(left.nextId).toBe(3);
    expect(left.path).not.toBe(straight.path);
    first.advance(100 - left.fromTrim + .5);
    expect(first.phase).toBe('TURN');
    expect(second.phase).toBe('ROAD');
    expect(second.s).toBe(0);
    expect(second.plan()!.path).toBe(straight.path);
    second.queue('LEFT');
    expect(second.plan()!.path).toBe(left.path);
    second.queue(null);
    expect(second.plan()!.path).toBe(straight.path);
  });

  it('skips distant traffic without skipping a possible leader around a bend', () => {
    const graph = junction(), engine = new DriveEngine(graph, 1, 83), other = new DriveEngine(graph, 3);
    const traffic = new Traffic(graph, 2, 42);
    type Vehicle = { engine: DriveEngine; position: Vec3; tangent: Vec3 };
    const internal = traffic as unknown as { gap(driver: DriveEngine, vehicles: Vehicle[], margin?: number): number | undefined };
    try {
      engine.queue('LEFT');
      const [position, tangent] = engine.pose(20);
      const pose = vi.spyOn(engine, 'pose');
      expect(internal.gap(engine, [{ engine: other, position: [300, 0, 0], tangent }])).toBeUndefined();
      expect(pose).toHaveBeenCalledTimes(1);
      expect(internal.gap(engine, [{ engine: other, position, tangent }], 9)).toBeCloseTo(20 - 4.6 - 9);
      expect(internal.gap(engine, [{ engine: other, position: [position[0], position[1], 5], tangent }])).toBeUndefined();
    } finally { traffic.dispose(); }
  });

  it.each([true, false])('keeps the visible tile during expensive dressing and a possible reversal, reverse=%s', async reverse => {
    const manifest: WorldManifest = {
      version: 1, coordinates: { axes: 'Y_UP', conversion: '(x,z,-y)', horizontalOrigin: [0, 0], sourceCRS: 'EPSG:6491', sourceVerticalOffsetM: 100 },
      fallback: { url: 'fallback.glb', bytes: 1 }, trees: { prototypes: [] },
      car: { url: 'car.glb', bytes: 1, forward: '-Z', wheelNodes: [] }, stats: {},
      tiles: [{ id: 'a', origin: [0, 0, 0], bounds: { min: [0, 0, -250], max: [250, 20, 0] },
        lods: [0, 1].map(level => ({ level, url: level + '.glb', bytes: 1 })) }],
    };
    const world = new TownWorld(manifest, 'https://example.test/manifest.json', () => {});
    const original = new THREE.Group(), replacement = new THREE.Group(), near: V3 = [80, 0, -10], far: V3 = [620, 0, -10];
    let clock = 0;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const now = vi.spyOn(performance, 'now').mockImplementation(() => clock);
    const street = vi.fn(() => { clock += 7; }), houses = vi.fn();
    try {
      world.setStreetDressing({ apply: street } as unknown as StreetDressing, { apply: houses } as unknown as HouseDressing);
      world.loaded.set('a', { group: original, level: 0, lastUsed: 0 });
      world.root.add(original);
      const load = vi.spyOn(world, 'loadGlb').mockResolvedValue(replacement);
      world.update(far, far, true);
      for (let i = 0; i < 12; i++) await Promise.resolve();
      expect(street).toHaveBeenCalledOnce();
      expect(houses).not.toHaveBeenCalled();
      expect(world.loaded.get('a')!.group).toBe(original);
      expect(original.parent).toBe(world.root);
      if (reverse) world.update(near, near, true);
      await vi.runAllTimersAsync();
      expect(load).toHaveBeenCalledOnce();
      expect(houses).toHaveBeenCalledTimes(reverse ? 0 : 1);
      expect(world.loaded.get('a')!.group).toBe(reverse ? original : replacement);
      expect((reverse ? replacement : original).parent).toBeNull();
      expect(world.metrics.errors).toBe(0);
      expect(world.metrics.pending).toBe(0);
    } finally { now.mockRestore(); vi.useRealTimers(); world.dispose(); }
  });
});
