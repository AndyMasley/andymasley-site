// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { TownWorld } from '../world';
import type { TownTile, V3, WorldManifest } from '../contracts';

function tile(id: string, x: number, z: number): TownTile {
  return {
    id, origin: [x, 0, z], bounds: { min: [x - 5, 0, z - 255], max: [x + 255, 30, z + 5] },
    lods: [{ level: 0, url: id + '.glb', bytes: 1 }],
  };
}

function fixture(tiles: TownTile[]) {
  const manifest: WorldManifest = {
    version: 1, tiles, tileSizeM: 250,
    coordinates: { axes: 'Y_UP', conversion: '(x,z,-y)', sourceCRS: 'EPSG:6491', horizontalOrigin: [1, 2], sourceVerticalOffsetM: 100 },
    fallback: { url: 'fallback.glb', bytes: 1 }, car: { url: 'car.glb', bytes: 1, forward: '-Z', wheelNodes: [] },
    trees: { prototypes: [{ id: 'near', url: 'near.glb', bytes: 1, role: 'crown', level: 0 },
      { id: 'far', url: 'far.glb', bytes: 1, role: 'crown', level: 1 },
      { id: 'trunk', url: 'trunk.glb', bytes: 1, role: 'trunk' }] }, stats: {},
  };
  return new TownWorld(manifest, 'https://example.test/manifest.json', () => {});
}

describe('Webster drive frame work', () => {
  it('resolves both signed cell seams without scanning the manifest and preserves spillover readiness', () => {
    const tiles = [tile('northwest', -250, 0), tile('northeast', 0, 0), tile('southwest', -250, 250), tile('southeast', 0, 250)];
    const world = fixture(tiles);
    const find = vi.spyOn(tiles, 'find');
    try {
      const load = (id: string) => world.loaded.set(id, { group: new THREE.Group(), level: 0, lastUsed: 0 });
      load('northeast');
      expect(world.isReadyAt([0, 10, 0])).toBe(true);
      expect(world.isReadyAt([-.01, 10, 0])).toBe(false);
      expect(world.isReadyAt([0, 10, .01])).toBe(false);
      expect(world.isReadyAt([0, 10, -250])).toBe(false); // Both northern tiles spill across the top.
      load('northwest');
      expect(world.isReadyAt([-250, 10, 0])).toBe(true);
      expect(world.isReadyAt([0, 10, -250])).toBe(true);
      expect(world.isReadyAt([2000, 0, 2000])).toBe(true);
      expect(find).not.toHaveBeenCalled();
    } finally { find.mockRestore(); world.dispose(); }
  });

  it('keeps ordered ownership for shifted, overlapping source cells and camera candidates', () => {
    const tiles = [tile('first', -5, 2), tile('second', -15, 5)];
    const world = fixture(tiles);
    const first = new THREE.Mesh(), second = new THREE.Mesh();
    try {
      world.loaded.set('second', { group: new THREE.Group(), level: 0, lastUsed: 0, occluders: [second] });
      expect(world.isReadyAt([0, 0, 0])).toBe(false);
      world.loaded.set('first', { group: new THREE.Group(), level: 0, lastUsed: 0, occluders: [first] });
      expect(world.isReadyAt([0, 0, 0])).toBe(true);
      expect(world.cameraOccluders([0, 0, 0])).toEqual([first, second]);
      world.loaded.get('first')!.group.visible = false;
      expect(world.cameraOccluders([0, 0, 0])).toEqual([second]);
    } finally { world.dispose(); }
  });

  it('skips static subtrees while newly streamed grass and dynamic actors keep their world transforms', async () => {
    const world = fixture([tile('block', 250, -250)]);
    const scene = new THREE.Scene();
    scene.matrixAutoUpdate = false;
    const block = new THREE.Group(), building = new THREE.Group(), pane = new THREE.Object3D();
    building.position.y = 7; pane.position.z = -4;
    block.add(building); building.add(pane);
    const actor = new THREE.Object3D();
    scene.add(world.root, actor);
    vi.spyOn(world, 'loadGlb').mockResolvedValue(block);
    try {
      await world.prepareAt([260, 0, -260]);
      const visit = vi.spyOn(building, 'updateMatrixWorld');
      const grass = new THREE.Object3D(); block.add(grass);
      for (let i = 1; i <= 4; i++) {
        grass.position.x = i; actor.position.z = -i;
        scene.updateMatrixWorld();
        expect(grass.matrixWorld.elements[12]).toBe(250 + i);
        expect(actor.matrixWorld.elements[14]).toBe(-i);
        expect(new THREE.Vector3().setFromMatrixPosition(pane.matrixWorld).toArray()).toEqual([250, 7, -254]);
      }
      expect(visit).not.toHaveBeenCalled();
      world.root.position.x = 11; world.root.updateMatrix();
      scene.updateMatrixWorld();
      expect(visit).toHaveBeenCalledTimes(1);
      expect(pane.matrixWorld.elements[12]).toBe(261);
    } finally { world.dispose(); }
  });

  it('uses real anchor extents, recalculates after seam support, and reuses stable forms across shadow changes', () => {
    const block = tile('block', 250, -250);
    const world = fixture([block]);
    const prototypes = world.manifest.trees.prototypes.map(() => {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
      return group;
    });
    const internal = world as unknown as { prototypes: THREE.Group[]; closeTreeForms: WeakMap<THREE.Group, { forms: unknown[] }> };
    internal.prototypes = prototypes;
    const source = (x: number, y = 10) => [x, y, 0, 3, 4, 5, .5];
    world.loaded.set('block', { group: new THREE.Group(), level: 0, lastUsed: 0, treeRows: [source(-150), source(40)] });
    const entry = world.loaded.get('block')!;
    const update = (x: number) => { const p: V3 = [x, 0, -250]; world.update(p, p); };
    try {
      update(0);
      expect([...entry.treePlan!.shadows]).toEqual([0]);
      const original = internal.closeTreeForms.get(entry.trees!)!.forms;
      const child = entry.trees!.children[0];
      expect(new THREE.Vector3().setFromMatrixPosition(child.matrixWorld).toArray()).toEqual(block.origin);
      update(-21);
      expect([...entry.treePlan!.shadows]).toEqual([]);
      expect(internal.closeTreeForms.get(entry.trees!)!.forms[0]).toBe(original[0]);
      entry.treeRows = [source(-150, 14), source(40)]; entry.treePlan = undefined;
      update(0);
      expect(internal.closeTreeForms.get(entry.trees!)!.forms[0]).not.toBe(original[0]);
      const previous = entry.treeRows;
      const read = vi.spyOn(previous, 'forEach');
      update(-300);
      expect(read).not.toHaveBeenCalled();
      expect(world.loaded.get('block')!.treePlan?.near.size).toBe(0);
      expect(internal.closeTreeForms.has(entry.trees!)).toBe(false);
    } finally { world.dispose(); }
  });
});
