import * as THREE from 'three';
import type { NetworkData, RoadEdge } from './engine';

/**
 * Lane coordinates for the drivable asphalt, so the surface can wear the way
 * trafficked New England pavement does: darker polished wheel paths, a patchy
 * oil-drip band down each lane, paler untrafficked margins, gutter grime and
 * sealed longitudinal and transverse cracks. Each road vertex receives its
 * signed distance from the nearest street centreline, a stable station in
 * metres along that street, the carriageway half-width (negative for a
 * single track) and a junction fade (negative on controlled access roads
 * where the wear shader omits municipal castings).
 * The coordinates come from the mapped centrelines; the wear itself is an
 * authored interpretation, not a pavement condition survey.
 */
export const ROAD_LANE_ATTRIBUTE = 'townRoadLane';
export const WALK_WEAR_MATERIALS = new Set(['Streetscape | warm sidewalk concrete', 'Streetscape | cool sidewalk concrete', 'Streetscape | repaired sidewalk concrete']);
export type RoadWearReport = { meshes: number; vertices: number; worn: number; bytes: number };

/** Weathering is shared by every white and yellow marking. The underlying
 * asphalt shows through small pits in the binder, with coarser wear grouped
 * in scuffed areas. The markings keep their coverage, depth and opacity. */
export const ROAD_PAINT_GLSL = `
vec2 townStripeP = vTownArtWorld.xz;
// Preserve a readable stripe at distance. Closer in, the mean of the
// small binder pits remains visible inside broad, irregular rubbed areas.
float townPaintWear = mix(.5,townArtNoise(townStripeP*1.7),1.-smoothstep(.22,.58,townArtFootprint));
float townStripeClose = 1.0-smoothstep(.14,.5,townArtFootprint);
float townStripeChips = 0.0;
if (townStripeClose > 0.0) {
  float townStripeAbrasion = 1.-smoothstep(.16,.71,townPaintWear);
  float townStripeSpeckle = 1.-smoothstep(.032,.13,townArtFootprint);
  float townStripePits = townArtNoise(townStripeP*8.6 + vec2(7.9,23.6));
  float townStripeRough = 1.-smoothstep(.009,.045,townArtFootprint);
  float townPaintGrain = townArtNoise(townStripeP*24.1);
  float townScuff = townStripePits + (townPaintGrain-.5)*townStripeRough*.82;
  float townStripeFlake = mix(.22,smoothstep(.57,.82,townScuff),townStripeSpeckle);
  townStripeChips = (.062 + .82*townStripeFlake)*(.18+.82*townStripeAbrasion)*townStripeClose;
}
diffuseColor.rgb*=mix(.92,1.0,townPaintWear);
diffuseColor.rgb=mix(diffuseColor.rgb, vec3(.105,.109,.114), townStripeChips);
`;

type Segment = { ax: number; an: number; tx: number; tn: number; length: number; s0: number; half: number; paired: boolean; express: boolean; road: number };
const CELL = 25;
// Local metre coordinates span a few hundred cells. Avoid building strings
// on each triangle and corner lookup. The stride spans 1,638 km north/south.
const cellId = (x: number, n: number) => x * 65536 + n;

/** Keep a single coordinate frame through every unambiguous continuation,
 * including where digitization switches direction. Branches start a fresh
 * run and fade into each other at the junction. Assign a reproducible offset
 * once per run so different streets do not get identical repairs at metre 12. */
