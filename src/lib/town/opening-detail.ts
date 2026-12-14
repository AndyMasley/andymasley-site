import * as THREE from 'three';
import { installBlockGlass, REFLECT_BLOCK } from './window-street';

/**
 * Window and door openings. Each inferred glass pane and door leaf in the
 * pinned tiles is a small closed box; at tile load every box receives its own
 * frame coordinates (position across and up the opening, 0-1), its width and
 * its height, with a stable per-opening seed packed below the centimetre of
 * the height. The glass shader uses them to open a shallow room behind every
 * pane, and the door shader to lay out raised panels. Rooms, furnishings,
 * blinds, curtains, door styles and colours are generic authored
 * interpretations, never observations of a particular building interior.
 */
export const OPENING_ATTRIBUTE = 'townOpening';
const OPENING_MATERIALS = new Set(['V2 inferred | glass', 'V2 inferred | door']);
/** Photographed and reference glazing keeps its colour; rooms open behind its panes too. */
export const REFERENCE_GLAZING = new Set(['Reference | mill aged glazing', 'Reference | muted blue glass', 'Town Hall | dark window panes', 'Reference | School observed muted glass']);
const isOpeningMaterial = (name: string): boolean => OPENING_MATERIALS.has(name) || REFERENCE_GLAZING.has(name) || /^Crafted frontage \| (?:glass|door) \|/.test(name);

const OPENING_HASH = `
float townArtHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
`;

/** Installs the room or panel treatment on a material outside the art pool
 * (crafted frontage glass and doors), after that material's own hook. */
