import * as THREE from 'three';
import type { GrassMask } from './grass';
import { habitatAt } from './vegetation';

/** Regional visual inference, no species or individual plant locations claimed.
 * Keep only the intersection of mapped woodland and an intact 3 by 3 patch
 * of current forest floor. Housing, wetlands, soil and lawn never qualify.
 * The cover lookup uses south-positive z, the habitat lookup uses north. */
export function woodlandFloor(mask: GrassMask, x: number, z: number): boolean {
  const [left, top, right, bottom] = mask.bounds;
  const sx = (right - left) / mask.width, sz = (bottom - top) / mask.height;
  if (!(sx > .55 && sz > .55 && Number.isFinite(x) && Number.isFinite(z))) return false;
  const col = Math.floor((x - left) / sx), row = Math.floor((z - top) / sz);
  if (col < 1 || row < 1 || col + 1 >= mask.width || row + 1 >= mask.height) return false;
  for (let r = row - 1; r <= row + 1; r++) for (let c = col - 1; c <= col + 1; c++) {
    const i = (r * mask.width + c) * 4;
    if (!(mask.data[i + 1] >= 235 && mask.data[i] < 10 && mask.data[i + 2] < 8 && mask.data[i + 3] < 8)) return false;
  }
  const habitat = habitatAt(x, -z);
  return habitat === 'deciduous-woodland' || habitat === 'evergreen-woodland';
}

/** One shared rosette of arching divided fronds. Each pinna joins a rachis
 * vertex. Buried stems and the blade shader's root-relative fade avoid
 * hovering foliage during motion, even as the entire patch retreats. */
export function woodlandGeometry(): THREE.BufferGeometry {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const base = new THREE.Color('#344221'), leaf = new THREE.Color('#607842'), tip = new THREE.Color('#8e9e50');
  const tint = new THREE.Color();
  for (let branch = 0; branch < 6; branch++) {
    const a = branch * 2.399963, dx = Math.cos(a), dz = Math.sin(a);
    const length = .18 + .14 * (.5 + .5 * Math.sin(a * 1.73));
    const height = .53 - .93 * length + .04 * Math.cos(a * 3.4);
    const add = (x: number, y: number, z: number, light: number) => {
      positions.push(dx * x - dz * z, y, dz * x + dx * z);
      colors.push(tint.r * light, tint.g * light, tint.b * light);
      return positions.length / 3 - 1;
    };
    let prev = -1;
    for (let i = 0; i <= 6; i++) {
      const t = i / 6, w = .004 - .002 * t;
      const x = length * t * (.43 + .57 * t), y = height * t * (1.95 - 1.12 * t) - .015;
      const z = .027 * Math.sin(2.6 * t + a) * t;
      tint.copy(base).lerp(leaf, Math.min(1, t * 2)).lerp(tip, .65 * t * t);
      const stem = add(x, y, z - w, 1.08);
      add(x, y, z + w, 1.08);
      if (i > 0) {
        indices.push(prev, prev + 1, stem, stem, prev + 1, stem + 1);
        if (i > 1) {
          const reach = .078 * Math.sin((t - .09) * 3.14);
          const sideA = add(x + .008, y + reach * .25, z - reach, .76);
          const sideB = add(x + .017, y + reach * .12, z + reach * .91, .92);
          indices.push(prev, stem, sideA, stem + 1, prev + 1, sideB);
        }
      }
      prev = stem;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('townGrassRoot', new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3 * 2), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}
