import * as THREE from 'three';
import { softenSunShadows, streetScattering } from './summer-optics';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { cloudTexture, CLOUD_VOLUME } from './cloud-volume';

export const DAY_SUN = new THREE.Vector3(-156,239,155);

export const SUMMER_LIGHT = {
  sun: '#ffda9f',
  skyFill: '#d7e7ff',
  groundFill: '#e8c298',
  // An authored late-afternoon look: a low warm sun and neutral-cool sky fill
  // let the ground return some warmth into recessed doors and shaded brick.
  sunIntensity: 8.65,
  fillIntensity: 1.12,
  exposure: 1.03,
} as const;

/**
 * Sky colors are scene-referred linear RGB and pass through the same filmic
 * curve as the town, so the sky, its reflections and the distant haze stay in
 * one exposure. Values above 1 are intentional: after the curve they display
 * as a deep summer zenith (about #3d7cc9), a pale horizon (#b7d0e8) and
 * near-white fair-weather cloud, matching the clear-sky reference photographs.
 */
export const SUMMER_SKY = {
  zenith: [0.048, 0.167, 0.55],
  horizon: [0.31, 0.6, 1.22],
  cloud: [2.45, 2.34, 1.9],
  ground: [0.15, 0.115, 0.075],
  treeline: [0.05, 0.066, 0.045],
} as const;

export const linearColor = (rgb: readonly number[]): THREE.Color => new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.LinearSRGBColorSpace);

/** Distance haze that converges on the horizon sky rather than a separate grey. */
export function createSummerHaze(): THREE.Fog {
  return new THREE.Fog(linearColor(SUMMER_SKY.horizon), 380, 2400);
}

/**
 * Aerial perspective: summer boundary-layer haze thickens with distance and
 * thins with height (optical depth integrated along each view ray), and it is
 * brighter and warmer toward the sun. Near ground, roughly a tenth of the way
 * to the horizon colour at 1 km; the shallower boundary layer keeps elevated
 * ridges visible as the observer climbs above it. The haze colour is
 * the sky's own horizon, so terrain meets the sky without a seam. Installed on
 * the shared shader chunks for the session and restored on disposal.
 */
export const AERIAL_PERSPECTIVE = { density: 0.00012, scaleHeightM: 275, baseY: 40 } as const;

// Shared by sky, reflections and haze so distant terrain converges on the
// visible golden horizon, including when the driver turns away from the sun.
const HORIZON_LIGHT = `
vec3 townEveningSky(vec3 base, vec3 direction, vec3 sunDirection) {
  float facing = max(0.0,dot(direction,sunDirection));
  if(sunDirection.y>.60) return base + vec3(.33,.32,.28)*pow(facing,18.);
  float evening = pow(clamp(dot(direction.xz,sunDirection.xz) / max(length(direction.xz)*length(sunDirection.xz),0.0001),0.0,1.0),3.0);
  float lowSky = 1.0-smoothstep(0.0,0.48,max(0.0,direction.y));
  return mix(base,vec3(1.48,1.05,0.58),evening*lowSky*0.58)
    + vec3(0.26,0.12,0.026)*pow(facing,8.0)
    + vec3(0.85,0.46,0.13)*pow(facing,128.0);
}`;

