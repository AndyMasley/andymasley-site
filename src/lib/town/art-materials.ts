import * as THREE from 'three';
import { installWetStreet } from './wet-street';
import { installRoadLights } from './weather';
import { applyFacadeWeather } from './facade-weather';
import { BARK_FINISH_GLSL } from './vegetation-finish';
import { applySiteArtMaterial, removeSiteArtMaterial } from './site-surface-finish';
import { mineralFragment, MINERAL_ROUGHNESS } from './mineral-finish';
import { surfaceSet, surfaceUniforms, surfaceDeclarations, surfaceSampling, SURFACE_NORMAL, SURFACE_ROUGHNESS, SURFACE_OCCLUSION, type SurfaceKind, type ProjectionMode } from './surface-library';
import { OPENING_ATTRIBUTE, GLASS_NORMAL_GLSL, WINDOW_INTERIOR_GLSL, DOOR_PANEL_GLSL, DOOR_PANEL_NORMAL } from './opening-detail';
import { ROAD_LANE_ATTRIBUTE, ROAD_PAINT_GLSL, ROAD_WEAR_GLSL, WALK_WEAR_GLSL } from './road-wear';

type ArtKind = 'siding' | 'roof' | 'flat-roof' | 'brick' | 'trim' | 'glass' | 'door' | 'foundation' | 'concrete' | 'granite' | 'asphalt' | 'shoulder' | 'road-paint' | 'leaf' | 'far-leaf' | 'bark' | 'car-paint' | 'car-glass' | 'rubber' | 'water';

/** Library-textured families: which authored set, how it is projected, and
 * how strongly its relief, roughness and cavity occlusion apply. */
type LibraryUse = { set: SurfaceKind; mode: ProjectionMode; normal: number; roughness: number; occlusion: number };
const LIBRARY: Partial<Record<ArtKind, LibraryUse>> = {
  siding: { set: 'clapboard', mode: 'wall', normal: 1.0, roughness: 1.0, occlusion: 0.85 },
  roof: { set: 'shingles', mode: 'roof', normal: 1.0, roughness: 1.0, occlusion: 0.8 },
  'flat-roof': { set: 'asphalt', mode: 'auto', normal: 0.8, roughness: 0.8, occlusion: 0.6 },
  asphalt: { set: 'asphalt', mode: 'auto', normal: 1.0, roughness: 0.75, occlusion: 0.7 },
  concrete: { set: 'concrete', mode: 'auto', normal: 1.0, roughness: 0.7, occlusion: 0.6 },
  granite: { set: 'granite', mode: 'auto', normal: 1.0, roughness: 0.8, occlusion: 0.6 },
  foundation: { set: 'foundation', mode: 'auto', normal: 1.0, roughness: 0.8, occlusion: 0.7 },
  brick: { set: 'brick', mode: 'wall', normal: 1.0, roughness: 0.9, occlusion: 0.8 },
};

/** Stable relative tone of each asphalt family against the ordinary drive surface. */
function asphaltFamily(name: string): number {
  if (name === 'Finished parking | asphalt') return 1.12;
  if (name === 'Finished street corner | asphalt apron') return 0.86;
  if (name.includes('repair')) return 0.9;
  return 1.0;
}
type Registration = {
  kind: ArtKind;
  color: THREE.Color;
  roughness: number;
  metalness: number;
  envMapIntensity: number;
  flatShading: boolean;
  vertexColors: boolean;
  normalScale: THREE.Vector2;
  compile: THREE.Material['onBeforeCompile'];
  key: THREE.Material['customProgramCacheKey'];
  previousTag: unknown;
  asphaltBase?: number;
};
const registrations = new WeakMap<THREE.MeshStandardMaterial, Registration>();

// Only inferred surfaces and modeled transport/vegetation are recolored.
// Photo, Town Hall and Reference materials retain their authored colors/maps.
const kinds: Record<string, ArtKind> = {
  'V2 inferred | siding': 'siding', 'V2 inferred | roof': 'roof', 'V2 inferred | flat_roof': 'flat-roof',
  'V2 inferred | brick': 'brick', 'V2 inferred | trim': 'trim', 'V2 inferred | glass': 'glass', 'V2 inferred | door': 'door',
  'V2 inferred | foundation': 'foundation', 'V2 inferred | concrete_wall': 'foundation',
  'Streetscape | warm sidewalk concrete': 'concrete', 'Streetscape | cool sidewalk concrete': 'concrete',
  'Streetscape | repaired sidewalk concrete': 'concrete', 'Streetscape | granite curb': 'granite',
  'Drive road | asphalt': 'asphalt', 'Drive road | weathered shoulder': 'shoulder',
  'Streetscape | parking apron asphalt': 'asphalt', 'Streetscape | asphalt utility repair': 'asphalt',
  'Finished parking | asphalt': 'asphalt', 'Finished street corner | asphalt apron': 'asphalt',
  'Drive road | warm yellow paint': 'road-paint', 'Drive road | chalk white paint': 'road-paint',
  'Streetscape | inferred crossing paint': 'road-paint', 'Finished road | solid yellow centerline': 'road-paint',
  'Inferred deciduous leaf clusters': 'leaf', 'Canopy | subdued summer green': 'far-leaf',
  'Canopy trunks | schematic bark': 'bark', 'Drive car | deep teal pearl': 'car-paint',
  'Drive car | smoked reflective glass': 'car-glass', 'Drive car | rubber': 'rubber',
  'Parked | spruce': 'car-paint', 'Parked | graphite': 'car-paint', 'Parked | silver': 'car-paint',
  'Parked | warm white': 'car-paint',
  'House dressing | brick chimney': 'brick',
  'House dressing | concrete walk': 'concrete',
  'House dressing | asphalt drive': 'asphalt', 'House dressing | gravel drive': 'shoulder',
  'Mapped water | inferred level and appearance': 'water',
  'Boundary context | water': 'water',
};

