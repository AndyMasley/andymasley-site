import * as THREE from 'three';
import furniture from '../../../data/derived/town/main-street-furniture.json';
import { SUMMER_LIGHT, DAY_SUN } from './atmosphere';

/** Shared uniforms. Changing light neither invalidates a material nor reloads a tile. */
export const wetness = { value: 0 };
export const twilight = { value: 0 };
export const rainfall = { value: 0 };
export const weatherNames = ['Daylight', 'After rain', 'Blue hour', 'Golden hour', 'Summer rain'] as const;
export type Weather = typeof weatherNames[number];
export const nextWeather = (mode: Weather): Weather => weatherNames[(weatherNames.indexOf(mode) + 1) % weatherNames.length];
export const weatherFrom = (value: string | null | undefined): Weather =>
  weatherNames.find(mode => mode === value) ?? 'Daylight';

// Source coordinates are east, up and south. A southwestern sun about
// 47 degrees above the horizon keeps shade beneath the trees at midday.
export const LATE_SUN = new THREE.Vector3(-291,79,124);
export const daylight = {value:0};
export const solarBearing = (weather: Weather) => weather === 'Daylight' ? DAY_SUN : LATE_SUN;
const daylightSun = new THREE.Color(0xfff4df);
const daylightFill = new THREE.Color(0xccdeff);
const daylightGround = new THREE.Color(0xb9a588);

const beamOrigin = { value: new THREE.Vector4() };
const beamBasis = { value: new THREE.Matrix3() };
const orientation = new THREE.Matrix4();
const sunColor = new THREE.Color(SUMMER_LIGHT.sun);
const fillColor = new THREE.Color(SUMMER_LIGHT.skyFill);
const groundColor = new THREE.Color(SUMMER_LIGHT.groundFill);
const cloudSun = new THREE.Color(0xffc68c);
const duskSun = new THREE.Color(0xff9890);
const duskFill = new THREE.Color(0xaabeff);
const duskGround = new THREE.Color(0x907d90);
const cloudFill = new THREE.Color(0xc8deef);
const cloudGround = new THREE.Color(0x989999);
const cloudKey = new THREE.Color(0xd3e3f0);
const lerp = THREE.MathUtils.lerp;

/** Haze near and far distances are also used by the common aerial shader.
 * A full day to evening transition is independent of camera refresh rate. */
export class StreetLight {
  private clear = 0;
  private damp = 0;
  private dusk = 0;
  private shower = 0;
  private initial = true;

  constructor(readonly sun: THREE.DirectionalLight, readonly fill: THREE.HemisphereLight,
    readonly haze: THREE.Fog, readonly sky: THREE.ShaderMaterial) {}

  set(mode: Weather, dt: number, instant: boolean): boolean {
    const nextClear = mode === 'Daylight' ? 1 : 0;
    const nextDamp = nextClear || mode === 'Golden hour' ? 0 : 1;
    const nextRain = mode === 'Summer rain' ? 1 : 0;
    const nextDusk = mode === 'Blue hour' ? 1 : .68*nextRain;
    if (!this.initial && this.clear === nextClear && this.damp === nextDamp && this.dusk === nextDusk && this.shower === nextRain) return false;
    const t = this.initial || instant ? 1 : 1 - Math.exp(-Math.min(.25,Math.max(dt,0))*4.8);
    this.initial = false;
    const fade = (a:number,b:number) => Math.abs(a-b) < .003 ? b : lerp(a,b,t);
    this.clear = daylight.value = fade(this.clear,nextClear);
    this.damp = wetness.value = fade(this.damp,nextDamp);
    this.dusk = twilight.value = fade(this.dusk,nextDusk);
    this.shower = rainfall.value = fade(this.shower,nextRain);
    const wet = this.damp, dark = this.dusk, rain = this.shower;
    this.sun.intensity = lerp(lerp(lerp(SUMMER_LIGHT.sunIntensity,6.65,wet),.31,dark),.77,rain);
    this.sun.color.copy(sunColor).lerp(cloudSun,wet).lerp(duskSun,dark).lerp(cloudKey,rain);
    this.fill.color.copy(fillColor).lerp(duskFill,dark).lerp(cloudFill,rain);
    this.fill.groundColor.copy(groundColor).lerp(duskGround,dark).lerp(cloudGround,rain);
    this.fill.intensity = lerp(SUMMER_LIGHT.fillIntensity+.11*wet,.47,dark)+rain*.93;
    if(this.clear>0) {
      this.sun.intensity=lerp(this.sun.intensity,5.95,this.clear);
      this.sun.color.lerp(daylightSun,this.clear);
      this.fill.color.lerp(daylightFill,this.clear);
      this.fill.groundColor.lerp(daylightGround,this.clear);
      this.fill.intensity=lerp(this.fill.intensity,1.32,this.clear);
    }
    // The interval below 125 is reserved for falling rain. It lets all
    // late loaded surfaces see the same storm front through Three's fog.
    this.haze.near = lerp(380,125,wet)-105*rain;
    this.sky.uniforms.townShower.value = rain;
    this.haze.far = nextClear ? 2800 : lerp(2400,1150,dark);
    this.sky.uniforms.townTwilight.value = dark;
    this.sky.uniforms.townDamp.value = wet;
    return true;
  }
  follow(car:THREE.Object3D, braking:boolean, driving:boolean):void {
    const p=car.position;
    beamOrigin.value.set(p.x,p.y,p.z,driving ? braking ? 2 : 1 : 0);
    beamBasis.value.setFromMatrix4(orientation.makeRotationFromQuaternion(car.quaternion)).transpose();
  }
  dispose():void {
    daylight.value = twilight.value = wetness.value = rainfall.value = beamOrigin.value.w = 0;
  }
}

