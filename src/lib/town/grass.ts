import * as THREE from 'three';
import type { V3 } from './contracts';
import { woodlandFloor, woodlandGeometry } from './woodland-floor';
import { habitatAt, TREE_HABITAT_PROVENANCE } from './vegetation';
import { wetness } from './weather';

export const GRASS_LIMITS = { tufts: 12000, fadeStart: 7, radius: 12, selectionRadius: 18, spacing: 0.3, rebuildDistance: 6, tiles: 4 } as const;
/** Twelve blades in four sprays; three triangles and five vertices each. */
export const TUFT_BLADES = 12, TUFT_TRIANGLES = TUFT_BLADES * 3;
export interface GrassMask {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
  bounds: readonly number[];
  core: readonly number[];
}
export interface GrassGround { y: number; normal: [number, number, number] }
/** Tile-owned painted/paved/water footprints suppress blades without editing the source cover texture. */
export function excludeGrassPolygons(mask:GrassMask,polygons:readonly (readonly (readonly number[])[])[]):GrassMask {
  if(!polygons.length)return mask;
  const data=new Uint8Array(mask.data),[x0,z0,x1,z1]=mask.bounds,dx=(x1-x0)/mask.width,dz=(z1-z0)/mask.height;
  for(const ring of polygons){
    if(ring.length<3||ring.some(p=>p.length!==2||!p.every(Number.isFinite)))continue;
    const minX=Math.max(0,Math.floor((Math.min(...ring.map(p=>p[0]))-x0)/dx)),maxX=Math.min(mask.width-1,Math.ceil((Math.max(...ring.map(p=>p[0]))-x0)/dx));
    const minZ=Math.max(0,Math.floor((-Math.max(...ring.map(p=>p[1]))-z0)/dz)),maxZ=Math.min(mask.height-1,Math.ceil((-Math.min(...ring.map(p=>p[1]))-z0)/dz));
    for(let row=minZ;row<=maxZ;row++)for(let col=minX;col<=maxX;col++){
      const x=x0+(col+.5)*dx,n=-(z0+(row+.5)*dz);let inside=false;
      for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>n)!==(b[1]>n)&&x<(b[0]-a[0])*(n-a[1])/(b[1]-a[1])+a[0])inside=!inside;}
      if(inside){const i=(row*mask.width+col)*4;data[i]=0;data[i+1]=0;data[i+2]=0;data[i+3]=255;}
    }
  }
  return {...mask,data};
}
type Triangle = { x: number; y: number; z: number; ux: number; uy: number; uz: number; vx: number; vy: number; vz: number; inverse: number; normal: [number, number, number] };

const cellKey = (x: number, z: number) => (x + 65536) * 131072 + z + 65536;
function random(x: number, z: number, salt = 0): number {
  let value = Math.imul(x ^ salt, 374761393) ^ Math.imul(z, 668265263);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

function lawnHeightPatch(x: number, z: number): number {
  const px = x / 3, pz = z / 3, ix = Math.floor(px), iz = Math.floor(pz);
  const a = px - ix, b = pz - iz, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const left = random(ix, iz, 857) * (1 - v) + random(ix, iz + 1, 857) * v;
  const right = random(ix + 1, iz, 857) * (1 - v) + random(ix + 1, iz + 1, 857) * v;
  return left * (1 - u) + right * u;
}

/** An appearance prior for already approved turf. Sample the existing
 * MassGIS cells once per patch rebuild. Interpolate their centres so neither
 * a tile seam nor a square classification boundary cuts through a swath.
 * Open lawns can contain shorter and taller patches. Wetland edges and
 * scrub support longer stems. No additional sites are admitted. */
export function meadowProfile(x: number, z: number) {
  const { cellSizeM: step, boundsLocalEastNorth: bounds } = TREE_HABITAT_PROVENANCE.grid;
  const r = GRASS_LIMITS.selectionRadius;
  const col = Math.floor((x - r - bounds[0]) / step - .5);
  const row = Math.floor((z - r + bounds[3]) / step - .5);
  const width = Math.ceil(2 * r / step) + 2;
  const left = bounds[0] + (col + .5) * step, top = (row + .5) * step - bounds[3];
  const cells = new Float32Array(width * width);
  for (let j = 0; j < width; j++) for (let i = 0; i < width; i++) {
    const habitat = habitatAt(left + i * step, -top - j * step);
    cells[j * width + i] = habitat === 'open' ? .68 : habitat === 'scrub' || habitat === 'wetland-edge' ? 1
      : habitat === 'developed' || habitat === 'unknown' ? 0 : .41;
  }
  return (east: number, south: number) => {
    const u = (east - left) / step, v = (south - top) / step;
    const i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || j < 0 || i + 1 >= width || j + 1 >= width) return 0;
    const tx = u - i, tz = v - j, k = j * width + i;
    return (cells[k] * (1-tx) + cells[k+1] * tx) * (1-tz)
        + (cells[k+width] * (1-tx) + cells[k+width+1] * tx) * tz;
  };
}

