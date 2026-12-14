// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { meadowProfile, TownGrass, TUFT_TRIANGLES } from '../grass';
import { habitatAt } from '../vegetation';
import { TownSurfaces } from '../surfaces';
import { wetness, rainfall } from '../weather';

describe('Webster lawns and open ground', () => {
  it('samples the right MassGIS habitat and keeps growth continuous through selection changes', () => {
    // Centres of three different cells in the retained grid. North is positive
    // in the data and negative along the Z axis in the scene.
    const z = -4008;
    for (const [east, habitat, amount] of [
      [-3768, 'developed', 0], [-2616, 'open', .68], [-1784, 'scrub', 1],
    ] as const) {
      expect(habitatAt(east, -z)).toBe(habitat);
      const first = meadowProfile(east - 7, z + 5), next = meadowProfile(east + 7, z - 3);
      expect(first(east, z)).toBeCloseTo(amount, 5);
      for (let i = -8; i <= 8; i++) {
        const growth = first(east + i, z);
        expect(growth).toBe(next(east + i, z));
        expect(growth).toBeGreaterThanOrEqual(0);
        expect(growth).toBeLessThanOrEqual(1);
        expect(Math.abs(growth-first(east+i+.01,z))).toBeLessThan(.001);
      }
    }
    expect(meadowProfile(9000, 9000)(9000, 9000)).toBe(0);
  });

  it('anchors both short grass and tall seed clusters within local bounds through motion', () => {
    const x = -1784, z = -4008, y = 17;
    const group = new THREE.Group(), ground = new THREE.Mesh(new THREE.PlaneGeometry(44,44).rotateX(-Math.PI/2));
    group.position.set(x,y,z); group.add(ground); group.updateMatrixWorld(true);
    const grass = new TownGrass(), data = new Uint8Array(44*44*4);
    for (let i = 0; i < data.length; i+=4) data[i] = 255;
    const bounds = [x-22,z-22,x+22,z+22];
    grass.register(group, 'test', { data, width:44, height:44, bounds, core:bounds }, [ground]);
    try {
      for (const [delta,time] of [[0,0],[7,.5]]) {
        grass.update([x+delta,y+2,z],false,time);
        const mesh = group.getObjectByName('Town grass | test') as THREE.InstancedMesh;
        const matrix = new THREE.Matrix4(), tip = new THREE.Vector3();
        const sphere = mesh.boundingSphere!;
        let short = 0, tall = 0;
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i,matrix);
          const height = tip.set(0,.13,0).applyMatrix4(matrix).y;
          if (height > .20) tall++;
          if (height < .14) short++;
          if (sphere.distanceToPoint(tip) > -.07) throw Error('Instanced tuft outside bounds');
        }
        expect(short).toBeGreaterThan(0);
        expect(tall).toBeGreaterThan(0);
        expect(grass.resources().triangles).toBe(mesh.count*TUFT_TRIANGLES);
      }
    } finally { grass.dispose(); ground.geometry.dispose(); (ground.material as THREE.Material).dispose(); }
  });

  it('derives lawn variation from the existing image and updates dampness without extra texture samples', async () => {
    const ref = { url:'atlas',bytes:1 }, signal = new AbortController().signal;
    const surfaces = new TownSurfaces({
      grass:{ color:ref,normal:ref,roughness:ref,repeatM:1.4 },
      masks:{ a:{ ...ref,bounds:[0,0,250,250] } },
    },async()=>new THREE.Texture());
    const map = new THREE.Texture(), source = new THREE.MeshStandardMaterial({ map });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(),source); ground.name = 'terrain';
    const group = new THREE.Group(); group.add(ground);
    try {
      await surfaces.initialize(signal); await surfaces.apply(group,'a',signal);
      const shader = { ...THREE.ShaderLib.standard, uniforms:{} } as THREE.WebGLProgramParametersWithUniforms;
      ground.material.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
      expect(shader.uniforms.townGroundDamp).toBe(wetness);
      expect(shader.uniforms.townGroundRain).toBe(rainfall);
      expect(ground.material.map).toBe(map);
      const s = shader.fragmentShader;
      expect(s.indexOf('vec3 townImage = diffuseColor.rgb')).toBeGreaterThan(s.indexOf('#include <map_fragment>'));
      expect(s).toContain('townAerialGrowth*.37');
      expect(s).toContain('townPavedFilm*townWeights.b*townHasPavement');
      expect(s.match(/texture(?:2D|Grad)\(/g)).toHaveLength(11);
    } finally { surfaces.dispose(); ground.geometry.dispose(); source.dispose(); map.dispose(); }
  });
});