export function installOpeningMaterial(material: THREE.MeshStandardMaterial, kind: 'glass' | 'door', keepColor = false): void {
  if (material.userData.townOpening) return;
  material.userData.townOpening = kind;
  (material as THREE.MeshStandardMaterial & { defaultAttributeValues?: Record<string, number[]> }).defaultAttributeValues = { [OPENING_ATTRIBUTE]: [0, 0, 0, 0] };
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    if (!shader.vertexShader.includes('#include <project_vertex>') || !shader.fragmentShader.includes('#include <opaque_fragment>') || !shader.fragmentShader.includes('#include <map_fragment>')) throw new Error('Town opening shader anchors changed.');
    shader.vertexShader = `varying vec3 vTownArtWorld;\nvarying vec3 vTownArtNormal;\nattribute vec4 ${OPENING_ATTRIBUTE};\nvarying vec4 vTownOpening;\n${shader.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
vec4 townOpenPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
townOpenPosition = instanceMatrix * townOpenPosition;
#endif
vTownArtWorld = (modelMatrix * townOpenPosition).xyz;
vTownArtNormal = inverseTransformDirection(transformedNormal, viewMatrix);
vTownOpening = ${OPENING_ATTRIBUTE};`);
    shader.fragmentShader = `${keepColor ? '#define TOWN_DOOR_KEEP_COLOR\n' : ''}varying vec3 vTownArtWorld;\nvarying vec3 vTownArtNormal;\nvarying vec4 vTownOpening;\n${OPENING_HASH}\n${shader.fragmentShader}`;
    if (kind === 'glass') installBlockGlass(shader,renderer);
    if (kind === 'glass') shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', GLASS_NORMAL_GLSL).replace('#include <opaque_fragment>', `${WINDOW_INTERIOR_GLSL}\n#include <opaque_fragment>`);
    else shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\nfloat townArtHeight = 0.0;\n${DOOR_PANEL_GLSL}`).replace('#include <normal_fragment_maps>', DOOR_PANEL_NORMAL);
  };
  material.customProgramCacheKey = () => `${previousKey}|opening-${kind}-${kind === 'glass' ? 'v2' : 'v1'}${keepColor ? '-kept' : ''}`;
  material.needsUpdate = true;
}

function hashCenter(x: number, y: number, z: number): number {
  let h = Math.imul(Math.round(x * 20) ^ 0x2c1b3c6d, 0x297a2d39) ^ Math.imul(Math.round(y * 20) ^ 0x7f4a7c15, 0x632be5ab) ^ Math.imul(Math.round(z * 20) ^ 0x1b873593, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 13;
  return ((h >>> 0) % 997) / 997;
}

/** Adds opening coordinates to every eligible glass/door geometry once.
 * `origin` is the tile translation, so seeds differ between tiles. */
export function prepareOpenings(root: THREE.Object3D, origin: readonly number[] = [0, 0, 0]): { openings: number; bytes: number; doors: number[][]; garageDoors: number[][] } {
  root.updateMatrixWorld(true);
  let openings = 0, bytes = 0;
  const doors: number[][] = [], garageDoors: number[][] = [];
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh) || object instanceof THREE.InstancedMesh) return;
    const material = Array.isArray(object.material) ? object.material[0] : object.material;
    if (!material || !isOpeningMaterial(material.name)) return;
    const geometry = object.geometry as THREE.BufferGeometry;
    if (geometry.getAttribute(OPENING_ATTRIBUTE)) return;
    const position = geometry.getAttribute('position');
    if (!position || position.count < 3) return;
    const count = position.count;
    // Weld by millimetre position: boxes are often stored with split vertices.
    const ids = new Int32Array(count);
    const keys = new Map<string, number>();
    for (let i = 0; i < count; i++) {
      const key = `${Math.round(position.getX(i) * 1000)},${Math.round(position.getY(i) * 1000)},${Math.round(position.getZ(i) * 1000)}`;
      let id = keys.get(key);
      if (id === undefined) { id = keys.size; keys.set(key, id); }
      ids[i] = id;
    }
    const parent = Int32Array.from({ length: keys.size }, (_, i) => i);
    const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    const index = geometry.index;
    const triangles = Math.floor((index ? index.count : count) / 3);
    for (let t = 0; t < triangles; t++) {
      const a = ids[index ? index.getX(t * 3) : t * 3], b = ids[index ? index.getX(t * 3 + 1) : t * 3 + 1], c = ids[index ? index.getX(t * 3 + 2) : t * 3 + 2];
      const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb;
      const rb2 = find(b), rc = find(c); if (rb2 !== rc) parent[rb2] = rc;
    }
    const groups = new Map<number, number[]>();
    for (let i = 0; i < count; i++) {
      const root = find(ids[i]);
      let list = groups.get(root);
      if (!list) groups.set(root, list = []);
      list.push(i);
    }
    const values = new Float32Array(count * 4);
    for (const list of groups.values()) {
      let mx = 0, mz = 0;
      for (const i of list) { mx += position.getX(i); mz += position.getZ(i); }
      mx /= list.length; mz /= list.length;
      let sxx = 0, sxz = 0, szz = 0;
      for (const i of list) { const dx = position.getX(i) - mx, dz = position.getZ(i) - mz; sxx += dx * dx; sxz += dx * dz; szz += dz * dz; }
      // The opening's width runs along its principal horizontal axis.
      const angle = 0.5 * Math.atan2(2 * sxz, sxx - szz), ex = Math.cos(angle), ez = Math.sin(angle);
      let umin = Infinity, umax = -Infinity, ymin = Infinity, ymax = -Infinity;
      for (const i of list) {
        const u = position.getX(i) * ex + position.getZ(i) * ez, y = position.getY(i);
        if (u < umin) umin = u; if (u > umax) umax = u; if (y < ymin) ymin = y; if (y > ymax) ymax = y;
      }
      const width = umax - umin, height = ymax - ymin;
      if (!(width > 0.05 && height > 0.05 && width < 40 && height < 40)) continue;
      openings++;
      // Tile-local door centres let planting and mailboxes keep entries clear.
      if (/door/.test(material.name) && height > 1.6) doors.push([mx + object.matrixWorld.elements[12], (ymin + ymax) / 2 + object.matrixWorld.elements[13], mz + object.matrixWorld.elements[14]]);
      // Doors wider than a person's entry are vehicle (garage) doors.
      if (/door/.test(material.name) && height > 1.6 && width > 2.2) garageDoors.push([mx + object.matrixWorld.elements[12], (ymin + ymax) / 2 + object.matrixWorld.elements[13], mz + object.matrixWorld.elements[14]]);
      const worldX = mx + object.matrixWorld.elements[12] + origin[0], worldZ = mz + object.matrixWorld.elements[14] + origin[2];
      const seed = hashCenter(worldX, (ymin + ymax) / 2 + object.matrixWorld.elements[13] + origin[1], worldZ);
      // 64 centred seed levels survive varying interpolation error intact.
      const packedHeight = Math.round(height * 100) / 100 + (Math.floor(seed * 64) + 0.5) / 64 * 0.009;
      for (const i of list) {
        const u = position.getX(i) * ex + position.getZ(i) * ez;
        values[i * 4] = (u - umin) / width;
        values[i * 4 + 1] = (position.getY(i) - ymin) / height;
        values[i * 4 + 2] = width;
        values[i * 4 + 3] = packedHeight;
      }
    }
    geometry.setAttribute(OPENING_ATTRIBUTE, new THREE.BufferAttribute(values, 4));
    bytes += values.byteLength;
  });
  return { openings, bytes, doors, garageDoors };
}

/** Shared frame for glass and doors: the visible face, its horizontal axis and
 * the opening coordinates oriented along that axis (derivatives are taken in
 * uniform control flow, before any branch). */
const OPENING_FRAME = `
vec3 townOpenN = normalize(vTownArtNormal);
vec3 townOpenView = cameraPosition - vTownArtWorld;
if (dot(townOpenN, townOpenView) < 0.0) townOpenN = -townOpenN;
vec3 townOpenE = cross(vec3(0.0, 1.0, 0.0), townOpenN);
float townOpenEL = length(townOpenE);
townOpenE = townOpenEL > 0.25 ? townOpenE / townOpenEL : vec3(1.0, 0.0, 0.0);
vec3 townOpenUp = normalize(cross(townOpenN, townOpenE));
float townOpenDU = dFdx(vTownOpening.x) * dot(dFdx(vTownArtWorld), townOpenE) + dFdy(vTownOpening.x) * dot(dFdy(vTownArtWorld), townOpenE);
bool townOpenKnown = vTownOpening.z > 0.05 && vTownOpening.w > 0.05;
vec2 townOpenSize = vec2(vTownOpening.z, floor(vTownOpening.w * 100.0 + 0.0005) / 100.0);
float townOpenSeed = (floor(clamp(fract(vTownOpening.w * 100.0 + 0.0005) / 0.9, 0.0, 0.999) * 64.0) + 0.5) / 64.0;
vec2 townOpenUV = vec2(townOpenDU < 0.0 ? 1.0 - vTownOpening.x : vTownOpening.x, vTownOpening.y);
`;

/** Gentle pane bowing changes the existing environment lookup only. It is
 * stable per opening, never a new reflected scene or an animated surface. */
export const GLASS_NORMAL_GLSL = `
#include <normal_fragment_maps>
vec3 townGlassN = normalize(vTownArtNormal);
vec3 townGlassT = cross(vec3(0.0,1.0,0.0),townGlassN);
if (vTownOpening.z > .05 && vTownOpening.w > .05 && length(townGlassT) > .25) {
  townGlassT = normalize(townGlassT);
  vec3 townGlassUp = normalize(cross(townGlassN,townGlassT));
  vec2 townGlassUV = clamp(vTownOpening.xy,0.0,1.0);
  // Very slight variations in pane seating and the pressure bow keep a
  // long aluminium curtain wall from reflecting like one perfect sheet.
  float townGlassBow = .004 + .005 * fract(vTownOpening.w * 91.7);
  vec2 townGlassSlope = (townGlassUV-.5) * townGlassBow
    + (fract(vTownOpening.ww * vec2(183.7,367.1))-.5) * .003;
  #ifndef TOWN_PUBLIC_GLASS
    // A double hung sash holds each sheet in a different bed of putty.
    // Slightly different pitches split reflected clouds at the meeting rail.
    if (vTownOpening.w>.86 && vTownOpening.w<1.68 && vTownOpening.z<2.15) {
      float glazingPitch = smoothstep(.485,.515,townGlassUV.y)-.5;
      townGlassSlope.y += glazingPitch*(.011+.012*fract(vTownOpening.w*13.37));
    }
  #endif
  normal = normalize(normal + mat3(viewMatrix) * (townGlassT*townGlassSlope.x + townGlassUp*townGlassSlope.y));
}
`;

/**
 * Replaces the glass finish. Each pane shows a room box with parallax: plaster
 * walls, a wood floor and pale ceiling, occasional doorways, low furniture and
 * pictures against the back wall, projected sunlight and soft daylight.
 * Blinds and side curtains hang behind the reveal, so they move relative to
 * the glass as the observer passes. The room shows through by (1 - Fresnel).
 */
export const WINDOW_INTERIOR_GLSL = `
${OPENING_FRAME}
vec3 townGlassDir = -normalize(townOpenView);
vec3 townRay = vec3(dot(townGlassDir, townOpenE), dot(townGlassDir, townOpenUp), -dot(townGlassDir, townOpenN));
townRay.z = max(townRay.z, 0.03);
townRay.x = abs(townRay.x) < 1e-4 ? 1e-4 : townRay.x;
townRay.y = abs(townRay.y) < 1e-4 ? 1e-4 : townRay.y;
vec2 townPane, townPaneSize;
float townRoomSeed;
if (townOpenKnown) {
  townPaneSize = townOpenSize;
  townPane = clamp(townOpenUV, 0.0, 1.0) * townPaneSize;
  townRoomSeed = townOpenSeed;
} else {
  // Glass without opening coordinates: a regular grid of rooms in the wall.
  vec2 townWallP = vec2(dot(vTownArtWorld, townOpenE), vTownArtWorld.y);
  vec2 townCell = floor(townWallP / vec2(3.2, 3.0));
  townPaneSize = vec2(1.4, 1.4);
  townPane = townWallP - townCell * vec2(3.2, 3.0) - vec2(0.9, 0.8);
  townRoomSeed = townArtHash(townCell + vec2(floor(dot(vTownArtWorld, townOpenN) * 0.5) * 0.37, 11.0));
}
float townH1 = townArtHash(vec2(townRoomSeed * 91.7, 1.3));
float townH2 = townArtHash(vec2(townRoomSeed * 57.3, 2.9));
float townH3 = townArtHash(vec2(townRoomSeed * 33.1, 4.7));
float townH4 = townArtHash(vec2(townRoomSeed * 71.9, 6.1));
float townH5 = townArtHash(vec2(townRoomSeed * 13.7, 8.3));
float townH6 = townArtHash(vec2(townRoomSeed * 29.3, 9.9));
float townStore = step(1.8, townPaneSize.y) * step(1.65, townPaneSize.x);
#ifdef TOWN_PUBLIC_GLASS
townStore = 1.;
#endif
float townSill = mix(0.72 + 0.22 * townH1, 0.12, townStore);
float townRoomH = max(townSill + townPaneSize.y + 0.28 + 0.35 * townH2, 2.45);
float townMarginL = 0.35 + 1.3 * townH3;
float townRoomW = townPaneSize.x + townMarginL + 0.35 + 1.3 * townH4;
float townRoomD = mix(2.6 + 2.8 * townH5, 5.0 + 5.0 * townH5, townStore);
#ifdef TOWN_READING_ROOM
// Mullions subdivide the sheet of glass, not the rooms. Share a deep,
// consistently lit reading space instead of a patchwork of tiny rooms.
townMarginL = 6.;
townRoomW = townPaneSize.x+12.;
townRoomD = 8.;
townRoomH = townPaneSize.y+.34;
#endif
#ifdef TOWN_POST_LOBBY
// The transom is continuous across fourteen lights. Its common head is
// 3.945 m above the walk, including the double doorway. Use the same lobby
// on either side of every mullion. Contents and finishes are illustrative.
float townMailU = dot(vTownArtWorld.xz,vec2(.9034383,-.42871814))+2943.92573;
townSill = 3.945-townPaneSize.y;
townMarginL = townMailU-townPane.x;
townRoomW = 31.313;
townRoomD = 5.6;
townRoomH = 4.12;
#endif
// Inner jambs sit behind the glass, distinct from the exterior frame geometry.
vec2 townReveal = townPane + townRay.xy / townRay.z * mix(.10,.07,townStore);
float townRevealEdge = min(min(townReveal.x,townPaneSize.x-townReveal.x),min(townReveal.y,townPaneSize.y-townReveal.y));
vec3 townEntry = vec3(clamp(townReveal,vec2(0.0),townPaneSize) + vec2(townMarginL,townSill),0.0);
vec3 townFar = (step(vec3(0.0), townRay) * vec3(townRoomW, townRoomH, townRoomD) - townEntry) / townRay;
float townT = min(min(townFar.x, townFar.y), townFar.z);
vec3 townHit = townEntry + townRay * townT;
float townOnBack = step(townFar.z, min(townFar.x, townFar.y));
float townOnSide = (1.0 - townOnBack) * step(townFar.x, townFar.y);
float townOnFlat = 1.0 - townOnBack - townOnSide;
vec3 townWallC = mix(vec3(0.60, 0.56, 0.49), vec3(0.73, 0.71, 0.67), townH1);
townWallC = mix(townWallC, mix(vec3(0.44, 0.52, 0.56), vec3(0.62, 0.50, 0.40), townH6), step(0.78, townH2) * 0.8);
vec3 townFloorC = mix(vec3(0.20, 0.12, 0.07), vec3(0.42, 0.33, 0.24), townH3);
vec3 townSurface = townWallC * mix(1.0, 0.86, townOnSide);
if (townOnFlat > 0.5) townSurface = townRay.y < 0.0 ? townFloorC : vec3(0.78, 0.77, 0.74);
float townBackX = townHit.x / townRoomW;
float townDoorway = townOnBack * step(0.55, townH5) * step(abs(townBackX - (0.15 + 0.7 * townH6)), 0.09) * step(townHit.y, 2.05);
float townFurniture = townOnBack * step(0.25, townH4) * step(abs(townBackX - (0.2 + 0.6 * townH1)), 0.16 + 0.12 * townH2) * step(townHit.y, 0.55 + 0.45 * townH3);
float townPicture = townOnBack * step(0.6, townH3) * step(abs(townBackX - (0.3 + 0.4 * townH4)), 0.1) * step(abs(townHit.y - 1.55), 0.22);
townSurface = mix(townSurface, vec3(0.035, 0.032, 0.03), townDoorway);
townSurface = mix(townSurface, mix(vec3(0.09, 0.07, 0.06), vec3(0.30, 0.22, 0.15), townH6), townFurniture);
townSurface = mix(townSurface, mix(vec3(0.15, 0.2, 0.25), vec3(0.45, 0.33, 0.2), townH5), townPicture);
// Measure the two free axes of the surface. Including the hit axis makes
// every point on a floor or side wall look like a corner.
vec3 townClearance = min(townHit, vec3(townRoomW,townRoomH,townRoomD)-townHit);
float townCorner = townOnBack*min(townClearance.x,townClearance.y)
  + townOnSide*min(townClearance.y,townClearance.z)
  + townOnFlat*min(townClearance.x,townClearance.z);