/** World-grid seeds do not depend on tile ID, loading order or display LOD. */
export function grassSite(x: number, z: number): { x: number; z: number; seed: number } {
  return {
    x: (x + 0.18 + random(x, z, 719) * 0.64) * GRASS_LIMITS.spacing,
    z: (z + 0.18 + random(x, z, 977) * 0.64) * GRASS_LIMITS.spacing,
    seed: random(x, z, 1877),
  };
}

export function grassMaskFromTexture(texture: THREE.Texture, bounds: readonly number[]): GrassMask | null {
  const image = texture.image as { data?: Uint8Array | Uint8ClampedArray; width?: number; height?: number } | undefined;
  const { data, width, height } = image ?? {};
  if (!(data instanceof Uint8Array || data instanceof Uint8ClampedArray) || !width || !height ||
      data.length !== width * height * 4 || texture.flipY || bounds.length !== 4 || !bounds.every(Number.isFinite)) return null;
  if (bounds[2] <= bounds[0] || bounds[3] <= bounds[1]) return null;
  // The fixed cover release has eight gutter pixels surrounding its 256px core.
  const gx = width === 272 ? (bounds[2] - bounds[0]) * 8 / width : 0;
  const gz = height === 272 ? (bounds[3] - bounds[1]) * 8 / height : 0;
  return { data, width, height, bounds, core: [bounds[0] + gx, bounds[1] + gz, bounds[2] - gx, bounds[3] - gz] };
}

/** Soil is alpha, not opacity. A full neighboring texel must also be lawn. */
export function grassAllowed(mask: GrassMask, x: number, z: number): boolean {
  const [minX, minZ, maxX, maxZ] = mask.bounds;
  const px = Math.floor((x - minX) / (maxX - minX) * mask.width);
  const pz = Math.floor((z - minZ) / (maxZ - minZ) * mask.height);
  if (px < 1 || pz < 1 || px >= mask.width - 1 || pz >= mask.height - 1) return false;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const i = ((pz + dz) * mask.width + px + dx) * 4;
    if (mask.data[i] < 224 || mask.data[i + 1] > 12 || mask.data[i + 2] > 8 || mask.data[i + 3] > 12) return false;
  }
  return true;
}

/** An index is built only when its tile approaches the camera. Source meshes are never edited. */
export class GrassTerrain {
  private triangles: Triangle[] = [];
  private bins = new Map<number, number[]>();
  private binReferences = 0;

