import * as THREE from 'three';

// The four octaves repeat exactly at the tile boundary. Independent channels
// let the moving, wind torn fringe have a different spectrum from the main
// cloud. Compute once, even though the scene also creates reflection skies.
const SIDE = 128;
let noise: ReturnType<typeof cloudOctaves> | undefined;

function cloudOctaves() {
  const bytes = new Uint8Array(SIDE * SIDE * 4);
  let seed = 0x799ed139;
  for (let band = 0; band < 4; band++) {
    const n = 4 << band, step = SIDE / n, next = n - 1;
    const grid = new Uint8Array(n * n);
    for (let i = 0; i < grid.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      grid[i] = seed >>> 24;
    }
    for (let y = 0; y < SIDE; y++) {
      const j = Math.floor(y / step), a = j * n, b = ((j + 1) & next) * n;
      const ty = (y + .5) / step - j, v = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < SIDE; x++) {
        const i = Math.floor(x / step), k = (i + 1) & next;
        const tx = (x + .5) / step - i, u = tx * tx * (3 - 2 * tx);
        const low = grid[a + i] * (1 - u) + grid[a + k] * u;
        const high = grid[b + i] * (1 - u) + grid[b + k] * u;
        bytes[(y * SIDE + x) * 4 + band] = Math.round(low * (1 - v) + high * v);
      }
    }
  }
  return bytes;
}

/** Shared CPU bytes, distinct GPU lifetime for each sky. The tiny texture
 * uses mip filtering to suppress shimmer where the layers meet the horizon. */
export function cloudTexture(): THREE.DataTexture {
  const map = new THREE.DataTexture(noise ??= cloudOctaves(), SIDE, SIDE);
  map.name = 'Webster summer cloud density';
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipMapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// Approximate a shallow layer with two vertical density samples and one
// sample towards the sun. The high bank, its wind sheared edge and the
// lower fragments all move in world space. No per frame texture updates,
// stepping along the ray or second sky pass.
export const CLOUD_VOLUME = /* glsl */ `
uniform sampler2D townCloudField;

vec4 townCloudColumn(vec3 direction, vec3 sunlight, float elevation) {
  // Bake the reflection source at the starting point. From the road, rays
  // intersect two heights within the layer. Bound the path near grazing.
  vec3 eye = (cameraPosition - vec3(-2847.,40.,934.)) * (1.-summerSurroundings);
  vec2 wind = townWindTime*vec2(4.4,1.67);
  vec2 slope = direction.xz * inversesqrt(elevation*elevation + .0081);
  vec2 place = (eye.xz - wind + (1710.-eye.y)*slope)/12900. + vec2(.317,.157);
  vec4 base = texture2D(townCloudField,place);
  vec2 curl = (base.ba-.5)*.027;
  vec2 cap = place + .012*slope + curl;
  vec4 upper = texture2D(townCloudField,cap);
  vec4 alongSun = texture2D(townCloudField,cap + sunlight.xz*.032);
  vec4 edge = texture2D(townCloudField,
    mat2(3.8,2.65,-2.65,3.8)*(place+curl) - wind/27300.);
  vec4 spectrum = vec4(.32,.34,.22,.12);
  float wisps = dot(edge,vec4(.32,.27,.24,.17))-.5;
  float raw = dot(base,spectrum) + .19*wisps;
  float loft = dot(upper,spectrum) + .14*wisps;
  float lee = dot(alongSun,spectrum);
  float edgeHeight = .565-.047*townDamp-.125*townShower;
  float lower = smoothstep(edgeHeight-.052,edgeHeight+.105,raw);
  float higher = smoothstep(edgeHeight-.042,edgeHeight+.094,loft);
  float thickness = lower*1.43 + higher*1.32;
  float transmission = exp(-thickness);
  float innerLight = clamp(.48 + (loft-lee)*3.6 + (higher-lower)*.28 - .21*lower,.03,1.);
  float fringe = (1.-transmission)*transmission*4.;
  return vec4(1.-transmission,innerLight,fringe,clamp(.61*raw+.39*loft,0.,1.));
}
`;