float townDepthLight = mix(1.,.23,smoothstep(0.,townRoomD,townHit.z));
float townRoomLight = townDepthLight * mix(.48,1.,smoothstep(0.,.43,townCorner));
float townLamp = step(.93, townH6);
#ifdef TOWN_READING_ROOM
townLamp = .32;
townSurface = mix(vec3(.67,.62,.51),vec3(.34,.23,.15),townOnFlat*step(townRay.y,0.));
#endif
#ifdef TOWN_POST_LOBBY
townLamp = .40;
townSurface = mix(vec3(.49,.45,.38),vec3(.24,.23,.19),townOnFlat*step(townRay.y,0.));
#endif
// Shading and filtering are evaluated before any nonuniform branches.
vec2 townPanePixel = max(fwidth(townPane), vec2(.0005));
vec2 townHang = townReveal + townRay.xy/townRay.z*.055;
vec2 townHangPixel = max(fwidth(townHang),vec2(.0005));
float townRoomPixel = max(.003,length(fwidth(townHit)));
float townResolvedRoom = 1.-smoothstep(.06,.32,townRoomPixel);
float townTreatment = townArtHash(vec2(townRoomSeed * 17.3, 12.1));
float townBlindBottom = mix(.25,.92,townArtHash(vec2(townRoomSeed*5.1,13.7))) * townPaneSize.y;
float townCurtainW = (.14+.2*townArtHash(vec2(townRoomSeed*3.7,14.9))) * townPaneSize.x;
// Baseboard on the wall and a thin shadow at the wall to floor transition.
float townSkirt = (1.-townOnFlat)*(1.-smoothstep(.106-townRoomPixel,.106+townRoomPixel,townHit.y));
townSurface = mix(townSurface,vec3(.26,.21,.17),townSkirt*townResolvedRoom);
vec3 townInterior = townSurface*townRoomLight*(vec3(.38,.40,.45)+townLamp*vec3(.71,.45,.19));
#if NUM_DIR_LIGHTS == 1
// Project the current directional light through this aperture onto the
// visible wall or floor. Reuse its shadowed color from the surface lighting.
// No extra shadow lookup or light source is needed.
vec3 townSunWorld = inverseTransformDirection(directLight.direction,viewMatrix);
vec3 townSunRoom = vec3(dot(townSunWorld,townOpenE),dot(townSunWorld,townOpenUp),dot(townSunWorld,townOpenN));
if (townOpenKnown && townSunRoom.z>.05 && townResolvedRoom>0.) {
  vec2 townSunAt = townHit.xy + townSunRoom.xy*((townHit.z+mix(.10,.07,townStore))/townSunRoom.z) - vec2(townMarginL,townSill);
  vec2 townSunEdge = min(townSunAt,townPaneSize-townSunAt);
  if (townStore<.5 && townTreatment<.42) townSunEdge.y=min(townSunEdge.y,townBlindBottom-townSunAt.y);
  else if (townStore<.5 && townTreatment<.72) townSunEdge.x-=townCurtainW;
  float townPenumbra = .018 + .008*townHit.z + townRoomPixel;
  float townAperture = smoothstep(-townPenumbra,townPenumbra,min(townSunEdge.x,townSunEdge.y));
  float townCosine = townOnBack*townSunRoom.z - townOnFlat*sign(townRay.y)*townSunRoom.y - townOnSide*sign(townRay.x)*townSunRoom.x;
  townInterior += townSurface*min(directLight.color,vec3(9.))*(.093*max(0.,townCosine)*townAperture*townResolvedRoom*smoothstep(.05,.18,townSunRoom.z));
}
#endif
// Shelf edges and stock are inferred. The reading stacks align between
// successive panes by projecting the view ray into the same world plane.
// They stop at the head of the bookshelves and leave the clerestory clear.
#ifdef TOWN_POST_LOBBY
// A continuous bank of recessed mail boxes visible beyond the counter.
// All pattern scales are metres. As the projected width gets smaller
// than a pixel, collapse the metal details back to their average values.
vec2 townSlot = vec2(townHit.x,townHit.y-.48);
vec2 townSlotPitch = vec2(.30,.16);
vec2 townSlotUV = fract(townSlot/townSlotPitch);
vec2 townSlotEdge = (.5-abs(townSlotUV-.5))*townSlotPitch;
float townSlotMask = townOnBack * smoothstep(.40,.50,townHit.y)
  * (1.-smoothstep(1.93,2.03,townHit.y)) * smoothstep(.28,.36,abs(mod(townHit.x,6.)-3.));
