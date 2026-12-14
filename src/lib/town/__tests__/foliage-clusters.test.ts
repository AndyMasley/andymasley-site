// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import release from '../../../../data/derived/town/release.json';
import { finishLeafClusters, FOLIAGE_CLUSTER_BASIS } from '../foliage-clusters';
import { createBroadleafPrototype, createConiferPrototype, createOpenBroadleafPrototype, disposeBroadleafPrototype } from '../vegetation';

function signature(g: THREE.BufferGeometry): string {
  const hash = createHash('sha256');
  for (const [key, a] of Object.entries(g.attributes)) { hash.update(key); hash.update(new Uint8Array(a.array.buffer, a.array.byteOffset, a.array.byteLength)); }
  if (g.index) hash.update(new Uint8Array(g.index.array.buffer));
  return hash.digest('hex');
}
function cards(): THREE.BufferGeometry {
  const geometries = Array.from({ length: 15 }, (_, i) => {
    const geometry = new THREE.PlaneGeometry(.3, .24), a = i * 2.4, tier = Math.floor(i / 5);
    geometry.rotateY(a); geometry.rotateX(.35 + i * .04); geometry.translate(Math.cos(a) * (.52 - tier * .07), tier * .38 - .4, Math.sin(a) * .47);
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: 4 }, () => [.78, .83, .70]).flat(), 3));
    return geometry;
  });
  const merged = mergeGeometries(geometries)!; geometries.forEach(g => g.dispose()); return merged;
}