export function installAerialPerspective(sunDirection: THREE.Vector3): () => void {
  const chunks = THREE.ShaderChunk as unknown as Record<string, string>;
  const names = ['fog_pars_vertex', 'fog_vertex', 'fog_pars_fragment', 'fog_fragment', 'tonemapping_fragment', 'shadowmap_pars_fragment', 'lights_fragment_end'];
  const previous = Object.fromEntries(names.map(name => [name, chunks[name]]));
  const sun = sunDirection.clone().normalize(), f = (v: number) => v.toFixed(6);
  const day = DAY_SUN.clone().normalize();
  const { density, scaleHeightM, baseY } = AERIAL_PERSPECTIVE;
  chunks.shadowmap_pars_fragment = softenSunShadows(previous.shadowmap_pars_fragment);
  chunks.fog_pars_vertex = `#ifdef USE_FOG\nvarying float vFogDepth;\nvarying vec3 vTownFogRay;\n#endif`;
  chunks.fog_vertex = `#ifdef USE_FOG\nvFogDepth = - mvPosition.z;\nvTownFogRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif`;
  chunks.fog_pars_fragment = `#ifdef USE_FOG\nuniform vec3 fogColor;\nvarying float vFogDepth;\nvarying vec3 vTownFogRay;\n${HORIZON_LIGHT}\n#ifdef FOG_EXP2\nuniform float fogDensity;\n#else\nuniform float fogNear;\nuniform float fogFar;\n#endif\n#endif`;
  // Use Three's fog distances as the shared humidity and sky brightness
  // inputs, including for late streaming objects. Scale image light only.
  // Lamps, windows and headlight reflections keep their own intensities.
  chunks.lights_fragment_end = previous.lights_fragment_end + `
#if defined(STANDARD) && defined(USE_FOG) && !defined(FOG_EXP2)
  float townSkyFade = clamp((2400.-fogFar)/1250.,0.,1.);
  // The covered sky is a broad, cool emitter. Remove the hard warm solar
  // lobe from the captured panorama without rebuilding PMREM during play.
  float townStorm = clamp((125.-fogNear)/105.,0.,1.);
  if (townStorm > .001) {
    vec3 wetSpec = reflectedLight.indirectSpecular;
    float energy = dot(wetSpec,vec3(.2126,.7152,.0722));
    reflectedLight.indirectSpecular = mix(wetSpec,vec3(.71,.89,1.04)*energy/(1.+energy*1.44),townStorm);
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= mix(vec3(1.),vec3(.63,.81,.94),townStorm);
    #endif
  }
  reflectedLight.indirectDiffuse *= mix(vec3(1.),vec3(.25,.31,.48),townSkyFade);
  reflectedLight.indirectSpecular *= mix(vec3(1.),vec3(.135,.20,.37),townSkyFade);
  #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect *= mix(vec3(1.),vec3(.18,.245,.42),townSkyFade);
  #endif
#endif
`;
  // Blend atmospheric radiance before either the direct renderer's tone curve
  // or the HDR compositor. Three's default fog slot is after output encoding.
  chunks.tonemapping_fragment = `#ifdef USE_FOG
float townFogDistance = length(vTownFogRay);
vec3 townFogDir = vTownFogRay / max(townFogDistance, 1e-3);
float townFogStart = ${f(density)} * exp(-(cameraPosition.y - ${f(baseY)}) / ${f(scaleHeightM)});
float townFogRise = townFogDir.y * townFogDistance / ${f(scaleHeightM)};
float townFogOptical = townFogStart * townFogDistance * (abs(townFogRise) > 1e-3 ? (1.0 - exp(-townFogRise)) / townFogRise : 1.0);
// Beyond the town, optical height follows the curved Earth. Using the curved
// mesh's global Y alone would incorrectly bury distant ridges in dense haze.
if (townFogDistance > 8000.0) {
  // Five-point Gauss-Legendre integration resolves the thinner clear-air
  // layer even along a long ray grazing the curved Earth's surface.
  vec3 townFogSteps = vec3(0.0469100770, 0.2307653449, 0.5);
  vec3 townFogSines = sin(length(vTownFogRay.xz) * townFogSteps / 12742017.6);
  vec3 townFogHeights = vec3(cameraPosition.y - ${f(baseY)}) + vTownFogRay.y * townFogSteps
    + 12742017.6 * townFogSines * townFogSines;
  vec3 townFogDensity = exp(-townFogHeights / ${f(scaleHeightM)});
  vec2 townFogStepsTail = vec2(0.7692346551, 0.9530899230);
  vec2 townFogSinesTail = sin(length(vTownFogRay.xz) * townFogStepsTail / 12742017.6);
  vec2 townFogHeightsTail = vec2(cameraPosition.y - ${f(baseY)}) + vTownFogRay.y * townFogStepsTail
    + 12742017.6 * townFogSinesTail * townFogSinesTail;
  vec2 townFogDensityTail = exp(-townFogHeightsTail / ${f(scaleHeightM)});
  float townCurvedOptical = ${f(density)} * townFogDistance * (dot(townFogDensity, vec3(0.1184634425, 0.2393143352, 0.2844444444))
    + dot(townFogDensityTail, vec2(0.2393143352, 0.1184634425)));
  townFogOptical = mix(townFogOptical, townCurvedOptical, smoothstep(8000.0, 12000.0, townFogDistance));
}
// The low solar angle lengthens the path through the summer air. Keep
// the first few car lengths clear, then lift successive street silhouettes
// into a soft pool of forward scatter. Fade out above the boundary layer.
vec3 townSkyBearing = vec3(${f(sun.x)},${f(sun.y)},${f(sun.z)});
#ifndef FOG_EXP2
  if(fogFar>2600.) townSkyBearing=vec3(${f(day.x)},${f(day.y)},${f(day.z)});
#endif
float townAirFacing = max(0.0,dot(townFogDir,townSkyBearing));
float townVeil = smoothstep(9.0,165.0,townFogDistance)
  * (1.0-smoothstep(250.0,1550.0,townFogDistance))
  * (1.0-smoothstep(75.0,440.0,cameraPosition.y))
  * (0.024+0.066*pow(townAirFacing,7.0));
float townRainAir = 0.;
float townBlueAir = 0.;
float townDownpour = 0.;
#ifndef FOG_EXP2
  townRainAir = clamp((380.-fogNear)/255.,0.,1.);
  townDownpour = clamp((125.-fogNear)/105.,0.,1.);
  townBlueAir = clamp((2400.-fogFar)/1250.,0.,1.);
#endif
// Mist pools among low lying buildings, with more contrast at the ridge.
// Weight both ends of each ray so the layer thins smoothly during flight.
float townValley = (1.-smoothstep(38.,132.,cameraPosition.y+vTownFogRay.y))
  * (1.-smoothstep(90.,520.,cameraPosition.y));
float townLowMist = smoothstep(30.,405.,townFogDistance)
  * (1.-smoothstep(600.,4300.,townFogDistance))
  * (.018+.046*townValley+townRainAir*(.042+.037*townValley));
float fogFactor = 1.0 - exp(-max(townFogOptical*(1.+.48*townRainAir)+townVeil+townLowMist, 0.0));
// Three uploads fogColor in output space for direct rendering, but in linear
// space for HDR targets. Start from the sky's authored linear color in both.
vec3 townFogColor = townEveningSky(vec3(${SUMMER_SKY.horizon.map(f).join(', ')}), townFogDir, townSkyBearing);
townFogColor = mix(townFogColor,vec3(.096,.14,.27)+vec3(.34,.079,.04)*pow(townAirFacing,5.),townBlueAir);
// Keep the foreground clear with rapidly increasing extinction beyond a
// few car lengths. Rain scatters skylight from a low slate cloud deck.
if (townDownpour > 0.) {
  float waterPath = max(0.,townFogDistance-5.)*(1.-smoothstep(120.,1100.,cameraPosition.y));
  fogFactor = 1.-(1.-fogFactor)*exp(-waterPath*.0052*townDownpour);
  townFogColor = mix(townFogColor,vec3(.35,.434,.532)+vec3(.21,.19,.145)*pow(townAirFacing,5.),townDownpour);
}
gl_FragColor.rgb = mix(gl_FragColor.rgb, townFogColor, fogFactor);
${streetScattering(sun,day)}
#endif
${previous.tonemapping_fragment}`;
  chunks.fog_fragment = '// Atmospheric radiance is blended before tone mapping.';
  return () => { for (const name of names) chunks[name] = previous[name]; };
}

