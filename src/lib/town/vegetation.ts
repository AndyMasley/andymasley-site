import * as THREE from 'three';
import type { V3 } from './contracts';
import habitatData from '../../../data/derived/town/vegetation-habitats.json';
import { finishLeafClusters, leafCardIndices } from './foliage-clusters';

export interface TreeForm {
  crown: { position: V3; scale: V3 };
  /** Straight fallback trunk: centre and half-extents of the [-1, 1] prototype. */
  trunk: { position: V3; scale: V3 };
  /** The near crown's frame at every LOD; a grounded trunk continues its skeleton. */
  frame: { position: V3; scale: V3 };
  trunkTopY: number;
  yaw: number;
  family: 'rounded' | 'spreading' | 'open' | 'tiered';
  renderFamily: 'broadleaf' | 'conifer';
  crownVariant: 'standard' | 'open';
  habitat: TreeHabitat;
  groundY: number;
  topY: number;
}

// Bounds of the fixed release's leaf primitive and distant crown, before instancing.
// These describe render assets, not surveyed species or individual trunk locations.
export const CROWN_FORM_BOUNDS = {
  near: { min: [-1.0010135173797607, -0.41970714926719666, -1.109898567199707], max: [1.0013924837112427, 1.0466471910476685, 1.1201896667480469] },
  far: { min: [-0.71207195520401, -0.7491682171821594, -0.7033854722976685], max: [0.7261876463890076, 1.0236793756484985, 0.7357558012008667] },
} as const;

export type TreeHabitat = 'evergreen-woodland' | 'deciduous-woodland' | 'forested-wetland' | 'wetland-edge' | 'scrub' | 'developed' | 'open' | 'unknown';
export const TREE_HABITAT_PROVENANCE = habitatData;
let habitatCells: Uint8Array | undefined;

/** The mapped 2016 canopy class supplies context, never a surveyed tree species. */
export function habitatAt(xEast: number, north: number): TreeHabitat {
  if (!Number.isFinite(xEast) || !Number.isFinite(north)) return 'unknown';
  const grid = habitatData.grid, [minX, minNorth, maxX, maxNorth] = grid.boundsLocalEastNorth;
  if (xEast < minX || xEast >= maxX || north <= minNorth || north > maxNorth) return 'unknown';
  if (!habitatCells) {
    const cells = new Uint8Array(grid.width * grid.height);
    let offset = 0;
    for (let i = 0; i < grid.runs.length; i += 2) {
      const code = grid.runs[i], count = grid.runs[i + 1];
      if (!Number.isInteger(code) || code < 0 || code > 255 || !Number.isInteger(count) || count <= 0 || offset + count > cells.length) throw new Error('Invalid tree habitat run encoding.');
      cells.fill(code, offset, offset + count);
      offset += count;
    }
    if (offset !== cells.length) throw new Error('Incomplete tree habitat grid.');
    habitatCells = cells;
  }
  const column = Math.floor((xEast - minX) / grid.cellSizeM), row = Math.floor((maxNorth - north) / grid.cellSizeM);
  const code = habitatCells[row * grid.width + column];
  if (code === 10) return 'evergreen-woodland';
  if (code === 9) return 'deciduous-woodland';
  if (code === 13) return 'forested-wetland';
  if ([14, 15, 16, 17, 18, 19, 21, 22].includes(code)) return 'wetland-edge';
  if (code === 12) return 'scrub';
  if (code === 2 || code === 5) return 'developed';
  if ([6, 7, 8, 20].includes(code)) return 'open';
  return 'unknown';
}

// Authored mixture weights, not measured local species frequencies. Two render
// cohorts keep the geometry and draw-call cost bounded at every LOD/shadow band.
const CONIFER_SHARE: Record<TreeHabitat, number> = {
  'evergreen-woodland': 0.86, 'deciduous-woodland': 0.08, 'forested-wetland': 0.025,
  'wetland-edge': 0.07, scrub: 0.13, developed: 0.10, open: 0.08, unknown: 0.08,
};

