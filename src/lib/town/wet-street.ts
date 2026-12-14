import type * as THREE from 'three';
import { StreetMirror, STREET_UNIFORMS } from './street-reflections';
import { twilight, wetness } from './weather';
import { rippleShader } from './rain';

type Paving = 'asphalt' | 'concrete' | 'granite' | 'road-paint' | 'shoulder';

// The wear shader already supplies a continuous mineral field in metres,
// a medium grain and a fine grain. Reuse those samples for water retention.
// The raised road crown sheds water. Curb dips collect longer pools. These
// are plausible drainage patterns, not measurements of actual standing water.
const asphalt = /* glsl */ `
float townPool = 0.0;
if (townPavementWet > 0.) {
  float level = dot(nonPerturbedNormal,viewMatrix[1].xyz);
  float shallow = smoothstep(.986,.999,level);
  float bank = townRoadHalf-townRoadLat;
  float gutter = townRoadWeight * (1.-smoothstep(.13,1.24,abs(bank-.31+townRoadMottle*.23)));
  float tyre = clamp(-townRoadWearRough*4.,0.,1.);
  float mottling = (townStoneAge-.5)*.61 + townRoadMottle*.35 + townRoadGrit*.135;
  float depth = mottling + gutter*.27 - tyre*.057;
  float rim = .023+min(townArtFootprint*.45,.14);
  float boundary = mix(.28,.164,townPavementWet);
  float closeEnough = 1.-smoothstep(28.,87.,townArtDistance);
  townPool = shallow * closeEnough * smoothstep(boundary-rim,boundary+rim,depth);
  float film = clamp(.65+mottling+.19*gutter-.15*tyre,.20,1.);
  float absorption = mix(.31+.28*film,.76,townPool);
  diffuseColor.rgb *= vec3(1.)-townPavementWet*absorption*vec3(1.03,1.,.97);

  // Pools cover the high points of the aggregate. Thin films still show
  // polished tracks, individual chips, and the broader roughness atlas.
  float damp = clamp(.26*roughnessFactor+.32-.18*film-.07*tyre,.245,.58);
  float ripple = townRoadGrit*.035 + townRoadMottle*.03;
  float poolRough = .126+ripple+min(townArtFootprint*.39,.14);
  roughnessFactor = mix(roughnessFactor,mix(damp,poolRough,townPool),townPavementWet);
  float cover = mix(.14,.93,townPool)*townPavementWet;
  normal = normalize(mix(normal,nonPerturbedNormal,cover));
}
`;

// The environment gives a broad sky response on every device. Only in
// nearby pools, trace the ray reflected in the wet surface against the
// existing block raster, attenuating sky where a roof or tree blocks it.
// Decode the filtered silhouettes before testing the vertical interval.
// Explicit level zero is safe inside nonuniform control flow. Never sample
// the unused outer rim, including while the raster centre shifts.
const localReflection = /* glsl */ `
#if defined(USE_SHADOWMAP) && defined(USE_ENVMAP)
if (townPavementWet > 0. && streetActive > .5 && townPool > .025 && townArtDistance < 32.) {
  vec3 ray = inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
  vec3 origin = vTownArtWorld-streetCenter;
  float reach = streetActive > 1.5 ? streetReach : streetWidth*.5;
  float blockage = 0.;
  vec3 reflected = vec3(0.);
  int count = streetActive > 1.5 ? 4 : 7;
  for (int i=0;i<7;i++) {
    if (i>=count) break;
    float u = float(i) / float(count-1);
    float t = 2.35 + u*(10.7+u*10.);
    vec3 point = origin+ray*t;
    float margin = reach - max(abs(point.x),abs(point.z));
    if (margin <= 0.) break;
    vec4 cell = textureLod(streetHeights,point.xz/streetWidth+.5,0.);
    vec2 span = streetSpan(cell);
    float edge = min(point.y-span.x,span.y-point.y);
    float feather = .23+t*.032;
    float hit = smoothstep(-feather,feather,edge)*smoothstep(.0,6.,margin)*cell.a;
    if (hit > blockage) {
      blockage = hit;
      // Recessed bays on the reflected wall alternate with masonry. At
      // twilight a few warm windows still read in the street's cool sky.
      vec3 world = point+streetCenter;
      vec2 grid = vec2(dot(world.xz,vec2(.39,.31)),world.y*.29);
      vec2 pane = 1.-smoothstep(vec2(.12),vec2(.28),abs(fract(grid)-.5));
      float glass = pane.x*pane.y;
      vec3 wall = mix(vec3(.192,.121,.089),vec3(.039,.055,.08),glass);
      wall *= 1.-.78*townPavementDusk;
      wall += vec3(.66,.29,.073)*glass*townPavementDusk*step(.67,townArtHash(floor(grid)));
      vec3 leaves = vec3(.035,.079,.035)*(1.-.78*townPavementDusk);
      reflected = mix(wall,leaves,streetFoliage(cell))*streetShade(cell);
    }
    if (blockage > .99) break;
  }
  float weight = blockage * smoothstep(.025,.94,townPool) * townPavementWet
    * (1.-smoothstep(17.,32.,townArtDistance)) * smoothstep(.0,.15,ray.y);
  float fresnel = .021+.979*pow(1.-clamp(dot(geometryViewDir,normal),0.,1.),5.);
  totalSpecular += weight*(reflected*fresnel-reflectedLight.indirectSpecular*.94);
}
#endif
`;