describe('baked leaf cluster volume', () => {
  it('curves card lighting without changing a single position, UV, index, bound or triangle', () => {
    const original = cards(), geometry = original.clone(); original.computeBoundingBox();
    const before = signature(original), result = finishLeafClusters(geometry, original.boundingBox!);
    expect(result).toEqual({ cards: 15, vertices: 60 });
    for (const name of ['position', 'uv']) expect(geometry.getAttribute(name).array).toEqual(original.getAttribute(name).array);
    expect(geometry.index!.array).toEqual(original.index!.array); expect(signature(original)).toBe(before);
    const a = original.getAttribute('normal'), b = geometry.getAttribute('normal'); let curved = 0;
    for (let i = 0; i < b.count; i++) {
      const normal = new THREE.Vector3().fromBufferAttribute(b, i), old = new THREE.Vector3().fromBufferAttribute(a, i);
      expect(normal.length()).toBeCloseTo(1, 6); expect(normal.dot(old)).toBeGreaterThan(.45);
      if (i % 4 && normal.distanceTo(new THREE.Vector3().fromBufferAttribute(b, i - i % 4)) > .01) curved++;
    }
    expect(curved).toBeGreaterThan(20);
    const color = geometry.getAttribute('color');
    expect(Math.min(...color.array)).toBeGreaterThan(.6); expect(Math.max(...color.array)).toBeLessThan(1.1);
    expect(new Set(Array.from(color.array).map(v => Math.round(v * 100))).size).toBeGreaterThan(12);
    geometry.computeBoundingBox(); expect(geometry.boundingBox).toEqual(original.boundingBox);
    expect(FOLIAGE_CLUSTER_BASIS).toContain('no individual species'); original.dispose(); geometry.dispose();
  });

  it('ignores connected solid geometry and rejects a degenerate shading envelope', () => {
    const solid = new THREE.SphereGeometry(), before = signature(solid); solid.computeBoundingBox();
    expect(finishLeafClusters(solid, solid.boundingBox!)).toEqual({ cards: 0, vertices: 0 }); expect(signature(solid)).toBe(before);
    const geometry = cards(); expect(() => finishLeafClusters(geometry, new THREE.Box3(new THREE.Vector3(), new THREE.Vector3()))).toThrow('finite crown bounds');
    geometry.dispose(); solid.dispose();
  });

  it('gives neighbouring branch clusters restrained tonal differences even at the same crown height', () => {
    const geometry=cards();geometry.computeBoundingBox();finishLeafClusters(geometry,geometry.boundingBox!);
    const color=geometry.getAttribute('color'),ratios:number[]=[];
    // The first five cards have identical centre height and source color.
    // This checks horizontal branch-scale variety, separate from the existing
    // top-to-bottom illumination gradient and per-tree instance tint.
    for(let card=0;card<5;card++){
      const i=card*4;ratios.push(color.getX(i)/color.getY(i));
      for(let vertex=1;vertex<4;vertex++)expect(color.getX(i+vertex)/color.getY(i+vertex)).toBeCloseTo(ratios[card],6);
    }
    expect(Math.max(...ratios)-Math.min(...ratios)).toBeGreaterThan(.012);
    expect(Math.max(...ratios)-Math.min(...ratios)).toBeLessThan(.07);
    geometry.dispose();
  });

  it('catches light at each branch card tip without changing the branch hue or making a hard light band', () => {
    const geometry = cards(); geometry.computeBoundingBox(); finishLeafClusters(geometry, geometry.boundingBox!);
    const position = geometry.getAttribute('position'), color = geometry.getAttribute('color');
    for (let first = 0; first < position.count; first += 4) {
      const sorted = [first, first + 1, first + 2, first + 3].sort((a, b) => position.getY(a) - position.getY(b));
      const bottom = sorted[0], top = sorted[3], ratio = color.getY(top) / color.getY(bottom);
      expect(ratio).toBeGreaterThan(1.01); expect(ratio).toBeLessThan(1.08);
      expect(color.getX(top) / color.getY(top)).toBeCloseTo(color.getX(bottom) / color.getY(bottom), 6);
      expect(color.getZ(top) / color.getY(top)).toBeCloseTo(color.getZ(bottom) / color.getY(bottom), 6);
    }
    geometry.dispose();
  });

  it('preserves the native crown envelope and all card topology across standard, open and conifer variants with bounded shared storage', async () => {
    const base = `public/town-assets/${release.directory}/`, bytes = readFileSync(base + 'manifest.json');
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(release.manifestSha256);
    const manifest = JSON.parse(bytes.toString()), source = manifest.trees.prototypes.find((p: { role: string; level: number }) => p.role === 'crown' && p.level === 0);
    const file = readFileSync(base + source.url); expect(createHash('sha256').update(file).digest('hex')).toBe(source.sha256);
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    loader.register(() => ({ name: 'GEOMETRY_ONLY_TEXTURE_PLACEHOLDER', loadTexture: async () => new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1) }) as never);
    const original = (await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')).scene;
    const sourceMeshes: THREE.Mesh[] = []; original.traverse(o => { if (o instanceof THREE.Mesh) sourceMeshes.push(o); });
    const snapshots = sourceMeshes.map(m => signature(m.geometry)); let variantsBytes = 0;
    for (const create of [createBroadleafPrototype, createOpenBroadleafPrototype, createConiferPrototype]) {
      const variant = create(original), meshes = variant.children as THREE.Mesh[];
      expect(meshes).toHaveLength(sourceMeshes.length); variantsBytes += variant.userData.townCrownGeometryBytes;
      const leaf = meshes.find(m => !Array.isArray(m.material) && /leaf/i.test(m.material.name))!;
      const sourceLeaf = sourceMeshes.find(m => !Array.isArray(m.material) && /leaf/i.test(m.material.name))!;
      expect(leaf.geometry.userData.townLeafClusters.cards).toBe(420);
      expect(leaf.geometry.index!.array).toEqual(sourceLeaf.geometry.index!.array);
      expect(leaf.geometry.getAttribute('uv').array).toEqual(sourceLeaf.geometry.getAttribute('uv').array);
      leaf.geometry.computeBoundingBox(); sourceLeaf.geometry.computeBoundingBox();
      for (const side of ['min', 'max'] as const) for (const axis of ['x', 'y', 'z'] as const) expect(leaf.geometry.boundingBox![side][axis]).toBeCloseTo(sourceLeaf.geometry.boundingBox![side][axis], 6);
      // The original cylindrical crown had a wider crest than middle.
      // Each new habit has a narrower crest, rounded, spreading or tapered.
      const p = leaf.geometry.getAttribute('position'), bounds = leaf.geometry.boundingBox!;
      let upper = 0, topCount = 0, waist = 0, waistCount = 0;
      for (let i = 0; i < p.count; i++) {
        const height = (p.getY(i) - bounds.min.y) / (bounds.max.y - bounds.min.y);
        const radius = Math.hypot(p.getX(i), p.getZ(i));
        if (height >= .9) { upper += radius; topCount++; }
        if (height >= .3 && height < .55) { waist += radius; waistCount++; }
      }
      const taper = (upper / topCount) / (waist / waistCount);
      if (create === createBroadleafPrototype) { expect(taper).toBeGreaterThan(.55); expect(taper).toBeLessThan(.75); }
      if (create === createOpenBroadleafPrototype) { expect(taper).toBeGreaterThan(.75); expect(taper).toBeLessThan(.95); }
      if (create === createConiferPrototype) expect(taper).toBeLessThan(.55);
      const join = variant.userData.townTrunkJoin;
      expect(Math.hypot(join.top[0], join.top[2])).toBeLessThan(join.topRadius);
      // Every original twig card retains its orientation. Grounded branches
      // use a shorter index buffer, with the original vertex numbering.
      for (const mesh of meshes) {
        const source = sourceMeshes.find(m => m.material === mesh.material)!;
        const ix = mesh.geometry.index!, original = source.geometry.getAttribute('position');
        const bent = mesh.geometry.getAttribute('position');
        const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
        const face = (points: typeof original, i: number, target: THREE.Vector3) => {
          a.fromBufferAttribute(points, ix.getX(i));
          b.fromBufferAttribute(points, ix.getX(i + 1));
          c.fromBufferAttribute(points, ix.getX(i + 2));
          return target.crossVectors(b.sub(a), c.sub(a));
        };
        const oldFace = new THREE.Vector3(), newFace = new THREE.Vector3();
        let minDirection = 1, totalArea = 0, originalArea = 0;
        for (let i = 0; i < ix.count; i += 3) {
          originalArea += face(original, i, oldFace).length();
          totalArea += face(bent, i, newFace).length();
          minDirection = Math.min(minDirection, oldFace.normalize().dot(newFace.normalize()));
        }
        expect(minDirection).toBeGreaterThan(mesh === leaf ? .99 : .3);
        expect(totalArea).toBeLessThan(originalArea);
      }
      for (const mesh of meshes) {
        const normal = mesh.geometry.getAttribute('normal');
        for (let i = 0; i < normal.count; i++) expect(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i))).toBeCloseTo(1, 5);
      }
      const geometryDispose = vi.spyOn(leaf.geometry, 'dispose'), materialDispose = vi.spyOn(sourceLeaf.material as THREE.Material, 'dispose');
      disposeBroadleafPrototype(variant); disposeBroadleafPrototype(variant); expect(geometryDispose).toHaveBeenCalledTimes(1); expect(materialDispose).not.toHaveBeenCalled();
    }
    expect(variantsBytes).toBeLessThan(600_000);
    expect(sourceMeshes.map(m => signature(m.geometry))).toEqual(snapshots);
    const materials = new Set<THREE.Material>(); sourceMeshes.forEach(m => { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach(v => materials.add(v)); });
    materials.forEach(m => { (m as THREE.MeshStandardMaterial).map?.dispose(); m.dispose(); });
  });
});