/** A lens emits from the actual fixture. No shadow camera or point light. */
export function lightFixture(mat:THREE.MeshStandardMaterial, color=0xffc473):void {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + '|dusk-globe-v1';
  mat.onBeforeCompile = (s,r) => {
    prev.call(mat,s,r);
    s.uniforms.townGlow = twilight;
    s.uniforms.townLampTint = {value:new THREE.Color(color)};
    s.fragmentShader = 'uniform float townGlow;\nuniform vec3 townLampTint;\n' +
      s.fragmentShader.replace('#include <opaque_fragment>',
        'outgoingLight += townLampTint * (townGlow * 4.8);\n#include <opaque_fragment>');
  };
}

export const mainLamps = furniture.lamps.map(lamp =>
  new THREE.Vector3(lamp.point[0],lamp.baseHeights[0]+4.04,-lamp.point[1]));
const bounds = new THREE.Box3().setFromPoints(mainLamps).expandByScalar(19);
const lampArea = new THREE.Vector4(bounds.min.x,bounds.min.z,bounds.max.x,bounds.max.z);

const beamUniforms = `
uniform float townDusk;
uniform vec4 townBeamOrigin;
uniform mat3 townBeamBasis;
uniform vec3 townLanterns[${mainLamps.length}];
uniform vec4 townLanternArea;
`;
// Work in the moving car frame (including road pitch). Twin dipped beams and
// the tail light streaks stay on the real mesh through turns and grade changes.
const roadLight = `
if (townDusk > .001 && abs(vTownArtNormal.y) > .54) {
  vec3 lampRadiance = vec3(0.);
  vec3 lampDiff = vTownArtWorld - townBeamOrigin.xyz;
  if (townBeamOrigin.w > .5 && dot(lampDiff,lampDiff)<2048.) {
    vec3 q = townBeamBasis * lampDiff;
    float reach = -q.z-2.09;
    float edge = 1.-smoothstep(.12,1.35,abs(q.y)/(.95+.035*abs(q.z)));
    if (reach > 0.) {
      float nearFall = smoothstep(0.,1.82,reach);
      float farFall = 1.-smoothstep(19.,43.,reach);
      float cutoff = 1.-smoothstep(.03,.34,q.y-.75+reach*.017);
      vec2 offset = (q.xx-vec2(-.62,.62)-reach*vec2(-.029,.052))/(.40+.163*reach);
      vec2 lobe = 1./(1.+offset*offset*1.9);
      float beams = dot(lobe,lobe)+.21*dot(lobe,vec2(1.));
      float spread = .055*smoothstep(.4,3.,reach)*(1.-smoothstep(1.,4.6+.11*reach,abs(q.x)));
      lampRadiance += vec3(1.,.86,.59)*(.29*beams+spread)*nearFall*farFall*cutoff*edge/(1.+.0045*reach*reach);
    } else if (q.z > 2.01 && q.z < 8.5) {
      float back = q.z-2.01;
      float across = (abs(q.x)-.68)/(.22+back*.11);
      float shine = smoothstep(0.,.55,back)*(1.-smoothstep(1.,6.49,back));
      lampRadiance += vec3(.20,.006,.002)*shine*edge*(townBeamOrigin.w-.55)/(1.+across*across*2.2);
    }
  }
  vec2 pt = vTownArtWorld.xz;
  if (all(greaterThan(pt,townLanternArea.xy)) && all(lessThan(pt,townLanternArea.zw))) {
    vec3 eye = cameraPosition-vTownArtWorld;
    for (int i=0; i<${mainLamps.length}; i++) {
      vec3 toLight = townLanterns[i]-vTownArtWorld;
      float r2 = dot(toLight.xz,toLight.xz);
      if(r2 > 260. || toLight.y < 1. || toLight.y > 8.)continue;
      float pool = (1.-smoothstep(35.,169.,r2))/(1.+r2*.17);
      vec2 align = toLight.xz + eye.xz * toLight.y/max(.5,eye.y);
      float blur = .32+.065*r2;
      float streak = blur/(blur+dot(align,align));
      float fade = smoothstep(.15,1.,eye.y)*(1.-smoothstep(65.,260.,r2));
      lampRadiance += vec3(1.,.512,.163)*(.29*pool+1.3*streak*streak*fade);
    }
  }
  // Keep the underlying aggregate, stripe colour and worn paint visible.
  outgoingLight += lampRadiance*townDusk*clamp(diffuseColor.rgb*4.+.38,.45,1.22);
}
#include <opaque_fragment>
`;

export function installRoadLights(shader:Parameters<THREE.Material['onBeforeCompile']>[0]):void {
  Object.assign(shader.uniforms,{townDusk:twilight,townBeamOrigin:beamOrigin,townBeamBasis:beamBasis,
    townLanterns:{value:mainLamps},townLanternArea:{value:lampArea}});
  shader.fragmentShader=beamUniforms+shader.fragmentShader.replace('#include <opaque_fragment>',roadLight);
}