// The GLB factors are linear RGB. Palette hexes are intentionally sRGB paint
// choices, converted once by Three rather than interpreted as linear reflectance.
const sidingPalette = [
  { source: [0.4, 0.48, 0.49], paint: '#758c98' },
  { source: [0.53, 0.61, 0.61], paint: '#97a9b2' },
  { source: [0.57, 0.57, 0.49], paint: '#adae96' },
  { source: [0.59, 0.58, 0.53], paint: '#bab5a4' },
  { source: [0.66, 0.68, 0.64], paint: '#a0ad96' },
  { source: [0.67, 0.65, 0.59], paint: '#c9bea4' },
  { source: [0.67, 0.65, 0.6], paint: '#d3cab6' },
];

function sidingColor(source: THREE.Color): string {
  let nearest = sidingPalette[0], distance = Infinity;
  for (const choice of sidingPalette) {
    const d = (source.r - choice.source[0]) ** 2 + (source.g - choice.source[1]) ** 2 + (source.b - choice.source[2]) ** 2;
    if (d < distance) { nearest = choice; distance = d; }
  }
  return nearest.paint;
}

const functions = `
varying vec3 vTownArtWorld;
varying vec3 vTownArtNormal;
uniform float townArtTime;
float townArtHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float townArtNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(townArtHash(i),townArtHash(i+vec2(1.0,0.0)),f.x),
             mix(townArtHash(i+vec2(0.0,1.0)),townArtHash(i+vec2(1.0)),f.x),f.y);
}
`;

// Bark is mapped in world space from each face's orientation, about a metre
// per repeat and a little longer up the trunk. Trunks and skeleton branches
// then share one bark scale whatever their UVs or instance stretch, and a
// round trunk has no texture seam.
const BARK_START = `
#ifdef USE_MAP
vec3 townBarkAxes = pow(abs(normalize(vTownArtNormal)), vec3(6.0));
townBarkAxes /= max(dot(townBarkAxes, vec3(1.0)), 1e-4);
vec2 townBarkScale = vec2(1.0/0.95, 1.0/1.3);
vec4 sampledDiffuseColor = texture2D(map, vTownArtWorld.zy*townBarkScale)*townBarkAxes.x
  + texture2D(map, vTownArtWorld.xz*townBarkScale.x)*townBarkAxes.y
  + texture2D(map, vTownArtWorld.xy*townBarkScale)*townBarkAxes.z;
diffuseColor *= sampledDiffuseColor;
#endif
float townArtHeight = 0.0;
float townArtDistance = length(cameraPosition - vTownArtWorld);
float townArtFootprint = max(length(dFdx(vTownArtWorld)),length(dFdy(vTownArtWorld)));
float townArtClose = (1.0-smoothstep(35.0,100.0,townArtDistance)) * (1.0-smoothstep(0.02,0.10,townArtFootprint));
`;

const ART_START = `
#include <map_fragment>
float townArtHeight = 0.0;
float townArtDistance = length(cameraPosition - vTownArtWorld);
float townArtFootprint = max(length(dFdx(vTownArtWorld)),length(dFdy(vTownArtWorld)));
float townArtClose = (1.0-smoothstep(35.0,100.0,townArtDistance)) * (1.0-smoothstep(0.02,0.10,townArtFootprint));
`;

/** Library-textured treatment. Paint and family colours stay the material's;
 * the authored set supplies boards, shingles, stone, sand and cavities. */
