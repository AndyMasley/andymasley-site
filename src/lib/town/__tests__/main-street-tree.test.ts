// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import release from '../../../../data/derived/town/release.json';
import { measuredRoofAsset, surveyTreeRows } from '../measured-roofs';
import { tileGround } from '../address-frontage';
import { groundTreeRows } from '../tree-grounding';
import { treeForm } from '../vegetation';
import { regularizeCover } from '../cover-cleanup';
import { decodeCoverPNG } from '../cover-data';
import { pavedMaskReference } from '../paved-surfaces';

it.each([0,1,2])('places the Davis Street tree on lawn behind the walk at LOD%s', async level => {
  const folder = `public/town-assets/${release.directory}/`, id = '-12_-4';
  const manifest = JSON.parse(readFileSync(folder + 'manifest.json', 'utf8'));
  const tile = manifest.tiles.find((t: {id:string}) => t.id === id);
  const rows = JSON.parse(readFileSync(folder + tile.treeFile.url, 'utf8'));
  const { lt } = JSON.parse(readFileSync('public' + measuredRoofAsset(id)!.url, 'utf8'));
  const bytes = readFileSync(folder + tile.lods.find((l: {level:number}) => l.level === level).url);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: 'GEOMETRY_ONLY', loadTexture: async () => new THREE.DataTexture(new Uint8Array(4), 1, 1) }) as never);
  const group = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene;
  try {
    const ground = tileGround(group, tile.origin, 0), surveyed = surveyTreeRows(lt, rows, tile.origin, ground)!;
    const original = structuredClone(surveyed), rendered = groundTreeRows(surveyed, tile.origin, ground);
    expect(surveyed).toEqual(original);
    expect(rendered.flatMap((r, i) => r[0] !== surveyed[i][0] || r[2] !== surveyed[i][2] ? [i] : [])).toEqual([26]);
    const tree = rendered[26], x = tree[0] + tile.origin[0], z = tree[2] + tile.origin[2];
    expect(tree.slice(3)).toEqual(original[26].slice(3));
    expect(treeForm(tree, tile.origin).groundY + tile.origin[1]).toBeCloseTo(ground(x, -z)!, 7);
    if (level !== 0) return;
    const ref = pavedMaskReference(id, manifest.surfaces.masks[id])!;
    const {data, width, height} = decodeCoverPNG(readFileSync('public' + ref.url));
    regularizeCover(data, width, height);
    const col = Math.floor((x - ref.bounds[0]) * width / (ref.bounds[2] - ref.bounds[0]));
    const row = Math.floor((z - ref.bounds[1]) * height / (ref.bounds[3] - ref.bounds[1]));
    expect(data[(row * width + col) * 4]).toBeGreaterThan(220);
    const pavement: THREE.Mesh[] = [];
    group.traverse(o => {
      if (o instanceof THREE.Mesh && !Array.isArray(o.material) &&
          /parking apron|sidewalk concrete|granite curb/.test(o.material.name)) pavement.push(o);
    });
    group.updateMatrixWorld(true);
    const at = (e:number, s:number) => new THREE.Raycaster(
      new THREE.Vector3(e, 70, s), new THREE.Vector3(0, -1, 0)).intersectObjects(pavement, false);
    expect(at(original[26][0], original[26][2]).length).toBeGreaterThan(0);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      expect(at(tree[0] + .65 * Math.cos(a), tree[2] + .65 * Math.sin(a))).toHaveLength(0);
    }
  } finally {
    group.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) { m.map?.dispose(); m.dispose(); }
    });
  }
}, 60000);
