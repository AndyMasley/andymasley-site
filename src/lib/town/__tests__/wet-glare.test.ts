// @vitest-environment node
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { applyArtMaterial } from '../art-materials';
import { StreetMirror } from '../street-reflections';

function fragment(name: string, renderer: THREE.WebGLRenderer): string {
  const material = new THREE.MeshStandardMaterial();
  material.name = name;
  applyArtMaterial(material);
  const shader = {...THREE.ShaderLib.standard, uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader,renderer);
  material.dispose();
  return shader.fragmentShader;
}

it('preserves a wet glint without washing out lane paint or compressing the lamp light', () => {
  const renderer = { capabilities:{ isWebGL2:true, maxTextures:16 } } as THREE.WebGLRenderer;
  const mirror = new StreetMirror(new THREE.Group(),renderer);
  const road = fragment('Drive road | asphalt',renderer);
  const paint = fragment('Drive road | warm yellow paint',renderer);
  for (const source of [road,paint]) {
    const highlight=source.indexOf('totalSpecular *= retention');
    expect(highlight).toBeGreaterThan(source.indexOf('vec3 totalSpecular ='));
    expect(highlight).toBeLessThan(source.indexOf('vec3 outgoingLight ='));
    expect(source.indexOf('vec3 lampRadiance')).toBeGreaterThan(highlight);
    expect(source).toContain('float over = (peak-.034)*townPavementWet');
    expect(source).toContain('.976*broad/(broad+over) + .024*glint/(glint+.024*over)');
  }
  expect(road).toContain('float broad = .235*(1.+grit)');
  expect(road).toContain('float glint = .188+.62*townPool');
  expect(road.indexOf('totalSpecular += weight')).toBeGreaterThan(road.indexOf('vec3 totalSpecular ='));
  expect(road.indexOf('totalSpecular += weight')).toBeLessThan(road.indexOf('float retention'));
  expect(paint).toContain('float broad = .115+.034*townPaintWear');
  // Approximate the range of a low solar highlight on rough paving and
  // open water. Even at the peak, nearby grains must remain distinguishable.
  const response=(v:number, broad:number, glint:number, wet=1) => {
    const over=Math.max(v-.034,0)*wet;
    return v*(.976*broad/(broad+over)+.024*glint/(glint+.024*over));
  };
  for (const [broad,glint] of [[.235,.188],[.235,.808],[.132,.12]]) {
    let previous=0;
    for (const v of [.01,.034,.08,.24,1,4,12,25,100,1200,4000]) {
      const current=response(v,broad,glint);
      expect(current).toBeGreaterThan(previous);
      expect(current).toBeLessThan(1.05);
      expect(response(v,broad,glint,0)).toBeCloseTo(v,8);
      previous=current;
    }
  }
  expect(response(1200,.235,.808)).toBeGreaterThan(.94);
  expect(response(30,.235,.188)).toBeLessThan(.42);
  expect(response(30,.235*1.2,.188)-response(30,.235*.8,.188)).toBeGreaterThan(.08);
  expect(response(30,.132,.12)).toBeLessThan(.26);
  mirror.dispose();
});

it('filters roof edges by coverage while keeping their height and the same probe budget', () => {
  const renderer = { capabilities:{ isWebGL2:true, maxTextures:16 } } as THREE.WebGLRenderer;
  const mirror = new StreetMirror(new THREE.Group(),renderer);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([-4,8,-4, 4,8,-4, 0,8,4],3));
  g.setAttribute('townOverviewTile',new THREE.Uint16BufferAttribute([7,7,7],1));
  g.setIndex([0,1,2]);
  const root = new THREE.Group(), roof = new THREE.Mesh(g,new THREE.MeshBasicMaterial());
  roof.name = 'Distant town buildings';
  root.add(roof);
  mirror.update({ root, loaded:new Map() },new THREE.Vector3(),0,true,true);
  const field = StreetMirror.pavement(renderer)!.streetHeights.value!;
  expect(field.minFilter).toBe(THREE.LinearFilter);
  expect(field.magFilter).toBe(THREE.LinearFilter);
  const offset = 4*(64*128+64), pixels = field.image.data;
  expect(pixels[offset]).toBe(0);
  expect(pixels[offset+3]).toBe(255);
  for (const coverage of [.04,.27,.5,.94]) {
    const top = coverage*pixels[offset+1]/255;
    const opacity = coverage*pixels[offset+3]/255;
    expect(63.75*top/opacity-16).toBeCloseTo(8,5);
  }
  const road = fragment('Drive road | asphalt',renderer);
  expect(road).toContain('cell.rg*(63.75/max(cell.a,.003922))-16.');
  expect(road).toContain('streetActive > 1.5 ? 4 : 7');
  expect(road.match(/textureLod\(streetHeights/g)).toHaveLength(1);
  mirror.dispose(); g.dispose(); roof.material.dispose();
});