/** Keep the directional shadow's light-space texels fixed as the car moves.
 * Snapping in world X/Z would still crawl along an oblique sun's image plane. */
export function createShadowAnchor(direction:THREE.Vector3,span:number,resolution:number,verticalSpan=span):(focus:THREE.Vector3,target:THREE.Vector3)=>THREE.Vector3 {
  const forward=direction.clone().normalize(),right=new THREE.Vector3(0,1,0).cross(forward).normalize();
  if(right.lengthSq()<.5||!Number.isFinite(span/resolution)||!Number.isFinite(verticalSpan/resolution)||span<=0||verticalSpan<=0||resolution<=0)throw new Error('Invalid directional shadow frame');
  const up=forward.clone().cross(right).normalize(),stepX=span/resolution,stepY=verticalSpan/resolution;
  return(focus,target)=>{
    const x=focus.dot(right),y=focus.dot(up);
    return target.copy(focus).addScaledVector(right,Math.round(x/stepX)*stepX-x).addScaledVector(up,Math.round(y/stepY)*stepY-y);
  };
}

/**
 * The visible sky, or with `surroundings` the source for reflections and image
 * lighting. Street-level glass, paint and water in the reference photographs
 * mirror trees and buildings just above the horizon rather than open sky, so the
 * reflection source replaces that band with a dark, broken treeline tone.
 */
