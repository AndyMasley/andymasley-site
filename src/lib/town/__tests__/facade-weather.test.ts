// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { applyArtMaterial } from '../art-materials';
import { Batch, frontageMaterial } from '../crafted-frontages';
import { applyFacadeWeather } from '../facade-weather';
import { WINDOW_INTERIOR_GLSL } from '../opening-detail';
import { loadSurfaceLibrary, releaseSurfaceLibrary } from '../surface-library';

function compile(material: THREE.Material) {
  const source = THREE.ShaderLib.standard;
  const shader = { vertexShader: source.vertexShader, fragmentShader: source.fragmentShader, uniforms: THREE.UniformsUtils.clone(source.uniforms) };
  material.onBeforeCompile(shader as Parameters<THREE.Material['onBeforeCompile']>[0], {} as THREE.WebGLRenderer);
  return shader;
}

afterEach(() => { releaseSurfaceLibrary(); vi.unstubAllGlobals(); });

describe('Webster exterior materials', () => {
  it.each([true, false])('keeps joint and weather fields tied to the loaded material projection, detail=%s', async detail => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob() }));
    vi.stubGlobal('createImageBitmap', vi.fn().mockImplementation(async () => ({ width: 4, height: 4, close: vi.fn() })));
    await loadSurfaceLibrary('https://example.test/town/', detail, new AbortController().signal, {});
    for (const [role, family, marker] of [
      ['wall','siding','facadeLap'], ['brick','brick','facadeJoint'], ['roof','roof','facadeRun'], ['shingle',null,'facadeSilver'],
    ] as const) {
      const materials = [frontageMaterial(role, '#acb4be')];
      if (family) {
        const pooled = new THREE.MeshStandardMaterial();
        pooled.name = 'V2 inferred | ' + family;
        applyArtMaterial(pooled);
        materials.push(pooled);
      }
      for (const material of materials) {
        const source = material.color.getHexString();
        const {fragmentShader} = compile(material);
        expect(material.color.getHexString()).toBe(source);
        expect(fragmentShader).toContain(marker);
        expect(fragmentShader.match(/float facadeHash\(/g)).toHaveLength(1);
        expect(fragmentShader.indexOf('vec2 townLibST =')).toBeLessThan(fragmentShader.indexOf('float facadeFade ='));
        expect(fragmentShader.indexOf('float facadeFade =')).toBeLessThan(fragmentShader.indexOf('#include <lights_fragment_begin>'));
        expect(fragmentShader.match(/texture2D\(townLibAlbedo/g)).toHaveLength(1);
        expect(fragmentShader).not.toContain('gl_FragCoord');
        material.dispose();
      }
    }
  });

  it('does not weather unrelated materials or add more texture samples', () => {
    for (const family of ['concrete','granite','asphalt','foundation'] as const) {
      const shader = { fragmentShader: '#include <color_fragment>' };
      applyFacadeWeather(shader, family);
      expect(shader.fragmentShader).toBe('#include <color_fragment>');
    }
    const shader = { fragmentShader: '#include <color_fragment>' };
    applyFacadeWeather(shader, 'brick');
    expect(shader.fragmentShader).not.toMatch(/texture2D|sampler|discard|dFdx|dFdy/);
    expect(shader.fragmentShader).toContain('townLibST.y*30.');
    expect(shader.fragmentShader).toContain('townLibST.x*10.');
  });

  it('keeps library stacks, commercial displays and household glazing distinct with identical paint', () => {
    const batch = new Batch(new THREE.Vector3(),0);
    const frame = {tileId: '-11_-4', start: [0,0], tangent: [1,0], outward: [0,-1]};
    const points = [[0,0,0],[1,0,0],[1,3,0],[0,3,0]];
    batch.polygon({...frame,structId:'168571_866677'},'glass',points);
    batch.polygon({...frame,structId:'MS-N-016',paneStyle:'display'},'glass',points);
    batch.polygon({...frame,structId:'home'},'glass',points);
    const {group} = batch.finish();
    expect(group.children).toHaveLength(3);
    const panes = group.children as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[];
    expect(panes.map(o => o.material.defines?.TOWN_PUBLIC_GLASS)).toEqual([1,1,undefined]);
    expect(panes.map(o => o.material.defines?.TOWN_READING_ROOM)).toEqual([1,undefined,undefined]);
    for (const pane of panes) { pane.geometry.dispose(); pane.material.dispose(); }
  });

  it('measures light falloff to the edges of the hit plane, never the hit axis itself', () => {
    const expression = WINDOW_INTERIOR_GLSL.match(/float townCorner = ([^;]+);/)![1];
    const corner = new Function('townClearance', 'townOnBack', 'townOnSide', 'townOnFlat', 'min', 'return ' + expression);
    expect(corner({x:2,y:1,z:0},1,0,0,Math.min)).toBe(1);
    expect(corner({x:0,y:1,z:2},0,1,0,Math.min)).toBe(1);
    expect(corner({x:2,y:0,z:1},0,0,1,Math.min)).toBe(1);
    expect(corner({x:0,y:1,z:0},1,0,0,Math.min)).toBe(0);
  });

  it('places sun patches in the room and window coverings behind the jamb with the existing directional light', () => {
    const material = frontageMaterial('glass', '#506575');
    const {fragmentShader} = compile(material);
    expect(fragmentShader.indexOf('vec3 townSunWorld =')).toBeGreaterThan(fragmentShader.indexOf('#include <lights_fragment_end>'));
    expect(WINDOW_INTERIOR_GLSL).toContain('townSunRoom.z>.05');
    expect(WINDOW_INTERIOR_GLSL).toContain('min(directLight.color');
    expect(WINDOW_INTERIOR_GLSL).toContain('townHang = townReveal + townRay.xy/townRay.z');
    expect(WINDOW_INTERIOR_GLSL).not.toMatch(/getShadow|textureCube|texture2D|gl_FragCoord/);
    material.dispose();
  });
});
