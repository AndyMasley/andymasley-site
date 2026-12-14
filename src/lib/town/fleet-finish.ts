import * as THREE from 'three';
import { twilight, wetness } from './weather';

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
  material.customProgramCacheKey = () => 'fleet-4:'+part+':'+moving;
  material.onBeforeCompile=shader=>{
    if(!wheel) stretch(shader,part!=='brakes');
    if (part==='glass') {
      // Project the sightline onto the closest occupied side of the cabin.
      // Perform the inverse basis transform per vertex. It works on graded
      // parking spaces as well as for the suspended body of a moving car.
      const panes = 'varying vec3 fleetPane; varying vec3 fleetSight;\n';
      shader.vertexShader = panes + shader.vertexShader.replace('#include <project_vertex>',`
#include <project_vertex>
fleetPane = transformed;
fleetSight = vec3(0.,0.,1.);
#ifdef USE_INSTANCING
  mat3 cabin = mat3(modelViewMatrix) * mat3(instanceMatrix);
  fleetSight = (mvPosition.xyz*cabin)/max(vec3(.001),vec3(dot(cabin[0],cabin[0]),dot(cabin[1],cabin[1]),dot(cabin[2],cabin[2])));
#endif`);
      shader.fragmentShader = panes + shader.fragmentShader.replace('#include <aomap_fragment>',`
#include <aomap_fragment>
// Two rows of seat backs behind the glass. Interior parallax is applied
// only to the diffuse term, leaving sky reflections over the whole pane.
vec3 insideRay = normalize(fleetSight);
float seatSide = fleetPane.x < 0. ? -.356 : .356;
float seatRow = fleetPane.z < .51 ? .054 : 1.007;
vec3 seatDelta = vec3(seatSide,1.258,seatRow)-fleetPane;
vec3 offsetSeat = seatDelta-insideRay*dot(seatDelta,insideRay);
offsetSeat *= vec3(6.8,9.8,8.9);
float headRest = 1.-smoothstep(.52,1.15,dot(offsetSeat,offsetSeat));
float lowSeat = 1.-smoothstep(1.02,1.174,fleetPane.y);
float transmission = 1.12-.78*max(headRest,lowSeat);
reflectedLight.indirectDiffuse *= transmission;
reflectedLight.directDiffuse *= transmission*.37;
reflectedLight.indirectSpecular *= 2.12;
`);
    }
    if(part==='paint'){
      shader.uniforms.fleetWetness=wetness;
      shader.fragmentShader='uniform float fleetWetness;\n'+shader.fragmentShader
        .replace('#include <roughnessmap_fragment>',`
#include <roughnessmap_fragment>
roughnessFactor=mix(roughnessFactor,.164,fleetWetness);`)
        .replace('#include <aomap_fragment>',`
#include <aomap_fragment>
float coatAngle = 1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
// Bring the existing environment back into the grazing highlights.
reflectedLight.indirectSpecular *= 1.38+.81*coatAngle+.21*fleetWetness;
`);
    }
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
totalEmissiveRadiance += vFleetGlow * ${part==='lamp'?'vec3(1.32,.018,.006)*townTwilight':'diffuseColor.rgb*(.42+townTwilight*3.8)'};`);
    }
  };
}
