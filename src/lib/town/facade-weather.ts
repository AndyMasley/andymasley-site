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
float facadeSpan = townLibUV.x*.19 + facadeHash(vec2(floor(facadeCourse),.413));
float facadeBoard = facadeHash(vec2(floor(facadeCourse), floor(facadeSpan)));
float facadeT = fract(facadeCourse);
float facadeLap = smoothstep(.68, 1., facadeT);
float facadeShine = 1.-smoothstep(.025,.18,facadeT);
float facadePlank = 1.-smoothstep(.034,.083,facadePixel.y);
float facadeBleach = smoothstep(.33,.87,facadeAge)*facadeBoard;
// A vertical splice between long boards and a pair of cut ends. Its
// coverage tends to zero as the separation falls below a pixel.
float facadeGap = abs(fract(facadeSpan+.5)-.5)/.19;
float facadeCut = (1.-smoothstep(.001,.005+.48*facadePixel.x,facadeGap))
  * (1.-smoothstep(.006,.041,facadePixel.x));
// A cold pocket below the butt, and a fine sun-facing bevel on the lip.
// Fade on *vertical* pitch so the laps survive oblique views down a street.
diffuseColor.rgb *= 1. + facadePlank * ((facadeBoard-.5)*.15 + facadeShine*.093
     - facadeLap*vec3(.235,.21,.177));
diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.71,.69,.61),.068*facadeBleach*facadePlank);
diffuseColor.rgb *= 1.-.48*facadeCut*facadePlank;
townLibOrmS.g = clamp(townLibOrmS.g + (.095*facadeLap-.036*facadeShine)*facadePlank,.4,1.);
`,
  // A little silvering appears on weathered portions of the cedar. Keep its
  // irregular tab breaks in the atlas; no second, perfectly spaced grid.
  cedar: `
float facadeSilver = smoothstep(.5,.9,facadeAge) * (.5+.5*facadeStreak);
float facadeLightness = dot(diffuseColor.rgb, vec3(.2126,.7152,.0722));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(facadeLightness*1.08), .53*facadeSilver);
float shakePitch = fract(townLibST.y*16.);
float shakeFade = 1.-smoothstep(.037,.099,facadePixel.y);
float shakeShade = smoothstep(.68,1.,shakePitch);
diffuseColor.rgb *= 1.+shakeFade*(.063-shakeShade*vec3(.32,.293,.26));
townLibOrmS.g = mix(townLibOrmS.g,.94,.57*facadeSilver);
`,
  // The underlying texture is tinted by the photographed brick. Recover a
  // cooler mortar line so lime joints do not take on the body color as well.
  // The running bond and 9.5 mm joint follow town_material_library/generate.py.
  brick: `
float facadeRow = townLibST.y*30.;
vec2 facadeBond = vec2(townLibST.x*10. + mod(floor(facadeRow),2.)*.5, facadeRow);
vec2 facadeEdge = (.5-abs(fract(facadeBond)-.5))*vec2(.20,.06666667);
// Integrate the visible length of the joint along each pixel axis.
// When the pixel spans a module the mean mortar coverage takes over.
// This retains the lime tone down a street without flickering stripes.
vec2 facadeRadius = max(vec2(.0006), .5*facadePixel);
vec2 facadeCoverage = clamp((min(facadeEdge+facadeRadius,vec2(.00475))
                  - max(facadeEdge-facadeRadius,vec2(-.00475)))/ (2.*facadeRadius),0.,1.);
vec2 facadeBondFade = 1.-smoothstep(vec2(.07,.025),vec2(.18,.062),facadePixel);
facadeCoverage = mix(vec2(.0475,.1425),facadeCoverage,facadeBondFade);
float facadeJoint = 1.-(1.-facadeCoverage.x)*(1.-facadeCoverage.y);
// Batches of several bricks are fired alike. This spatial variation
// remains legible after individual joints disappear down the block.
float facadeCourseBatch = facadeField(townLibUV*vec2(.91,2.6));
float facadeWash = smoothstep(.51,.88,facadeAge)*smoothstep(.32,.77,facadeStreak);
float facadeFire = facadeHash(floor(facadeBond));
float facadeResolved = facadeBondFade.x*facadeBondFade.y;
float facadeClinker = smoothstep(.88,.975,facadeFire);
float facadeAsh = smoothstep(.61,.93,facadeAge) * (.3+.7*facadeStreak);
vec3 facadeFired = vec3(1.)+(facadeFire-.5)*vec3(.47,.31,.25)
      - facadeClinker*vec3(.46,.34,.24);
