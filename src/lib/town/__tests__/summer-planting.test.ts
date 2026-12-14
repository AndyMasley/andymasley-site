// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { applyArtMaterial, treeArtColor } from '../art-materials';
import { frontageMaterial } from '../crafted-frontages';
import { TUFT_BLADES, tuftGeometry } from '../grass';
import { TownSurfaces } from '../surfaces';

function compile(material: THREE.Material) {
  const source = THREE.ShaderLib.standard;
  const shader = { vertexShader: source.vertexShader, fragmentShader: source.fragmentShader, uniforms: THREE.UniformsUtils.clone(source.uniforms) };
  material.onBeforeCompile(shader as Parameters<THREE.Material['onBeforeCompile']>[0], {} as THREE.WebGLRenderer);
  return shader;
}

describe('Summer planting from the street', () => {
  it('keeps a bounded palette across reloads and varies neighboring crowns in hue as well as brightness', () => {
    const tint = new THREE.Color(), hues = new Set<number>();
    for (let i = 0; i < 300; i++) {
      const x = i * 4.75 - 800, z = i * 1.275 + 95;
      const c = treeArtColor(x, z, tint).toArray();
      expect(treeArtColor(x, z, tint).toArray()).toEqual(c);
      for (const channel of c) {
        expect(channel).toBeGreaterThan(.8);
        expect(channel).toBeLessThan(1.2);
      }
      hues.add(Math.round(c[0] / c[1] * 100));
    }
    expect(hues.size).toBeGreaterThanOrEqual(6);
  });

  it('retains atlas alpha and shadowing without a second texture sample or shadow pass', () => {
    const m = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), alphaTest: .38, vertexColors: true });
    m.name = 'Inferred deciduous leaf clusters';
    applyArtMaterial(m);
    const { vertexShader, fragmentShader } = compile(m);
    expect(vertexShader.indexOf('townLeafHeight')).toBeGreaterThan(vertexShader.indexOf('#include <color_vertex>'));
    expect(vertexShader.indexOf('townLeafHeight')).toBeLessThan(vertexShader.indexOf('townSwayPhase'));
    const treatment = fragmentShader.slice(fragmentShader.indexOf('float townLeafSpill'), fragmentShader.indexOf('#include <alphatest_fragment>'));
    expect(treatment).toContain('diffuseColor.b -=');
    expect(treatment).not.toMatch(/diffuseColor\.a\s*=|discard|texture2D|textureGrad/);
    expect(fragmentShader).toContain('townLeafSun = diffuseColor.rgb * min(directLight.color');
    expect(fragmentShader.match(/#include <map_fragment>/g)).toHaveLength(1);
    expect(m.alphaTest).toBe(.38);
    m.map!.dispose(); m.dispose();
  });

  it('gives planting beds two scales of relief and preserves the custom Main Street hedge', () => {
    const m = frontageMaterial('leaf', '#596d42');
    const source = compile(m).fragmentShader;
    expect(source).toContain('townSprayResolved');
    expect(source).toContain('townBudResolved');
    expect(source).toContain('craftedRelief = townShoot');
    expect(source).not.toMatch(/texture2D|textureGrad|discard/);
    m.userData.mainStreetFurniture = {};
    const clipped = compile(m).fragmentShader;
    expect(clipped).not.toContain('townSprayResolved');
    expect(clipped).toContain('0.90+0.12*sin(vCraftedWorld.x');
    m.dispose();
  });

  it('filters mowing passes along the local cross track and confines dry patches to existing lawn cover', async () => {
    const ref = { url: 'turf', bytes: 1 };
    const surfaces = new TownSurfaces({
      grass: { color: ref, normal: ref, roughness: ref, repeatM: 1.4 },
      masks: { a: { ...ref, bounds: [0, 0, 250, 250] } },
    }, async () => new THREE.Texture());
    const signal = new AbortController().signal;
    const group = new THREE.Group(), mesh = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial());
    mesh.name = 'terrain'; group.add(mesh);
    await surfaces.initialize(signal); await surfaces.apply(group, 'a', signal);
    const source = compile(mesh.material).fragmentShader;
    const lawn = source.slice(source.indexOf('if (townWeights.r'), source.indexOf('vec3 townForestColor'));
    expect(lawn).toContain('dot(townWorldDx,townMowAcross)');
    expect(lawn).toContain('dot(townWorldDy,townMowAcross)');
    expect(lawn).toContain('townSpentTurf');
    expect(lawn).not.toMatch(/townWeights\.[rgba]\s*=/);
    expect(lawn.match(/textureGrad\(/g)).toHaveLength(2);
    surfaces.dispose(); mesh.geometry.dispose();
  });

  it('retains buried blades with darker roots, brighter green tips and a minority of straw tips', () => {
    const g = tuftGeometry(), colors = g.getAttribute('color');
    let straw = 0;
    for (let i = 0; i < TUFT_BLADES; i++) {
      const root = i * 5, top = root + 4;
      expect(colors.getY(top)).toBeGreaterThan(colors.getY(root) * 2);
      if (colors.getX(top) > colors.getY(top)) straw++;
    }
    expect(straw).toBeGreaterThan(0);
    expect(straw).toBeLessThan(TUFT_BLADES / 3);
    g.dispose();
  });
});
