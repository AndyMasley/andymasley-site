// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { treeForm, CROWN_FORM_BOUNDS } from '../vegetation';
import { LEAF_VOLUME_GLSL, CROWN_VOLUME_GLSL } from '../vegetation-finish';
import { applyArtMaterial } from '../art-materials';
import { RegionalCanopy, type RegionalCanopyCatalog } from '../regional-canopy';

function shaderFor(material: THREE.MeshStandardMaterial) {
  const source = THREE.ShaderLib.standard;
  const shader = { vertexShader: source.vertexShader, fragmentShader: source.fragmentShader, uniforms: THREE.UniformsUtils.clone(source.uniforms) };
  material.onBeforeCompile(shader as Parameters<THREE.Material['onBeforeCompile']>[0], {} as THREE.WebGLRenderer);
  return shader;
}

describe('Summer canopy depth and light', () => {
  it('varies branch clearance and aspect for trees of similar width, retaining the area and contact through detail changes', () => {
    const skirts: number[] = [], aspects: number[] = [];
    for (let i = 0; i < 512; i++) {
      const row = [i * 5.719, 11, i * -3.13, 3, 4, 4, .25], origin = [0, 0, 0];
      const tree = treeForm(row, origin, false, false);
      const [x,y,z] = tree.crown.scale;
      const span = Math.sqrt(x*z/(row[3]*row[5]));
      const clearance = tree.crown.position[1]+y*CROWN_FORM_BOUNDS.near.min[1];
      expect(clearance).toBeGreaterThan(tree.groundY);
      expect(clearance).toBeLessThan(tree.trunkTopY);
      expect(x/row[3]).toBeGreaterThan(1);
      expect(z/row[5]).toBeLessThan(1.416);
      const far = treeForm(row, origin, true, false);
      expect(far.crown.position[1]+far.crown.scale[1]*CROWN_FORM_BOUNDS.far.min[1]).toBeCloseTo(clearance,9);
      if(tree.family==='rounded' && span>=1.155 && span<=1.205) {
        skirts.push(clearance);
        aspects.push(x*row[5]/(z*row[3]));
      }
    }
    expect(skirts.length).toBeGreaterThan(25);
    expect(Math.max(...skirts)-Math.min(...skirts)).toBeGreaterThan(.9);
    expect(Math.max(...aspects)-Math.min(...aspects)).toBeGreaterThan(.46);
  });

  it('reuses the source leaf sample and both filtered bough fields for color and relief', () => {
    for(const [name,body] of [['Inferred deciduous leaf clusters',LEAF_VOLUME_GLSL],['Canopy | subdued summer green',CROWN_VOLUME_GLSL]]) {
      const material = new THREE.MeshStandardMaterial();
      material.name = name;
      applyArtMaterial(material);
      const {fragmentShader} = shaderFor(material);
      expect(fragmentShader).toContain(body);
      expect(body).not.toMatch(/texture|discard|gl_FragCoord|townArtTime|diffuseColor\.a\s*=/);
      material.dispose();
    }
    expect(CROWN_VOLUME_GLSL.match(/townArtNoise\(/g)).toHaveLength(2);
    expect(CROWN_VOLUME_GLSL).toContain('townBoughResolved');
    expect(CROWN_VOLUME_GLSL).toContain('townCrownResolved');
    expect(LEAF_VOLUME_GLSL).toContain('sampledDiffuseColor.g - sampledDiffuseColor.r');
  });

  it('shades ridge vegetation from its existing anchors and vertex positions in the same draw', () => {
    const attribute=(byteOffset:number,itemSize:number)=>({byteOffset,itemSize,count:1,componentType:'float32' as const});
    const catalog:RegionalCanopyCatalog={
      version:1,format:'town-regional-canopy-f32-v1',sourceManifestSha256:'a'.repeat(64),
      asset:{url:'',rawUrl:'',compression:'gzip',bytes:32,decodedBytes:32,sha256:'b'.repeat(64),decodedSha256:'c'.repeat(64)},
      model:{earthRadiusM:6371008.8,verticalOffsetM:100,outerDistanceM:6000},
      instances:{count:1,attributes:{anchor:attribute(0,3),size:attribute(12,3),seed:attribute(24,1),edgeDistance:attribute(28,1)}},
    };
    const forest = new RegionalCanopy(catalog);
    forest.adopt(new Float32Array([3500,40,-230,6,8,5,.74,140]).buffer);
    try {
      const terrain = forest.root.children[0] as THREE.Mesh<THREE.InstancedBufferGeometry,THREE.MeshStandardMaterial>;
      const {vertexShader,fragmentShader} = shaderFor(terrain.material);
      expect(vertexShader).toContain('varying vec3 vTownCanopyShade');
      expect(vertexShader).toContain('townCanopyCrest');
      expect(fragmentShader).toContain('varying vec3 vTownCanopyShade');
      expect(fragmentShader).toContain('diffuseColor.rgb *= vTownCanopyShade');
      expect(forest.resources()).toMatchObject({draws:1,triangles:20,geometryBytes:440});
    } finally { forest.dispose(); }
  });
});