function libraryMapTreatment(kind: ArtKind, use: LibraryUse, name: string, asphaltBase: number): string {
  const start = ART_START + surfaceSampling(use.mode);
  if (kind === 'siding') return start + `
float townPaintAge = townArtNoise(vTownArtWorld.xz*0.16 + vec2(vTownArtWorld.y*0.08));
diffuseColor.rgb *= mix(0.955,1.03,townPaintAge) * townLibAlb;
`;
  if (kind === 'roof') return start + `
// Roofs differ in age and blend: a slow field of tens of metres varies the
// granule tone, and slopes facing the afternoon sun are a little bleached.
float townRoofChoice = townArtNoise(vTownArtWorld.xz*0.031);
vec3 townRoofTint = mix(vec3(0.94,0.96,0.99), vec3(1.42,1.33,1.20), smoothstep(0.25,0.9,townRoofChoice));
townRoofTint *= 1.0 + 0.14*clamp(dot(townLibFace, normalize(vec3(-0.62,0.45,0.64))), 0.0, 1.0);
// Weathered patches and faint streaks that run down the slope.
float townRoofStreak = townArtNoise(vec2(dot(vTownArtWorld, townLibT)*1.9, dot(vTownArtWorld, townLibB)*0.18));
townRoofTint *= mix(0.9, 1.06, townRoofStreak) * mix(0.93,1.05,townArtNoise(vTownArtWorld.xz*0.45));
diffuseColor.rgb = townLibAlb * townRoofTint;
`;
  if (kind === 'flat-roof') return start + `
diffuseColor.rgb *= townLibAlb / max(vec3(0.02), townLibMean) * mix(0.9,1.08,townArtNoise(vTownArtWorld.xz*0.21));
`;
  if (kind === 'brick') return start + `
// Running-bond courses relative to the painted brick colour; walls differ a little in firing.
diffuseColor.rgb *= townLibAlb / max(vec3(0.02), townLibMean) * mix(0.95,1.05,townArtNoise(vTownArtWorld.xz*0.31+vec2(vTownArtWorld.y*0.29)));
`;
  // Later family colour changes (inventory clones) scale the material colour;
  // keep them relative to the tone this module assigned. The neutralization
  // lines are shared anchors for the inventory and Main Street finishes.
  if (kind === 'asphalt') return start + `
// Individual stones resolve only within a few metres; beyond that their
// speckle is averaged toward the mean so the surface does not shimmer.
townLibAlb = mix(townLibAlb, townLibMean, smoothstep(0.003, 0.02, townArtFootprint) * 0.45);
// Broad patches of different paving age and repair, tens of metres across.
townLibAlb *= mix(0.93, 1.07, townArtNoise(vTownArtWorld.xz * 0.045 + vec2(3.7, 1.9)));
diffuseColor.rgb = townLibAlb * ${asphaltFamily(name).toFixed(3)} * (diffuse / ${Math.max(0.005, asphaltBase).toFixed(5)});
float townAsphaltValue = dot(diffuseColor.rgb,vec3(0.2126,0.7152,0.0722));
diffuseColor.rgb = mix(diffuseColor.rgb,vec3(townAsphaltValue)*vec3(0.94,1.0,1.07),0.96);
` + mineralFragment('asphalt') + ROAD_WEAR_GLSL;
  return start + `
diffuseColor.rgb *= townLibAlb / max(vec3(0.02), townLibMean);
` + mineralFragment(kind as 'concrete' | 'granite' | 'foundation') + (kind === 'concrete' ? WALK_WEAR_GLSL : '');
}

const LIBRARY_MINERAL_ROUGHNESS = `
#include <roughnessmap_fragment>
roughnessFactor = clamp(mix(roughnessFactor, townLibOrmS.g, townLibRoughnessWeight) + townMineralRoughness, 0.62, 1.0);
`;

/** Asphalt adds the lane wear (polished wheel paths, sealant) to the mineral roughness. */
const LIBRARY_ASPHALT_ROUGHNESS = `
#include <roughnessmap_fragment>
roughnessFactor = clamp(mix(roughnessFactor, townLibOrmS.g, townLibRoughnessWeight) + townMineralRoughness + townRoadWearRough, 0.55, 1.0);
`;