float townSlotGroove = 1.-smoothstep(.005-townRoomPixel,.005+townRoomPixel,min(townSlotEdge.x,townSlotEdge.y));
float townSlotLock = 1.-smoothstep(.017-townRoomPixel,.017+townRoomPixel,
  length((townSlotUV-vec2(.81,.5))*townSlotPitch));
vec3 townMailMetal = vec3(.115,.10,.075)*(.88+.2*townArtHash(floor(townSlot/townSlotPitch)));
townMailMetal += (townSlotLock*vec3(.5,.36,.19)-townSlotGroove*.075)*(1.-smoothstep(.02,.09,townRoomPixel));
townInterior = mix(townInterior,townMailMetal,townSlotMask);
// Counter projects in front of the wall and slides behind each mullion.
vec2 townDesk = townEntry.xy + townRay.xy*(1.72/townRay.z);
float townDeskEdge = min(1.08-townDesk.y, min(townDesk.x-2.,13.9-townDesk.x));
float townDeskAA = max(.008,max(townHangPixel.x,townHangPixel.y)*1.4);
float townDeskIn = smoothstep(-townDeskAA,townDeskAA,townDeskEdge)*step(1.72,townHit.z);
vec3 townDeskWood = mix(vec3(.105,.041,.019),vec3(.29,.23,.16),
  smoothstep(1.-townDeskAA,1.+townDeskAA,townDesk.y));
