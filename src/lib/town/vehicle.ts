import * as THREE from 'three';
import { twilight, wetness } from './weather';
import { contactGeometry, finishContact } from './vehicle-contact';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Authored, unbranded compact touring car. Metres, Y up, forward -Z; origin is the road contact plane. */
export const TOURING_CAR_DIMENSIONS = Object.freeze({ length: 4.46, bodyWidth: 1.88, mirrorWidth: 2.28, wheelbase: 2.65, wheelRadius: 0.337 });
/** `rollRadians`/`pitchRadians` lean the sprung body on its suspension; wheels stay on the road. */
export type VehicleUpdate = { distanceM: number; steeringRadians: number; braking: boolean; rollRadians?: number; pitchRadians?: number };
export type VehicleResources = { geometries: number; materials: number; triangles: number; drawCalls: number; geometryBytes: number; textures: number; wheels: number; disposed: boolean };
export type TouringCar = { root: THREE.Group; wheels: readonly THREE.Group[]; update(input: VehicleUpdate): void; resources(): VehicleResources; dispose(): void };
type Point = readonly [number, number, number];
type Material = THREE.MeshStandardMaterial;
type Batch = Map<Material, THREE.BufferGeometry[]>;
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const WHEEL_NAMES = ['Drive wheel | front left', 'Drive wheel | front right', 'Drive wheel | rear left', 'Drive wheel | rear right'];
const BODY_PIVOT_Y = 0.55;
const MAX_LEAN = 0.06;