function variation(x: number, z: number, salt: number): number {
  let h = Math.imul(Math.round(x * 10) ^ salt, 374761393) ^ Math.imul(Math.round(z * 10), 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Authored habitat-informed proportions preserve the source's implied foot and current top.
 * Rows remain unmodified. The world coordinate seed is independent of tile ownership.
 * Both LODs cover the same leaf envelope; only their displayed mesh changes.
 */
/** `evergreen`, when the leaf-off aerial settled it, replaces the habitat draw of conifer or broadleaf. */
export function treeForm(row: readonly number[], origin: readonly number[], distant = false, evergreen?: boolean): TreeForm {
  if (row.length < 7 || !row.slice(0, 7).every(Number.isFinite) || row.slice(3, 6).some(value => value <= 0) ||
      origin.length < 3 || !origin.slice(0, 3).every(Number.isFinite)) throw new Error('Tree forms require finite positive source transforms.');
  const x = row[0] + origin[0], z = row[2] + origin[2];
  const seed = variation(x, z, 1877), detail = variation(x, z, 731);
  const habitat = habitatAt(x, -z);
  const renderFamily = (evergreen ?? variation(x, z, 4021) < CONIFER_SHARE[habitat]) ? 'conifer' : 'broadleaf';
  const roundLimit = habitat === 'forested-wetland' ? 0.70 : habitat === 'deciduous-woodland' ? 0.30 : 0.42;
  const spreadLimit = habitat === 'forested-wetland' ? 0.80 : habitat === 'deciduous-woodland' ? 0.88 : 0.82;
  const family = renderFamily === 'conifer' ? 'tiered' : seed < roundLimit ? 'rounded' : seed < spreadLimit ? 'spreading' : 'open';
  const spread = family === 'tiered' ? 0.92 + detail * 0.18 : family === 'spreading' ? 1.24 + detail * 0.12 : family === 'rounded' ? 1.12 + detail * 0.12 : 1.04 + detail * 0.10;
  // Separate the first fork height from the crown width. The old shared
  // parameter put similar trees' lower branches on a straight line. Reuse
  // the low bits of the existing coordinate hash so a tile or LOD change
  // cannot alter the silhouette. Never lower a skirt past its family limit.
  const habit = variation(x, z, 2017), skirt = (habit * 4096) % 1;
  const depth = family === 'tiered' ? 1.13 + skirt * .11 : family === 'open' ? 1.14 + skirt * .16 : 1.21 + skirt * .21;
  // Stretch along one lateral axis and compress along the other. Reciprocal
  // scales retain projected area, and both axes stay within the existing
  // conifer or broadleaf envelope, even on the very widest spreading forms.
  const limit = family === 'tiered' ? Math.min(1.145 / spread, spread / .885) : Math.min(1.415 / spread, spread / 1.005);
  const stretch = 1 + (limit - 1) * Math.abs(2 * habit - 1);
  const asymmetry = habit < .5 ? 1 / stretch : stretch;
  const near = CROWN_FORM_BOUNDS.near, target = distant ? CROWN_FORM_BOUNDS.far : near;
  const height = row[4] / 0.30;
  const groundY = row[1] - height * 0.71;
  const topY = row[1] + near.max[1] * row[4];
  const nearScale: V3 = [row[3] * spread * asymmetry, row[4] * depth, row[5] * spread / asymmetry];
  const scale = nearScale.map((value, axis) => value * (near.max[axis] - near.min[axis]) / (target.max[axis] - target.min[axis])) as V3;
  const offsetX = ((near.min[0] + near.max[0]) * nearScale[0] - (target.min[0] + target.max[0]) * scale[0]) * 0.5;
  const offsetZ = ((near.min[2] + near.max[2]) * nearScale[2] - (target.min[2] + target.max[2]) * scale[2]) * 0.5;
  const yaw = row[6], cosine = Math.cos(yaw), sine = Math.sin(yaw);
  const crownPosition: V3 = [row[0] + cosine * offsetX + sine * offsetZ, topY - target.max[1] * scale[1], row[2] - sine * offsetX + cosine * offsetZ];
  const leafBottom = topY - (near.max[1] - near.min[1]) * nearScale[1];
  // Trunk joins inside the branching crown instead of ending in a long exposed pole.
  const trunkTop = leafBottom + height * 0.12;
  const halfTrunk = (trunkTop - groundY) * 0.5;
  const radius = Math.max(0.12, Math.min(0.46, height * (0.014 + detail * 0.003)));
  return {
    crown: { position: crownPosition, scale },
    trunk: { position: [row[0], groundY + halfTrunk, row[2]], scale: [radius, halfTrunk, radius] },
    frame: { position: [row[0], topY - near.max[1] * nearScale[1], row[2]], scale: nearScale },
    trunkTopY: trunkTop,
    yaw, family, renderFamily, crownVariant:renderFamily==='broadleaf'&&(family==='open'||(family==='spreading'&&variation(x,z,991)<.45))?'open':'standard', habitat, groundY, topY,
  };
}

/** Where the near crown's own skeleton trunk was, in crown-local units. */
export type TrunkJoin = { bottom: V3; bottomRadius: number; top: V3; topRadius: number };

/** Metres the grounded trunk's foot sits below the implied ground, so sloping
 * terrain never shows a gap under its downhill side. */
export const TRUNK_BURY_M = 0.25;

/** Relative radius of the grounded trunk prototype at normalized height h
 * (0 at its buried foot, 1 at its top): a root flare, then a steady taper. */
export function trunkProfile(h: number): number {
  const t = Math.min(1, Math.max(0, h));
  if (t < 0.12) { const u = t / 0.12; return 1 + 0.42 * (1 - u) * (1 - u); }
  return 1 - 0.38 * (t - 0.12) / 0.88;
}

/**
 * A grounded trunk that continues the crown's skeleton: in the near crown's
 * frame (yaw and scale), from just below the ground up past the skeleton's
 * former stub, leaning so its axis passes through the stub's top where the
 * lowest branches spring, and wide enough there to carry them.
 */
export function trunkMatrix(form: TreeForm, join: TrunkJoin, target: THREE.Matrix4): THREE.Matrix4 {
  const [sx, sy, sz] = form.frame.scale, crownY = form.frame.position[1];
  const ground = (form.groundY - TRUNK_BURY_M - crownY) / sy, top = Math.max((form.trunkTopY - crownY) / sy, join.top[1] + 0.02);
  const length = top - ground, joinH = Math.min(0.97, Math.max(0.3, (join.top[1] - ground) / length));
  const k = Math.max(join.topRadius * 1.08 / trunkProfile(joinH), join.bottomRadius * 0.98 / trunkProfile((join.bottom[1] - ground) / length));
  const leanX = join.top[0] / joinH, leanZ = join.top[2] / joinH;
  // Prototype y spans [-1, 1]: h = (y + 1) / 2.
  const local = new THREE.Matrix4().set(
    k, leanX / 2, 0, leanX / 2,
    0, length / 2, 0, ground + length / 2,
    0, leanZ / 2, k, leanZ / 2,
    0, 0, 0, 1);
  const frame = new THREE.Matrix4().compose(new THREE.Vector3(...form.frame.position),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), form.yaw), new THREE.Vector3(sx, sy, sz));
  return target.multiplyMatrices(frame, local);
}