townInterior = mix(townInterior,townDeskWood,townDeskIn);
#else
#ifdef TOWN_READING_ROOM
bool townShowRack = townPaneSize.y > 2.5;
float townRackZ = 2.75;
float townRackTop = 1.62;
float townPitch = .34;
#else
bool townShowRack = townStore>.5 && townH2>.31 && townPaneSize.y>=1.65;
float townRackZ = .45+townH3*.38;
float townRackTop = 1.24;
float townPitch = .41;
#endif
if (townShowRack && townOpenKnown) {
  vec2 townRack = townEntry.xy + townRay.xy*(townRackZ/townRay.z);
  float townRackLeft = townRack.x-townMarginL;
  float townRackSpan = townPaneSize.x;
  #ifdef TOWN_READING_ROOM
  townRackLeft = mod(dot(vTownArtWorld,townOpenE)+townRay.x*(townRackZ+.07)/townRay.z,3.65);
  townRackSpan = 2.7;
  #endif
  vec2 townEdge = vec2(min(townRackLeft-.06,townRackSpan-.06-townRackLeft),min(townRack.y-.1,townRackTop-townRack.y));
  float townRackWidth = max(.002, max(townHangPixel.x,townHangPixel.y)*(1.+townRackZ));
  float townInRack = smoothstep(-townRackWidth,townRackWidth,min(townEdge.x,townEdge.y))*step(townRackZ,townHit.z);
  float townTier = (townRack.y-.18)/townPitch;
  float townShelf = 1.-smoothstep(.023-townRackWidth,.023+townRackWidth,abs(fract(townTier+.5)-.5)*townPitch);
  float townPost = 1.-smoothstep(.035-townRackWidth,.035+townRackWidth,townEdge.x);
  float townShelfEdge = max(townShelf,townPost)*(1.-smoothstep(.04,.16,townRackWidth));
  #ifdef TOWN_PUBLIC_GLASS
    #ifdef TOWN_READING_ROOM
    float townStockWidth = .071;
    #else
    float townStockWidth = .18+.09*townH2;
    #endif
    float townItem = townRackLeft/townStockWidth;
    float townPack = townArtHash(vec2(floor(townItem),floor(townTier)));
    float townPackColor = townArtHash(vec2(floor(townItem)+2.,floor(townTier)-11.));
    float townStockFine = 1.-smoothstep(.16,.72,townRackWidth/townStockWidth);
    float townPackageEdge = min((.5-abs(fract(townItem)-.5))*townStockWidth-.006,
      (.46+townPack*.43-fract(townTier))*townPitch);
    float townPackage = smoothstep(-townRackWidth,townRackWidth,townPackageEdge)*step(.08,townPack);
    vec3 townSpine = mix(vec3(.065,.105,.115),vec3(.31,.128,.063),townPackColor);
    townSpine = mix(townSpine,vec3(.48,.41,.26),smoothstep(.76,.90,townPack));
    vec3 townStock = mix(vec3(.135,.115,.091),townSpine,townStockFine);
    float townStockMask = mix(.66,townPackage,townStockFine)*(1.-smoothstep(.18,.42,townRackWidth));
    townInterior = mix(townInterior,townStock,townStockMask*townInRack);
  #endif
  townInterior = mix(townInterior,vec3(.073,.050,.028),townShelfEdge*townInRack);
}
#endif
#ifdef TOWN_PUBLIC_GLASS
// Recessed luminous strips seen from the pavement, foreshortened on the
// actual ceiling plane. No lights are attached to the exterior of the shop.
float townCeiling = townOnFlat*step(0.,townRay.y);
vec2 townCeilUV = abs(mod(townHit.xz+vec2(.30,.12),vec2(2.86,2.38))-vec2(1.43,1.19));
float townStripEdge = min(.61-townCeilUV.x,.125-townCeilUV.y);
float townStrip = smoothstep(-townRoomPixel,townRoomPixel,townStripEdge);
townInterior += vec3(1.92,1.61,1.12)*townCeiling*townStrip*(1.-smoothstep(.12,.50,townRoomPixel));
#endif
// A pendant and its indirect pool in occasional occupied rooms. The shade
// sits between the back wall and the curtains and is clipped by the actual
// ray exit. It cannot slide across a jamb or hang in front of drawn blinds.
#if defined(USE_FOG) && !defined(FOG_EXP2) && !defined(TOWN_PUBLIC_GLASS)
float roomNight = clamp((2400.-fogFar)/1250.,0.,1.);
if (townOpenKnown && roomNight>.001 && townStore<.5 && townH6>.59 && townPaneSize.y>1.05) {
  float lampZ = .81+.71*townH4;
  float lampX = townMarginL + (.31+.38*townH2)*townPaneSize.x;
  float lampY = townRoomH - (.64+.42*townH5);
  vec2 atLamp = townEntry.xy + townRay.xy*(lampZ/townRay.z)-vec2(lampX,lampY);
  float softness = max(.006, max(townHangPixel.x,townHangPixel.y)*(1.+lampZ));
  float skirt = min(.118-abs(atLamp.y),.189-.325*atLamp.y-abs(atLamp.x));
  float cord = min(.008-abs(atLamp.x),atLamp.y-.09);
  float bulb = .054-length(atLamp-vec2(0.,-.11));
  float back = step(lampZ,townHit.z)*(1.-smoothstep(.07,.29,softness));
  float shade = smoothstep(-softness,softness,skirt);
  float light = smoothstep(-softness,softness,bulb);
  vec3 fixture = mix(vec3(.015),vec3(.98,.674,.376)*(.87-atLamp.y*2.),shade);
  fixture += light*vec3(1.,.83,.52);
  float stem = smoothstep(-softness,softness,cord)*(1.-smoothstep(.009,.055,softness));
  townInterior = mix(townInterior,fixture,back*max(max(shade,light),stem)*roomNight);
  vec3 lampDelta = townHit-vec3(lampX,lampY,lampZ);
  townInterior += roomNight*.092*vec3(1.,.605,.25)/(1.+1.76*dot(lampDelta,lampDelta));
}
#endif
if (townStore < .5 && townTreatment < 0.42) {
  float townCovered = smoothstep(-townHangPixel.y,townHangPixel.y,townHang.y-townBlindBottom);
  float townSlatResolved = 1.-smoothstep(.009,.042,townHangPixel.y);
  float townSlat = fract((townHang.y-townBlindBottom)*20.);
  vec3 townBlind = mix(vec3(.74,.72,.66),vec3(.62,.55,.45),step(.7,townH4));
  float townRail = 1.-smoothstep(.014-townHangPixel.y,.014+townHangPixel.y,abs(townHang.y-townBlindBottom));
  townBlind *= (.40 + .19*(smoothstep(.08,.5,townSlat)-.71)*townSlatResolved) * (1.-.27*townRail);
  townInterior = mix(townInterior,townBlind,townCovered);
} else if (townStore < .5 && townTreatment < 0.72) {
  float townGather = min(townHang.x,townPaneSize.x-townHang.x);
  float townFold = sin(townGather*38.+townH1*6.+townHang.y*.6)*(1.-smoothstep(.02,.09,townHangPixel.x));
  float townHem = townCurtainW * (1.-.27*sin(3.14159*clamp(townHang.y/townPaneSize.y,0.,1.)));
  float townCovered = 1.-smoothstep(townHem-townHangPixel.x,townHem+townHangPixel.x,townGather);
  vec3 townFabric = mix(vec3(.72,.68,.58),mix(vec3(.42,.14,.12),vec3(.30,.40,.34),townH2),step(.55,townH5));
  townInterior = mix(townInterior,townFabric*(.36+.145*townFold),townCovered);
}
// The interior reveal catches more sky at the lower sill and is darkest
// just inside the head. Glass keeps its reflection across that shadow.
float townInnerSill = (1.-smoothstep(.0,.04,townReveal.y))*smoothstep(0.,.05,-townRay.y);
vec3 townJamb = mix(vec3(.034,.040,.039),vec3(.17,.15,.12),townInnerSill);
townInterior = mix(townJamb,townInterior,smoothstep(.0,.045,townRevealEdge));
// Two dielectric interfaces: reflection rises toward grazing incidence without
// doubling an already near-total reflection or adding light at the silhouette.
float townGlassCos = clamp(dot(normal,normalize(vViewPosition)),0.0,1.0);
float townSingleFresnel = 0.04 + 0.96 * pow(1.0-townGlassCos,5.0);
float townFresnel = 2.0 * townSingleFresnel / (1.0+townSingleFresnel);
vec3 townReflection = totalSpecular * (2.0 / (1.0+townSingleFresnel));
// The sky lighting above comes from the existing roughness filtered
// environment. At street level the same environment is too distant to
// show motion. Project the reflected ray onto two approximate local depth
// planes. The image follows the street and passes behind the frames. Its
// position is continuous across neighbouring panes and across tile loads.
vec3 townMirror = reflect(townGlassDir,inverseTransformDirection(normal,viewMatrix));
vec2 townMirrorSlope = vec2(dot(townMirror,townOpenE),townMirror.y)
    / max(.045,dot(townMirror,townOpenN));