function mapTreatment(kind: ArtKind): string {
  const start = ART_START;
  if (kind === 'water') return start + `
// Small wind ripples perturb shading only: the mapped shoreline and water level
// remain intact. World coordinates keep the phase continuous across tile edges.
vec2 townWaterP = vTownArtWorld.xz;
float townWaterFine = 1.0-smoothstep(0.035,0.12,townArtFootprint);
float townWaterMid = 1.0-smoothstep(0.12,0.50,townArtFootprint);
// Slowly varying wind domains break the former three perfectly periodic bands.
// Lower slopes and pixel-footprint fading avoid a standing moiré pattern.
vec2 townWaterWind = townWaterP + 2.8*vec2(townArtNoise(townWaterP*.071),townArtNoise(townWaterP*.067+vec2(17.3,41.7)));
float townWaterStrength = mix(.72,1.08,townArtNoise(townWaterP*.11+vec2(3.1,9.7)));
townArtHeight = (sin(dot(townWaterWind,vec2(1.71,2.23))-townArtTime*.71)*.006
 +sin(dot(townWaterWind,vec2(-2.63,1.43))+townArtTime*.83)*.0035
 +(sin(dot(townWaterWind,vec2(7.31,2.17))-townArtTime*1.17)*.0013
 +sin(dot(townWaterWind,vec2(-3.97,8.73))+townArtTime*1.41)*.0008)*townWaterMid
 +sin(dot(townWaterWind,vec2(19.73,11.31))-townArtTime*1.83)*.00025*townWaterFine)*townWaterStrength;
diffuseColor.rgb *= mix(0.96,1.04,townArtNoise(townWaterP*0.06));
`;
  if (kind === 'siding') return start + `
float townPaintAge = townArtNoise(vTownArtWorld.xz*0.16 + vec2(vTownArtWorld.y*0.08));
diffuseColor.rgb *= mix(0.95,1.035,townPaintAge);
// Painted clapboard is a sequence of lapped boards, not a large flat paint chip.
// Height is in world metres, so adjacent primitives and tile LODs keep the same scale.
float townBoard = fract(vTownArtWorld.y / 0.145);
float townBoardAA = max(fwidth(vTownArtWorld.y / 0.145),0.015);
float townBoardSeam = 1.0-smoothstep(0.03,0.03+townBoardAA,townBoard);
float townBoardDetail = 1.0-smoothstep(0.03,0.16,townArtFootprint);
diffuseColor.rgb *= 1.0-townBoardSeam*0.17*townBoardDetail;
townArtHeight = townBoard*0.0035*townBoardDetail;
`;
  if (kind === 'door') return start + DOOR_PANEL_GLSL;
  if (kind === 'roof' || kind === 'flat-roof') return start + `
float townRoofChoice = townArtNoise(vTownArtWorld.xz*0.035);
// Roof UV families differ across reconstructed and retained sources.
// Continuous world-space weathering avoids assuming a common local origin.
diffuseColor.rgb *= mix(vec3(0.83,0.85,0.84),vec3(1.12,1.09,1.035),townRoofChoice);
diffuseColor.rgb *= mix(0.96,1.04,townArtNoise(vTownArtWorld.xz*0.70));
// Asphalt-shingle courses (about 14 cm exposure) read as fine horizontal lines
// on pitched roofs near the road and fade out before they can alias.
float townCourse = fract(vTownArtWorld.y / 0.14 + townArtNoise(vTownArtWorld.xz*0.9)*0.25);
float townCourseAA = max(fwidth(vTownArtWorld.y / 0.14), 0.02);
float townCourseDetail = (1.0-smoothstep(0.02,0.09,townArtFootprint)) * (1.0-smoothstep(0.0,0.05,townCourseAA-0.05));
float townCourseLine = 1.0-smoothstep(0.0,0.08+townCourseAA,townCourse);
float townTab = townArtNoise(vec2(floor(vTownArtWorld.y/0.14)*3.1, (vTownArtWorld.x+vTownArtWorld.z)*3.2));
diffuseColor.rgb *= 1.0 - townCourseDetail*(townCourseLine*0.22 + (townTab-0.5)*0.08);
townArtHeight = -townCourseLine*0.004*townCourseDetail;
`;
  if (kind === 'road-paint') return start + ROAD_PAINT_GLSL;
  if (kind === 'asphalt' || kind === 'concrete' || kind === 'granite' || kind === 'foundation' || kind === 'shoulder') return start + (kind === 'asphalt' ? `
// map_fragment already supplies linear reflectance. Keep its aggregate luminance,
// remove the brown source cast, and give asphalt a restrained cool mineral tone.
float townAsphaltValue = dot(diffuseColor.rgb,vec3(0.2126,0.7152,0.0722));
diffuseColor.rgb = mix(diffuseColor.rgb,vec3(townAsphaltValue)*vec3(0.94,1.0,1.07),0.96);
` : '') + mineralFragment(kind) + (kind === 'asphalt' ? ROAD_WEAR_GLSL : kind === 'concrete' ? WALK_WEAR_GLSL : '');
  if (kind === 'bark') return BARK_START + BARK_FINISH_GLSL;
  if (kind === 'leaf') return start + `
#ifdef USE_MAP
// The authored PNG stores blue gray RGB under the transparent texels.
// As the card minifies this bleeds into the edge of every leaf, eventually
// tinting entire boughs gray. Isolate the spill in the filtered sample.
// Preserve the alpha contour, real gaps, dark twig veins and fully opaque tips.
float townLeafSpill = (1.0 - sampledDiffuseColor.a) * 1.55;
diffuseColor.b -= max(0.0, diffuseColor.b - diffuseColor.g*.27) * min(1.0,townLeafSpill);
#endif
`;
  if (kind === 'far-leaf') return start + `
// Sparse distant hulls represent groups of leaves, not polished green solids.
// Both fields live in metres, remain still, and filter out before subpixel size.
vec2 townCrownP = vTownArtWorld.xz + vec2(vTownArtWorld.y*.71,vTownArtWorld.y*.39);
float townCrownCoarse = townArtNoise(townCrownP*.77);
// Rotate the finer sprays across the larger branches to break the
// repeated diagonal projection on the shaded side of a dense tree line.
float townCrownFine = townArtNoise(townCrownP*2.6 + vec2(23.7,8.1) - vTownArtWorld.y*vec2(2.7,2.4));
float townCrownResolved = 1.0-smoothstep(.12,.48,townArtFootprint);
float townCrownMass = mix(townCrownCoarse,townCrownFine,.32*townCrownResolved);
diffuseColor.rgb *= mix(vec3(.57,.67,.67),vec3(1.36,1.31,1.03),smoothstep(.18,.82,townCrownMass));
townArtHeight = (townCrownCoarse-.5)*.20*(1.0-smoothstep(.3,.9,townArtFootprint))
  +(townCrownFine-.5)*.045*townCrownResolved;
`;
  if (kind === 'brick') return start + `
diffuseColor.rgb *= mix(0.96,1.04,townArtNoise(vTownArtWorld.xz*0.31+vec2(vTownArtWorld.y*0.29)));
`;
  return start;
}

