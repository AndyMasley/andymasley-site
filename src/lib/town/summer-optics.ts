import { Vector3 } from 'three';

/** Physical extent of the existing, texel locked directional light atlas. */
export const LIGHT_FRAME = { width: 250, height: 170, near: 10, far: 900, size: 4096 } as const;
const depth = LIGHT_FRAME.far - LIGHT_FRAME.near;
const diskSlope = 0.00465;
const maxRadius = 0.235;
const minRadius = 0.055;

/** The angular radius of the sun is about 0.27 degrees. Retain a reconstruction
 * filter even at contact and bound the longest shadows to the sampling budget. */
export function penumbraMetres(separation: number): number {
  return Math.min(maxRadius, Math.hypot(minRadius, Math.max(0, separation) * diskSlope));
}

export function shadowBasis(sun: Vector3): [Vector3, Vector3, Vector3] {
  const forward = sun.clone().normalize();
  const right = new Vector3(0, 1, 0).cross(forward).normalize();
  const up = forward.clone().cross(right);
  return [right.divideScalar(LIGHT_FRAME.width), up.divideScalar(LIGHT_FRAME.height), forward.divideScalar(-depth)];
}

const glsl3 = (v: Vector3) => 'vec3(' + v.toArray().map(n => n.toFixed(10)).join(',') + ')';
const extent = 'vec2(' + LIGHT_FRAME.width + '.0, ' + LIGHT_FRAME.height + '.0)';

// A first ring determines blocker distance. All samples are fixed in the
// light's frame, so the penumbra does not rotate or crawl with the camera.
// Four blocker taps plus twelve comparisons fit the original PCF Soft budget.
const disc = Array.from({ length: 12 }, (_, i) => {
  const r = Math.sqrt((i + .5) / 12), a = i * 2.39996323;
  return 'vec2(' + (r * Math.cos(a)).toFixed(7) + ', ' + (r * Math.sin(a)).toFixed(7) + ')';
});

export function softenSunShadows(original: string): string {
  const start = '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )';
  const a = original.indexOf(start, original.indexOf('float getShadow('));
  const b = original.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )', a);
  if (a < 0 || b < 0) return original;
  // Automatic uses a small interpolated depth comparison. High alone needs
  // the blocker search and the additional sunlight integration below.
  const fast=original.indexOf('#if defined( SHADOWMAP_TYPE_PCF )',original.indexOf('float getShadow('));
  const prefix=fast<0||fast>a?original.slice(0,a):original.slice(0,fast)+`
  #if defined( SHADOWMAP_TYPE_PCF )
    vec2 townSubpixel = shadowCoord.xy * shadowMapSize - 0.5;
    vec2 townBase = (floor(townSubpixel)+0.5) / shadowMapSize;
    vec2 townPart = fract(townSubpixel);
    vec2 townTex = 1.0 / shadowMapSize;
    float aa=texture2DCompare(shadowMap,townBase,shadowCoord.z);
    float ab=texture2DCompare(shadowMap,townBase+vec2(townTex.x,0.),shadowCoord.z);
    float ba=texture2DCompare(shadowMap,townBase+vec2(0.,townTex.y),shadowCoord.z);
    float bb=texture2DCompare(shadowMap,townBase+townTex,shadowCoord.z);
    vec2 townEdge=min(shadowCoord.xy,1.-shadowCoord.xy);
    shadow=mix(1.0,mix(mix(aa,ab,townPart.x),mix(ba,bb,townPart.x),townPart.y),smoothstep(0.,.08,min(townEdge.x,townEdge.y)));
  `;
  return prefix + start + `
    vec2 townShadowStep = 1.0 / ${extent};
    vec2 townProbe = townShadowStep * 0.075;
    vec4 townDepths = vec4(
      unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy + townProbe)),
      unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy - townProbe)),
      unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy + vec2(townProbe.x,-townProbe.y))),
      unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy + vec2(-townProbe.x,townProbe.y))));
    vec4 townBehind = (vec4(shadowCoord.z) - townDepths) * ${depth.toFixed(1)};
    vec4 townBlocked = smoothstep(vec4(0.4),vec4(1.5),townBehind);
    float townGap = dot(townBlocked, clamp(townBehind,0.0,60.0)) / max(1.0,dot(townBlocked,vec4(1.0)));
    float townWidth = min(${maxRadius},length(vec2(${minRadius},townGap * ${diskSlope})));
    vec2 townKernel = townWidth * townShadowStep;
    float townTest = shadowCoord.z - (townWidth - ${minRadius}) * ${(1.8/depth).toFixed(9)};
    shadow = (
      ${disc.map(tap => 'texture2DCompare(shadowMap,shadowCoord.xy + townKernel * ' + tap + ',townTest)').join(' +\n      ')}
    ) / 12.0;
    // Fade at the atlas edge instead of cutting a dark stripe through a street.
    vec2 townMargin = min(shadowCoord.xy,1.0-shadowCoord.xy);
    shadow = mix(1.0,shadow,smoothstep(0.0,0.065,min(townMargin.x,townMargin.y)));
  ` + original.slice(b);
}

/** Integrate sunlit air up to the actual first opaque surface. March in the
 * sun camera's orthographic space so a steeple or tree outside the screen can
 * still interrupt the light. The map is never read by the mobile/Low path. */
export function streetScattering(sun: Vector3,day:Vector3=sun): string {
  const [x, y, z] = shadowBasis(sun);
  const [dx, dy, dz] = shadowBasis(day);
  return `
#if defined(STANDARD) && defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_PCF_SOFT)
  float townFacing = max(0.0,dot(townFogDir,townSkyBearing));
  float townForward = smoothstep(0.54,0.99,townFacing);
  float townPath = min(townFogDistance,110.0);
  if (townForward > 0.0 && townPath > 1.0 && townFogDistance < 380.0) {
    vec3 townLightRay = vec3(dot(townFogDir,${glsl3(x)}),dot(townFogDir,${glsl3(y)}),dot(townFogDir,${glsl3(z)}));
    if(townSkyBearing.y>.60) townLightRay=vec3(dot(townFogDir,${glsl3(dx)}),dot(townFogDir,${glsl3(dy)}),dot(townFogDir,${glsl3(dz)}));
    vec3 townLightEye = vDirectionalShadowCoord[0].xyz - townLightRay * townFogDistance;
    // Fixed pixel interleaving avoids coherent bands on long rays. A small
    // fraction of a pixel's luminance is the most any one sample contributes.
    float townDither = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(0.06711,0.00584))));
    float townSunlit = 0.0;
    for(int townI=0;townI<8;townI++){
      vec3 townTap = townLightEye + townLightRay * ((float(townI)+townDither)*0.125*townPath);
      vec3 townBounds = min(townTap,vec3(1.0)-townTap);
      float townValid = smoothstep(0.0,0.05,min(min(townBounds.x,townBounds.y),townBounds.z));
      townSunlit += townValid * texture2DCompare(directionalShadowMap[0],townTap.xy,townTap.z-0.0001);
    }
    float townLightAmount = townSunlit * 0.125 * townForward * (1.0-smoothstep(125.0,380.0,townFogDistance));
    float townStrength = 0.00018 + 0.00052 * pow(townFacing,22.0);
    gl_FragColor.rgb += vec3(1.0,0.74,0.43) * townStrength * townLightAmount * townPath;
  }
#endif
`;
}