vec2 townMirrorOrigin = vec2(dot(vTownArtWorld,townOpenE),townPane.y+townSill);
#ifdef TOWN_POST_LOBBY
townMirrorOrigin.x = townMailU;
#endif
// Projected footprint includes the angular spread as well as the window
// position. Filter before branching so distant details never stipple.
vec2 townMirrorPixel = fwidth(townMirrorOrigin);
vec2 townMirrorSpread = fwidth(townMirrorSlope);
float townMirrorWeight = (1.-smoothstep(32.,76.,length(townOpenView)))
  * smoothstep(.07,.23,townRay.z)*smoothstep(.65,.96,townOpenEL);
if (townOpenKnown && townMirrorWeight>.001) {
  float townMirrorGround = max(.01,townMirrorOrigin.y)/max(.012,-townMirrorSlope.y);
  float townLandscape = smoothstep(-.19,.13,townMirrorSlope.y);
  vec3 townGroundImage = mix(vec3(.32,.295,.244),vec3(.078,.097,.071),
    smoothstep(3.,15.,townMirrorGround));
  #ifdef TOWN_PUBLIC_GLASS
    // Paving, the dark road and a sunlit far verge. The line positions
    // and widths are an approximation, particularly away from Main.
    float townRoadImage = smoothstep(5.8,6.8,townMirrorGround)
      * (1.-smoothstep(18.,19.,townMirrorGround));
    townGroundImage = mix(vec3(.38,.353,.30),vec3(.157,.151,.134),townRoadImage);
    townGroundImage = mix(townGroundImage,vec3(.155,.198,.074),smoothstep(22.,25.,townMirrorGround));
    townGroundImage *= .77+.17*townLandscape;
  #endif
  // Keep the reflected sun and cloud highlights in the upper panes.
  // Restrict the added ground shading to downward facing rays.
  vec3 townMirrorScene = mix(townReflection,townFresnel*townGroundImage,
      (1.-smoothstep(-.09,-.01,townMirrorSlope.y))*.78);
  #ifdef TOWN_PUBLIC_GLASS
    #ifdef TOWN_POST_LOBBY
    // Front of Town Hall across the green. The endpoints are the projection
    // of its footprint onto the postal frontage axis from civic-details.json.
    // The clock stage, roof pitch and windows are deliberately low detail.
    vec2 townBlock = townMirrorOrigin + 40.*townMirrorSlope;
    float townFarBlur = .21+max(townMirrorSpread.x,townMirrorSpread.y)*26.;
    float townSpire = abs(townBlock.x-26.9);
    float townRoof = 12.1+max(0.,2.2-abs(townBlock.x-26.9)*.25);
    float townBlockEdge = min(townRoof-townBlock.y,min(townBlock.x-6.7,46.6-townBlock.x));
    townBlockEdge = max(townBlockEdge,min(3.6-townSpire,24.4-townBlock.y-townSpire*1.56));
    float townBlockFoot = smoothstep(-townFarBlur,townFarBlur,min(townBlockEdge,townBlock.y));
    #else
    vec2 townBlock = townMirrorOrigin + 26.*townMirrorSlope;
    float townFarBlur = .20+max(townMirrorSpread.x,townMirrorSpread.y)*18.;
    float townRoof = 7.5+3.5*townArtHash(vec2(floor(townBlock.x/15.),42.));
    float townBlockEdge = min(townRoof-townBlock.y,12.-mod(townBlock.x,15.));
    float townBlockFoot = smoothstep(-townFarBlur,townFarBlur,min(townBlockEdge,townBlock.y));
    #endif
    vec2 townOpposite = abs(mod(townBlock-vec2(1.,.48),vec2(3.65,4.76))-vec2(1.825,2.38));
    float townSash = smoothstep(-townFarBlur,townFarBlur,min(.76-townOpposite.x,1.42-townOpposite.y));
    vec3 townBrickImage = mix(vec3(.40,.172,.093),vec3(.042,.072,.085),townSash);
    townBrickImage *= .74+.26*smoothstep(.0,.48,townBlockEdge);
    townMirrorScene = mix(townMirrorScene,townFresnel*townBrickImage,
      .84*townBlockFoot*(1.-smoothstep(.8,2.7,townFarBlur)));
  #endif
  // A nearer plane breaks up the reflected horizon with local crowns,
  // gaps and trunks. The broad features persist as leaf detail fades.
  vec2 townTrees = townMirrorOrigin + 15.*townMirrorSlope;
  float townTreeBlur = .09 + max(townMirrorPixel.x,townMirrorPixel.y)*.6
    + 10.*max(townMirrorSpread.x,townMirrorSpread.y);
  float townTreeSeed = townArtHash(vec2(floor(townTrees.x/13.),9.37));
  float townBole = abs(mod(townTrees.x,13.)-5.9-1.2*townTreeSeed);
  float townLeaves = townArtHash(floor(townTrees*2.35));
  float townTwig = (townLeaves-.5)*(1.-smoothstep(.10,.45,townTreeBlur));
  float townCanopyEdge = 3.05+1.37*townTreeSeed-length(vec2(townBole,
      (townTrees.y-6.6-townTreeSeed*2.)*.91))+townTwig*1.6;
  float townTreeEdge = max(townCanopyEdge,min(.17-townBole,7.-townTrees.y));
  float townCanopy = smoothstep(-townTreeBlur,townTreeBlur,min(townTreeEdge,townTrees.y));
  vec3 townLeavesImage = mix(vec3(.027,.048,.041),vec3(.21,.26,.087),
       smoothstep(-.30,1.15,townTwig+.8-.25*townCanopyEdge));
  townMirrorScene = mix(townMirrorScene,townFresnel*townLeavesImage,
    townCanopy*.91*(1.-smoothstep(.52,1.8,townTreeBlur)));
  ${REFLECT_BLOCK}
  townReflection = mix(townReflection,townMirrorScene,townMirrorWeight);
}
// Thin rubber gaskets and dust at the putty edge resolve only up close.
// Shade the border with the existing lighting instead of black screen lines.
float townSeal = 0.;
if (townOpenKnown) {
  vec2 townEdge = min(townPane,townPaneSize-townPane);
  vec2 townSealMask = (vec2(1.)-smoothstep(vec2(.009)-townPanePixel,vec2(.009)+townPanePixel,townEdge))
    *(vec2(1.)-smoothstep(vec2(.009),vec2(.046),townPanePixel));
  townSeal = max(townSealMask.x,townSealMask.y);
  float townDust = 1.-smoothstep(0.,.071,townEdge.y);
  townReflection *= 1.-.17*townDust;
}
// Restrained blue green absorption through thick display glass. A narrow
// edge of reflected light sits just inside the dark glazing bead.
float townBeadDistance = min(min(townPane.x,townPaneSize.x-townPane.x),min(townPane.y,townPaneSize.y-townPane.y));
float townBeadPixel = max(townPanePixel.x,townPanePixel.y);
float townBead = (1.-smoothstep(.005,.009+townBeadPixel,abs(townBeadDistance-.016)))
    *(1.-smoothstep(.003,.026,townBeadPixel));