const mineralNormal = `
#include <normal_fragment_maps>
// Small height perturbations use metre-scale derivatives and fade before aliasing.
vec3 townArtDx = dFdx(-vViewPosition), townArtDy = dFdy(-vViewPosition);
vec3 townArtR1 = cross(townArtDy,normal), townArtR2 = cross(normal,townArtDx);
float townArtDet = dot(townArtDx,townArtR1);
vec2 townArtHeightGradient = vec2(dFdx(townArtHeight),dFdy(townArtHeight));
if (abs(townArtDet)>0.0000000001) {
  vec3 townArtGradient = sign(townArtDet)*(townArtHeightGradient.x*townArtR1+townArtHeightGradient.y*townArtR2);
  normal = normalize(abs(townArtDet)*normal-townArtGradient);
}
`;

function finishTreatment(kind: ArtKind): string {
  if (kind === 'far-leaf') return `
// Trim only the outer bough fringe into a continuous, irregular silhouette.
// Removing the view-depth component measures projected pixel size: the old
// surface derivative grew at grazing angles and disabled detail at the rim.
vec3 townCrownView = normalize(vViewPosition);
float townCrownRim = abs(dot(nonPerturbedNormal,townCrownView));
float townCrownPixel = max(length(cross(dFdx(vViewPosition),townCrownView)),length(cross(dFdy(vViewPosition),townCrownView)));
float townCrownFringe = 1.0-smoothstep(.18,.65,townCrownPixel);
float townCrownEdge = (.05+.33*(1.0-townCrownCoarse)+.06*(1.0-townCrownFine)*townCrownResolved)*townCrownFringe;
// Keep the entire central crown opaque. Still world-space noise and gradual
// filtering avoid animated stipple, broad holes, or disappearing distant trees.
if(townCrownRim<.46 && townCrownRim<townCrownEdge) discard;
#include <opaque_fragment>
`;
  if (kind === 'glass') return WINDOW_INTERIOR_GLSL + `
#include <opaque_fragment>
`;
  return '#include <opaque_fragment>';
}

// The scene has one directional sun. Reuse its already shadowed incident
// color after lighting evaluation; no second shadow lookup or ambient glow.
// Atlas/vertex colors still darken dense boughs, and far hulls get only a rim.
function leafTransmission(kind: ArtKind): string {
  return `
#include <lights_fragment_end>
#if NUM_DIR_LIGHTS == 1
float townLeafForward = pow(max(0.0,dot(geometryViewDir,-directLight.direction)),3.0);
float townLeafThrough = max(0.0,dot(-normal,directLight.direction));
${kind === 'leaf' ? `
// A leaf transmits some sunlight across its full reverse hemisphere.
// The stronger forward lobe below remains for looking into the sun.
// Sun shadow is already in directLight.color, so this cannot brighten
// a fully shaded leaf or require a second tree shadow pass.
vec3 townLeafSun = diffuseColor.rgb * min(directLight.color,vec3(6.0));
reflectedLight.directDiffuse += townLeafSun * vec3(.082,.092,.039)
  * townLeafThrough * (1.0-.72*townLeafForward);
` : ''}
reflectedLight.directDiffuse += diffuseColor.rgb * min(directLight.color,vec3(6.0))
  * townLeafForward * townLeafThrough * ${kind === 'leaf' ? '.22' : '.04*(1.0-abs(dot(normal,geometryViewDir)))'};
#endif
`;
}