export function createSummerSky(sunDirection: THREE.Vector3, { surroundings = false } = {}): Sky {
  const sky = new Sky();
  sky.name = surroundings ? 'Late summer reflection surroundings' : 'Late summer sky';
  sky.material.toneMapped = true;
  sky.renderOrder = 1000;
  sky.scale.setScalar(450000);
  sky.material.uniforms.sunPosition.value.copy(sunDirection).normalize();
  const cloudMap = cloudTexture();
  sky.material.addEventListener('dispose', () => cloudMap.dispose());
  Object.assign(sky.material.uniforms, {
    townCloudField: { value: cloudMap },
    townTwilight: { value: 0 },
    townDamp: { value: 0 },
    townShower: { value: 0 },
    townWindTime: { value: 0 },
    summerZenith: { value: linearColor(SUMMER_SKY.zenith) },
    summerHorizon: { value: linearColor(SUMMER_SKY.horizon) },
    summerCloud: { value: linearColor(SUMMER_SKY.cloud) },
    summerGround: { value: linearColor(SUMMER_SKY.ground) },
    summerTreeline: { value: linearColor(SUMMER_SKY.treeline) },
    summerSurroundings: { value: surroundings ? 1 : 0 },
  });
  sky.material.fragmentShader = `
    varying vec3 vWorldPosition;
    varying vec3 vSunDirection;
    uniform vec3 summerZenith, summerHorizon, summerCloud, summerGround, summerTreeline;
    uniform float summerSurroundings, townTwilight, townDamp, townShower, townWindTime;
    ${HORIZON_LIGHT}
    ${CLOUD_VOLUME}
    void main() {
      vec3 direction = normalize(vWorldPosition - cameraPosition);
      float elevation = max(0.0, direction.y);
      vec3 color = mix(summerHorizon, summerZenith, pow(smoothstep(0.0,0.72,elevation),0.65));
      vec3 sunDirection = normalize(vSunDirection);
      float sunFacing = max(0.0,dot(direction,sunDirection));
      color = townEveningSky(color,direction,sunDirection);
      float highCloud = 0.;
      float highGleam = 0.;
      float skyOpacity = .99;
      // A broad warm scatter and a small bright disc supply readable reflection
      // structure as well as the visible sky. These are art-directed, not weather data.
      vec4 column = townCloudColumn(direction,sunDirection,elevation);
      float bank = smoothstep(.017,.153,elevation);
      float noon = smoothstep(.56,.71,sunDirection.y);
      float backlit = pow(sunFacing,6.)*(1.-.84*noon);
      color = mix(color,color*vec3(.92,1.,1.057),noon*smoothstep(.065,.41,elevation));
      float cover = column.x*bank;
      float fringe = column.z*bank;
      float bodyLight = column.y*column.y;
      vec3 under = mix(vec3(.215,.298,.443),vec3(.335,.273,.259),backlit);
      vec3 above = mix(summerCloud,vec3(3.24,1.69,.63),backlit);
      vec3 vaporLight = mix(under,above,bodyLight);
      // A thin sunlit edge scatters forward even where the core is dark.
      vaporLight += vec3(1.18,.555,.175)*column.z*backlit*(.36+.64*column.y);
      color = mix(color,vaporLight,cover*skyOpacity);
      // A half degree disc with a soft forward scattering lobe. The same
      // radiance feeds building glass and car paint through the environment.
      float sunOffset = max(0.0,1.0-sunFacing);
      float feather = max(0.000004,min(0.000026,fwidth(sunFacing)));
      float disc = 1.0-smoothstep(0.0000108-feather,0.0000108+feather,sunOffset);
      color += vec3(17.0,12.5,6.6)*disc*(1.-.93*cover)
             + vec3(3.1,1.67,.62)*(1.-.76*cover)/(1.0+sunOffset*1260.0);
      // Carry actual density and orientation through the weather transitions.
      // A bright blue gap and a shaded cloud can have equal luminance.
      float cloudBody = mix(highCloud,1.,cover);
      float silver = mix(highGleam,bodyLight,cover) + .42*fringe*backlit;
      silver = clamp(silver,0.,1.);
      vec3 wetSky = color*mix(vec3(.63,.77,.89),vec3(.94,.97,1.),cloudBody);
      wetSky += vec3(.68,.38,.155)*silver*pow(sunFacing,5.);
      wetSky *= 1.-.23*bank*cloudBody*(1.-silver);
      color = mix(color,wetSky,townDamp*bank);
      // Whiter cloud tops under a high sun. Keep the analytic horizon.
      color = mix(color,vec3(dot(color,vec3(.24,.66,.10)))*vec3(.98,1.,1.035),
                  .51*noon*cloudBody*bank);
      if (townTwilight > 0.) {
        float west = pow(sunFacing,5.);
        float ribbon = 1.-smoothstep(.0,.285,elevation);
        float cloudLine = 1.-smoothstep(.0,.38,elevation);
        vec3 horizon = vec3(.096,.14,.27)+vec3(.34,.079,.04)*west;
        vec3 dusk = mix(vec3(.011,.028,.105),horizon,ribbon);
        dusk += vec3(.78,.135,.025)*west*bank*ribbon;
        vec3 vapor = vec3(.036,.045,.084)+vec3(.08,.034,.049)*cloudLine;
        vapor += vec3(.89,.245,.13)*west*cloudLine*(.19+silver*.8);
        vapor += vec3(.087,.044,.066)*silver + vec3(.48,.099,.027)*fringe*west;
        color = mix(color,mix(dusk,vapor,cloudBody*bank*.88),townTwilight);
      }
      if (townShower > .001) {
        // Low billows slip under the upper deck, retaining the outline
        // of the existing cloud photograph where thin light leaks through.
        float shade = smoothstep(.07,.88,.56*(1.-column.a)+.29*column.y+.15*highGleam);
        vec3 sheet = mix(vec3(.075,.113,.154),vec3(.366,.442,.536),shade);
        float breakLight = pow(sunFacing,5.);
        sheet += vec3(.255,.222,.151)*breakLight*(.17+.83*silver)*(.34+.66*shade);
        vec3 veil = vec3(.35,.434,.532)+vec3(.21,.19,.145)*breakLight;
        color = mix(color,mix(veil,sheet,smoothstep(.0,.265,elevation)),townShower);
      }
      // Only the reflection source needs an inferred ground hemisphere. The
      // visible sky stays in horizon haze beneath distant terrain silhouettes.
      color = mix(color,summerGround,summerSurroundings * smoothstep(0.01,0.36,-direction.y));
      // Reflection source only: the low sky seen in windows, paint and water is
      // greyed by haze, screens and street clutter, then an irregular band of
      // trees and roofs replaces the horizon itself.
      color = mix(color, vec3(dot(color, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.04, 1.0, 0.94), summerSurroundings * 0.22 * (1.0 - smoothstep(0.06, 0.26, direction.y)));
      if (summerSurroundings > .5) {
        // Sample around a circle. The silhouette must close exactly across
        // the panorama seam, and only the static reflection bake needs it.
        float treelineTop = 0.045 + 0.05 * texture2D(townCloudField,direction.xz*.38).b;
        color = mix(color, summerTreeline, summerSurroundings * (1.0 - smoothstep(treelineTop - 0.03, treelineTop, direction.y)) * smoothstep(-0.2, -0.02, direction.y));
      }
      gl_FragColor = vec4(color,1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;
  return sky;
}
