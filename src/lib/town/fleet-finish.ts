import * as THREE from 'three';
import { twilight } from './weather';

/** The ratio of vertical to lateral scale also identifies the coachwork.
 * Scaling the source placement, including on a slope, preserves this ratio. */
const heights = [.956, 1, 1.068, 1.135];
export function fleetBodyMatrix(out: THREE.Matrix4, matrix: THREE.Matrix4, id: number): THREE.Matrix4 {
  const height = heights[id & 3];
  out.copy(matrix);
  for (let i = 4; i <= 6; i++) out.elements[i] *= height;
  return out;
}

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

function stretch(shader:Shader, normals:boolean) {
  shader.vertexShader = `
attribute vec3 longRoof;
attribute vec3 longNormal;
float roofMix() {
  #ifdef USE_INSTANCING
    float ratio = length(instanceMatrix[1].xyz) / max(.0001, length(instanceMatrix[0].xyz));
    return smoothstep(.956,1.135,ratio);
  #else
    return 0.0;
  #endif
}
` + shader.vertexShader.replace('#include <begin_vertex>', `
#include <begin_vertex>
transformed = mix(position,longRoof,roofMix());`);
  if(normals) shader.vertexShader = shader.vertexShader.replace('#include <beginnormal_vertex>', `
#include <beginnormal_vertex>
objectNormal = normalize(mix(normal,longNormal,roofMix()));`);
}

// Keep the depth program with its owning meshes. The material pool may
// substitute and dispose a duplicate paint material before the first draw.
let depth: THREE.MeshDepthMaterial | undefined;
let references = 0;
export function fleetShadow(mesh: THREE.InstancedMesh) {
  if (!depth) {
    depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = shader => stretch(shader, false);
    depth.customProgramCacheKey = () => 'fleet-shadow-1';
  }
  mesh.customDepthMaterial = depth;
  references++;
  const release = () => {
    mesh.removeEventListener('dispose', release);
    if (--references === 0) { depth?.dispose(); depth = undefined; }
  };
  mesh.addEventListener('dispose', release);
}

export function finishFleet(material:THREE.Material, part:string, moving:boolean):void {
  const wheel=part==='wheel', glow=moving && (part==='lamp'||part==='metal');
  material.customProgramCacheKey = () => 'fleet-3:'+part+':'+moving;
  material.onBeforeCompile=shader=>{
    if(!wheel) stretch(shader,part!=='brakes');
    if(wheel && moving) {
      shader.vertexShader='attribute vec2 axleSpin;\n'+shader.vertexShader
        .replace('#include <beginnormal_vertex>',`
#include <beginnormal_vertex>
mat2 rolling = mat2(axleSpin.x,-axleSpin.y,axleSpin.y,axleSpin.x);
objectNormal.yz = rolling * objectNormal.yz;`)
        .replace('#include <begin_vertex>',`
#include <begin_vertex>
vec2 hub = vec2(.342,sign(position.z)*1.325);
transformed.yz = hub + rolling*(transformed.yz-hub);`);
    }
    if(glow) {
      shader.uniforms.townTwilight=twilight;
      // The bright strips share a draw with the chrome. Test their local
      // location in the vertex stage so the plate and spokes never glow.
      shader.vertexShader = 'varying float vFleetGlow;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
#include <begin_vertex>
vFleetGlow = ${part==='lamp'?'1.0':'float(position.z < -2.23 && abs(position.x) > .35 && position.y > .36)'};`);
      shader.fragmentShader='uniform float townTwilight; varying float vFleetGlow;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
#include <emissivemap_fragment>
totalEmissiveRadiance += vFleetGlow * ${part==='lamp'?'vec3(1.18,.018,.006)*townTwilight':'diffuseColor.rgb*(.22+townTwilight*3.8)'};`);
    }
  };
}
