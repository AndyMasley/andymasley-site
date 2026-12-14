// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TemplateFleet } from '../parked-life';
import { createTouringCar } from '../vehicle';

describe('Vehicle road contact and lamp alignment', () => {
  it('keeps the wheels on a slope for every body size, even as brake slots change', () => {
    const fleet = new TemplateFleet(4, 'Test fleet');
    const transform = new THREE.Matrix4().makeRotationX(.075).setPosition(15, 11, 113);
    const initial = transform.clone(), body = fleet.meshes.find(o => o.userData.painted)!;
    const heights = new Set<number>();
    expect(fleet.meshes).toHaveLength(7);
    for (let i = 0; i < 4; i++) {
      fleet.set(i, transform, new THREE.Color(0x778899), i);
      fleet.setBrake(3 - i, transform, i);
      const painted = new THREE.Matrix4(), compare = new THREE.Matrix4();
      body.getMatrixAt(i, painted);
      fleet.brakes.getMatrixAt(3 - i, compare);
      expect(painted.equals(compare)).toBe(true);
      heights.add(painted.elements[5]);
      for (const part of fleet.meshes) {
        part.getMatrixAt(i, compare);
        if (part.userData.unsprung) {
          expect(compare.elements).toEqual(initial.elements.map(Math.fround));
        } else expect(compare.equals(painted)).toBe(true);
      }
    }
    expect(heights.size).toBe(4);
    expect(transform.equals(initial)).toBe(true);
    fleet.dispose();
  });

  it('uses the same soft tyre and underbody falloff for both material pipelines', () => {
    const player = createTouringCar(), fleet = new TemplateFleet(1, 'Test fleet');
    const shade = fleet.meshes.find(o => !o.castShadow)!;
    const contact = player.root.children.find(o => o.userData.vehicleRole === 'road-contact') as THREE.Mesh;
    for (const mesh of [contact, shade]) {
      const m = mesh.material as THREE.Material;
      expect(m.transparent).toBe(true);
      expect(m.depthWrite).toBe(false);
      expect(mesh.castShadow).toBe(false);
      expect(mesh.geometry.getAttribute('position').count).toBe(6);
      const source = m instanceof THREE.MeshBasicMaterial ? THREE.ShaderLib.basic : THREE.ShaderLib.standard;
      const shader = { ...source } as Parameters<THREE.Material['onBeforeCompile']>[0];
      m.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
      expect(shader.vertexShader).toContain('touringContact = transformed.xz');
      expect(shader.fragmentShader).toContain('exp(-dot(tyreM, tyreM))');
      expect(shader.fragmentShader).toContain('#include <opaque_fragment>');
    }
    player.dispose();
    fleet.dispose();
  });
});