// A light summer breeze for near crowns: a slow sway that grows toward the crown
// top plus a small per-card flutter, in the prototype's local units (instances
// scale it to roughly 5-12 cm). The phase comes from each tree's position, so
// neighbours never move in lockstep. The art clock only advances while driving
// with standard motion, so paused and reduced-motion views stay still. Shadow
// maps keep the rest pose; the offset is far smaller than their texels' blur.
const LEAF_SWAY = `
#include <begin_vertex>
#ifdef USE_INSTANCING
vec3 townSwayOrigin = (modelMatrix * instanceMatrix[3]).xyz;
#else
vec3 townSwayOrigin = modelMatrix[3].xyz;
#endif
// Crown crests pick up yellow green light while inner branches stay
// cooler. Tint once per vertex on the existing instanced color channel.
// Fixed crown coordinates keep the gradient attached in a breeze.
#ifdef USE_COLOR
  float townLeafHeight = smoothstep(-.34,.98,position.y);
  vColor.rgb *= mix(vec3(.78,.88,1.02),vec3(1.22,1.31,.96),townLeafHeight);
#endif
float townSwayPhase = townArtTime * 1.1 + dot(townSwayOrigin.xz, vec2(0.37, 0.23));
float townSwayReach = clamp(transformed.y + 0.45, 0.0, 1.5);
transformed.x += (sin(townSwayPhase + transformed.y * 1.7) * 0.011 + sin(townSwayPhase * 2.3 + 1.7) * 0.004) * townSwayReach;
transformed.z += cos(townSwayPhase * 0.87 + transformed.x * 1.9) * 0.009 * townSwayReach;
transformed += sin(townArtTime * 5.3 + dot(position, vec3(13.1, 7.7, 11.3))) * 0.0035 * normal;
`;

