import * as THREE from 'three';
import { rainfall, wetness, twilight } from './weather';

// The clock is advanced by the presentation loop, which already handles
// pause, background tabs and the steady camera.
const showerTime = { value: 0 };
const motion = { value: 0 };

/** Small expanding wavefronts in the water film. Each ring lives entirely in
 * its own cell, so it can die without popping at a tile or grid boundary. */
export function rippleShader(shader: THREE.WebGLProgramParametersWithUniforms):void {
  const anchor = '#include <lights_physical_fragment>';
  Object.assign(shader.uniforms, { townRain: rainfall, townRainMotion: motion, townRainTime: showerTime });
  shader.fragmentShader = `
uniform float townRain;
uniform float townRainMotion;
uniform float townRainTime;
` + shader.fragmentShader.replace(anchor, `
if (townRainMotion > 0. && townRain > .001 && townPool > .025 && townArtDistance < 25.) {
  vec2 rainField = vTownArtWorld.xz*1.74;
  vec2 rainCell = floor(rainField);
  float rainT = townRainTime*1.71 + townArtHash(rainCell);
  float phase = fract(rainT);
  vec2 hit = rainCell+floor(rainT)*vec2(13.3,17.9);
  vec2 delta = fract(rainField)-.5-.38*(vec2(townArtHash(hit),townArtHash(hit.yx+1.))-.5);
  float r = max(.0002,length(delta));
  float d = r-.247*phase;
  float aa = 1.-smoothstep(.018,.09,townArtFootprint);
  float slope = sin(d*112.)*(1.-smoothstep(.012,.062,abs(d)));
  slope *= smoothstep(.0,.12,phase)*(1.-phase)*aa*townRain*townPool;
  normal = normalize(normal+mat3(viewMatrix)*vec3(delta.x,0.,delta.y)*(.054*slope/r));
  roughnessFactor += .038*townRain*townPool*aa;
}
${anchor}`);
}

/**
 * A single instanced quad batch for drops and spray. Drop seeds wrap about
 * the viewer on a world lattice, so orbiting the car rotates through the
 * shower. Spray is measured from the rear axle in the pitched car frame.
 * No per drop JS, texture fetches or changes to physics.
 */
const SPRAY = 216, DROPS = 6480, LIGHT = 2304;
const rainVertex = /* glsl */ `
uniform float seconds, strength, roadWater, speed, screenHeight, headingLight, hasBody;
uniform mat3 vehicleBasis;
uniform vec3 axleOrigin;
attribute vec4 seed;
varying vec2 corner;
varying vec4 tint;
void main() {
  corner = position.xy;
  vec3 center;
  vec2 offset;
  if (seed.w < 0.) {
    float t = fract(seconds*(1.6+seed.z)+seed.y);
    float side = seed.x < .5 ? -1. : 1.;
    float fine = step(.26,seed.z);
    float age = t*(.26+seed.z*.15);
    float rise = max(0.,age*(1.26+1.11*seed.y-4.91*age));
    float trail = speed*age*(.61+.29*seed.z);
    vec3 local = vec3(side*(.814+.21*(fract(seed.x*2.)-.5)+t*(.24+.41*seed.z)),
                      .08+rise,1.42+trail);
    center = (viewMatrix*vec4(axleOrigin+vehicleBasis*local,1.)).xyz;
    float spread = mix(.024,.092+.25*t,fine);
    offset = corner*spread*vec2(1.24,.91);
    float intensity = hasBody*(.38+.62*strength)*smoothstep(1.,9.,speed)*roadWater;
    tint = vec4(mix(vec3(.53,.60,.64),vec3(.76,.64,.50),1.-headingLight),
      intensity*mix(.39,.093,fine)*smoothstep(0.,.12,t)*(1.-t)*(1.-t));
  } else {
    vec3 velocity = vec3(1.42+.55*seed.w,-6.3-3.2*seed.w,.54);
    vec3 extent = vec3(31.,17.,31.);
    vec3 relative = mod(seed.xyz*extent+velocity*seconds-cameraPosition+extent*.5,extent)-extent*.5;
    center = mat3(viewMatrix)*relative;
    float distanceM = length(relative);
    float fade = (1.-smoothstep(8.,15.45,distanceM))*smoothstep(.45,2.3,distanceM)
      *(1.-smoothstep(6.,8.49,abs(relative.y)));
    vec3 streak = velocity + vehicleBasis[2]*speed;
    vec3 onFilm = mat3(viewMatrix)*streak;
    vec2 axis = onFilm.xy+center.xy*(onFilm.z/max(.3,-center.z));
    // Columns (across,axis) must have positive determinant. Otherwise
    // WebGL culls the whole ribbon when back face culling is on.
    vec2 across = vec2(axis.y,-axis.x)*inversesqrt(.0001+dot(axis,axis));
    float width = max(.0022,-center.z*1.42/(screenHeight*projectionMatrix[1][1]));
    offset = corner.y*axis*(.005+.005*seed.w) + corner.x*across*width;
    vec3 local = (relative+(cameraPosition-axleOrigin))*vehicleBasis;
    float beam = smoothstep(2.,5.,-local.z)*(1.-smoothstep(8.,19.,-local.z))
      *(1.-smoothstep(.7,1.6,local.y))*(1.-smoothstep(1.,3.,abs(local.x)));
    tint = vec4(vec3(.56,.66,.79)+vec3(.93,.67,.31)*beam,
      strength*fade*(.094+.29*seed.w*seed.w)*min(1.,.008/width));
  }
  gl_Position = projectionMatrix*vec4(center+vec3(offset,0.),1.);
  if (center.z > -.2 || tint.a < .001) gl_Position = vec4(2.,2.,2.,1.);
}`;