const coniferGeometry = new WeakMap<THREE.Group, Set<THREE.BufferGeometry>>();

/** Build once for each shared crown LOD, not for individual trees or tiles.
 * Geometry is owned by the returned group. Materials, textures, UVs and vertex
 * colors remain borrowed from the fixed source prototype. The broken tiers and
 * off-centre leader evoke mature pine habit; the leaf atlas is not needle data.
 */
export function createConiferPrototype(base: THREE.Group): THREE.Group { return createCrownPrototype(base,'conifer'); }
/** One shared near broadleaf silhouette, with coherent branch/leaf deformation.
 * The returned geometry is owned; materials and textures remain borrowed. */
export function createOpenBroadleafPrototype(base:THREE.Group):THREE.Group { return createCrownPrototype(base,'open'); }
export function disposeOpenBroadleafPrototype(group:THREE.Group):void { disposeConiferPrototype(group); }
/** Shared broadleaf prototype with a rounded, uneven crown. */
export function createBroadleafPrototype(base:THREE.Group):THREE.Group { return createCrownPrototype(base,'standard'); }
export function disposeBroadleafPrototype(group:THREE.Group):void { disposeConiferPrototype(group); }
/** The native branch tips reach almost the same radius even at the top of
 * the tree. Give the three shared prototypes different profiles all the way
 * down to the branch forks. Coordinates are relative to the source envelope.
 * Far hulls already have a rounded shoulder and need less taper than cards. */
type Habit = 'standard' | 'open' | 'conifer';