// Attach the water film to the local panel, so it doesn't swim when the
// suspension moves. The projection unfolds the sides and both windscreens
// away from the crown. Fade each bead out as it falls below pixel size.
function waterFilm(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.touringWater = wetness;
  shader.vertexShader = 'varying vec2 touringFilmUV;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
#include <begin_vertex>
vec2 panelOffset = position.xz-vec2(0.,.4);
touringFilmUV = (position.xz + clamp(panelOffset * vec2(1.5,1.1),-1.,1.) * (1.52-position.y)*.74)*29.;
`);
  shader.fragmentShader = 'varying vec2 touringFilmUV; uniform float touringWater;\n' + shader.fragmentShader.replace(
    '#include <clearcoat_normal_fragment_maps>', `
#include <clearcoat_normal_fragment_maps>
#ifdef USE_CLEARCOAT
vec2 filmDx=dFdx(touringFilmUV), filmDy=dFdy(touringFilmUV);
float filmFootprint = max(length(filmDx),length(filmDy));
float film = touringWater*(1.-smoothstep(.21,.69,filmFootprint));
if(film>.001) {
  vec3 seed = fract(floor(touringFilmUV).xyx*vec3(.1031,.11369,.13787));
  seed += dot(seed,seed.yzx+19.19);
  seed = fract((seed.xxy+seed.yzz)*seed.zyx);
  vec2 radial = fract(touringFilmUV)-.5-(seed.xy-.5)*.49;
  float radius = .039+.153*seed.z*seed.z;
  float edge = .025+.44*filmFootprint;
  float coverage = film*(1.-smoothstep(radius-edge,radius+edge,length(radial)))
    *smoothstep(.09,.58,seed.z);
  vec2 slope = vec2(dot(filmDx,radial),dot(filmDy,radial)) / max(.002,radius*filmFootprint);
  vec3 drop = vec3(slope,0.);
  clearcoatNormal = normalize(clearcoatNormal+(drop-normal*dot(normal,drop))*.44*coverage);
  normal = mix(normal,clearcoatNormal,.43*coverage);
  normal = normalize(normal);
  diffuseColor.rgb *= 1.-.19*coverage;
}
#endif
`);
}

/** Smooth section interpolation; the result remains inside its two bracketing design stations. */
function profile(z: number, stations: readonly (readonly number[])[], field: number): number {
  let i = 0;
  while (i < stations.length - 2 && z > stations[i + 1][0]) i++;
  const a = stations[i], b = stations[i + 1];
  const t = THREE.MathUtils.clamp((z - a[0]) / (b[0] - a[0]), 0, 1);
  const prev = stations[Math.max(0, i - 1)], next = stations[Math.min(stations.length - 1, i + 2)];
  const m0 = (b[field] - prev[field]) / (b[0] - prev[0]);
  const m1 = (next[field] - a[field]) / (next[0] - a[0]);
  const v = (2 * t ** 3 - 3 * t ** 2 + 1) * a[field] + (t ** 3 - 2 * t ** 2 + t) * m0 * (b[0] - a[0])
    + (-2 * t ** 3 + 3 * t ** 2) * b[field] + (t ** 3 - t ** 2) * m1 * (b[0] - a[0]);
  return THREE.MathUtils.clamp(v, Math.min(a[field], b[field]), Math.max(a[field], b[field]));
}

function meshData(vertices: number[], indices: number[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(vertices.length / 3 * 2), 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function panel(points: Point[], bulge = 0): THREE.BufferGeometry {
  // Bilinear patch with a gently bowed centre; winding is supplied outward by the caller.
  const vertices: number[] = [], indices: number[] = [], segments = 8;
  const normal = new THREE.Vector3().subVectors(new THREE.Vector3(...points[1]), new THREE.Vector3(...points[0]))
    .cross(new THREE.Vector3().subVectors(new THREE.Vector3(...points[3]), new THREE.Vector3(...points[0]))).normalize();
  for (let j = 0; j <= segments; j++) for (let i = 0; i <= segments; i++) {
    const u = i / segments, v = j / segments;
    for (let k = 0; k < 3; k++) vertices.push(points[0][k] * (1 - u) * (1 - v) + points[1][k] * u * (1 - v)
      + points[2][k] * u * v + points[3][k] * (1 - u) * v + normal.getComponent(k) * bulge * Math.sin(u * Math.PI) * Math.sin(v * Math.PI));
  }
  for (let j = 0; j < segments; j++) for (let i = 0; i < segments; i++) {
    const a = j * (segments + 1) + i, b = a + 1, c = b + segments + 1, d = c - 1;
    indices.push(a, b, c, a, c, d);
  }
  return meshData(vertices, indices);
}

function roundedPlate(width: number, height: number, radius: number, depth = 0.008): THREE.BufferGeometry {
  const x = -width / 2, y = -height / 2, r = Math.min(radius, width / 2, height / 2), s = new THREE.Shape();
  s.moveTo(x + r, y); s.lineTo(x + width - r, y); s.quadraticCurveTo(x + width, y, x + width, y + r);
  s.lineTo(x + width, y + height - r); s.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  s.lineTo(x + r, y + height); s.quadraticCurveTo(x, y + height, x, y + height - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 4, steps: 1 });
  g.translate(0, 0, -depth / 2);
  return g;
}

export function createTouringCar(): TouringCar {
  const root = new THREE.Group();
  root.name = 'Your car'; root.userData.vehicleVersion = 'webster-touring-v4'; root.userData.dimensions = TOURING_CAR_DIMENSIONS;
  const materials = new Set<THREE.Material>(), geometries = new Set<THREE.BufferGeometry>();
  const material = (name: string, color: number, roughness: number, metalness = 0): Material => {
    const m = new THREE.MeshStandardMaterial({ name, color, roughness, metalness }); materials.add(m); return m;
  };
  // Metallic base under a glossy clear coat: the coat carries crisp sky and
  // horizon reflections along the flanks; the flake layer keeps a soft sheen.
  const paint = new THREE.MeshPhysicalMaterial({ name: 'Touring | deep mineral teal metallic', color: 0x106261, roughness: 0.295, metalness: 0.52,
    clearcoat: 1.0, clearcoatRoughness: 0.061, envMapIntensity: 1.17 }); materials.add(paint);
  // Pearlescent pigment changes from mineral blue to sea green across
  // the curvature. Modulate only the base coat so the real sky remains
  // visible in the varnish. Local height keeps road dust on the sills.
  paint.onBeforeCompile = shader => {
    shader.vertexShader = 'varying float touringPanelHeight;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\ntouringPanelHeight = position.y;');
    shader.fragmentShader = 'varying float touringPanelHeight;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
#include <color_fragment>
float touringFace = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0., 1.);
float touringSkirt = smoothstep(.26,.68,touringPanelHeight);
diffuseColor.rgb *= mix(vec3(.59,1.28,1.01), vec3(.85,.81,1.12), touringFace*touringFace);
diffuseColor.rgb = mix(diffuseColor.rgb*.60+vec3(.009,.007,.005), diffuseColor.rgb, touringSkirt);`);
    waterFilm(shader);
  };
  paint.customProgramCacheKey = () => 'touring-mineral-pigment-v2';
  const shadowPaint = material('Touring | lower satin teal', 0x183c40, 0.41, 0.35);
  const rubber = material('Touring | fine matte tyre rubber', 0x141617, 0.84);
  const trim = material('Touring | graphite seals and grille', 0x131d21, 0.52, 0.12);
  const alloy = material('Touring | machined aluminium', 0xc2c8c9, 0.27, 0.86);
  const darkAlloy = material('Touring | graphite wheel barrel', 0x3c474c, 0.33, 0.76);
  const chrome = material('Touring | satin brightwork', 0xaebfc3, 0.23, 0.85);
  const glass = new THREE.MeshPhysicalMaterial({ name: 'Touring | smoked automotive glass', color: 0x102529, metalness: 0, roughness: 0.06,
    clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, opacity: 0.61, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.64 }); materials.add(glass);
  glass.onBeforeCompile = (shader) => {
    waterFilm(shader);
    if (!shader.fragmentShader.includes('#include <opaque_fragment>')) throw new Error('Touring glass shader anchor changed.');
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
float touringGlassAngle = 1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
diffuseColor.a = mix(opacity, 0.96, pow(touringGlassAngle, 5.0));
#include <opaque_fragment>`);
  };
  glass.customProgramCacheKey = () => 'touring-dielectric-glass-v2';
  const interior = material('Touring | warm charcoal interior', 0x292c2b, 0.9);
  const red = material('Touring | ruby rear lamp', 0xb50a17, 0.19, 0.14);
  red.emissive.setHex(0xff0a04); red.emissiveIntensity = .47;
  // The optical backing is separate from the lit perimeter. Reversing
  // segments stay silver and the smoked border remains dark under braking.
  const lens = material('Touring | garnet lens backing', 0x500412, .16, .47);
  const led = material('Touring | warm white running lamps', 0xe2e8df, 0.21, 0.22); led.emissive.setHex(0xfff4d8); led.emissiveIntensity = 0.65;
  const amber = material('Touring | amber reflectors', 0xc67d27, 0.29, 0.13);
  const plate = material('Touring | ivory registration plate', 0xd4d8ca, 0.5, 0.06);
  const enamel = material('Touring | registration enamel', 0x951f26, 0.48);
  const caliperMaterial = material('Touring | brake caliper', 0x62676a, 0.65, 0.5);
  let disposed = false;

  // Ambient contact beneath the chassis and tyres remains on the road plane,
  // independent of sprung-body lean and directional-shadow quality. No atlas,
  // render target or per-frame allocation is needed for this six-vertex patch.
  const contactMaterial = new THREE.MeshBasicMaterial({ name: 'Touring | soft contact shade' });
  finishContact(contactMaterial);
  const footprint = contactGeometry();
  const contact = new THREE.Mesh(footprint, contactMaterial);
  contact.name = contactMaterial.name; contact.userData.vehicleRole = 'road-contact';
  root.add(contact); materials.add(contactMaterial); geometries.add(footprint);

  function add(batch: Batch, g: THREE.BufferGeometry, m: Material, position: Point = [0, 0, 0], rotation: Point = [0, 0, 0], scale: Point = [1, 1, 1]): void {
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...scale)));
    const list = batch.get(m) ?? []; list.push(g); batch.set(m, list);
  }
  function tube(batch: Batch, points: Point[], radius: number, m: Material, closed = false): void {
    let curve: THREE.Curve<THREE.Vector3>;
    if (closed) {
      const outline = new THREE.CurvePath<THREE.Vector3>();
      for (let i = 0; i < points.length; i++) outline.add(new THREE.LineCurve3(new THREE.Vector3(...points[i]), new THREE.Vector3(...points[(i + 1) % points.length])));
      curve = outline;
    } else curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
    add(batch, new THREE.TubeGeometry(curve, Math.max(4, points.length * (points.length > 18 ? 1 : radius < .006 ? 2 : 4)), radius, 5, closed), m);
  }
  function finish(batch: Batch, parent: THREE.Group): void {
    for (const [m, sources] of batch) {
      const normalized = sources.map((g) => { const out = g.index ? g.toNonIndexed() : g; if (out !== g) g.dispose(); return out; });
      const g = mergeGeometries(normalized, false);
      for (const input of normalized) input.dispose();
      if (!g) throw new Error(`Cannot merge touring car ${m.name}`);
      geometries.add(g); g.computeBoundingSphere(); g.computeBoundingBox();
      const mesh = new THREE.Mesh(g, m); mesh.name = m.name; mesh.castShadow = m !== glass && m !== led && m !== red; mesh.receiveShadow = true;
      parent.add(mesh);
    }
  }

  const body: Batch = new Map();
  // The continuous pressed-metal envelope has real curved wheel openings, instead of tyres over a solid cuboid.
  const stations = [[-2.23, 0.69, 0.77], [-2.12, 0.846, 0.875], [-1.8, 0.91, 0.985], [-1.325, 0.925, 1.035], [-0.75, 0.918, 1.055],
    [0, 0.92, 1.055], [0.65, 0.924, 1.04], [1.325, 0.925, 1.04], [1.84, 0.905, 0.992], [2.13, 0.843, 0.895], [2.23, 0.755, 0.80]];
  const width = (z: number) => profile(z, stations, 1), top = (z: number) => profile(z, stations, 2);
  const arch = (z: number) => {
    let base = 0.285 + .174 * THREE.MathUtils.smoothstep(z, 1.683, 2.14);
    for (const axle of [-1.325, 1.325]) { const d = z - axle; if (Math.abs(d) < 0.393) base = Math.max(base, 0.337 + Math.sqrt(0.393 ** 2 - d ** 2)); }
    return base;
  };
  const vertices: number[] = [], indices: number[] = [], nz = 128, nr = 16;
  for (let j = 0; j <= nz; j++) {
    const z = -2.23 + j / nz * 4.46, w = width(z), h = top(z), bottom = arch(z);
    const ring = [[0, h + 0.008], [0.55 * w, h + 0.003], [0.82 * w, h - 0.019], [0.97 * w, h - 0.08], [w, h - 0.17],
      [0.998 * w, bottom + 0.035], [0.96 * w, bottom], [0.7 * w, bottom - 0.008], [0, bottom - 0.01],
      [-0.7 * w, bottom - 0.008], [-0.96 * w, bottom], [-0.998 * w, bottom + 0.035], [-w, h - 0.17], [-0.97 * w, h - 0.08], [-0.82 * w, h - 0.019], [-0.55 * w, h + 0.003]];
    for (const [x, y] of ring) vertices.push(x, y, z);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) {
    const a = j * nr + i, b = j * nr + (i + 1) % nr, c = b + nr, d = a + nr;
    indices.push(a, d, b, b, d, c);
  }
  // Separate flat end caps avoid averaging fascia normals into the long body highlights.
  add(body, meshData(vertices, indices), paint);
  for (const end of [-1, 1]) {
    const z = end * 2.23, ring = vertices.slice((end < 0 ? 0 : nz * nr) * 3, (end < 0 ? nr : (nz + 1) * nr) * 3), vs = [...ring, 0, (top(z) + arch(z)) / 2, z], ix: number[] = [];
    for (let i = 0; i < nr; i++) { const b = (i + 1) % nr; if (end < 0) ix.push(nr, i, b); else ix.push(nr, b, i); }
    add(body, meshData(vs, ix), paint);
  }
  add(body, new THREE.BoxGeometry(1.22, 0.11, 3.75), trim, [0, 0.25, 0]);

  // A shallow barrel-crowned roof, long enough to read as a compact touring hatch.
  const roofStations = [[-0.18, 0.60, 1.465], [0.0, 0.638, 1.495], [0.62, 0.648, 1.50], [0.99, 0.62, 1.468]];
  const roofV: number[] = [], roofI: number[] = [], ru = 24, rv = 12;
  for (let j = 0; j <= ru; j++) for (let i = 0; i <= rv; i++) {
    const z = -0.18 + j / ru * 1.17, u = i / rv * 2 - 1;
    roofV.push(u * profile(z, roofStations, 1), profile(z, roofStations, 2) + 0.019 * (1 - u * u), z);
  }
  // Separate the actual opening from the metal roof. The pane shares
  // its edge vertices with the crown and seats into a black rubber seal.
  const skylight:number[] = [];
  for (let j = 0; j < ru; j++) for (let i = 0; i < rv; i++) {
    const a = j * (rv + 1) + i;
    const zone = i>=1 && i<rv-1 && j>=2 && j<18 ? skylight : roofI;
    zone.push(a, a + rv + 1, a + 1, a + 1, a + rv + 1, a + rv + 2);
  }
  add(body, meshData(roofV, roofI), paint);
  add(body, meshData(roofV, skylight), glass);
  const roofPoint = (i:number,j:number,lift=0):Point => {
    const a = 3*(j*(rv+1)+i);
    return [roofV[a],roofV[a+1]+lift,roofV[a+2]];
  };
  for(const i of [1,rv-1]) {
    tube(body,[2,6,10,14,18].map(j=>roofPoint(i,j)),.011,trim);
    // The aluminium cap follows the roof camber, then rolls back into
    // the channel just short of the spoiler.
    const rail = [1,4,10,16,20,23].map((j,k):Point=>{
      const [x,y,z]=roofPoint(i,j);
      return [x+Math.sign(x)*.043, y+([.006,.023,.027,.026,.021,.005][k]),z];
    });
    tube(body,rail,.016,darkAlloy);
    tube(body,rail.map(([x,y,z])=>[x,y+.013,z]),.005,chrome);
  }
  for(const j of [2,18]) tube(body,[1,3,6,9,11].map(i=>roofPoint(i,j)),.014,trim);
  // A dark sunshade beneath the glass occludes the light upholstery.
  add(body,new THREE.BoxGeometry(1.07,.014,.79),interior,[0,1.453,.308]);
  const front: Point[] = [[-0.765, 1.055, -0.785], [0.765, 1.055, -0.785], [0.596, 1.464, -0.19], [-0.596, 1.464, -0.19]];
  const back: Point[] = [[0.779, 1.066, 1.56], [-0.779, 1.066, 1.56], [-0.607, 1.464, 1.005], [0.607, 1.464, 1.005]];
  add(body, panel([...front].reverse(), 0.017), glass); add(body, panel([...back].reverse(), 0.009), glass);
  tube(body, front, 0.018, trim, true); tube(body, back, 0.018, trim, true);
  for (const side of [-1, 1]) {
    const v = (x: number, y: number, z: number): Point => [side * x, y, z];
    const sideWindows: Point[][] = [
      [v(0.804, 1.071, -0.701), v(0.641, 1.455, -0.10), v(0.658, 1.463, 0.282), v(0.817, 1.074, 0.282)],
      [v(0.818, 1.074, 0.379), v(0.659, 1.463, 0.379), v(0.646, 1.446, 0.925), v(0.805, 1.072, 1.19)],
      [v(0.80, 1.074, 1.254), v(0.65, 1.426, 1.011), v(0.72, 1.258, 1.30), v(0.781, 1.074, 1.49)],
    ];
    for (const points of sideWindows) {
      add(body, panel(side > 0 ? points : [...points].reverse(), 0.004), glass); tube(body, points, 0.011, trim, true);
    }
    // Painted A/D pillars, dark structural B pillar, and a slender uninterrupted belt moulding.
    for (const points of [
      [v(0.765, 1.055, -0.785), v(0.596, 1.464, -0.19), v(0.641, 1.455, -0.10), v(0.804, 1.071, -0.701)],
      [v(0.65, 1.426, 1.011), v(0.781, 1.074, 1.49), v(0.779, 1.066, 1.56), v(0.607, 1.464, 1.005)],
      [v(0.80, 1.069, -0.73), v(0.817, 1.069, 0.33), v(0.894, 0.997, 0.33), v(0.89, 0.997, -0.73)],
      [v(0.817, 1.069, 0.33), v(0.782, 1.069, 1.54), v(0.897, 0.988, 1.54), v(0.894, 0.997, 0.33)],
    ]) add(body, panel(side > 0 ? points : [...points].reverse(), 0.003), paint);
    const cPillar = [v(.805, 1.07, 1.19), v(.646, 1.446, .925), v(.65, 1.426, 1.011), v(.80, 1.07, 1.254)];
    add(body, panel(side > 0 ? cPillar : [...cPillar].reverse()), trim);
    const bPillar = [v(0.822, 1.059, 0.29), v(0.655, 1.468, 0.29), v(0.655, 1.468, 0.369), v(0.822, 1.059, 0.369)];
    add(body, panel(side > 0 ? bPillar : [...bPillar].reverse()), trim);
    tube(body, [v(0.781, 1.056, -0.78), v(0.826, 1.053, -0.35), v(0.833, 1.053, 0.50), v(0.801, 1.053, 1.55)], 0.009, chrome);
    tube(body, [v(0.624, 1.469, -0.17), v(0.657, 1.486, 0.32), v(0.647, 1.473, 0.93), v(0.792, 1.07, 1.54)], 0.010, chrome);
    for (const axle of [-1.325, 1.325]) {
      const points: Point[] = [];
      for (let i = 0; i <= 26; i++) { const a = (-8 + i / 26 * 196) * Math.PI / 180; points.push(v(0.929, 0.337 + 0.393 * Math.sin(a), axle + 0.393 * Math.cos(a))); }
      tube(body, points, 0.008, shadowPaint);
      const liner: Point[] = points.map((p) => [p[0] * 0.954, p[1] + 0.012, p[2]]);
      tube(body, liner, 0.025, trim);
    }
    // Sample seams against the changing cross section so they do not
    // disappear into the metal at the rolled shoulder or flare over an arch.
    const seam = (z: number, y: number): Point => {
      const w = width(z), down = top(z) - y;
      const radius = down < .08 ? THREE.MathUtils.lerp(.82, .97, (down - .019) / .061)
        : down < .17 ? THREE.MathUtils.lerp(.97, 1, (down - .08) / .09) : .999;
      return v(w * radius + .002, y, z);
    };
    const shoulder = (z: number) => [.04, .068, .08, .12, .17].map(down => seam(z, top(z) - down));
    tube(body, [...shoulder(-.66), seam(-.66, .72), seam(-.61, .41), seam(-.55, .353),
      seam(-.15, .353), seam(.275, .353), seam(.327, .396), seam(.327, .66),
      ...shoulder(.327).reverse()], .003, trim);
    tube(body, [seam(.327, .353), seam(.76, .353), seam(.84, .385), seam(.937, .588),
      seam(1.119, .776), ...shoulder(1.167).reverse()], .003, trim);
    tube(body, [v(0.90, 0.315, -0.89), v(0.929, 0.304, -0.45), v(0.93, 0.304, 0.62), v(0.907, 0.328, 0.89)], 0.022, shadowPaint);
    for (const z of [0.045, 0.94]) {
      add(body, roundedPlate(0.125, 0.036, 0.018, 0.009), shadowPaint, v(0.929, 0.94, z), [0, side * Math.PI / 2, 0]);
      add(body, roundedPlate(0.091, 0.015, 0.007, 0.015), chrome, v(0.939, 0.946, z), [0, side * Math.PI / 2, 0]);
    }
    // Sculpted mirror pods taper into a short dark stalk; maximum span stays within the existing envelope.
    tube(body, [v(0.79, 1.081, -0.61), v(0.912, 1.088, -0.57), v(0.97, 1.114, -0.52)], 0.023, trim);
    add(body, new THREE.SphereGeometry(1, 16, 10), paint, v(1.017, 1.136, -0.522), [0, side * -0.12, 0], [0.107, 0.064, 0.132]);
    add(body, panel([v(0.942, 1.097, -0.408), v(1.102, 1.105, -0.408), v(1.10, 1.164, -0.431), v(0.95, 1.174, -0.431)]), glass);
    tube(body, [v(0.943, 1.112, -0.603), v(1.045, 1.106, -0.631), v(1.107, 1.122, -0.61)], 0.004, led);
    // Bonnet pressed creases and a restrained rear shoulder highlight.
    const crease: Point[] = [-1.98, -1.78, -1.38, -0.91, -0.76].map((z) => v(0.32 + (z + 1.98) * 0.087, top(z) + 0.008, z));
    tube(body, crease, 0.004, paint);
  }

  // The interior is shallow and inexpensive but gives the glazing real dark volumes to reflect over.
  add(body, new THREE.BoxGeometry(1.43, 0.07, 1.94), interior, [0, 1.019, 0.28]);
  add(body, new THREE.BoxGeometry(1.30, 0.10, 0.24), interior, [0, 1.079, -0.47]);
  for (const side of [-1, 1]) {
    add(body, new THREE.SphereGeometry(1, 12, 8), interior, [side * 0.36, 1.145, 0.29], [0.11, 0, 0], [0.23, 0.235, 0.075]);
    add(body, new THREE.SphereGeometry(1, 12, 8), interior, [side * 0.36, 1.37, 0.30], [0, 0, 0], [0.13, 0.078, 0.058]);
  }
  tube(body, [[-0.57, 1.072, -0.765], [-0.37, 1.103, -0.72], [-0.13, 1.11, -0.704]], 0.006, trim);
  tube(body, [[0.06, 1.072, -0.765], [0.28, 1.10, -0.723], [0.53, 1.099, -0.729]], 0.006, trim);

  // The hatch glass follows the same bilinear patch as the pane above.
  // Thin heating traces are on its inside, while the wiper sits above it.
  const hatch = (u: number, t: number, offset: number): Point => {
    const bow = .009 * Math.cos(Math.PI * u / 2) * Math.sin(Math.PI * t);
    return [u * (.779 - .172 * t), 1.066 + .398 * t + .813 * bow, 1.56 - .555 * t + .583 * bow + offset];
  };
  for (let row = 1; row <= 9; row++) {
    const trace = [-.93, -.5, 0, .5, .93].map(u => hatch(u, .085 + .084 * row, -.004));
    // A ribbon avoids a round tube's excess triangles at this scale.
    const v = trace.flatMap(([x, y, z]) => [x, y, z, x, y + .0014, z - .002]);
    const indices = [0, 2, 4, 6].flatMap(i => [i, i + 2, i + 1, i + 1, i + 2, i + 3]);
    add(body, meshData(v, indices), shadowPaint);
  }
  add(body, new THREE.CylinderGeometry(.026, .027, .04, 12), trim, hatch(0, .049, .018), [1.0, 0, 0]);
  tube(body, [hatch(0, .05, .04), hatch(.19, .087, .04), hatch(.43, .128, .028)], .011, trim);
  tube(body, [-.01, .26, .53, .83].map(u => hatch(u, .128, .018)), .007, trim);
  // Roof lip over the high stop light and a small, swept radio aerial.
  add(body, roundedPlate(1.235, .041, .02, .133), paint, [0, 1.47, 1.033], [.054, 0, 0]);
  add(body, roundedPlate(.438, .027, .013), trim, [0, 1.456, 1.104]);
  add(body, new THREE.SphereGeometry(1, 12, 8), paint, [0, 1.508, .779], [.18, 0, 0], [.036, .032, .117]);
  // Swept antenna, with the foot enclosed by the painted fairing.
  for (const side of [-1,1]) {
    const fin:Point[]=[[side*.022,1.512,.694],[side*.021,1.514,.86],[side*.006,1.554,.841],[side*.008,1.549,.81]];
    add(body,panel(side<0?fin:fin.reverse()),darkAlloy);
  }

  // Front air opening and recessed running-light units, with continuous bumper rather than stacked boxes.
  add(body, roundedPlate(1.166, .082, .027, .037), trim, [0, .356, -2.227]);
  add(body, roundedPlate(.338, .137, .013), trim, [0, .493, -2.246]);
  add(body, roundedPlate(.309, .116, .009), plate, [0, .493, -2.258]);
  for (const x of [-.102, -.066, -.03, .048, .084]) add(body, new THREE.BoxGeometry(.015, .053, .002), enamel, [x, .493, -2.267]);
  add(body, roundedPlate(0.92, 0.155, 0.057), trim, [0, 0.586, -2.229]);
  for (const y of [0.545, 0.584, 0.623]) tube(body, [[-0.414, y, -2.239], [0, y - 0.002, -2.244], [0.414, y, -2.239]], 0.005, darkAlloy);
  tube(body, [[-0.76, 0.41, -2.119], [-0.50, 0.397, -2.205], [0, 0.395, -2.232], [0.50, 0.397, -2.205], [0.76, 0.41, -2.119]], 0.024, shadowPaint);
  for (const side of [-1, 1]) {
    const v = (x: number, y: number, z: number): Point => [side * x, y, z];
    const head: Point[] = [v(0.37, 0.756, -2.235), v(0.745, 0.748, -2.225), v(0.818, 0.827, -2.132), v(0.425, 0.842, -2.218)];
    add(body, panel(side > 0 ? [...head].reverse() : head), trim);
    tube(body, [v(0.42, 0.791, -2.242), v(0.60, 0.779, -2.238), v(0.747, 0.785, -2.21), v(0.794, 0.816, -2.156)], 0.011, led);
    tube(body, [v(0.79, 0.758, -2.13), v(0.825, 0.781, -2.08)], 0.006, amber);
    // The curved tail lamp wraps onto the quarter panel. The dark
    // surround, ruby inner surface and light guides share one baseline.
    const outline: Point[] = [
      v(.278,.769,2.241),v(.36,.769,2.244),v(.533,.772,2.245),
      v(.667,.775,2.243),v(.735,.762,2.227),v(.794,.76,2.183),
      v(.842,.776,2.106),v(.876,.807,2.018),v(.898,.846,1.896),
    ];
    function ribbon(h: number, reveal: number, m: Material): void {
      const vs: number[] = [], ix: number[] = [];
      outline.forEach(([x,y,z], i) => {
        const taper = [.24,.66,.92,1,.99,.92,.81,.58,.06][i];
        const angle = [0,0,0,.06,.35,.82,1.21,1.35,1.48][i];
        for (const edge of [-1,0,1]) {
          const lift = reveal + (edge === 0 ? .006 : 0);
          vs.push(x+side*lift*Math.sin(angle),y+edge*h*taper,z+lift*Math.cos(angle));
        }
        for(let j=0;j<2 && i>0;j++){
          const k = (i-1)*3+j;
          if (side>0) ix.push(k,k+3,k+1, k+1,k+3,k+4);
          else ix.push(k,k+1,k+3, k+1,k+4,k+3);
        }
      });
      add(body, meshData(vs,ix), m);
    }
    ribbon(.078,.004,trim);
    ribbon(.066,.012,lens);
    tube(body, [v(.322,.789,2.263), v(.51,.814,2.264), v(.669,.822,2.262),
      v(.744,.807,2.246), v(.811,.795,2.195), v(.862,.808,2.114),
      v(.895,.828,2.018), v(.913,.851,1.917)], .014, red);
    tube(body, [v(.398,.746,2.264),v(.537,.733,2.265),v(.666,.728,2.264),
      v(.733,.734,2.249),v(.773,.763,2.231),v(.779,.797,2.227)], .010, red);
    for (let i=0;i<7;i++) {
      add(body, new THREE.BoxGeometry(.019,.017,.006), chrome, v(.427+i*.024,.772,2.266), [0,0,side*.16]);
    }
    // Small facets in the outer Fresnel lens catch the light in sequence.
    for (let i=0;i<4;i++) {
      add(body,new THREE.BoxGeometry(.011,.037,.008), enamel, v(.632+i*.021,.773,2.263-i*.001), [0,side*.08,side*.19]);
    }
  }
  tube(body, [[-.196, 1.457, 1.113], [0, 1.457, 1.113], [.196, 1.457, 1.113]], .009, red);
  // Painted spoiler, shadow line and bright edge above the number plate.
  // The recess joins the lamps, leaving the centre clear for the badge.
  add(body, roundedPlate(.685,.074,.028,.012), trim, [0,.769,2.237]);
  // A satin hatch blade catches the sky. The continuous upper light
  // guide runs under the lip, leaving the central escutcheon clear.
  const blade = (s:number, h:number, d:number):Point => [s*.69, .90-.024*s*s+h, 2.197-.046*s*s+d];
  const bv:number[]=[], bi:number[]=[];
  for (let i=0;i<=20;i++) {
    const s=i/10-1;
    for(const [h,d] of [[.045,-.175],[.035,-.083],[.019,.001],[.009,.011],[-.01,.009],[-.046,-.015]]) {
      bv.push(...blade(s,h,d));
    }
    if(i>0)for(let j=0;j<5;j++) {
      const a=(i-1)*6+j;
      bi.push(a,a+1,a+6,a+1,a+7,a+6);
    }
  }
  add(body,meshData(bv,bi),paint);
  tube(body,[[-.41,.807,2.253],[-.26,.807,2.25],[0,.811,2.247],[.26,.807,2.25],[.41,.807,2.253]],.017,lens);
  tube(body,[[-.409,.807,2.265],[-.311,.811,2.265],[0,.816,2.263],[.311,.811,2.265],[.409,.807,2.265]],.007,red);
  tube(body, [[-.56,.852,2.177],[-.375,.844,2.207],[0,.841,2.217],[.375,.844,2.207],[.56,.852,2.177]],.021, paint);
  tube(body, [[-.32,.739,2.248],[-.167,.733,2.249],[0,.731,2.249],[.167,.733,2.249],[.32,.739,2.248]],.005, chrome);
  // Tailgate reveal, lower valance and flush reflectors.
  add(body, roundedPlate(1.362, .125, .043, .119), trim, [0, .409, 2.173]);
  tube(body, [[-.716,.467,2.202],[-.607,.472,2.234],[0,.475,2.234],[.607,.472,2.234],[.716,.467,2.202]],.012,shadowPaint);
  for (const side of [-1, 1]) {
    // Rear quarter pressings roll in towards the plate well. Round
    // the return at the outer corner instead of a single flat cap.
    const ridge:number[]=[], faces:number[]=[];
    for(const [i,[x,d]] of [[.187,-.005],[.224,.008],[.277,.017],[.348,.015],[.396,.004],[.406,0],[.425,.01],[.552,.019],[.682,.013],[.739,-.002],[.80,-.063]].entries()){
      for (const [y,dz] of [[.464,-.02],[.508,-.002],[.53,.003],[.619,.007],[.686,.003],[.737,-.014]]) {
        ridge.push(side*x,y+.013*x,2.23+d+dz);
      }
      if(i)for(let j=0;j<5;j++){
        const a=(i-1)*6+j;
        if(side>0)faces.push(a,a+6,a+1,a+1,a+6,a+7);
        else faces.push(a,a+1,a+6,a+1,a+7,a+6);
      }
    }
    add(body,meshData(ridge,faces),paint);
    tube(body, [[side * .694, 1.025, 1.555], [side * .706, .99, 1.823], [side * .68, .931, 2.028],
      [side * .604, .88, 2.135], [side * .445, .87, 2.168], [side * .412, .82, 2.221]], .004, trim);
    tube(body, [[side * .408, .721, 2.233], [side * .404, .543, 2.233], [side * .357, .502, 2.233], [0, .502, 2.233]], .0038, trim);
    for (const x of [.13, .305]) add(body, new THREE.BoxGeometry(.015, .072, .028), darkAlloy, [side * x, .396, 2.228]);
    add(body, roundedPlate(.144, .024, .01), enamel, [side * .55, .431, 2.24]);
    add(body, roundedPlate(.141,.049,.023,.02), darkAlloy, [side*.51,.366,2.241]);
    add(body, roundedPlate(.121,.034,.016,.013), trim, [side*.51,.366,2.252]);
    for (const x of [.254,.572]) add(body,new THREE.CylinderGeometry(.012,.012,.005,10),shadowPaint,[side*x,.55,x<.3?2.252:2.255],[Math.PI/2,0,0]);
  }

  add(body, roundedPlate(0.348, 0.148, 0.012), trim, [0, 0.612, 2.237]);
  add(body, roundedPlate(0.303, 0.119, 0.008), plate, [0, 0.616, 2.246]);
  // Fictional WEB 32 plate. Raised strokes, blue rules and screw heads
  // stay in existing material batches and require no text or texture loader.
  const glyphs = [
    [[0, 1], [.2, 0], [.5, .55], [.8, 0], [1, 1]],
    [[1, 1], [0, 1], [0, .5], [.9, .5], [0, .5], [0, 0], [1, 0]],
    [[0, 0], [0, 1], [.8, 1], [1, .83], [1, .64], [.8, .5], [0, .5], [.8, .5], [1, .36], [1, .16], [.8, 0], [0, 0]],
    [[0, 1], [.85, 1], [1, .84], [1, .62], [.8, .5], [.24, .5], [.8, .5], [1, .34], [1, .16], [.85, 0], [0, 0]],
    [[0, .79], [.18, 1], [.82, 1], [1, .8], [1, .62], [0, 0], [1, 0]],
  ];
  glyphs.forEach((path, i) => {
    for (let j = 1; j < path.length; j++) {
      const [x, y] = path[j - 1], [u, v] = path[j];
      // Skip retracing the E, B and 3 crossbars.
      if (j > 1 && path[j - 2][0] === u && path[j - 2][1] === v) continue;
      const dx = (u - x) * .032, dy = (v - y) * .056;
      add(body, new THREE.BoxGeometry(Math.hypot(dx, dy) + .004, .0065, .002), enamel,
        [-.12 + i * .046 + (i > 2 ? .021 : 0) + (x + u) * .016, .588 + (y + v) * .028, 2.255], [0, 0, Math.atan2(dy, dx)]);
    }
  });
  for (const side of [-1, 1]) {
    add(body, new THREE.BoxGeometry(.203, .004, .002), shadowPaint, [0, .616 + side * .044, 2.255]);
    add(body, new THREE.CylinderGeometry(.005, .005, .004, 8), darkAlloy, [side * .113, .66, 2.255], [Math.PI / 2, 0, 0]);
  }
  tube(body, [[-.15,.694,2.247],[0,.699,2.253],[.15,.694,2.247]], .008, chrome);
  // Small abstract round manufacturer's medallion, intentionally unbranded.
  add(body, new THREE.TorusGeometry(.027, .005, 5, 20), chrome, [0, .769, 2.252]);
  add(body,new THREE.BoxGeometry(.043,.007,.004), chrome, [0,.769,2.252], [0,0,.35]);
  // The sprung body hangs from a pivot near its centre of mass so it can roll
  // and pitch on the suspension while the wheels stay on the road.
  const bodyPivot = new THREE.Group(), bodyFrame = new THREE.Group();
  bodyPivot.name = 'Sprung body'; bodyPivot.position.set(0, BODY_PIVOT_Y, 0); bodyFrame.position.set(0, -BODY_PIVOT_Y, 0);
  bodyPivot.add(bodyFrame); root.add(bodyPivot);
  finish(body, bodyFrame);
  // Stay inside the source bumper-to-bumper envelope, including plate and lamp relief.
  // Axles and wheel openings stay unchanged: only the final 0.5m of each overhang contracts.
  let extremity = 2.23;
  for (const g of geometries) { const a = g.getAttribute('position'); for (let i = 0; i < a.count; i++) extremity = Math.max(extremity, Math.abs(a.getZ(i))); }
  const overhangScale = (2.23 - 1.73) / (extremity - 1.73);
  for (const g of geometries) {
    if (g === footprint) continue;
    const a = g.getAttribute('position'), n = g.getAttribute('normal');
    for (let i = 0; i < a.count; i++) if (Math.abs(a.getZ(i)) > 1.73) {
      const z = a.getZ(i); a.setZ(i, Math.sign(z) * (1.73 + (Math.abs(z) - 1.73) * overhangScale));
      const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i) / overhangScale, length = Math.hypot(nx, ny, nz);
      n.setXYZ(i, nx / length, ny / length, nz / length);
    }
    g.computeBoundingBox(); g.computeBoundingSphere();
  }

  // One shared wheel model: rolled tyre sidewall, machined lip, brake disc and ten swept spokes.
  const wheelBatch: Batch = new Map();
  const tireProfile = [[.228,-.095],[.270,-.111],[.307,-.111],[.329,-.088],[.337,-.065]];
  // Circumferential drainage grooves are real recesses in the tread.
  // The outer radius and the flat contact patch remain unchanged.
  for (const x of [-.042,0,.042]) tireProfile.push([.337,x-.006],[.330,x-.003],[.330,x+.003],[.337,x+.006]);
  tireProfile.push([.337,.065],[.329,.088],[.307,.111],[.270,.111],[.228,.095],[.228,-.095]);
  add(wheelBatch, new THREE.LatheGeometry(tireProfile.map(([r, a]) => new THREE.Vector2(r, a)), 40), rubber, [0, 0, 0], [0, 0, Math.PI / 2]);
  const rimProfile = [[0.221, -0.10], [0.239, -0.104], [0.246, -0.098], [0.246, -0.088], [0.226, -0.071], [0.226, 0.071], [0.246, 0.088], [0.246, 0.098], [0.239, 0.104], [0.221, 0.10]];
  add(wheelBatch, new THREE.LatheGeometry(rimProfile.map(([r, a]) => new THREE.Vector2(r, a)), 40), alloy, [0, 0, 0], [0, 0, Math.PI / 2]);
  add(wheelBatch, new THREE.CylinderGeometry(0.218, 0.218, 0.14, 40), darkAlloy, [0, 0, 0], [0, 0, Math.PI / 2]);
  for (const side of [-1, 1]) {
    for (const r of [0.292, 0.312]) add(wheelBatch, new THREE.TorusGeometry(r, 0.0021, 4, 40), rubber, [side * 0.110, 0, 0], [0, Math.PI / 2, 0]);
    add(wheelBatch, new THREE.CylinderGeometry(0.184, 0.184, 0.006, 40), caliperMaterial, [side * 0.076, 0, 0], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, s = new THREE.Shape();
      const sweep=i%2 ? -.018 : .018;
      s.moveTo(0.056, -0.015); s.lineTo(0.132, -0.014+sweep*.30); s.lineTo(0.224, sweep-.013); s.lineTo(0.230, sweep+.016); s.lineTo(0.123, .021+sweep*.3); s.lineTo(0.056, 0.011); s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.015, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 1, steps: 1 });
      g.rotateZ(a); g.rotateY(side * Math.PI / 2); add(wheelBatch, g, alloy, [side * 0.084, 0, 0]);
    }
    add(wheelBatch, new THREE.CylinderGeometry(0.066, 0.068, 0.019, 24), alloy, [side * 0.104, 0, 0], [0, 0, Math.PI / 2]);
    add(wheelBatch, new THREE.CylinderGeometry(0.031, 0.031, 0.004, 24), darkAlloy, [side * 0.115, 0, 0], [0, 0, Math.PI / 2]);
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * 2 * Math.PI;
      add(wheelBatch, new THREE.CylinderGeometry(0.0065, 0.0065, 0.006, 8), trim, [side * 0.116, 0.046 * Math.cos(a), 0.046 * Math.sin(a)], [0, 0, Math.PI / 2]);
    }
  }
  const wheelTemplate = new THREE.Group(); finish(wheelBatch, wheelTemplate);
  const wheels: THREE.Group[] = [], spins: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1, front = i < 2;
    const pivot = new THREE.Group(); pivot.name = WHEEL_NAMES[i]; pivot.position.set(side * 0.814, 0.337, front ? -1.325 : 1.325);
    pivot.userData.driving_wheel = true; pivot.userData.front_wheel = front; pivot.userData.wheel_radius_m = 0.337;
    const spin = wheelTemplate.clone(true); spin.name = 'Rolling wheel'; spin.userData.vehicleRole = 'wheel-roll'; pivot.add(spin); root.add(pivot); wheels.push(pivot); spins.push(spin);
  }
  const steering = new THREE.Quaternion(), rolling = new THREE.Quaternion(), identity = new THREE.Quaternion();
  const uniqueBytes = () => {
    let bytes = 0;
    for (const g of geometries) { for (const a of Object.values(g.attributes)) bytes += a.array.byteLength; bytes += g.index?.array.byteLength ?? 0; }
    return bytes;
  };
  return {
    root, wheels,
    update({ distanceM, steeringRadians, braking, rollRadians = 0, pitchRadians = 0 }) {
      if (disposed) return;
      // No per-frame geometry/material allocations and no mutation of the authoritative road pose.
      const lean = (v: number) => Number.isFinite(v) ? THREE.MathUtils.clamp(v, -MAX_LEAN, MAX_LEAN) : 0;
      bodyPivot.rotation.set(lean(pitchRadians), 0, lean(rollRadians));
      const angle = Number.isFinite(steeringRadians) ? THREE.MathUtils.clamp(steeringRadians, -0.55, 0.55) : 0;
      const distance = Number.isFinite(distanceM) ? distanceM : 0;
      steering.setFromAxisAngle(Y, angle); rolling.setFromAxisAngle(X, -(distance / 0.337) % (Math.PI * 2));
      for (let i = 0; i < wheels.length; i++) { wheels[i].quaternion.copy(i < 2 ? steering : identity); spins[i].quaternion.copy(rolling); }
      red.emissiveIntensity = braking ? 3.2 + twilight.value*1.75 : .47 + twilight.value*.72;
      led.emissiveIntensity = .65 + twilight.value*4.65;
    },
    resources() {
      let triangles = 0, drawCalls = 0;
      root.traverse((o) => { if (o instanceof THREE.Mesh) { drawCalls++; triangles += (o.geometry.index?.count ?? o.geometry.getAttribute('position').count) / 3; } });
      return { geometries: disposed ? 0 : geometries.size, materials: disposed ? 0 : materials.size, triangles, drawCalls, geometryBytes: disposed ? 0 : uniqueBytes(), textures: 0, wheels: disposed ? 0 : wheels.length, disposed };
    },
    dispose() {
      if (disposed) return; disposed = true; root.removeFromParent(); root.clear();
      for (const g of geometries) g.dispose(); for (const m of materials) m.dispose(); geometries.clear(); materials.clear();
      wheelTemplate.clear(); wheels.length = 0; spins.length = 0;
    },
  };
}