  constructor(meshes: readonly THREE.Mesh[], minimumNormalY = 0.78) {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (const mesh of meshes) {
      const position = mesh.geometry.getAttribute('position');
      if (!position) continue;
      const index = mesh.geometry.getIndex();
      const count = index?.count ?? position.count;
      const vertex = (target: THREE.Vector3, i: number) => target.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
      for (let i = 0; i + 2 < count; i += 3) {
        vertex(a, i); vertex(b, i + 1); vertex(c, i + 2);
        const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
        const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const length = Math.hypot(nx, ny, nz), determinant = ux * vz - uz * vx;
        if (!Number.isFinite(length) || length < 1e-8 || ny / length < minimumNormalY || Math.abs(determinant) < 1e-8) continue;
        const x0 = Math.floor(Math.min(a.x, b.x, c.x) / 8), x1 = Math.floor(Math.max(a.x, b.x, c.x) / 8);
        const z0 = Math.floor(Math.min(a.z, b.z, c.z) / 8), z1 = Math.floor(Math.max(a.z, b.z, c.z) / 8);
        if ((x1 - x0 + 1) * (z1 - z0 + 1) > 4096) continue;
        const t = this.triangles.length;
        this.triangles.push({ x: a.x, y: a.y, z: a.z, ux, uy, uz, vx, vy, vz, inverse: 1 / determinant, normal: [nx / length, ny / length, nz / length] });
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
          const key = cellKey(x, z), bin = this.bins.get(key);
          if (bin) bin.push(t); else this.bins.set(key, [t]);
          this.binReferences++;
        }
      }
    }
  }

  sample(x: number, z: number): GrassGround | null {
    let result: GrassGround | null = null;
    for (const id of this.bins.get(cellKey(Math.floor(x / 8), Math.floor(z / 8))) ?? []) {
      const t = this.triangles[id], qx = x - t.x, qz = z - t.z;
      const b = (qx * t.vz - qz * t.vx) * t.inverse;
      const c = (t.ux * qz - t.uz * qx) * t.inverse;
      if (b < -1e-6 || c < -1e-6 || b + c > 1.000001) continue;
      const y = t.y + b * t.uy + c * t.vy;
      if (!result || y > result.y) result = { y, normal: t.normal };
    }
    return result;
  }

  resources(): { triangles: number; bins: number; bytes: number } {
    return { triangles: this.triangles.length, bins: this.bins.size, bytes: this.triangles.length * 13 * 8 + this.binReferences * 4 };
  }
}

type GrassTile = { group: THREE.Object3D; id: string; mask: GrassMask; terrain: THREE.Mesh[]; index?: GrassTerrain; lawn?: THREE.InstancedMesh; woodland?: THREE.InstancedMesh };
type Cover = 'lawn' | 'woodland';
type Candidate = { tile: GrassTile; cover: Cover; x: number; y: number; z: number; seed: number; distance: number; normal: [number, number, number] };