function shapeCrown(position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, geometry: THREE.BufferGeometry,
  bounds: THREE.Box3, habit: Habit, leaf: boolean): void {
  const size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
  const far = !geometry.getAttribute('uv'), point = new THREE.Vector3(), shaped = new THREE.Vector3();
  function bend(p: THREE.Vector3): number {
    const x = (p.x - center.x) / size.x, z = (p.z - center.z) / size.z;
    const t = THREE.MathUtils.clamp((p.y - bounds.min.y) / size.y, 0, 1);
    const angle = Math.atan2(z, x), reach = Math.min(1, 2 * Math.hypot(x, z));
    const bough = Math.sin(angle * 3 + t * 3.4) * .65 + Math.cos(angle * 5 - t * 3.1) * .35;
    const top = THREE.MathUtils.smoothstep(t, .40, 1);
    const skirt = 1 - THREE.MathUtils.smoothstep(t, .05, .42);
    let width: number, lift: number, lean: number, spray: number;
    if (habit === 'standard') {
      // Rounded crown with a lower, spreading skirt and an unequal crest.
      width = (1 - .45 * top - .14 * skirt) * (1 + .12 * bough * reach);
      lift = reach * (.047 * bough - .13 * reach * top);
      lean = .026 * t;
      spray = 1 - .10 * top;
    } else if (habit === 'open') {
      // Wide forks and a high, wind-shaped canopy with an uneven lower edge.
      const lobes = Math.cos(angle * 3 + t * 2.6 - .68);
      width = (1 - .24 * top - .28 * skirt) * (1 + .17 * reach * lobes);
      lift = reach * (.069 * bough + .055 * skirt - .076 * top * reach);
      lean = -.066 * t;
      spray = .96;
    } else {
      // Whorls of spreading branches taper to a crooked leader. The lower
      // limbs lie flatter than the short, upturned shoots near the top.
      const taper = THREE.MathUtils.smoothstep(t, .24, 1);
      const tier = Math.cos(17 * t - 2.08 + .48 * Math.sin(3 * angle + .4));
      width = (1 - (far ? .46 : .73) * taper - .16 * skirt) * (1 + reach * (.063 * tier + .06 * bough));
      lift = reach * (.017 * Math.sin(17 * t + .5) + .027 * bough - .032 * top * reach);
      lean = .016 * Math.sin(4.1 * t);
      spray = 1 - .265 * taper;
    }
    // Keep low forks over the grounded trunk while offsetting upper leaders.
    const drift = habit === 'standard' ? -.62 : habit === 'open' ? 1.2 : .6;
    shaped.set(center.x + size.x * (x * width + lean), p.y + size.y * lift, center.z + size.z * (z * width + drift * lean));
    return spray;
  }
  const cards = leaf && !far ? leafCardIndices(geometry) : [];
  if (cards.length && cards.length * 4 === position.count) {
    // Move each whole twig card with its branch. Translating and uniformly
    // scaling at its centre avoids a diagonal fold, stretched foliage and
    // flipped triangles where the profile turns sharply toward the leader.
    const vertex = new THREE.Vector3();
    for (const ids of cards) {
      point.set(0, 0, 0);
      for (const id of ids) point.add(vertex.fromBufferAttribute(position, id));
      point.multiplyScalar(.25);
      const scale = bend(point);
      for (const id of ids) {
        vertex.fromBufferAttribute(position, id).sub(point).multiplyScalar(scale).add(shaped);
        position.setXYZ(id, vertex.x, vertex.y, vertex.z);
      }
    }
  } else {
    for (let i = 0; i < position.count; i++) {
      bend(point.fromBufferAttribute(position, i));
      position.setXYZ(i, shaped.x, shaped.y, shaped.z);
    }
  }
}