/** Modify one newly pooled material; repeated registration is a no-op. */
export function applyArtMaterial(material: THREE.MeshStandardMaterial, clock: { value: number } = { value: 0 }): void {
  if (!material.isMeshStandardMaterial || registrations.has(material)) return;
  if (applySiteArtMaterial(material)) return;
  const kind = kinds[material.name];
  if (!kind) return;
  const state: Registration = {
    kind, color: material.color.clone(), roughness: material.roughness, metalness: material.metalness,
    envMapIntensity: material.envMapIntensity, flatShading: material.flatShading, vertexColors: material.vertexColors, normalScale: material.normalScale.clone(),
    compile: material.onBeforeCompile, key: material.customProgramCacheKey, previousTag: material.userData.townArt,
  };
  const previousKey = state.key.call(material);
  registrations.set(material, state);
  if (kind === 'siding') { material.color.set(sidingColor(state.color)); material.roughness = 0.84; }
  if (kind === 'roof') { material.color.set('#595c61'); material.roughness = 0.90; }
  if (kind === 'flat-roof') { material.color.set('#4f5254'); material.roughness = 0.92; }
  if (kind === 'door') { material.roughness = 0.62; }
  if (kind === 'glass' || kind === 'door') {
    // Opening coordinates come from opening-detail.ts; glass without them
    // (other LODs or sources) must read zeros, never another program's value.
    (material as THREE.MeshStandardMaterial & { defaultAttributeValues?: Record<string, number[]> }).defaultAttributeValues = { [OPENING_ATTRIBUTE]: [0, 0, 0, 0] };
  }
  if (kind === 'trim') { material.color.set('#e9e7de'); material.roughness = 0.74; }
  if (kind === 'foundation') { material.color.set('#97968a'); material.roughness = 0.94; }
  if (kind === 'brick') { material.roughness = 0.9; material.normalScale.multiplyScalar(0.55); }
  if (kind === 'concrete') (material as THREE.MeshStandardMaterial & { defaultAttributeValues?: Record<string, number[]> }).defaultAttributeValues = { [ROAD_LANE_ATTRIBUTE]: [0, 0, 0, 0] };
  if (kind === 'concrete' || kind === 'granite') {
    material.color.set(kind === 'granite' ? '#98988f' : material.name.includes('repaired') ? '#b1afa5' : material.name.includes('cool') ? '#a6a79d' : '#aba89c');
    material.roughness = 0.97;
    material.flatShading = true;
    material.normalScale.multiplyScalar(0.22);
  }
  if (kind === 'asphalt') {
    // Lane coordinates come from road-wear.ts; other asphalt reads zeros (no wear).
    (material as THREE.MeshStandardMaterial & { defaultAttributeValues?: Record<string, number[]> }).defaultAttributeValues = { [ROAD_LANE_ATTRIBUTE]: [0, 0, 0, 0] };
    if (material.name === 'Finished parking | asphalt') material.color.set('#4c4f49');
    else if (material.name === 'Finished street corner | asphalt apron') material.color.set('#30332f');
    else if (material.map) material.color.setRGB(0.50,0.50,0.50);
    else material.color.set(material.name.includes('repair') ? '#484b48' : '#50534e');
    material.roughness = 0.94;
    material.normalScale.multiplyScalar(0.38);
    state.asphaltBase = material.color.r * 0.2126 + material.color.g * 0.7152 + material.color.b * 0.0722;
  }
  if (kind === 'shoulder') { material.color.set('#868174'); material.roughness = 0.98; }
  if (kind === 'road-paint') { material.roughness=Math.max(.94,material.roughness); }
  if (kind === 'glass') { material.color.set('#2f3f44'); material.roughness = 0.12; material.metalness = 0; material.envMapIntensity = 0.6; }
  if (kind === 'leaf') { material.roughness = 0.88; material.envMapIntensity = 0.12; }
  if (kind === 'far-leaf') { material.color.set('#576d43'); material.roughness = 0.95; material.vertexColors = true; }
  if (kind === 'bark') {
    // The pinned trunk already has a bark atlas. Retain its source factor so
    // the gray-brown interpretation does not darken its reflectance twice.
    if (!material.map) material.color.set('#776f61');
    material.roughness = 0.96;
  }
  if (kind === 'car-paint') { material.roughness = 0.22; material.metalness = 0.38; material.envMapIntensity = 0.35; }
  if (kind === 'car-glass') { material.roughness = 0.11; material.metalness = 0.35; material.envMapIntensity = 0.40; }
  if (kind === 'rubber') { material.roughness = 0.93; material.metalness = 0; }
  if (kind === 'water') {
    // VC-0382–0393: blue open water and broken sky reflection. This is an
    // absorption/roughness interpretation, not a depth or water-quality map.
    // Lower diffuse reflectance keeps the bright summer fill from making the
    // lake an opaque pale-gray sheet; dielectric sky reflection stays intact.
    material.color.set('#153f50'); material.roughness = 0.22;
    material.metalness = 0; material.envMapIntensity = 0.85;
  }
  material.userData.townArt = { version: 2, kind, sourceColor: state.color.toArray(), appearance: 'Inferred late-summer material treatment; geometry, original maps and UVs retained.' };
  material.onBeforeCompile = (shader, renderer) => {
    state.compile.call(material, shader, renderer);
    shader.uniforms.townArtTime = clock;
    if (!shader.vertexShader.includes('#include <project_vertex>') || !shader.fragmentShader.includes('#include <map_fragment>') || !shader.fragmentShader.includes('#include <opaque_fragment>')) throw new Error('Town art material shader anchors changed.');
    const use = LIBRARY[kind], set = use ? surfaceSet(use.set) : undefined;
    const opening = kind === 'glass' || kind === 'door';
    const lanes = kind === 'asphalt' || kind === 'concrete';
    shader.vertexShader = `varying vec3 vTownArtWorld;\nvarying vec3 vTownArtNormal;\n${opening ? `attribute vec4 ${OPENING_ATTRIBUTE};\nvarying vec4 vTownOpening;\n` : ''}${lanes ? `attribute vec4 ${ROAD_LANE_ATTRIBUTE};\nvarying vec4 vTownRoadLane;\n` : ''}${shader.vertexShader}`.replace('#include <project_vertex>', `
#include <project_vertex>
vec4 townArtPosition = vec4(transformed,1.0);
#ifdef USE_INSTANCING
townArtPosition = instanceMatrix * townArtPosition;
#endif
vTownArtWorld = (modelMatrix * townArtPosition).xyz;
vTownArtNormal = inverseTransformDirection(transformedNormal, viewMatrix);
${opening ? `vTownOpening = ${OPENING_ATTRIBUTE};` : ''}
${lanes ? `vTownRoadLane = ${ROAD_LANE_ATTRIBUTE};` : ''}
`);
    if (kind === 'leaf') {
      if (!shader.vertexShader.includes('#include <begin_vertex>')) throw new Error('Town leaf sway shader anchor changed.');
      shader.vertexShader = `uniform float townArtTime;\n${shader.vertexShader}`.replace('#include <begin_vertex>', LEAF_SWAY);
    }
    const map = use && set ? libraryMapTreatment(kind, use, material.name, state.asphaltBase ?? 0.5) : mapTreatment(kind);
    shader.fragmentShader = functions + (opening ? 'varying vec4 vTownOpening;\n' : '') + (lanes ? 'varying vec4 vTownRoadLane;\n' : '') + (use && set ? surfaceDeclarations(!!set.normal) : '')
      + shader.fragmentShader.replace('#include <map_fragment>', map).replace('#include <opaque_fragment>', finishTreatment(kind));
    if (['siding','roof','flat-roof','asphalt','concrete','granite','foundation','shoulder','water','bark','far-leaf'].includes(kind)) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', mineralNormal);
    if (kind === 'leaf' || kind === 'far-leaf') {
      if (!shader.fragmentShader.includes('#include <lights_fragment_end>')) throw new Error('Town leaf lighting shader anchor changed.');
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', leafTransmission(kind));
    }
    if (kind === 'glass') shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', GLASS_NORMAL_GLSL);
    if (kind === 'door') shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', DOOR_PANEL_NORMAL);
    if (use && set) {
      applyFacadeWeather(shader, use.set);
      Object.assign(shader.uniforms, surfaceUniforms(set, use.normal, use.roughness, use.occlusion));
      if (!shader.fragmentShader.includes('#include <aomap_fragment>') || !shader.fragmentShader.includes('#include <roughnessmap_fragment>')) throw new Error('Town surface library shader anchors changed.');
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', SURFACE_NORMAL)
        .replace('#include <aomap_fragment>', SURFACE_OCCLUSION)
        .replace('#include <roughnessmap_fragment>', kind === 'asphalt' ? LIBRARY_ASPHALT_ROUGHNESS : ['concrete','granite','foundation'].includes(kind) ? LIBRARY_MINERAL_ROUGHNESS : SURFACE_ROUGHNESS);
    } else if (['asphalt','concrete','granite','foundation','shoulder'].includes(kind)) {
      if (!shader.fragmentShader.includes('#include <roughnessmap_fragment>')) throw new Error('Town mineral roughness shader anchor changed.');
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', kind === 'asphalt' ? MINERAL_ROUGHNESS + 'roughnessFactor = clamp(roughnessFactor + townRoadWearRough, 0.8, 1.0);\n' : MINERAL_ROUGHNESS);
    }
    if (kind === 'water') {
      if (!shader.fragmentShader.includes('#include <roughnessmap_fragment>')) throw new Error('Town water roughness shader anchor changed.');
      // Reuse the already evaluated wind field. Changing roughness gently
      // breaks the broad sky highlight without another sample, texture, render
      // pass or an invented reflection of a particular shoreline building.
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + (townWaterStrength - .90)*.12, .18, .27);
`);
    }
    if (kind === 'asphalt') {
      if (!shader.vertexShader.includes('#include <uv_vertex>')) throw new Error('Town pavement UV shader anchor changed.');
      // Native asphalt repeats at 2.08 m; display its existing atlas at 1.30 m.
      // Shared texture transforms and source UV attributes stay untouched.
      shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_MAP
vMapUv *= 1.6;
#endif
#ifdef USE_NORMALMAP
vNormalMapUv *= 1.6;
#endif`);
    }
    if (kind === 'asphalt' || kind === 'concrete' || kind === 'granite' || kind === 'road-paint' || kind === 'shoulder') {
      const loose = kind === 'asphalt' && [1,2].includes(material.userData.townRoadSurfaceType);
      installWetStreet(shader, renderer, loose ? 'shoulder' : kind);
      installRoadLights(shader);
    }
  };
  material.customProgramCacheKey = () => {
    const use = LIBRARY[kind], set = use ? surfaceSet(use.set) : undefined;
    const library = use ? `|surface-library-v1:${set ? set.normal ? 'detail' : 'albedo' : 'off'}` : '';
    return `${previousKey}|webster-art-material-v2:${kind}${kind==='water'?'|summer-water-optics-v2':kind==='bark'?'|regional-bark-v2|world-bark-v1':kind==='glass'?'|interior-rooms-v2':kind==='door'?'|panel-door-v1':kind==='leaf'?'|sunlit-foliage-v1':kind==='far-leaf'?'|layered-far-foliage-v2|sunlit-foliage-v1':kind==='roof'?'|shingle-courses-v1':kind==='asphalt'?'|paving-fields-v2|lane-wear-v1':''}${['asphalt','concrete','granite','foundation','shoulder'].includes(kind)?'|mineral-families-v2':''}${kind==='concrete'?'|walk-joints-v1':''}${library}`;
  };
  material.addEventListener('dispose', onMaterialDispose);
  material.needsUpdate = true;
}