function* runs(network: NetworkData) {
  const physical = new Map<number, RoadEdge[]>();
  for (const edge of network.edges) {
    const id = Number(edge.physical_id ?? edge.id);
    const list = physical.get(id); if (list) list.push(edge); else physical.set(id, [edge]);
  }
  const ends = new Map<string, number[]>();
  const paths = new Map<number, { edge: RoadEdge; a: string; b: string; paired: boolean; express: boolean }>();
  for (const [id, list] of physical) {
    const edge = list.find(e => Number(e.direction) === 1) ?? list[0];
    const name = edge.name && edge.name !== 'Unnamed road' ? edge.name : '#' + id;
    const express = edge.road_type === 1 || edge.road_type === 7;
    // Both one-way carriageways of I-395 carry two lanes; the ramps do not.
    const paired = edge.road_type === 1 || (list.length > 1 && Math.abs(Number(edge.lane_offset_m ?? 0)) > 0.2);
    const key = name + ':' + Number(express) + ':' + Number(paired) + ':';
    const a = key + edge.from, b = key + edge.to;
    for (const at of [a, b]) {
      const joined = ends.get(at); if (joined) joined.push(id); else ends.set(at, [id]);
    }
    paths.set(id, { edge, a, b, paired, express });
  }
  const ids = Array.from(paths.keys()).sort((a, b) => a - b);
  // Trace open runs from their ends before handling closed loops.
  for (const closed of [false, true]) for (const seed of ids) {
    const start = paths.get(seed);
    if (!start) continue;
    if (!closed && ends.get(start.a)!.length === 2 && ends.get(start.b)!.length === 2) continue;
    let at = ends.get(start.a)!.length === 2 ? start.b : start.a;
    let id: number | undefined = seed;
    let station = ((Math.imul(seed, 0x9e3779b1) >>> 0) / 4294967296) * 3072;
    while (id !== undefined) {
      const path = paths.get(id)!;
      paths.delete(id);
      const backwards = path.a !== at;
      const points = backwards ? path.edge.points.slice().reverse() : path.edge.points;
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (length < 1e-3) continue;
        yield { a, b, length, station, road: seed, path };
        station += length;
      }
      at = backwards ? path.a : path.b;
      const joined = ends.get(at)!;
      id = joined.length === 2 ? joined.find(other => paths.has(other)) : undefined;
    }
  }
}

export class RoadWear {
  private readonly segments: Segment[] = [];
  private readonly grid = new Map<number, number[]>();

  constructor(network: NetworkData) {
    for (const { a, b, length, station, road, path } of runs(network)) {
      const width = Number(path.edge.width_m ?? 7);
      if (!(width > 2)) continue;
      const index = this.segments.length;
      this.segments.push({ ax: a[0], an: a[1], tx: (b[0] - a[0]) / length, tn: (b[1] - a[1]) / length,
        length, s0: station, half: width / 2, paired: path.paired, express: path.express, road });
      const minX = Math.floor((Math.min(a[0], b[0]) - width) / CELL), maxX = Math.floor((Math.max(a[0], b[0]) + width) / CELL);
      const minN = Math.floor((Math.min(a[1], b[1]) - width) / CELL), maxN = Math.floor((Math.max(a[1], b[1]) + width) / CELL);
      for (let x = minX; x <= maxX; x++) for (let n = minN; n <= maxN; n++) {
        const key = cellId(x, n), cell = this.grid.get(key);
        if (cell) cell.push(index); else this.grid.set(key, [index]);
      }
    }
  }

