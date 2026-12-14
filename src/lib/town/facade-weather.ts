import type { SurfaceKind } from './surface-library';

/**
 * The same projected finish is used by the recorded facades and the inferred
 * building batches. The small fields are authored weathering, never a claim
 * about the condition of any particular property. Distances are in metres
 * along the wall or up the pitch. These fields neither recolor the material
 * object nor require a second family of color and relief textures.
 */
const weatherNoise = `
float facadeHash(vec2 p) {
  vec3 a = fract(p.xyx * vec3(.1031,.1030,.0973));
  a += dot(a, a.yzx + 33.33);
  return fract((a.x+a.y)*a.z);
}
float facadeField(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f *= f*(3.-2.*f);
  return mix(mix(facadeHash(i), facadeHash(i+vec2(1.,0.)), f.x),
             mix(facadeHash(i+vec2(0.,1.)), facadeHash(i+1.), f.x), f.y);
}
`;

const finish: Partial<Record<SurfaceKind, string>> = {
  // Painted boards age as individual lengths. The lip collects fine soil,
  // especially on the shaded side. The 20 courses match the clapboard atlas.
  clapboard: `
float facadeCourse = townLibST.y * 20.;
float facadeBoard = facadeHash(vec2(floor(facadeCourse), floor(townLibUV.x*.19 + floor(facadeCourse)*.381)));
float facadeLap = smoothstep(.68, 1., fract(facadeCourse));
diffuseColor.rgb *= 1. + facadeResolved * ((facadeBoard-.5)*.10 - facadeLap*.11);
`,
  // A little silvering appears on weathered portions of the cedar. Keep its
  // irregular tab breaks in the atlas; no second, perfectly spaced grid.
  cedar: `
float facadeSilver = smoothstep(.5,.9,facadeAge) * (.5+.5*facadeStreak);
float facadeLightness = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(facadeLightness*1.08), .32*facadeSilver);
`,
  // The underlying texture is tinted by the photographed brick. Recover a
  // cooler mortar line so lime joints do not take on the body color as well.
  // The running bond and 9.5 mm joint follow town_material_library/generate.py.
  brick: `
float facadeRow = townLibST.y*30.;
vec2 facadeBond = vec2(townLibST.x*10. + mod(floor(facadeRow),2.)*.5, facadeRow);
vec2 facadeEdge = (.5-abs(fract(facadeBond)-.5))*vec2(.20,.06666667);
float facadeAA = max(.001, .55*townLibFootprint);
float facadeJoint = 1.-smoothstep(.00475-facadeAA,.00475+facadeAA,min(facadeEdge.x,facadeEdge.y));
float facadeFire = facadeHash(floor(facadeBond));
diffuseColor.rgb *= 1.+(facadeFire-.5)*.23*facadeResolved;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.40,.367,.314)*(.88+.2*facadeAge), .69*facadeJoint*facadeResolved);
`,
  // Rain drains perpendicular to a shingle course. Narrow dark runs follow
  // the fall line while the roof's broad tone still comes from its owner.
  shingles: `
float facadeRun = smoothstep(.48,.91,facadeStreak) * (.3 + .7*facadeAge);
diffuseColor.rgb *= mix(vec3(1.),vec3(.70,.74,.72),facadeRun*facadeShade);
`,
};

/** Apply only to a material that has installed its library projection. */
export function applyFacadeWeather(shader: { fragmentShader: string }, family: SurfaceKind): void {
  const detail = finish[family];
  if (!detail) return;
  const anchor = '#include <color_fragment>';
  if (!shader.fragmentShader.includes(anchor)) throw new Error('Missing building color stage.');
  shader.fragmentShader = weatherNoise + shader.fragmentShader.replace(anchor, `
${anchor}
// The coarser field outlives individual courses and fades before the skyline.
// The view footprint is precomputed, so the branch has no implicit derivatives.
float facadeFade = 1.-smoothstep(.075,.32,townLibFootprint);
if (facadeFade > 0.) {
  vec3 facadeBase = diffuseColor.rgb;
  float facadeShade = .55+.45*max(0., townLibFace.z*-1.);
  float facadeAge = facadeField(townLibUV * vec2(.36,.27));
  float facadeStreak = facadeField(townLibUV * vec2(4.7,.60) + vec2(facadeAge*.62,4.9));
  float facadeResolved = 1.-smoothstep(.009,.046,townLibFootprint);
  ${detail}
  float facadeRain = smoothstep(.52,.96,facadeStreak)*facadeAge*facadeShade;
  diffuseColor.rgb *= (1.+(facadeAge-.5)*.13) * mix(vec3(1.),vec3(.83,.86,.84),facadeRain);
  diffuseColor.rgb = mix(facadeBase,diffuseColor.rgb,facadeFade);
}
`);
}