diffuseColor.rgb *= mix(vec3(1.),facadeFired,facadeResolved);
diffuseColor.rgb *= 1.+(facadeCourseBatch-.5)*vec3(.298,.227,.194);
diffuseColor.rgb *= mix(vec3(1.),vec3(.78,.754,.719),facadeWash);
vec3 facadeLime = vec3(.38,.35,.302)*(.78+.32*facadeAge+.11*facadeStreak);
// Preserve white painted masonry, where the joint is also painted over.
float facadePaint = smoothstep(.22,.51,dot(facadeBase,vec3(.21,.72,.07)));
diffuseColor.rgb = mix(diffuseColor.rgb,facadeLime,facadeJoint*mix(.61,.12,facadePaint));
diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.36,.326,.292),.082*facadeAsh);
townLibOrmS.g = clamp(townLibOrmS.g + (.5-facadeFire)*.15*facadeResolved + .07*facadeJoint,.56,1.);
// The recessed bed joint has a dark underside and a thin sunlit lip.
float facadeRake = (fract(facadeRow)-.5)*2.;
float facadeGroove = smoothstep(.44,.85,abs(facadeRake))*(1.-facadeCoverage.y);
diffuseColor.rgb *= 1.+.25*facadeRake*facadeGroove*facadeBondFade.y;
townLibMapN.xy *= 1.+.22*facadeResolved;
`,
  // Rain drains perpendicular to a shingle course. Narrow dark runs follow
  // the fall line while the roof's broad tone still comes from its owner.
  shingles: `
float facadeRun = smoothstep(.48,.91,facadeStreak) * (.3 + .7*facadeAge);
diffuseColor.rgb *= mix(vec3(1.),vec3(.70,.74,.72),facadeRun*facadeShade);
// Match the 28 courses in the roof atlas. Deepen the shadow beneath the
// top sheet and bring out the cut, sunlit mineral edge on the next tab.
// The existing albedo carries the irregular tabs. No extra shingle grid.
float roofPitch = townLibST.y*28.;
float roofT = fract(roofPitch);
float roofResolved = 1.-smoothstep(.034,.111,facadePixel.y);
float roofShadow = smoothstep(.56,1.,roofT);
float roofLip = 1.-smoothstep(.0,.11,roofT);
float roofTab = clamp(dot(townLibAlb-townLibMean,vec3(4.1,7.2,2.5)),-.32,.32);
float roofBlend = facadeHash(vec2(floor(roofPitch),4.17));
float roofRidge = (.094+.115*roofLip-.36*roofShadow+.22*roofTab+.133*(roofBlend-.5))*roofResolved;
diffuseColor.rgb *= 1.+roofRidge;
townLibOrmS.g = clamp(townLibOrmS.g - .21*roofRidge + .057*facadeRun,.54,1.);
townLibMapN.xy *= 1.+.28*roofResolved;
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
// Evaluate the two pixel spans outside the branch, before any wrapping.
vec2 facadePixel = fwidth(townLibUV);
float facadeFade = 1.-smoothstep(.12,.43,townLibFootprint);
if (facadeFade > 0.) {
  vec3 facadeBase = diffuseColor.rgb;
  float facadeShade = .55+.45*max(0., townLibFace.z*-1.);
  float facadeAge = facadeField(townLibUV * vec2(.36,.27));
  float facadeStreak = facadeField(townLibUV * vec2(4.7,.60) + vec2(facadeAge*.62,4.9));
  ${detail}
  float facadeRain = smoothstep(.49,.91,facadeStreak)*facadeAge*facadeShade*(1.-smoothstep(.093,.23,facadePixel.x));
  diffuseColor.rgb *= (1.+(facadeAge-.5)*.225) * mix(vec3(1.),vec3(.72,.76,.752),facadeRain);
  diffuseColor.rgb = mix(facadeBase,diffuseColor.rgb,facadeFade);
}
`);
  if (family === 'clapboard' || family === 'cedar') {
    const pitch = family === 'clapboard' ? '.10' : '.125';
    const projection = family === 'clapboard' ? '.0072' : '.012';
    const courses = family === 'clapboard' ? '20.' : '16.';
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `
#include <lights_fragment_end>
#if NUM_DIR_LIGHTS == 1
// Across a whole wall of clapboards the thin projected shadow widens
// as sunlight skims the siding. Keep only the mean after courses merge.
vec3 boardSun = inverseTransformDirection(directLight.direction,viewMatrix);
float boardFront = dot(townLibFace,boardSun);
float boardDepth = min(.049,${projection}*max(0.,boardSun.y)/max(.08,boardFront));
float boardAA = .0008+.5*facadePixel.y;
float boardEdge = ${pitch}*(1.-fract(townLibST.y*${courses}));
float boardShadow = 1.-smoothstep(boardDepth-boardAA,boardDepth+boardAA,boardEdge);
float boardMix = smoothstep(.023,${pitch},facadePixel.y);
boardShadow = mix(boardShadow,boardDepth/${pitch},boardMix)
  * smoothstep(.0,.09,boardFront) * smoothstep(.0,.04,boardSun.y)
  * smoothstep(.88,.998,townLibEL) * facadeFade;
reflectedLight.directDiffuse *= 1.-.76*boardShadow;
reflectedLight.directSpecular *= 1.-.84*boardShadow;
#endif
`);
  }
}