  /** Nearest segment to an east/north point, and the gap to the nearest other road's edge. */
  private nearest(x: number, n: number): { segment: Segment; distance: number; otherGap: number } | null {
    let best: Segment | null = null, bestD = Infinity;
    const candidates = this.grid.get(cellId(Math.floor(x / CELL), Math.floor(n / CELL)));
    if (!candidates) return null;
    // The closest centreline and closest asphalt edge need not belong to
    // the same road. Keep the two best gaps from distinct roads without
    // constructing a Map for each sample, even as the winning road changes.
    let edgeRoad = -1, firstGap = Infinity, secondGap = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const s = this.segments[candidates[i]];
      const dx = x - s.ax, dn = n - s.an, t = Math.min(s.length, Math.max(0, dx * s.tx + dn * s.tn));
      const ex = dx - s.tx * t, en = dn - s.tn * t;
      const d = Math.sqrt(ex * ex + en * en);
      if (d < bestD) { bestD = d; best = s; }
      const gap = d - s.half;
      if (gap < firstGap) {
        if (edgeRoad !== s.road) secondGap = firstGap;
        edgeRoad = s.road;
        firstGap = gap;
      } else if (edgeRoad !== s.road && gap < secondGap) secondGap = gap;
    }
    if (!best) return null;
    return { segment: best, distance: bestD, otherGap: edgeRoad === best.road ? secondGap : firstGap };
  }

  /** Adds lane coordinates to the tile's drive-road meshes (once). */
  apply(group: THREE.Group, origin: readonly number[]): RoadWearReport {
    const existing = group.userData.roadWear as RoadWearReport | undefined;
    if (existing) return existing;
    const report: RoadWearReport = { meshes: 0, vertices: 0, worn: 0, bytes: 0 };
    group.userData.roadWear = report;
    group.updateMatrixWorld(true);
    const inverse = group.matrixWorld.clone().invert(), relative = new THREE.Matrix4();
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    group.traverse(object => {
      if (!(object instanceof THREE.Mesh) || object instanceof THREE.InstancedMesh) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      // Drive asphalt and its paved inventory variants; earth and gravel roads keep their own finish.
      const paved = (m: THREE.Material | undefined) => !!m?.name?.startsWith('Drive road | asphalt') && ![1, 2].includes(Number(m.userData?.townRoadSurfaceType));
      const walk = (m: THREE.Material | undefined) => !!m && WALK_WEAR_MATERIALS.has(m.name);
      const road = materials.some(paved);
      if (!road && !materials.some(walk)) return;
      const groups = (object.geometry as THREE.BufferGeometry).groups;
      const eligible = (t: number) => {
        if (!groups.length) return paved(materials[0]) || walk(materials[0]);
        const group = groups.find((g: { start: number; count: number }) => t >= g.start && t < g.start + g.count);
        const m = group ? materials[group.materialIndex ?? 0] : undefined;
        return paved(m) || walk(m);
      };
      // Main Street's registered walks already carry their own joint rhythm.
      const main = object.geometry.getAttribute('townMainCoord');
      const geometry = object.geometry as THREE.BufferGeometry, position = geometry.getAttribute('position');
      if (!position || geometry.hasAttribute(ROAD_LANE_ATTRIBUTE)) return;
      relative.copy(inverse).multiply(object.matrixWorld);
      const values = new Float32Array(position.count * 4);
      const index = geometry.index, count = index ? index.count : position.count;
      const east = (v: THREE.Vector3) => v.x + origin[0], north = (v: THREE.Vector3) => -(v.z + origin[2]);
      const nearCache = index ? new Array<ReturnType<RoadWear['nearest']> | undefined>(position.count) : undefined;
      const vertices = [a, b, c], ids = [0, 0, 0];
      for (let t = 0; t + 2 < count; t += 3) {
        if (!eligible(t)) continue;
        ids[0] = index ? index.getX(t) : t;
        ids[1] = index ? index.getX(t + 1) : t + 1;
        ids[2] = index ? index.getX(t + 2) : t + 2;
        a.fromBufferAttribute(position, ids[0]).applyMatrix4(relative);
        b.fromBufferAttribute(position, ids[1]).applyMatrix4(relative);
        c.fromBufferAttribute(position, ids[2]).applyMatrix4(relative);
        const cx = (east(a) + east(b) + east(c)) / 3, cn = (north(a) + north(b) + north(c)) / 3;
        const found = this.nearest(cx, cn);
        if (!found || found.distance > found.segment.half + (road ? 1.5 : 7.0)) continue;
        const s = found.segment;
        for (let k = 0; k < 3; k++) {
          const v = vertices[k], x = east(v), n = north(v);
          let near = nearCache?.[ids[k]];
          if (near === undefined) { near = this.nearest(x, n); if (nearCache) nearCache[ids[k]] = near; }
          // The same corner on adjacent triangles must have the same station.
          // A centroid-only tangent cuts manholes in half on bends. At a hairpin
          // or loop closure keep the local frame rather than interpolating an
          // entire street worth of repairs over a single triangle.
          const candidate = near?.segment;
          const projected = s.s0 + (x - s.ax) * s.tx + (n - s.an) * s.tn;
          const segment = candidate && candidate.road === s.road &&
            Math.abs(candidate.s0 + (x - candidate.ax) * candidate.tx + (n - candidate.an) * candidate.tn - projected) < 3
            ? candidate : s;
          const dx = x - segment.ax, dn = n - segment.an;
          const along = segment.s0 + dx * segment.tx + dn * segment.tn;
          const lateral = -dx * segment.tn + dn * segment.tx;
          const gap = near && near.segment.road === s.road ? near.otherGap : 0;
          let weight = Math.min(1, Math.max(0, (gap - 1.0) / 6.0));
          if (!road && main && (main.getX(ids[k]) !== 0 || main.getY(ids[k]) !== 0)) weight = 0;
          const o = ids[k] * 4;
          values[o] = lateral; values[o + 1] = along;
          values[o + 2] = segment.paired ? segment.half : -segment.half;
          values[o + 3] = road && segment.express ? -weight : weight;
          if (weight > 0) report.worn++;
        }
      }
      geometry.setAttribute(ROAD_LANE_ATTRIBUTE, new THREE.BufferAttribute(values, 4));
      report.meshes++; report.vertices += position.count; report.bytes += values.byteLength;
    });
    return report;
  }
}