export function tuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [], colors: number[] = [], roots: number[] = [], indices: number[] = [];
  // Dark overlapping bases and bright dry ends stay legible against the
  // shaded ground. Individual blades keep the same geometry at all speeds.
  const root = new THREE.Color('#293a24'), middle = new THREE.Color('#576e39'), tip = new THREE.Color('#889e4f'), dryTip = new THREE.Color('#b6a15d');
  for (let blade = 0; blade < TUFT_BLADES; blade++) {
    // Four sprays of three blades read as a small turf clump rather than
    // isolated needles; the whole footprint stays inside a 0.2 m root radius.
    const spray = Math.floor(blade / 3), fan = blade % 3 - 1, rootAngle = spray * 2.39996 + random(spray, 19) * .65;
    const rootRadius = .05 + Math.sqrt(random(spray, 23)) * .115;
    const offset = fan * .015;
    const rootX = Math.cos(rootAngle) * rootRadius - Math.sin(rootAngle) * offset, rootZ = Math.sin(rootAngle) * rootRadius + Math.cos(rootAngle) * offset;
    const angle = rootAngle + fan * .75 + random(blade, 1) * .7;
    // Broad, 7-13 cm curved blades stay legible from the driving camera.
    const height = .070 + random(blade, 3) * .062, width = .0047 + random(blade, 7) * .0031;
    // A folded ribbon bends outward from the spray, then curls sideways.
    // Each blade has its own age and a brighter lip across its width.
    const lean = .017 + random(blade, 13) * .048, curl = (random(blade,31)-.5)*.046;
    const age = .83 + random(blade, 271)*.31;
    const vertices = [[-width,-.004,0],[width,-.004,0],
      [-width*.68+lean*.27,height*.60,curl*.34-width*.39],
      [width*.68+lean*.27,height*.60,curl*.34+width*.39],
      [lean,height,curl-.011]];
    const start = positions.length / 3;
    vertices.forEach(([x, y, z], i) => {
      positions.push(rootX + x * Math.cos(angle) - z * Math.sin(angle), y, rootZ + x * Math.sin(angle) + z * Math.cos(angle));
      roots.push(rootX, rootZ);
      const color = i < 2 ? root : i < 4 ? middle : random(blade, 47) > .74 ? dryTip : tip;
      const light = age * (i === 2 ? .74 : i === 3 ? 1.17 : 1);
      colors.push(color.r*light,color.g*light,color.b*light);
    });
    indices.push(start, start + 1, start + 3, start, start + 3, start + 2, start + 2, start + 3, start + 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('townGrassRoot', new THREE.Float32BufferAttribute(roots, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export class TownGrass {
  private tiles = new Map<THREE.Object3D, GrassTile>();
  private geometry?: THREE.BufferGeometry;
  private fronds?: THREE.BufferGeometry;
  private material?: THREE.MeshStandardMaterial;
  private uniforms = { townGrassCamera: { value: new THREE.Vector3() }, townGrassTime: { value: 0 }, townBladeDamp: wetness };
  private last = new THREE.Vector3(Infinity, Infinity, Infinity);
  private lastLow = true;
  private dirty = true;
  private disposed = false;
  private rebuilds = 0;
  private lastBuildTime = -Infinity;
  private lastWallTime = -Infinity;
  private cruising = false;

  /** last is the center of the buffered planting disc, which already extends
   * one full rebuild distance past the fade. Far scenery streaming cannot
   * affect this disc until the next normal movement-triggered rebuild. */
  private invalidate(mask: GrassMask): void {
    if (this.dirty || this.lastLow) return;
    const [x0, z0, x1, z1] = mask.core;
    const dx = Math.max(x0 - this.last.x, 0, this.last.x - x1);
    const dz = Math.max(z0 - this.last.z, 0, this.last.z - z1);
    if (dx * dx + dz * dz <= GRASS_LIMITS.selectionRadius ** 2) this.dirty = true;
  }

  register(group: THREE.Object3D, id: string, mask: GrassMask, terrain: THREE.Mesh[]): void {
    this.release(group);
    this.tiles.set(group, { group, id, mask, terrain });
    this.invalidate(mask);
  }

  exclude(group: THREE.Object3D, polygons: readonly (readonly (readonly number[])[])[]): boolean {
    const tile = this.tiles.get(group);
    if (!tile) return false;
    tile.mask = excludeGrassPolygons(tile.mask, polygons);
    this.invalidate(tile.mask);
    return true;
  }

  private shared(): void {
    if (this.geometry) return;
    this.geometry = tuftGeometry();
    // The same weak sky reflection as the terrain beneath: at full strength the
    // blades glowed pale against lawn in shade.
    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.12 });
    this.material.name = 'Town | rooted summer turf blades';
    this.material.forceSinglePass = true;
    this.material.customProgramCacheKey = () => 'town-grass-world-breeze-v9';
    this.material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.uniforms);
      // Thin blades receive a similar soft canopy fill on either face. Undo
      // DoubleSide's flipped lighting normal so their backs do not become black
      // needles against the lawn; the upward-biased vertex normals remain.
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal *= faceDirection;');
      shader.vertexShader = `attribute vec2 townGrassRoot;\nuniform vec3 townGrassCamera;\nuniform float townGrassTime;\nuniform float townBladeDamp;\n${shader.vertexShader}`
        .replace('#include <color_vertex>', `
#include <color_vertex>
// Stored height selects taller straw tips. A single mixed patch still
// shares the original twelve ribbons, their shadow test and draw call.
float townMeadowHeight = smoothstep(1.24, 2.04, length(instanceMatrix[1].xyz));
float townSeed = smoothstep(.061,.122,position.y)*townMeadowHeight;
vColor.rgb *= mix(vec3(1.),vec3(1.53,1.05,.84),townSeed);
vColor.rgb *= mix(vec3(1.),vec3(.81,.90,.89),townBladeDamp);
`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(objectNormal + vec3(0.0,0.80,0.0));')
        .replace('#include <begin_vertex>', `
#include <begin_vertex>
vec4 townTuftWorld = modelMatrix * instanceMatrix * vec4(0.0,0.0,0.0,1.0);
float townTuftDistance = length(townTuftWorld.xz - townGrassCamera.xz);
float townTuftGrowth = 1.0 - smoothstep(${GRASS_LIMITS.fadeStart.toFixed(1)},${GRASS_LIMITS.radius.toFixed(1)},townTuftDistance);
float townTuftWind = sin(townGrassTime*1.1 + dot(townTuftWorld.xz,vec2(.37,.23)));
float townBladeBend = clamp(position.y/.112,0.0,1.0);
townBladeBend *= townBladeBend;
// A gentle coherent gust flexes the tips; every buried root stays anchored.
// Project the shared breeze into the two randomly rotated local axes.
// A single gust travels through neighboring plants in the same direction.
vec2 townBreeze = vec2(townTuftWind, .5 * sin(townGrassTime*.83 + townTuftWorld.z*.31));
vec2 townLocalBreeze = vec2(dot(instanceMatrix[0].xz,townBreeze),dot(instanceMatrix[2].xz,townBreeze));
transformed.xz += townLocalBreeze * townBladeBend * (.007 + .014 * max(position.y,0.0) + .024*townMeadowHeight);
vec3 townBladeRoot = vec3(townGrassRoot.x,0.0,townGrassRoot.y);
transformed = townBladeRoot + (transformed-townBladeRoot) * townTuftGrowth;
`);
    };
  }

  update(position: V3, low: boolean, time: number): void {
    if (this.disposed || !position.every(Number.isFinite)) return;
    this.uniforms.townGrassCamera.value.fromArray(position);
    this.uniforms.townGrassTime.value = Number.isFinite(time) ? time : 0;
    const moved = Math.hypot(position[0] - this.last.x, position[2] - this.last.z);
    // Steady camera freezes decorative animation while the car keeps moving.
    const now = performance.now() * .001;
    const elapsed = time === this.lastBuildTime ? now - this.lastWallTime : time - this.lastBuildTime;
    // Reduce the fine blade layer only while covering ground at driving
    // speed. Retain the same rooted subset, full woodland fronds and the
    // textured ground. Restore on stopping even without another 6 m move.
    const stopped = this.cruising && elapsed > 1.25;
    if (!this.dirty && low === this.lastLow && moved < GRASS_LIMITS.rebuildDistance && !stopped) return;
    if (low || this.lastLow || stopped || moved > GRASS_LIMITS.selectionRadius || elapsed < 0) this.cruising = false;
    else if (moved >= GRASS_LIMITS.rebuildDistance && elapsed > 0) this.cruising = moved / elapsed > (this.cruising ? 5 : 8);
    this.lastBuildTime = time;
    this.lastWallTime = now;
    this.dirty = false; this.lastLow = low; this.last.fromArray(position); this.rebuilds++;
    if (low) {
      for (const tile of this.tiles.values()) { this.removeMesh(tile); tile.index = undefined; }
      return;
    }
    const distance = (tile: GrassTile) => {
      const b = tile.mask.core;
      return Math.hypot(Math.max(b[0] - position[0], 0, position[0] - b[2]), Math.max(b[1] - position[2], 0, position[2] - b[3]));
    };
    const seen = new Set<string>();
    const active = [...this.tiles.values()].filter(tile => tile.group.visible && distance(tile) < GRASS_LIMITS.selectionRadius)
      .sort((a, b) => Number(Boolean(b.group.parent)) - Number(Boolean(a.group.parent)) || distance(a) - distance(b))
      .filter(tile => { if (seen.has(tile.id)) return false; seen.add(tile.id); return true; }).slice(0, GRASS_LIMITS.tiles);
    for (const tile of this.tiles.values()) if (!active.includes(tile)) { this.removeMesh(tile); tile.index = undefined; }
    const candidates: Candidate[] = [];
    let requested = 0;
    const radius = GRASS_LIMITS.selectionRadius, spacing = GRASS_LIMITS.spacing;
    for (const tile of active) {
      tile.index ??= new GrassTerrain(tile.terrain);
      const b = tile.mask.core;
      const x0 = Math.floor(Math.max(b[0], position[0] - radius) / spacing), x1 = Math.ceil(Math.min(b[2], position[0] + radius) / spacing);
      const z0 = Math.floor(Math.max(b[1], position[2] - radius) / spacing), z1 = Math.ceil(Math.min(b[3], position[2] + radius) / spacing);
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const sparseLawn = this.cruising && ((x & 1) || (z & 1));
        if (sparseLawn && (x % 3 || z % 3)) continue;
        const site = grassSite(x, z), d = (site.x - position[0]) ** 2 + (site.z - position[2]) ** 2;
        if (d > radius * radius || site.x < b[0] || site.x >= b[2] || site.z < b[1] || site.z >= b[3]) continue;
        let cover: Cover = 'lawn';
        if (sparseLawn || !grassAllowed(tile.mask, site.x, site.z)) {
          // Intermittent clumps within mapped woods. Keep a sparse subset of
          // the same deterministic grid and retain every hardscape exclusion.
          if (x % 3 || z % 3 || !woodlandFloor(tile.mask, site.x, site.z)) continue;
          const density = THREE.MathUtils.smoothstep(lawnHeightPatch(site.x, site.z), .32, .81);
          if (random(x, z, 247) >= .72 * density) continue;
          cover = 'woodland';
        }
        const ground = tile.index.sample(site.x, site.z);
        if (!ground) continue;
        requested += cover === 'woodland' ? 4 : 1;
        candidates.push({ tile, cover, x: site.x, z: site.z, y: ground.y, normal: ground.normal, seed: site.seed, distance: d });
      }
    }
    // Most discs fit in full. Only sort by squared distance when the cap
    // would actually drop a plant. Grid iteration already gives stable order.
    if (requested > GRASS_LIMITS.tufts) candidates.sort((a, b) => a.distance - b.distance || a.x - b.x || a.z - b.z);
    // The 132-triangle woodland spray replaces four grass slots. Neither
    // mixed cover nor a tile boundary can increase the global triangle cap.
    let slots = GRASS_LIMITS.tufts as number;
    const selected = requested <= slots ? candidates : candidates.filter(row => {
      const cost = row.cover === 'woodland' ? 4 : 1;
      if (slots < cost) return false;
      slots -= cost;
      return true;
    });
    const matrix = new THREE.Matrix4(), worldMatrix = new THREE.Matrix4(), inverse = new THREE.Matrix4();
    const p = new THREE.Vector3(), scale = new THREE.Vector3(), normal = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion(), yaw = new THREE.Quaternion(), color = new THREE.Color();
    const meadow = selected.length ? meadowProfile(position[0], position[2]) : undefined;
    for (const tile of active) for (const cover of ['lawn', 'woodland'] as const) {
      const rows = selected.filter(row => row.tile === tile && row.cover === cover);
      if (!rows.length) { this.removeMesh(tile, cover); continue; }
      this.shared();
      const woody = cover === 'woodland';
      let mesh = tile[cover];
      if (!mesh || mesh.instanceMatrix.count < rows.length) {
        this.removeMesh(tile, cover);
        const block = woody ? 64 : 512;
        const capacity = Math.min(GRASS_LIMITS.tufts, Math.ceil(rows.length / block) * block);
        const geometry = woody ? (this.fronds ??= woodlandGeometry()) : this.geometry!;
        mesh = tile[cover] = new THREE.InstancedMesh(geometry, this.material!, capacity);
        mesh.name = `Town ${woody ? 'woodland fronds' : 'grass'} | ${tile.id}`;
        mesh.userData.townGrass = true;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        tile.group.add(mesh);
      }
      inverse.copy(tile.group.matrixWorld).invert();
      let minY = Infinity, maxY = -Infinity;
      rows.forEach((row, i) => {
        const ix = Math.floor(row.x / GRASS_LIMITS.spacing), iz = Math.floor(row.z / GRASS_LIMITS.spacing);
        const spread = woody ? .64 + .49 * random(ix, iz, 191) : .82 + .32 * random(ix, iz, 191);
        // Small areas share a mowing-height tendency, with restrained variation
        // inside each patch; world seeds remain independent of tile/LOD order.
        const patch = lawnHeightPatch(row.x, row.z);
        const cut = random(ix, iz, 397);
        const swath = woody ? 0 : meadow!(row.x, row.z) * THREE.MathUtils.smoothstep(patch, .28, .79);
        const height = woody ? .75 + patch*.23 + cut*.22 : .62 + patch*.42 + cut*.30 + swath*(.69+.72*cut);
        minY = Math.min(minY, row.y); maxY = Math.max(maxY, row.y);
        p.set(row.x, row.y + 0.002, row.z); scale.set(spread, height, spread);
        q.setFromUnitVectors(up, normal.fromArray(row.normal)); yaw.setFromAxisAngle(up, row.seed * Math.PI * 2); q.multiply(yaw);
        worldMatrix.compose(p, q, scale); matrix.multiplyMatrices(inverse, worldMatrix);
        mesh.setMatrixAt(i, matrix);
        const tint = (0.94 + random(ix, iz, 613) * 0.12) * (woody ? 1 : .90 + .20*patch);
        // VC-0137/0262: neighbouring turf shares restrained green/olive
        // tendencies. Reuse the already sampled height patch, retaining the
        // mean palette and independent fine brightness grain.
        mesh.setColorAt(i, color.setRGB(tint * (.96 + .08 * patch), tint * (1.015 - .03 * patch), tint * (1.015 - .07 * patch)));
      });
      mesh.count = rows.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      // Every anchor is inside this world disc. A 1 m margin exceeds the
      // largest scaled frond or blade, including breeze. Construct local
      // bounds without rescanning thousands of freshly uploaded matrices.
      const sphere = mesh.boundingSphere ??= new THREE.Sphere();
      sphere.center.set(position[0], (minY + maxY) * .5, position[2]);
      sphere.radius = Math.hypot(radius, (maxY - minY) * .5) + 1;
      sphere.applyMatrix4(inverse);
    }
  }

  private removeMesh(tile: GrassTile, cover?: Cover): void {
    for (const key of ['lawn', 'woodland'] as const) {
      const mesh = tile[key];
      if (!mesh || (cover && key !== cover)) continue;
      mesh.removeFromParent();
      mesh.dispose();
      tile[key] = undefined;
    }
  }

  release(group: THREE.Object3D): void {
    const tile = this.tiles.get(group);
    if (!tile) return;
    this.removeMesh(tile);
    this.tiles.delete(group);
    this.invalidate(tile.mask);
  }

  resources(): { tufts: number; triangles: number; bytes: number; indexedTiles: number; bins: number; rebuilds: number; materials: number } {
    let tufts = 0, triangles = 0, bytes = 0, indexedTiles = 0, bins = 0;
    for (const geometry of [this.geometry, this.fronds]) if (geometry) {
      for (const attribute of Object.values(geometry.attributes)) bytes += attribute.array.byteLength;
      bytes += geometry.index?.array.byteLength ?? 0;
    }
    for (const tile of this.tiles.values()) {
      if (tile.index) { const index = tile.index.resources(); indexedTiles++; bytes += index.bytes; bins += index.bins; }
      for (const mesh of [tile.lawn, tile.woodland]) if (mesh) {
        tufts += mesh.count;
        triangles += mesh.count * mesh.geometry.index!.count / 3;
        bytes += mesh.instanceMatrix.array.byteLength + (mesh.instanceColor?.array.byteLength ?? 0);
      }
    }
    return { tufts, triangles, bytes, indexedTiles, bins, rebuilds: this.rebuilds, materials: this.material ? 1 : 0 };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const group of this.tiles.keys()) this.release(group);
    this.geometry?.dispose(); this.fronds?.dispose(); this.material?.dispose();
    this.geometry = undefined; this.fronds = undefined; this.material = undefined;
  }
}