townReflection *= vec3(.89,1.,1.08);
if (townOpenKnown) townReflection += vec3(.09,.114,.122)*townBead;
// Fixed room seeds keep the same lights on through turns and reloads.
#if defined(USE_FOG) && !defined(FOG_EXP2)
float townEvening = clamp((2400.-fogFar)/1250.,0.,1.);
#ifdef TOWN_PUBLIC_GLASS
  float townOccupied = 1.;
  vec3 townFixtureColor = vec3(1.,.708,.412);
#else
  float townOccupied = step(.59,townH6);
  vec3 townFixtureColor = mix(vec3(1.,.445,.139),vec3(.89,.812,.668),townH3*townH3);
#endif
// Add bounced lamplight to the interior, not the outer glazing. The
// counter, curtains, shelves and recess still occlude the back wall.
float townShadeEdge = smoothstep(.0,.087,townRevealEdge);
vec3 townLampGlow = townFixtureColor*(townInterior*4.25+vec3(.295)*townShadeEdge*(.47+townRoomLight));
townInterior = mix(townInterior,townInterior*vec3(.14,.21,.36)+townOccupied*townLampGlow,townEvening);
townReflection *= mix(vec3(1.),vec3(.56,.65,.86),townEvening);
#endif
// The inner stop casts a wider shadow at the head. Model it separately
// from the reflection on the outside surface. Keep the public curtain
// walls open and give smaller sash windows a narrow painted bevel.
float townRebate = 0.;
vec3 townStop = vec3(0.);
if (townOpenKnown && townStore<.5 && townOpenEL>.94 && townPaneSize.x>.35 && townPaneSize.y>.47) {
  vec2 edgeM = min(townPane,townPaneSize-townPane);
  float edgeDist = min(edgeM.x,edgeM.y);
  float frameAA = max(.001,.52*max(townPanePixel.x,townPanePixel.y));
  float frameFade = 1.-smoothstep(.024,.086,frameAA);
  float stopW = .036;
  float lower = smoothstep(.0,.014,edgeM.x-townPane.y);
  float lip = 1.-smoothstep(.001,.006+frameAA,abs(edgeDist-.021));
  float paint = .09+.08*townH5+.055*lip+.087*lower;
  townStop = vec3(.954,.969,.972)*paint;
  townRebate = frameFade*(1.-smoothstep(stopW-frameAA,stopW+frameAA,edgeDist));
  float head = townPaneSize.y-townPane.y;
  float depthShade = smoothstep(.025,.153,edgeDist)*smoothstep(.036,.272,head);
  townInterior *= mix(1.,.52+.48*depthShade,frameFade);
  // Low sky is blue in the top light, muted by old tinted panes.
  float upper = smoothstep(.02,.32,townMirror.y);
  townReflection += vec3(.079,.154,.225)*townFresnel*upper*(.53+.47*townH4);
  #ifndef TOWN_PUBLIC_GLASS
    if (townPaneSize.y>.86 && townPaneSize.y<1.68 && townPaneSize.x<2.15) {
      // Match the existing trim geometry. The recessed lower sash is behind
      // the upper one. Project its meeting rail into the room, so depth and
      // foreshortening vary correctly as the car passes the window.
      float meeting = townPaneSize.y*.5;
      float lowerSash = 1.-smoothstep(meeting-frameAA,meeting+frameAA,townPane.y);
      vec2 seating = townPane + .028*lowerSash*townRay.xy/townRay.z;
      float side = min(seating.x,townPaneSize.x-seating.x);
      float overlap = min(side,meeting-seating.y);
      float tongue = lowerSash*(1.-smoothstep(.016-frameAA,.029+frameAA,overlap));
      tongue *= frameFade*smoothstep(.084,.29,townRay.z);
      // The meeting face catches some skylight. The return behind it is
      // considerably darker and still visible between the two panes.
      townRebate = max(townRebate,tongue);
      townStop *= 1.-.44*tongue;
      float railSoft = .024+townPanePixel.y;
      float airGap = abs(seating.y-meeting);
      float shadeLine = (1.-smoothstep(.017,.051+railSoft,airGap))*frameFade;
      townInterior *= 1.-shadeLine*.39;
      townReflection *= (1.-.26*shadeLine)*mix(1.12,.79,lowerSash);
      #if NUM_DIR_LIGHTS == 1
        // Extend the frame's real directional shadow over the thin
        // fabric immediately inside it. No extra shadow lookup.
        vec2 slope = townSunRoom.xy/max(.15,townSunRoom.z);
        vec2 aperture = townHang + slope*.23;
        vec2 bound = min(aperture,townPaneSize-aperture);
        float inLight = smoothstep(-railSoft,railSoft,min(bound.x,bound.y));
        float railFall = abs(townHang.y+slope.y*.19-meeting);
        inLight *= smoothstep(.018-railSoft,.018+railSoft,railFall);
        float facing = smoothstep(.07,.29,townSunRoom.z)*frameFade;
        float sunFabric = facing*clamp(dot(directLight.color,vec3(.09,.13,.055)),0.,1.);
        // Limit the golden cast to covered parts of a blind or curtain.
        float screenMask = townTreatment<.42
          ? smoothstep(-railSoft,railSoft,townHang.y-townBlindBottom)
          : (townTreatment<.72 ? 1.-smoothstep(.68*townCurtainW,townCurtainW,
              min(townHang.x,townPaneSize.x-townHang.x)) : 0.);
        townInterior *= 1.+vec3(.77,.57,.34)*sunFabric*inLight*screenMask
          * smoothstep(.005,.037,townRevealEdge);
      #endif
    }
  #endif
  #if defined(USE_FOG) && !defined(FOG_EXP2)
    townStop *= mix(vec3(1.),vec3(.178,.222,.36),townEvening);
  #endif
}
vec3 townGlassLight = townReflection + townInterior*(1.-townFresnel)*mix(.32,.34,townStore)*vec3(.88,.965,.99);
townGlassLight = mix(townGlassLight,townStop,townRebate);
outgoingLight = mix(townGlassLight, .18*totalDiffuse+.18*townReflection, townSeal);
`;

/**
 * Door leaves: a six-panel layout (stiles, lock rail and raised fields) on
 * ordinary doors, horizontal sections on wide doors, a small knob on the
 * latch side and a period colour per door. Relief is a height field read by
 * the existing derivative bump. Colours are an authored New England palette.
 */
export const DOOR_PANEL_GLSL = `
${OPENING_FRAME}
vec2 townDoorPixel = max(fwidth(townOpenUV*townOpenSize),vec2(.0005));
if (townOpenKnown) {
  vec2 townDoor = clamp(townOpenUV, 0.0, 1.0) * townOpenSize;
  float townDoorW = townOpenSize.x, townDoorH = townOpenSize.y;
  // Black, barn red, navy, hunter green, white and stained wood.
  vec3 townDoorColor = townOpenSeed < 0.2 ? vec3(0.018,0.02,0.022) : townOpenSeed < 0.38 ? vec3(0.23,0.035,0.03)
    : townOpenSeed < 0.52 ? vec3(0.028,0.045,0.085) : townOpenSeed < 0.64 ? vec3(0.03,0.07,0.045)
    : townOpenSeed < 0.86 ? vec3(0.72,0.71,0.66) : vec3(0.16,0.08,0.035);
  #ifndef TOWN_DOOR_KEEP_COLOR
  diffuseColor.rgb = mix(diffuseColor.rgb, townDoorColor, 0.9);
  #endif
  float townField = 0.0;
  if (townDoorW > 1.6) {
    // Sectional doors: four horizontal sections with shallow recessed panels.
    float townSection = fract(townDoor.y / (townDoorH / 4.0));
    townField = -0.004 * (1.0 - smoothstep(0.0, 0.035, townSection)) - 0.004 * (1.0 - smoothstep(0.965, 1.0, townSection));
    if (townDoorW>2.2 && townDoorH>1.65 && townOpenEL>.95) {
      float columns = max(3.,floor(townDoorW/.68+.5));
      vec2 cells = vec2(columns,4.);
      vec2 panel = (.5-abs(fract(townOpenUV*cells)-.5))*townOpenSize/cells;
      float inset = min(panel.x-.052,panel.y-.063);
      float soft = .004+.48*max(townDoorPixel.x,townDoorPixel.y);
      float resolved = 1.-smoothstep(.03,.105,soft);
      float groove = (1.-smoothstep(.006,.039+soft,abs(inset-.018)))*resolved;
      float field = smoothstep(.009-soft,.06+soft,inset);
      float lap = (1.-smoothstep(.003,.011+soft,panel.y))*resolved;
      townField += (.004*field-.007*groove)*resolved;
      diffuseColor.rgb *= 1.+.057*field-.27*groove-.47*lap;
      // A shaded rubber weatherstrip and a little grit just above the drive.
      float rubber = 1.-smoothstep(.035-soft,.035+soft,townDoor.y);
      float soiling = 1.-smoothstep(.014,.31,townDoor.y);
      diffuseColor.rgb = mix(diffuseColor.rgb*(1.-.28*soiling),vec3(.027,.023,.019),rubber);
    }
  } else {
    float townS = townDoorH / 2.03;
    float townX = townDoor.x, townY = townDoor.y / townS;
    float townCol = step(townDoorW * 0.5, townX);
    float townX0 = mix(0.12, townDoorW * 0.5 + 0.05, townCol), townX1 = mix(townDoorW * 0.5 - 0.05, townDoorW - 0.12, townCol);
    vec2 townRow = townY < 0.9 ? vec2(0.2, 0.9) : townY < 1.58 ? vec2(1.1, 1.58) : vec2(1.7, 1.93);
    vec2 townIn = vec2(min(townX - townX0, townX1 - townX), min(townY - townRow.x, townRow.y - townY) * townS);
    float townInside = min(townIn.x, townIn.y);
    townField = townInside > 0.0 ? -0.009 + 0.007 * smoothstep(0.0, 0.035, townInside) : 0.0;
    diffuseColor.rgb *= townInside > 0.0 ? mix(0.9, 1.0, smoothstep(0.0, 0.035, townInside)) : 1.0;
    // Knob on the latch side, about 0.95 m up.
    // A narrow inset in each stile reads as an inner panel moulding.
    float townBevel = smoothstep(.006,.015,townInside)*(1.-smoothstep(.024,.036,townInside));
    diffuseColor.rgb *= 1.0-.193*townBevel;
    float townKnob = 1.0 - smoothstep(0.022, 0.03, length(vec2(townX - (townDoorW - 0.075), townDoor.y - 0.95)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.42, 0.2), townKnob);
    townField += 0.012 * townKnob;
  }
  townArtHeight = townField;
}
`;

export const DOOR_PANEL_NORMAL = `
#include <normal_fragment_maps>
vec3 townDoorDx = dFdx(-vViewPosition), townDoorDy = dFdy(-vViewPosition);
vec3 townDoorR1 = cross(townDoorDy, normal), townDoorR2 = cross(normal, townDoorDx);
float townDoorDet = dot(townDoorDx, townDoorR1);
vec2 townDoorGrad = vec2(dFdx(townArtHeight), dFdy(townArtHeight));
if (abs(townDoorDet) > 1e-10) normal = normalize(abs(townDoorDet) * normal - sign(townDoorDet) * (townDoorGrad.x * townDoorR1 + townDoorGrad.y * townDoorR2));
`;