/**
 * Albedo and roughness wear for drive asphalt, in the art-material asphalt
 * pass. Expects vTownRoadLane, vTownArtWorld, townArtNoise, townArtHash and
 * townArtFootprint; sets townRoadWearRough for the roughness stage.
 */
export const ROAD_WEAR_GLSL = `
// At grazing angles the long axis of a pixel can cover a metre of road
// while its short axis still resolves a tire. Filter the axes independently.
vec2 townRoadPixel = max(fwidth(vTownRoadLane.xy), vec2(.001));
float townRoadWeight = clamp(abs(vTownRoadLane.w), 0.0, 1.0)
  * (1.0-smoothstep(.28,.95,townRoadPixel.x)) * (1.0-smoothstep(1.5,5.0,townRoadPixel.y))
  * (1.0-smoothstep(65.0,155.0,townArtDistance));
float townRoadHalf = abs(vTownRoadLane.z);
float townRoadLat = abs(vTownRoadLane.x);
float townRoadAlong = vTownRoadLane.y;
float townRoadWearRough = 0.0;
// World anchoring lets fine mineral scatter continue through junctions
// where the lane directions are ambiguous. No lane attribute on unpaved
// roads or driveways means no added wear. The two spatial scales reuse
// the noise budget of the old joint and edge activation masks.
float townRoadMottle = 0.0;
float townRoadGrit = 0.0;
if (townRoadHalf > 1.0 && townArtFootprint < .61) {
  vec2 townStoneP = mat2(.8,-.6,.6,.8)*vTownArtWorld.xz;
  townRoadMottle = (townArtNoise(townStoneP*1.93)-.5)*(1.-smoothstep(.14,.61,townArtFootprint));
  if (townArtFootprint < .15)
    townRoadGrit = (townArtNoise(vTownArtWorld.xz*8.17)-.5)*(1.-smoothstep(.04,.15,townArtFootprint));
  float townBinderAge = (townStoneAge-.5)*(1.-smoothstep(.14,.61,townArtFootprint));
  diffuseColor.rgb *= 1. + .16*townBinderAge + .129*townRoadMottle + .24*townRoadGrit + .26*townAggregateValue;
  townRoadWearRough += townRoadGrit*.082 + townRoadMottle*.062;
  townArtHeight += townRoadGrit*.0019 + townAggregateValue*.0004;
}
if (townRoadWeight > 0.001 && townRoadHalf > 1.0) {
  // The two independent wheel paths shift slightly as traffic strays
  // around parked cars. Down the centre, oil stains appear in patches.
  float townLaneCentre = vTownRoadLane.z > 0.0 ? min(townRoadHalf * 0.5, 2.4) : 0.0;
  float townLaneBreak = townArtNoise(vec2(townRoadAlong * .087, vTownRoadLane.x * .45));
  float townWander = (townLaneBreak - .5) * .40;
  float townFromLane = abs((vTownRoadLane.z > 0. ? townRoadLat : vTownRoadLane.x) - townLaneCentre - townWander);
  float townRub = (townFromLane - .795) / (.31 + townRoadPixel.x*.45);
  float townWheel = exp(-townRub*townRub);
  // The long axis of a pixel can cover several metres. A streak along
  // the road survives beyond the point where round pebbles disappear.
  float townTreadFilter = (1.-smoothstep(.075,.25,townRoadPixel.x))*(1.-smoothstep(.6,2.,townRoadPixel.y));
  float townTread = .5;
  if (townTreadFilter > 0.)
    townTread = mix(.5,townArtNoise(vec2(townRoadAlong*.51, vTownRoadLane.x*4.4)),townTreadFilter);
  float townDrip = exp(-townFromLane*townFromLane*9.) * smoothstep(.36,.82,townTread+.26*townRoadMottle);
  float townMargin = smoothstep(townLaneCentre + 1.3, townLaneCentre + 2.2, townRoadLat);
  float townTravelled = 1.0 - smoothstep(1.2,1.8,townFromLane);
  // The tyre path has a wide polished bed around its rubber-dark centre.
  // Parallel striations survive well past the tiny grain on either side.
  float townBed = 1.-smoothstep(.09,.57+.45*townRoadPixel.x,abs(townFromLane-.795));
  float townPolish = townBed * mix(.40,1.,townTread) * (.72+.48*townLaneBreak);
  float townTrack = 1.0 - townPolish*.22 - townWheel*.13 - townTravelled*.065 - townDrip*.27;
  float townRoller = (townTread-.5) * (.12+.18*townTravelled);
  vec3 townWear = vec3((townTrack + townRoller) * (1.0 + .11*townMargin));
  // Passes from separate paving runs meet at the centre joint. A slow,
  // smooth envelope keeps a tint on just one side of an open stretch.
  float townPass = smoothstep(.25,.78,townLaneBreak+.23*(townStoneAge-.5));
  float townHalfPass = smoothstep(-.07-townRoadPixel.x,.07+townRoadPixel.x,vTownRoadLane.x);
  townWear *= mix(vec3(1.),vec3(.84,.87,.91),townPass*townHalfPass*step(0.,vTownRoadLane.z));
  // The margins break into a thin line of trapped sand, a carbon-dark
  // drainage channel and a ragged boundary with undisturbed asphalt.
  float townCurbDist = townRoadHalf - townRoadLat;
  float townGutterDist = townCurbDist + townRoadMottle*.19 + townRoadGrit*.13;
  float townGutter = 1.0 - smoothstep(.04, .30+.53*townLaneBreak, townGutterDist);
  float townSweep = smoothstep(.17,.81,townTread + townAggregateValue*.52 + townRoadGrit*.78);
  float townDust = townGutter*townSweep*(1.0-smoothstep(.12,.44,townRoadPixel.x));
  float townRunnel = (1.-smoothstep(.025,.19+townRoadPixel.x,abs(townGutterDist-.22)))*townGutter;
  float townGutterLine = 1.-smoothstep(.018,.12+townRoadPixel.x,abs(townCurbDist+.03*townRoadGrit));
  float townScour = 1.-smoothstep(.045,.21+townRoadPixel.x,abs(townGutterDist-.43));
  townWear *= 1.0 - .28*townGutter-.21*townRunnel;
  townWear += vec3(.56,.38,.18)*townDust + vec3(.20,.18,.14)*townSweep*townScour;
  townWear *= 1.0-.46*townGutterLine*min(1.,.13/townRoadPixel.x);
  diffuseColor.rgb *= mix(vec3(1.0), townWear, townRoadWeight);
  townRoadWearRough += (-townPolish*.215 - townDrip*.095 + townGutter*.06 + townRoller*.23) * townRoadWeight;
  townArtHeight += (townDust*.0015*townAggregateResolved-.0032*townBed-.0022*townRunnel)
    * townRoadWeight * (1.-smoothstep(.045,.21,townRoadPixel.x));
  // Feed the same dry-out streaks to the water film and its sun highlight.
  townRoadMottle += (.29*townRoller-.13*townPolish+.07*townRunnel)*townRoadWeight;

  float townRoadDetail = townRoadWeight * (1.0-smoothstep(.12,.56,townArtFootprint));
  if (townRoadDetail > .001) {
    // Sealed cracks: the paving joint down the centre, thermal cracks across the
    // carriageway every ten to eighteen metres, and edge cracking near the curb.
    float townCrackAA = clamp(townArtFootprint * .6, .002, .18);
    float townCrackResolved = 1.0 - smoothstep(0.012, 0.05, townArtFootprint);
    // Filter a tar line across its width. A lateral joint can remain
    // distinct while an equally wide transverse crack is subpixel.
    vec2 townLineAA = max(.55*townRoadPixel,vec2(.004));
    vec2 townLineCoverage = min(vec2(1.),vec2(.033)/townLineAA);
    float townMeander = .11*townRoadMottle+.049*townRoadGrit+.018*townAggregateValue;
    float townJointWobble = (townArtNoise(vec2(townRoadAlong * .35, 1.3)) - .5)*.09;
    float townJointOn = smoothstep(.22,.51,townStoneAge);
    float townJointD = abs(vTownRoadLane.x - townJointWobble - .36*townMeander);
    float townJoint = (1. - smoothstep(.012-townLineAA.x,.027+townLineAA.x,townJointD))*townJointOn*townLineCoverage.x;
    float townCell = floor(townRoadAlong / 13.0);
    float townCellSeed = townArtHash(vec2(townCell, 19.7));
    float townCrackAt = (townCell + .2 + townCellSeed * .6) * 13. + (townArtNoise(vec2(vTownRoadLane.x * .9, townCell * 3.1)) - .5) * .7;
    float townCrackReach = townRoadHalf * mix(.45, 1., townArtHash(vec2(townCell, 3.3)));
    float townTransverseD = abs(townRoadAlong-townCrackAt-townMeander);
    float townTransverse = (1. - smoothstep(.016-townLineAA.y,.036+townLineAA.y,townTransverseD))*townLineCoverage.y
      * step(.32, townCellSeed) * (1. - smoothstep(townCrackReach-.4, townCrackReach, townRoadLat));
    float townEdgeLine = townRoadHalf - .55 - townArtNoise(vec2(townRoadAlong * .08, 5.1)) * .5;
    float townEdgeD = abs(townRoadLat-townEdgeLine-(townArtNoise(vec2(townRoadAlong*.6,2.2))-.5)*.16-townMeander);
    float townEdgeCrack = (1.-smoothstep(.014-townLineAA.x,.031+townLineAA.x,townEdgeD))
      * smoothstep(.36,.60,townLaneBreak) * townLineCoverage.x;
    // Three scales of work: utility cuts, long narrow service trenches
    // and a whole lane milled and repaved. Centre and dimensions use
    // separate seeds so long repairs never end at the cell boundary.
    float townPatchCell = floor(townRoadAlong / 41.);
    float townPatchSeed = townArtHash(vec2(townPatchCell,71.3));
    float townPatchInside = 0., townPatchSeam = 0.;
    if (townPatchSeed > .45 && townRoadHalf > 1.6) {
      float townPatchSide = townArtHash(vec2(townPatchCell,13.1)) < .5 ? -1. : 1.;
      float townSpanSeed = townArtHash(vec2(townPatchCell,5.7));
      float townCutAge = townArtHash(vec2(townPatchCell,8.3));
      float townPassWork = step(.83,townPatchSeed);
      float townTrench = step(.67,townPatchSeed)-townPassWork;
      float townHalfLength = mix(.94,2.46,townSpanSeed)+townTrench*mix(2.,7.,townSpanSeed)
        + townPassWork*mix(4.,11.,townSpanSeed);
      float townStation = townHalfLength + 1. + (39.-2.*townHalfLength)*townArtHash(vec2(townPatchCell,2.9));
      float townAlongCut = abs(townRoadAlong-townPatchCell*41.-townStation)-townHalfLength;
      if (townAlongCut < .54) {
        float townHalfWidth = min(.33+.62*townCutAge-.15*townTrench,townRoadHalf*.32);
        float townAcross = mix(townHalfWidth+.15,townRoadHalf-townHalfWidth-.16,townSpanSeed);
        townHalfWidth = mix(townHalfWidth,townRoadHalf*.5-.15,townPassWork);
        townAcross = mix(townAcross,townRoadHalf*.5,townPassWork);
        float townAcrossCut = abs(vTownRoadLane.x-townPatchSide*townAcross)-townHalfWidth;
        vec2 townCorner = vec2(townAlongCut,townAcrossCut)+.09;
        float townCut = length(max(townCorner,vec2(0.))) + min(max(townCorner.x,townCorner.y),0.)-.09
          + townAggregateValue*.033 + (townTread-.5)*.056 + townMeander*.67;
        // On a grazing view the side of a trench stays defined after its
        // transverse saw cut becomes just a fraction of a pixel.
        float townCutAA = min(.18,mix(townLineAA.x,townLineAA.y,smoothstep(-.04,.04,townAlongCut-townAcrossCut)));
        townPatchInside = 1.-smoothstep(-townCutAA,townCutAA,townCut);
        townPatchSeam = (1.-smoothstep(.022-townCutAA,.046+townCutAA,abs(townCut)))*min(1.,.054/townCutAA);
        float townMilledEdge = (1.-smoothstep(.0,.16+townCutAA,abs(townCut)))*(1.-townPatchInside);
        float townWork = townPatchInside*townRoadDetail;
        vec3 townRecoat = mix(vec3(.44,.49,.55),vec3(.81,.83,.84),townCutAge);
        diffuseColor.rgb *= mix(vec3(1.),townRecoat*(1.-.12*townRoller+.11*townRoadGrit),townWork);
        diffuseColor.rgb *= 1.+townMilledEdge*(.23+.23*townRoadMottle)*townRoadDetail;
        townRoadWearRough += townWork*(.103-.073*townCutAge);
        townRoadMottle -= townWork*(.19-.12*townCutAge);
        townArtHeight += .0025*townWork*townCrackResolved;
      }
    }
    float townOldSeal = max(max(townJoint,townTransverse),townEdgeCrack)*(1.0-townPatchInside);
    float townRoadSeal = max(townOldSeal,townPatchSeam) * townRoadDetail;
    diffuseColor.rgb *= 1.0 - townRoadSeal * .59;
    townRoadWearRough -= townRoadSeal * 0.18;
    townArtHeight -= townRoadSeal * 0.0004;
    // Municipal castings are fictional surface responses. Keep them away
    // from I-395, its ramps, narrow access strips and intersection fades.
    if (vTownRoadLane.w > .5 && townRoadHalf >= 2.4) {
      float townIron = townRoadDetail * smoothstep(.5,.95,vTownRoadLane.w);
      float townHoleCell = floor(townRoadAlong / 76.0);
      float townHoleSeed = townArtHash(vec2(townHoleCell,41.3));
      float townHoleSide = townArtHash(vec2(townHoleCell,7.9)) < .5 ? -1.0 : 1.0;
      vec2 townHoleD = vec2(townRoadAlong - (townHoleCell + .15 + .7*townHoleSeed)*76.0,
        vTownRoadLane.x - townHoleSide*(townLaneCentre + (townArtHash(vec2(townHoleCell,3.1))-.5)*.9));
      float townHoleR = length(townHoleD);
      if (townHoleSeed > .30 && townHoleR < .70) {
        float townHole = (1.0-smoothstep(.34-townCrackAA,.34+townCrackAA,townHoleR))*townIron;
        float townHoleApron = (1.0-smoothstep(.39-townCrackAA,.48+townCrackAA,townHoleR))*townIron;
        // Diamond tread, a recess under the outer ring and two pick holes.
        // Filter to the average iron tone when the tread falls below a pixel.
        vec2 townDiamond = abs(fract(vec2(townHoleD.x+townHoleD.y,townHoleD.x-townHoleD.y)*14.0)-.5);
        float townHoleGrid = 1.0-smoothstep(.16,.32,max(townDiamond.x,townDiamond.y));
        float townHoleRing = 1.0-smoothstep(.012,.022+townCrackAA,abs(townHoleR-.306));
        float townHolePick = 1.0-smoothstep(.012,.019+townCrackAA,length(abs(townHoleD)-vec2(.233,.0)));
        float townRaised = mix(.26,townHoleGrid,townCrackResolved)*(1.0-smoothstep(.24,.275,townHoleR));
        float townHoleRelief = townRaised + townCrackResolved*(townHoleRing-townHolePick);
        vec3 townIronTint = mix(vec3(.056,.042,.034),vec3(.091,.086,.078),townHoleRelief);
        diffuseColor.rgb *= 1.0 - townHoleApron*.29;
        diffuseColor.rgb = mix(diffuseColor.rgb,townIronTint,townHole);
        townRoadWearRough -= townHole*(.30+.12*townHoleRelief);
        townArtHeight += townHole*(townHoleRelief*.0025-.0014)*townCrackResolved;
      }
      float townDrainCell = floor(townRoadAlong/88.0);
      float townDrainSeed = townArtHash(vec2(townDrainCell,17.7));
      float townDrainSide = townArtHash(vec2(townDrainCell,29.5)) < .5 ? -1.0 : 1.0;
      vec2 townDrainD = abs(vec2(townRoadAlong-(townDrainCell+.2+.6*townDrainSeed)*88.0,
        vTownRoadLane.x-townDrainSide*(townRoadHalf-.36)));
      float townDrainEdge = max(townDrainD.x-.45,townDrainD.y-.30);
      if (townDrainSeed > .35 && townDrainEdge < .37) {
        float townDrain = (1.0-smoothstep(-townCrackAA,townCrackAA,townDrainEdge))*townIron;
        float townDrainRack = (1.0-smoothstep(-.06-townCrackAA,-.04+townCrackAA,townDrainEdge))
          * smoothstep(.013,.024+townCrackAA,townDrainD.y);
        float townDrainSlot = mix(.54,smoothstep(.21,.32,abs(fract(townDrainD.x*16.0)-.5)),townCrackResolved) * townDrainRack;
        float townRunoff = (1.0-smoothstep(-.04,.37,townDrainEdge))*townIron;
        diffuseColor.rgb *= 1.0-.26*townRunoff;
        diffuseColor.rgb = mix(diffuseColor.rgb,mix(vec3(.065,.054,.044),vec3(.005),townDrainSlot),townDrain);
        townRoadWearRough -= townDrain*.32;
        townArtHeight -= townDrain*townDrainSlot*.004*townCrackResolved;
      }
    }
  }
}
`;