// Road paint stays legible and has a narrower highlight than wet concrete.
// The gravel shoulder and unpaved inventory surfaces darken without becoming
// reflective sheets. No change to source colour, maps, opacity or depth.
function dampFinish(kind: Paving): string {
  if (kind === 'road-paint') return `
if (townPavementWet>0.) {
  diffuseColor.rgb *= 1.-townPavementWet*(.18+.16*townStripeChips);
  roughnessFactor = mix(roughnessFactor,.26+.16*townPaintWear,townPavementWet);
}`;
  const porous = kind === 'shoulder';
  return `
if (townPavementWet>0.) {
  float horizontal = smoothstep(.48,.97,dot(nonPerturbedNormal,viewMatrix[1].xyz));
  float retained = townPavementWet*(.76+.24*townStoneAge);
  diffuseColor.rgb *= 1.-retained*(.27+.14*horizontal);
  roughnessFactor = mix(roughnessFactor,${porous ? '.76' : '.69-.27*horizontal'} + townMineralRoughness,retained);
}`;
}

/** Modulate only reflected radiance. Direct sunlight is almost parallel
 * to the road on Main. The slick surface's GGX response can reach over
 * a thousand in linear light, well beyond the camera's white point.
 * One broad lobe preserves aggregate and tyre tracks. A smaller, slower
 * shoulder keeps a bright sun core on open water. Both scale RGB together
 * to preserve the colour of the reflection. We leave shadows, diffuse
 * paint, emissive lamps and the subsequent car headlights independent. */
function wetHighlights(kind:Paving):string {
  const surface = kind === 'asphalt' ? `
    float grit = clamp(.50*townRoadGrit+.31*townRoadMottle+.23*townAggregateValue,-.32,.32);
    float broad = .235*(1.+grit);
    float glint = .188+.62*townPool;`
    : kind === 'road-paint' ? `
    float broad = .115+.034*townPaintWear;
    float glint = .12;` : `
    float broad = .227+townMineralRoughness;
    float glint = .19;`;
  return `
if (townPavementWet > 0.) {
  float peak = max(max(totalSpecular.r,totalSpecular.g),totalSpecular.b);
  if (peak > .034) {${surface}
    float over = (peak-.034)*townPavementWet;
    float retention = .976*broad/(broad+over) + .024*glint/(glint+.024*over);
    totalSpecular *= retention;
  }
}
`;
}

/** Late in the normal stage, after all road and surface wrappers, before
 * the physical model evaluates sunlight and the filtered sky. */
export function installWetStreet(shader: THREE.WebGLProgramParametersWithUniforms, renderer: THREE.WebGLRenderer, kind: Paving): void {
  const lighting = '#include <lights_physical_fragment>';
  const combine = '#include <transmission_fragment>';
  if (!shader.fragmentShader.includes(lighting) || !shader.fragmentShader.includes(combine)) throw new Error('Wet pavement lighting anchor changed.');
  const street = kind === 'asphalt' ? StreetMirror.pavement(renderer) : undefined;
  shader.uniforms.townPavementWet = wetness;
  const finish = kind === 'asphalt' ? asphalt : dampFinish(kind);
  shader.fragmentShader = 'uniform float townPavementWet;\n' + shader.fragmentShader.replace(lighting, finish+'\n'+lighting);
  if (street) {
    Object.assign(shader.uniforms,street);
    shader.uniforms.townPavementDusk = twilight;
    shader.fragmentShader = STREET_UNIFORMS+'uniform float townPavementDusk;\n'+shader.fragmentShader;
  }
  // Resolve silhouettes before glare. Working on totalSpecular directly
  // avoids subtracting a bright highlight from already rounded HDR output.
  shader.fragmentShader = shader.fragmentShader.replace(combine,(street ? localReflection : '')+wetHighlights(kind)+combine);
  if (kind === 'asphalt') rippleShader(shader);
}
