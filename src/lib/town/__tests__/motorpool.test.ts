// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TemplateFleet, addParkedLife } from '../parked-life';
import { applyArtMaterial } from '../art-materials';
import { twilight } from '../weather';

function compile(m: THREE.Material) {
  const base = m instanceof THREE.MeshDepthMaterial ? THREE.ShaderLib.depth :
    m instanceof THREE.MeshBasicMaterial ? THREE.ShaderLib.basic : THREE.ShaderLib.standard;
  const shader = { ...base, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
  m.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return shader;
}

describe('Instanced traffic and parking coachwork', () => {
  it('keeps both silhouettes inside the existing bay at considerably lower triangle cost', () => {
    for (const level of [0, 2]) {
      const group = new THREE.Group();
      addParkedLife(group,[0,0,0],level,[{ center:[0,0,0], corners:[], forward:[0,1], grade:[0,0], color:'#888888',scale:1 }]);
      expect(group.userData.parkedLife.triangles).toBeLessThan(level ? 1200 : 3000);
      for (const item of group.children) {
        const mesh = item as THREE.InstancedMesh;
        const g = mesh.geometry, limits = g.boundingBox!;
        expect(Math.max(-limits.min.x,limits.max.x)).toBeLessThanOrEqual(1.14);
        expect(Math.max(-limits.min.z,limits.max.z)).toBeLessThanOrEqual(2.276);
        if (!g.hasAttribute('longRoof')) continue;
        for (const name of ['longRoof','normal','longNormal','color']) {
          expect(g.getAttribute(name).count).toBe(g.getAttribute('position').count);
          expect(Array.from(g.getAttribute(name).array).every(Number.isFinite)).toBe(true);
        }
        expect(compile(mesh.customDepthMaterial!).vertexShader).toContain('mix(position,longRoof,roofMix())');
        if ((mesh.material as THREE.Material).name.includes('glass')) {
          const gl = g.getAttribute('position'), alt = g.getAttribute('longRoof');
          let change = 0;
          for (let i = 0; i < gl.count; i++) change = Math.max(change, alt.getZ(i)-gl.getZ(i));
          expect(change).toBeGreaterThan(.9);
        }
      }
    }
  });
  it('rotates every spoke about the axle and lights moving cars only at dusk', () => {
    const fleet = new TemplateFleet(2,'tests');
    fleet.set(0,new THREE.Matrix4(),new THREE.Color(),2,Math.PI/2);
    fleet.set(1,new THREE.Matrix4(),new THREE.Color(),3,0);
    fleet.commit(2);
    const wheels = fleet.meshes.find(m=>m.geometry.hasAttribute('axleSpin'))!;
    const spin = wheels.geometry.getAttribute('axleSpin');
    expect(spin.getY(0)).toBeCloseTo(1);
    expect(spin.getY(1)).toBeCloseTo(0);
    let glow = 0;
    for (const material of fleet.materials) {
      applyArtMaterial(material);
      const shader = compile(material);
      if (shader.uniforms.townTwilight) {
        expect(shader.uniforms.townTwilight).toBe(twilight);
        expect(shader.fragmentShader).toContain('totalEmissiveRadiance += vFleetGlow');
        glow++;
      }
      if (material.name.includes('rubber')) expect(shader.vertexShader).toContain('rolling*(transformed.yz-hub)');
    }
    expect(glow).toBe(2);
    expect(compile(fleet.brakes.material as THREE.Material).vertexShader).toContain('mix(position,longRoof,roofMix())');
    fleet.dispose();
  });
});