const rainFragment = /* glsl */ `
varying vec2 corner;
varying vec4 tint;
void main() {
  float mask = max(0.,1.-dot(corner,corner));
  gl_FragColor = vec4(tint.rgb,tint.a*mask*mask);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class StreetRain {
  private readonly uniforms = {
    strength: rainfall, roadWater: wetness, seconds: showerTime, headingLight: twilight,
    vehicleBasis: {value: new THREE.Matrix3()}, axleOrigin: {value: new THREE.Vector3()},
    screenHeight: {value: 1}, speed: {value: 0}, hasBody: {value: 0},
  };
  private readonly attitude = new THREE.Matrix4();
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
    g.setIndex([0,1,2,0,2,3]);
    const data = new Float32Array((SPRAY+DROPS)*4);
    let x=990001;
    for (let i=0;i<data.length;i++) {
      x = (Math.imul(1664525,x)+1013904223)>>>0;
      data[i] = i<SPRAY*4 && i%4===3 ? -1 : x/4294967296;
    }
    g.setAttribute('seed',new THREE.InstancedBufferAttribute(data,4));
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g,new THREE.ShaderMaterial({
      uniforms:this.uniforms,vertexShader:rainVertex,fragmentShader:rainFragment,
      transparent:true,depthTest:true,depthWrite:false,side:THREE.FrontSide,
    }));
    this.mesh.name = 'Webster summer shower and wheel spray';
    this.mesh.visible=false;
    this.mesh.frustumCulled=false;
    this.mesh.renderOrder=72;
  }
  update(car: THREE.Object3D, clock: number, speed: number, height: number, low: boolean,
         still: boolean, distanceFromGround: number):void {
    const u=this.uniforms;
    showerTime.value = clock;
    motion.value = still ? 0 : 1;
    const downpour = rainfall.value>.001 && distanceFromGround < 120;
    const spraying = car.visible && speed>1 && wetness.value>.001;
    this.mesh.visible=!still && (downpour || spraying);
    if (!this.mesh.visible) return;
    this.mesh.geometry.instanceCount = SPRAY+(downpour ? low ? LIGHT : DROPS : 0);
    u.speed.value = THREE.MathUtils.clamp(speed,0,38);
    u.hasBody.value = Number(car.visible);
    u.screenHeight.value = Math.max(1,height);
    u.axleOrigin.value.copy(car.position);
    u.vehicleBasis.value.setFromMatrix4(this.attitude.makeRotationFromQuaternion(car.quaternion));
  }
  dispose(): void {
    motion.value=showerTime.value=0;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
