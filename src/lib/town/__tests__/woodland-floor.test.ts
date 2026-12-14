// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { finishLeafClusters, EVERGREEN_TINT } from '../foliage-clusters';
import { GRASS_LIMITS, TownGrass, TUFT_TRIANGLES, type GrassMask } from '../grass';
import { woodlandFloor, woodlandGeometry } from '../woodland-floor';

// Woodland tile 3_0 and the downtown Main Street spawn. Synthetic masks
// isolate the habitat check from terrain and optional cover corrections.
const x = 776, z = -224;
function mask(center = x, south = z): GrassMask {
  const data = new Uint8Array(64 * 64 * 4);
  for (let i = 0; i < data.length; i += 4) data[i + 1] = 255;
  const bounds = [center - 32, south - 32, center + 32, south + 32];
  return { bounds, core: bounds, width: 64, height: 64, data };
}

describe('woodland shade and understory', () => {
  it('responds to actual overlapping sprays, preserving shape and applying the evergreen palette once', () => {
    const make = (offset: number, pine = false) => {
      const parts = Array.from({ length: 7 }, (_, i) =>
        new THREE.PlaneGeometry(.42, .42).rotateX(-Math.PI / 2).translate(i ? offset : 0, i * .085, 0));
      const g = mergeGeometries(parts)!;
      const before = g.getAttribute('position').array.slice();
      finishLeafClusters(g, new THREE.Box3(new THREE.Vector3(-2, -1, -2), new THREE.Vector3(2, 1, 2)), pine);
      expect(g.getAttribute('position').array).toEqual(before);
      const rgb = new THREE.Vector3().fromBufferAttribute(g.getAttribute('color'), 0);
      parts.forEach(p => p.dispose()); g.dispose();
      return rgb;
    };
    const exposed = make(1.5), sheltered = make(0), evergreen = make(0, true);
    expect(sheltered.y).toBeLessThan(exposed.y * .95);
    expect(sheltered.y).toBeGreaterThan(exposed.y * .65);
    evergreen.divide(sheltered).toArray().forEach((value, i) => expect(value).toBeCloseTo(EVERGREEN_TINT[i], 5));
  });

  it('requires intact forest texels and woodland habitat, including at mask edges', () => {
    const m = mask();
    expect(woodlandFloor(m, x, z)).toBe(true);
    expect(woodlandFloor(m, x - 31.9, z)).toBe(false);
    expect(woodlandFloor(mask(-2795, 907), -2795, 907)).toBe(false);
    for (const channel of [0, 2, 3]) {
      const neighbor = (33 * 64 + 32) * 4 + channel;
      m.data[neighbor] = 255;
      expect(woodlandFloor(m, x, z)).toBe(false);
      m.data[neighbor] = 0;
    }
  });

  it('anchors the six divided fronds inside their safety margin and geometry budget', () => {
    const g = woodlandGeometry(), p = g.getAttribute('position'), n = g.getAttribute('normal');
    expect(g.index!.count / 3).toBeLessThanOrEqual(TUFT_TRIANGLES * 4);
    expect(g.getAttribute('townGrassRoot').count).toBe(p.count);
    let buried = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < 0) buried++;
      expect(Math.hypot(p.getX(i), p.getZ(i))).toBeLessThan(.37);
      expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 5);
    }
    expect(buried).toBe(12);
    g.dispose();
  });

  it('shares the lawn shader and global budget, follows late exclusions and releases both cohorts', () => {
    const group = new THREE.Group(), ground = new THREE.Mesh(new THREE.PlaneGeometry(64, 64).rotateX(-Math.PI / 2));
    group.add(ground); group.position.set(x, 6, z); group.updateMatrixWorld(true);
    const m = mask(), field = new TownGrass();
    for (let row = 0; row < 64; row++) for (let col = 32; col < 64; col++) {
      const i = (row * 64 + col) * 4; m.data[i] = 255; m.data[i + 1] = 0;
    }
    field.register(group, 'wood', m, [ground]);
    field.update([x, 7, z], false, 0);
    const lawn = group.getObjectByName('Town grass | wood') as THREE.InstancedMesh;
    const plants = group.getObjectByName('Town woodland fronds | wood') as THREE.InstancedMesh;
    expect(plants.count).toBeGreaterThan(20);
    expect(plants.material).toBe(lawn.material);
    expect(field.resources().triangles).toBe(lawn.count * TUFT_TRIANGLES + plants.count * plants.geometry.index!.count / 3);
    expect(field.resources().triangles).toBeLessThanOrEqual(GRASS_LIMITS.tufts * TUFT_TRIANGLES);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < plants.count; i++) {
      plants.getMatrixAt(i, matrix);
      const p = new THREE.Vector3().setFromMatrixPosition(matrix).applyMatrix4(group.matrixWorld);
      expect(woodlandFloor(m, p.x, p.z)).toBe(true);
      expect(p.y).toBeCloseTo(6.002, 5);
    }
    const release = vi.spyOn(plants.geometry, 'dispose');
    field.exclude(group, [[[x-20,-z-20],[x,-z-20],[x,-z+20],[x-20,-z+20]]]);
    field.update([x, 7, z], false, 1);
    expect(group.getObjectByName(plants.name)).toBeUndefined();
    expect(release).not.toHaveBeenCalled();
    field.update([x, 7, z], true, 2);
    expect(field.resources().triangles).toBe(0);
    field.dispose(); field.dispose();
    expect(release).toHaveBeenCalledTimes(1);
    expect(field.resources().bytes).toBe(0);
    ground.geometry.dispose(); (ground.material as THREE.Material).dispose();
  });
});