function createCrownPrototype(base: THREE.Group, habit: Habit): THREE.Group {
  base.updateMatrixWorld(true);
  const result = new THREE.Group();
  result.name = `${base.name || 'Tree crown'} | inferred ${habit} habit`;
  const owned = new Set<THREE.BufferGeometry>();
  coniferGeometry.set(result, owned);
  const leaves: THREE.Mesh[] = [];
  const all: THREE.Mesh[] = [];
  try {
    base.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      const geometry = object.geometry.clone();
      owned.add(geometry);
      geometry.applyMatrix4(object.matrixWorld);
      const mesh = new THREE.Mesh(geometry, object.material);
      mesh.name = object.name;
      mesh.castShadow = object.castShadow;
      mesh.receiveShadow = object.receiveShadow;
      mesh.userData[habit==='conifer'?'townConiferVariant':habit==='open'?'townOpenBroadleafVariant':'townBroadleafVariant'] = true;
      result.add(mesh);
      all.push(mesh);
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      if (!materials.every(material => /trunk|branch|bark/i.test(material.name))) leaves.push(mesh);
    });
    if (!leaves.length) throw new Error('A conifer variant requires a crown primitive.');
    const sourceBounds = new THREE.Box3();
    for (const mesh of leaves) {
      mesh.geometry.computeBoundingBox();
      sourceBounds.union(mesh.geometry.boundingBox!);
    }
    const size = sourceBounds.getSize(new THREE.Vector3());
    if (![size.x, size.y, size.z].every(value => Number.isFinite(value) && value > 0)) throw new Error('Tree crown bounds must be finite and nonempty.');
    for (const mesh of all) {
      const geometry = mesh.geometry;
      shapeCrown(geometry.getAttribute('position'), geometry, sourceBounds, habit, leaves.includes(mesh));
    }
    // Both source and variant use the same leaf bounds, so near/far crown and
    // trunk anchoring retain their exact source-derived height contract.
    const deformedBounds = new THREE.Box3();
    for (const mesh of leaves) {
      mesh.geometry.computeBoundingBox();
      deformedBounds.union(mesh.geometry.boundingBox!);
    }
    const deformedSize = deformedBounds.getSize(new THREE.Vector3());
    const scale = new THREE.Vector3(size.x / deformedSize.x, size.y / deformedSize.y, size.z / deformedSize.z);
    const shift = sourceBounds.min.clone().sub(deformedBounds.min.clone().multiply(scale));
    for (const mesh of all) {
      const geometry = mesh.geometry, position = geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) position.setXYZ(i,
        position.getX(i) * scale.x + shift.x, position.getY(i) * scale.y + shift.y,
        position.getZ(i) * scale.z + shift.z);
      position.needsUpdate = true;
      const previousNormal = geometry.getAttribute('normal')?.clone();
      geometry.computeVertexNormals();
      const normal = geometry.getAttribute('normal');
      if (!leaves.includes(mesh)) {
        // Narrow branch sides have very different triangle areas after bending.
        // Equal face weights preserve the cylindrical smoothing instead of
        // letting one long triangle pull a short neighbour's normal backwards.
        const sums=new Float64Array(position.count*3),a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),index=geometry.index;
        for(let i=0;i<(index?.count??position.count);i+=3){
          const ids=[0,1,2].map(k=>index?index.getX(i+k):i+k);
          a.fromBufferAttribute(position,ids[0]);b.fromBufferAttribute(position,ids[1]);c.fromBufferAttribute(position,ids[2]);
          const face=b.sub(a).cross(c.sub(a)).normalize();
          for(const id of ids){sums[id*3]+=face.x;sums[id*3+1]+=face.y;sums[id*3+2]+=face.z;}
        }
        for(let i=0;i<position.count;i++){a.fromArray(sums,i*3).normalize();normal.setXYZ(i,a.x,a.y,a.z);}
      }
      for (let i = 0; i < normal.count; i++) {
        if (Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) > 1e-8) continue;
        // Unreferenced seam vertices can have zero area after Three recomputes
        // normals. Retain their previous unit direction; no rendered face changes.
        const nx = previousNormal?.getX(i) ?? 0, ny = previousNormal?.getY(i) ?? 1, nz = previousNormal?.getZ(i) ?? 0;
        const length = Math.hypot(nx, ny, nz) || 1;
        normal.setXYZ(i, nx / length, ny / length, nz / length);
      }
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      if(leaves.includes(mesh))finishLeafClusters(geometry,sourceBounds,habit==='conifer');
    }
    // The skeleton carries a short trunk stub below the leaves. On its own it
    // ends in mid-air, wider than the instanced trunk and mapped differently,
    // so the bark appeared to stop part way down. Record it for the grounded
    // trunk to continue, then drop its faces.
    const join = removeTrunkStub(all.filter(mesh => !leaves.includes(mesh)), sourceBounds);
    if (join) result.userData.townTrunkJoin = join;
    result.userData[habit==='conifer'?'townConiferVariant':habit==='open'?'townOpenBroadleafVariant':'townBroadleafVariant'] = true;
    result.userData.townBorrowedMaterials = true;
    result.userData.townCrownBounds = { min: sourceBounds.min.toArray(), max: sourceBounds.max.toArray() };
    const buffers = new Set<ArrayBufferLike>();
    for (const geometry of owned) {
      for (const attribute of Object.values(geometry.attributes)) buffers.add(attribute instanceof THREE.InterleavedBufferAttribute ? attribute.data.array.buffer : attribute.array.buffer);
      if (geometry.index) buffers.add(geometry.index.array.buffer);
    }
    result.userData.townCrownGeometryBytes = result.userData.townConiferGeometryBytes = [...buffers].reduce((total, buffer) => total + buffer.byteLength, 0);
    return result;
  } catch (error) {
    disposeConiferPrototype(result);
    throw error;
  }
}

