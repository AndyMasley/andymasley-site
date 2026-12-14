// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { prepareWallHeights } from '../wall-heights';
import { applyFacadeWeather } from '../facade-weather';
import fixture from './fixtures/aaa-foundation-native.json';

function material(name: string) {
  const m = new THREE.MeshStandardMaterial();
  m.name = name;
  return m;
}

describe('Building edge shading', () => {
  it('isolates neighbouring grades, joins UV seams and leaves horizontal faces alone', () => {
    const piece = new THREE.BoxGeometry(6,4,4).toNonIndexed();
    const positions = piece.getAttribute('position'), normals = piece.getAttribute('normal');
    const next = piece.clone().translate(10,7,0);
    const g = new THREE.BufferGeometry();
    for (const name of ['position','normal']) g.setAttribute(name,new THREE.Float32BufferAttribute([
      ...piece.getAttribute(name).array,...next.getAttribute(name).array],3));
    const m = material('V2 inferred | siding'), mesh = new THREE.Mesh(g,m);
    const before = g.getAttribute('position');
    prepareWallHeights(mesh);
    const edges = g.getAttribute('townWallEdges'), key = m.customProgramCacheKey();
    expect(edges.array.byteLength).toBe(before.count*4);
    for(let i=0;i<positions.count;i++) {
      const expected = Math.abs(normals.getY(i)) > .5 ? [0,0] : positions.getY(i) < 0 ? [0,4000] : [4000,0];
      for(const v of [i,i+positions.count]) expect([edges.getX(v),edges.getY(v)]).toEqual(expected);
    }
    prepareWallHeights(mesh);
    expect(m.customProgramCacheKey()).toBe(key);
    expect(g.getAttribute('townWallEdges')).toBe(edges);
    expect(g.getAttribute('position')).toBe(before);
    piece.dispose(); next.dispose(); g.dispose(); m.dispose();
  });

  it.each(fixture.levels)('samples native wall vertices at level $level without changing the source or the UVs', level => {
    const part = level.parts.find(p=>p.material.name==='V2 inferred | brick')!;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(part.positions,3));
    g.setAttribute('normal',new THREE.Float32BufferAttribute(part.normals,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(part.uvs,2));
    const m = material(part.material.name), uv = g.getAttribute('uv');
    prepareWallHeights(new THREE.Mesh(g,m));
    expect(g.getAttribute('uv')).toBe(uv);
    expect(Math.max(...g.getAttribute('townWallEdges').array)).toBeGreaterThan(2200);
    g.dispose(); m.dispose();
  });

  it('keeps unrelated and reference paint untouched, and shades only eligible materials in mixed draws', () => {
    const wall = material('Reference | church red brick'), trim = material('Reference | church white trim');
    wall.map = new THREE.Texture();
    const old = trim.onBeforeCompile, color = wall.color.clone(), map = wall.map;
    const g = new THREE.BoxGeometry();
    prepareWallHeights(new THREE.Mesh(g,trim));
    expect(g.hasAttribute('townWallEdges')).toBe(false);
    prepareWallHeights(new THREE.Mesh(g,[trim,wall]));
    expect(trim.onBeforeCompile).toBe(old);
    expect(wall.color).toEqual(color);
    expect(wall.map).toBe(map);
    const source = THREE.ShaderLib.standard;
    const shader = { vertexShader:source.vertexShader, fragmentShader:source.fragmentShader };
    wall.onBeforeCompile(shader as Parameters<THREE.Material['onBeforeCompile']>[0],{} as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain('wallOcclusion');
    expect(shader.fragmentShader).not.toMatch(/texture2D|discard|gl_FragCoord/);
    expect(shader.fragmentShader.indexOf('wallOcclusion')).toBeLessThan(shader.fragmentShader.indexOf('vec3 totalDiffuse'));
    g.dispose(); wall.dispose(); map.dispose(); trim.dispose();
  });

  it('filters brick courses in the two projection axes before branching',()=>{
    const shader={fragmentShader:'#include <color_fragment>'};
    applyFacadeWeather(shader,'brick');
    expect(shader.fragmentShader.indexOf('fwidth(townLibUV)')).toBeLessThan(shader.fragmentShader.indexOf('if (facadeFade'));
    expect(shader.fragmentShader).toContain('mix(vec2(.0475,.1425),facadeCoverage,facadeBondFade)');
    expect(shader.fragmentShader).not.toMatch(/gl_FragCoord|texture2D|discard/);
  });
});