/**
 * Sidewalk concrete along a street: tooled control joints every five feet,
 * slab-to-slab tone from separate pours and grime toward the curb. Expects
 * the same lane coordinates as the asphalt.
 */
export const WALK_WEAR_GLSL = `
// Shared corner triangles can span two streets with unrelated stations.
// Reject compressed coordinates before the five-foot joints alias.
vec2 townWalkAxes = max(fwidth(vTownRoadLane.xy),vec2(.001));
float townWalkPixel = max(townArtFootprint,max(townWalkAxes.x,townWalkAxes.y));
float townWalkWeight = clamp(vTownRoadLane.w, 0.0, 1.0) * (1.0-smoothstep(.18,.62,townWalkPixel));
if (townWalkWeight > 0.001 && abs(vTownRoadLane.z) > 1.0) {
  float townWalkFromCurb = abs(vTownRoadLane.x) - abs(vTownRoadLane.z);
  float townWalkAA = max(townWalkAxes.y * .55, .002);
  float townWalkPhase = vTownRoadLane.y / 1.524;
  float townPanelEdge = abs(fract(townWalkPhase+.5)-.5)*1.524;
  float townWalkSide = sign(vTownRoadLane.x)+3.1;
  // The old joint disappeared after the nearest few metres. Integrate its
  // apparent width over a pixel, with the same hash on both adjoining slabs.
  float townJoinSeed = townArtHash(vec2(floor(townWalkPhase+.5),townWalkSide));
  float townSlot = mix(.008,.021,step(.78,townJoinSeed))+.005*townAggregateValue;
  float townWalkJoint = (1.-smoothstep(townSlot-townWalkAA,townSlot+townWalkAA,townPanelEdge))
    * min(1.,1.65*townSlot/townWalkAA);
  float townTool = (1.-smoothstep(.046-townWalkAA,.064+townWalkAA,townPanelEdge))*min(1.,.082/townWalkAA);
  float townStain = (1.-smoothstep(.0,.16+.24*townStoneAge,townPanelEdge))*(.27+.73*townStoneAge);
  float townSlab = townArtHash(vec2(floor(townWalkPhase),townWalkSide+9.2));
  float townSlabFill = smoothstep(.0,townWalkAA,townPanelEdge);
  vec3 townWalk = mix(vec3(1.),mix(vec3(.83,.86,.89),vec3(1.14,1.107,1.06),townSlab),townSlabFill);
  // A pale band burnished by feet, a dirt wash near the gutter, and
  // spalled, occasionally mossy corners where water sits between pours.
  float townVerge = 1.-smoothstep(.04,.49+townStoneAge*.34,townWalkFromCurb);
  float townPath = 1.-smoothstep(.16,.76,abs(townWalkFromCurb-.97));
  float townCrumble = smoothstep(.56,.9,townJoinSeed*.55+townStoneAge*.45+townAggregateValue*.38);
  float townMoss = townCrumble*townStain*(.44+.56*townVerge);
  townWalk *= 1.+.085*townPath-.21*townVerge;
  townWalk *= vec3(1.)-townStain*vec3(.10,.122,.18)-townMoss*vec3(.36,.26,.4);
  townWalk *= 1.+.105*townTool-.69*townWalkJoint;
  townMineralRoughness += (.074*townMoss-.077*townTool-.055*townPath)*townWalkWeight;
  diffuseColor.rgb *= mix(vec3(1.0), townWalk, townWalkWeight);
  townArtHeight -= (.0021*townWalkJoint+.0012*townMoss-.00055*townTool)*townWalkWeight;
}
`;