/** Finds the skeleton's lowest connected piece (a straight stub hanging below
 * the leaves), removes its faces from the owned geometry and returns its
 * bottom and top rings. Anything else, or a different skeleton, is left alone. */
function removeTrunkStub(meshes: THREE.Mesh[], leaves: THREE.Box3): TrunkJoin | undefined {
  let owner: THREE.Mesh | undefined, lowest = -1, lowY = Infinity;
  for (const mesh of meshes) {
    const p = mesh.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getY(i) < lowY) { lowY = p.getY(i); lowest = i; owner = mesh; }
  }
  const size = leaves.getSize(new THREE.Vector3());
  if (!owner?.geometry.index || !(lowY < leaves.min.y - 0.1 * size.y)) return undefined;
  const geometry = owner.geometry, p = geometry.getAttribute('position'), index = geometry.index!;
  // Connectivity by position: UV seams duplicate vertices along the stub.
  const key = (i: number) => `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`;
  const parent = new Map<string, string>();
  const find = (k: string): string => { let r = k; while (parent.get(r) !== r) r = parent.get(r)!; let n = k; while (n !== r) { const next = parent.get(n)!; parent.set(n, r); n = next; } return r; };
  for (let i = 0; i < p.count; i++) { const k = key(i); if (!parent.has(k)) parent.set(k, k); }
  for (let t = 0; t + 2 < index.count; t += 3) {
    const a = find(key(index.getX(t)));
    for (const b of [find(key(index.getX(t + 1))), find(key(index.getX(t + 2)))]) if (b !== a) parent.set(b, a);
  }
  const root = find(key(lowest)), members = new Set<number>();
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < p.count; i++) if (find(key(i)) === root) { members.add(i); minY = Math.min(minY, p.getY(i)); maxY = Math.max(maxY, p.getY(i)); }
  if (members.size < 6 || members.size > 400 || maxY > leaves.min.y + 0.25 * size.y) return undefined;
  const ring = (lo: number, hi: number) => {
    const unique = new Map<string, THREE.Vector3>();
    for (const i of members) if (p.getY(i) >= lo && p.getY(i) <= hi) unique.set(key(i), new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)));
    const points = [...unique.values()], centre = points.reduce((sum, v) => sum.add(v), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, points.length));
    return { centre, radius: points.reduce((sum, v) => sum + Math.hypot(v.x - centre.x, v.z - centre.z), 0) / Math.max(1, points.length), count: points.length };
  };
  const span = maxY - minY, bottom = ring(minY, minY + 0.06 * span), top = ring(maxY - 0.06 * span, maxY);
  if (bottom.count < 3 || top.count < 3 || !(bottom.radius > 0) || !(top.radius > 0)) return undefined;
  const kept: number[] = [];
  for (let t = 0; t + 2 < index.count; t += 3) {
    const a = index.getX(t), b = index.getX(t + 1), c = index.getX(t + 2);
    if (!(members.has(a) && members.has(b) && members.has(c))) kept.push(a, b, c);
  }
  geometry.setIndex(kept);
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return { bottom: [bottom.centre.x, minY, bottom.centre.z], bottomRadius: bottom.radius, top: [top.centre.x, maxY, top.centre.z], topRadius: top.radius };
}

/** Release only geometry created above; never dispose borrowed materials/textures. */
export function disposeConiferPrototype(group: THREE.Group): void {
  const owned = coniferGeometry.get(group);
  if (!owned) return;
  for (const geometry of owned) geometry.dispose();
  coniferGeometry.delete(group);
  group.clear();
}