function onMaterialDispose(event: THREE.Event<'dispose', THREE.MeshStandardMaterial>): void {
  const material = event.target;
  if (material) { registrations.delete(material); material.removeEventListener('dispose', onMaterialDispose); }
}

/** Restore this module's changes without disposing shared maps or materials. */
export function removeArtMaterial(material: THREE.MeshStandardMaterial): void {
  removeSiteArtMaterial(material);
  const state = registrations.get(material);
  if (!state) return;
  material.color.copy(state.color); material.roughness = state.roughness; material.metalness = state.metalness;
  material.envMapIntensity = state.envMapIntensity; material.flatShading = state.flatShading; material.normalScale.copy(state.normalScale);
  material.vertexColors = state.vertexColors;
  material.onBeforeCompile = state.compile; material.customProgramCacheKey = state.key;
  if (state.previousTag === undefined) delete material.userData.townArt; else material.userData.townArt = state.previousTag;
  material.removeEventListener('dispose', onMaterialDispose); registrations.delete(material); material.needsUpdate = true;
}

// Muted olive, cool maple greens and blue green evergreens overlap in
// August. These are color variations only, independent of species inference.
const treePalette = [
  [1.09,1.04,.88], [.87,1.035,1.055], [.97,.945,1.11], [1.12,1.005,.86],
  [.945,1.10,.90], [.86,.98,1.08], [1.05,1.09,.985], [.94,.90,.91],
];

/** Linear multiplicative crown color, stable across tile loads and near/far LODs. */
export function treeArtColor(x: number, z: number, target: THREE.Color): THREE.Color {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return target.setRGB(1,1,1);
  let seed = (Math.imul(Math.round(x*10)^0x45d9f3b,0x27d4eb2d)^Math.imul(Math.round(z*10)^0x119de1f3,0x85ebca6b))>>>0;
  seed = Math.imul(seed^(seed>>>16),0x45d9f3b)>>>0;
  const color = treePalette[seed%treePalette.length], light = 0.94+((seed>>>8)/0xffffff)*0.12;
  return target.setRGB(color[0]*light,color[1]*light,color[2]*light);
}
