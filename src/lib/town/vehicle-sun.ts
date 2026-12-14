import * as THREE from 'three';

// Shadow a road fragment if its ray to the sun crosses the touring car.
// Use the three perpendiculars to its projected box edges as separating
// axes. This works through a turn, on a slope and on a raised curb. Only
// the direct light is blocked. A car in tree shade retains the same fill.
const shadow = `
#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF)
uniform vec4 townCarOrigin;
uniform mat3 townCarBasis;
uniform vec3 townCarRay;

float carBlocker(vec3 p, vec3 halfSize, vec3 scale) {
  vec3 span = abs(townCarRay.yzx)*halfSize.zxy + abs(townCarRay.zxy)*halfSize.yzx;
  vec3 outside = (abs(cross(p,townCarRay))-span)*scale;
  float edge = max(outside.x,max(outside.y,outside.z));
  return 1.0-smoothstep(-.09,.085,edge);
}
#endif
`;

const roadSun = `
#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF)
vec3 townDelta = vTownArtWorld-townCarOrigin.xyz;
float townDist2 = dot(townDelta,townDelta);
if (townCarOrigin.w>.0 && townDist2<121.) {
  vec3 localRoad = townCarBasis*townDelta;
  vec3 invAxis = inversesqrt(max(vec3(.0001),1.-townCarRay*townCarRay));
  float bodyShade = carBlocker(localRoad-vec3(0.,.63,0.),vec3(.895,.345,2.105),invAxis);
  float roofShade = carBlocker(localRoad-vec3(0.,1.19,.22),vec3(.713,.295,1.16),invAxis);
  float shade = max(bodyShade,roofShade)*(1.-smoothstep(70.,121.,townDist2))
              * (1.-smoothstep(.24,.63,localRoad.y))*townCarOrigin.w;
  float directTransmission = 1.-.96*shade;
  reflectedLight.directDiffuse *= directTransmission;
  reflectedLight.directSpecular *= directTransmission;
}
#endif
`;

const receiving = new Set(['asphalt','road-paint','concrete','granite','shoulder']);
export class VehicleSun {
  private readonly origin = { value:new THREE.Vector4(0,0,0,0) };
  private readonly basis = { value:new THREE.Matrix3() };
  private readonly ray = { value:new THREE.Vector3() };
  private readonly transform = new THREE.Matrix4();

  follow(car:THREE.Object3D, sun:THREE.Vector3, active:boolean):void {
    const p=car.position;
    this.origin.value.set(p.x,p.y,p.z,0);
    if(!active)return;
    this.basis.value.setFromMatrix4(this.transform.makeRotationFromQuaternion(car.quaternion)).transpose();
    const ray=this.ray.value.copy(sun).applyMatrix3(this.basis.value).normalize();
    this.origin.value.w=THREE.MathUtils.smoothstep(ray.y,.025,.14);
  }

  // TownWorld adopts each pooled material once. No separate meshes, surface
  // resampling, shadow texture or draw are needed as the vehicle moves.
  bind(m:THREE.MeshStandardMaterial):void {
    if(!receiving.has(m.userData.townArt?.kind))return;
    const previous=m.onBeforeCompile, key=m.customProgramCacheKey;
    m.customProgramCacheKey=()=>key.call(m)+'|moving-car-shade-v1';
    m.onBeforeCompile=(shader,renderer)=>{
      previous.call(m,shader,renderer);
      if(!shader.fragmentShader.includes('varying vec3 vTownArtWorld;'))return;
      Object.assign(shader.uniforms,{townCarOrigin:this.origin,townCarBasis:this.basis,townCarRay:this.ray});
      shader.fragmentShader=shadow+shader.fragmentShader.replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+roadSun);
    };
  }
}
