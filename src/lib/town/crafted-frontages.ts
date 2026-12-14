import { SHRUB_FINISH_GLSL } from './vegetation-finish';
import * as THREE from 'three';
import { applyFacadeWeather } from './facade-weather';
import data from '../../../data/derived/town/crafted-frontages.json';
import { registerHardscapeGrassExclusions } from './hardscape-grass-exclusions';
import { installSurfaceChunks, surfaceLibraryState, SURFACE_ALBEDO, type SurfaceUse } from './surface-library';
import { installOpeningMaterial } from './opening-detail';

/** Crafted roles that take an authored library surface when it is loaded. */
const LIBRARY_ROLES: Partial<Record<string, { use: SurfaceUse; albedo: string }>> = {
  wall: { use: { set: 'clapboard', mode: 'wall', normal: 1.0, roughness: 1.0, occlusion: 0.85 }, albedo: SURFACE_ALBEDO.tint },
  roof: { use: { set: 'shingles', mode: 'roof', normal: 1.0, roughness: 1.0, occlusion: 0.8 }, albedo: 'diffuseColor.rgb = townLibAlb * (diffuse / 0.075);' },
  foundation: { use: { set: 'foundation', mode: 'auto', normal: 1.0, roughness: 0.8, occlusion: 0.7 }, albedo: SURFACE_ALBEDO.relative },
  shingle: { use: { set: 'cedar', mode: 'wall', normal: 1.0, roughness: 1.0, occlusion: 0.85 }, albedo: SURFACE_ALBEDO.tint },
  brick: { use: { set: 'brick', mode: 'wall', normal: 1.0, roughness: 0.9, occlusion: 0.8 }, albedo: SURFACE_ALBEDO.relative },
};

type V2 = readonly number[];
type Glazing = 'library' | 'display' | 'postal';
export type Frame = { paneStyle?: Glazing; start: V2; tangent: V2; outward: V2; structId: string; tileId: string };
type School = typeof data.school[number];
type Commercial = typeof data.commercial[number];
export type Role = 'wall' | 'roof' | 'foundation' | 'trim' | 'glass' | 'recess' | 'door' | 'metal' | 'paving' | 'stone' | 'leaf' | 'brick' | 'shingle' | 'stucco';
type Chunk = { glazing?: Glazing; positions: number[]; normals: number[]; ids: Set<string>; role: Role; color: string; kept?: boolean };
export type RetainingWallPlacement = { structId: string; number: string; status: 'placed' | 'omitted-no-sidewalk' | 'omitted-no-ground'; wallV?: number; sidewalkV?: number; segments: number[][]; geometryRanges?: { key: string; start: number; count: number }[] };
export type ConstructionDetail = {structId:string;gutterMeters:number;downspouts:number;porchFixtures:number;basis:string;geometryRanges:{key:string;start:number;count:number}[]};
export type FrontageReport = { retainingWalls: RetainingWallPlacement[]; constructionDetails: ConstructionDetail[]; version: number; tileId: string; schoolIds: string[]; commercialIds: string[]; removedTriangles: number; addedTriangles: number; addedMeshes: number; geometryBytes: number };

export const CRAFTED_FRONTAGE_VERSION = 1;
export const CRAFTED_SCHOOL_IDS = data.school.map((record) => record.structId);
export const CRAFTED_FRONTAGE_PROVENANCE = { sourceAtlasSha256: data.sourceAtlasSha256, sourceBuildingRegisterSha256: data.sourceBuildingRegisterSha256, sourcePhotosSha256: data.sourcePhotosSha256, school: data.school.map(({ structId, source, inference }) => ({ structId, source, inference })), commercial: data.commercial.map(({ structId, source, inference }) => ({ structId, source, inference })), excludedPhoto: data.excludedPhoto };

const PALETTE: Record<Role, string> = { wall: '#c7cabf', roof: '#50544e', foundation: '#79776b', trim: '#dedbd0', glass: '#3b545b', recess: '#354340', door: '#3d554d', metal: '#454e48', paving: '#656966', stone: '#919183', leaf: '#567044', brick: '#956b54', shingle: '#a6a599', stucco: '#c7beaa' };
const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
const boxPosition = Array.from(box.getAttribute('position').array);
const boxNormal = Array.from(box.getAttribute('normal').array);
box.dispose();
const shrub = new THREE.IcosahedronGeometry(1, 2);
const shrubVertices = shrub.getAttribute('position');
for(let i=0;i<shrubVertices.count;i++) {
  const x=shrubVertices.getX(i),y=shrubVertices.getY(i),z=shrubVertices.getZ(i);
  const relief=1+.07*Math.sin(x*11.3+y*7.1)*Math.sin(z*9.4-y*5.8)+.035*Math.sin(z*23.5+x*13.7);
  shrubVertices.setXYZ(i,x*relief,y*relief,z*relief);
}
const shrubPosition = Array.from(shrub.getAttribute('position').array);
const shrubNormal = Array.from(shrub.getAttribute('normal').array);
shrub.dispose();

function decode(value: string): Float32Array {
  const binary = atob(value), bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Float32Array(bytes.buffer);
}

// A ground role may be a walk, mineral hardstanding or an earth planting bed.
// Only fine construction texture is authored here; its source hue stays intact.
const surfaceNoise = (prefix: string) => `
float ${prefix}Hash(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float ${prefix}Noise(vec2 p) {
  vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(${prefix}Hash(i),${prefix}Hash(i+vec2(1.,0.)),f.x),
    mix(${prefix}Hash(i+vec2(0.,1.)),${prefix}Hash(i+vec2(1.)),f.x),f.y);
}
`;

const pavingNoise = surfaceNoise('craftedGround');
const shrubNoise = surfaceNoise('townShrub');

/** Shutters without an observed colour: black, Webster's most common. */
const SHUTTER = '#1f2123';

export function frontageMaterial(role: Role, color: string, kept = false, glazing?: Glazing): THREE.MeshStandardMaterial {
  const result = new THREE.MeshStandardMaterial({ color, roughness: role === 'glass' ? 0.14 : role === 'metal' ? 0.6 : 0.87, metalness: role === 'metal' ? 0.35 : 0 });
  result.name = `Crafted frontage | ${role} | ${color}`;
  result.userData.surfaceRole = role;
  result.userData.townCrafted = true;
  result.envMapIntensity = role === 'glass' ? .85 : .12;
  result.userData.appearanceBasis = 'Dated facade observations plus explicitly inferred dimensions and late-summer materials.';
  if (['wall', 'roof', 'brick', 'stone', 'paving', 'foundation', 'leaf', 'shingle', 'stucco'].includes(role)) {
    const librarySpec = LIBRARY_ROLES[role];
    result.onBeforeCompile = (shader) => {
      // With the authored surface library loaded, clapboard, shingle and
      // foundation texture replace the procedural rows for these roles.
      const library = !!librarySpec && surfaceLibraryState(librarySpec.use.set) !== 'off';
      shader.vertexShader = `varying vec3 vCraftedWorld;\nvarying vec3 vCraftedWorldNormal;\n${shader.vertexShader}`.replace('#include <project_vertex>', '#include <project_vertex>\nvCraftedWorld = (modelMatrix * vec4(transformed,1.0)).xyz;\nvCraftedWorldNormal = inverseTransformDirection(transformedNormal,viewMatrix);');
      const plantedShrub = role === 'leaf' && !result.userData.mainStreetFurniture;
      shader.fragmentShader = `${role==='paving'?pavingNoise:plantedShrub?shrubNoise:''}varying vec3 vCraftedWorld;\nvarying vec3 vCraftedWorldNormal;\n${shader.fragmentShader}`.replace('#include <map_fragment>', `
#include <map_fragment>
float craftedNear = 1.0-smoothstep(25.0,110.0,length(cameraPosition-vCraftedWorld));
float craftedRow = fract(vCraftedWorld.y/${role === 'brick' ? '0.085' : '0.145'});
float craftedFine = max(fwidth(vCraftedWorld.y/${role === 'brick' ? '0.085' : '0.145'}),0.002);
float craftedJoint = (1.0-smoothstep(0.025,0.045+craftedFine,craftedRow))*craftedNear;
${role==='paving'?`
// Continuous metre coordinates keep the finish aligned across source pieces.
// Approx. 15 mm grain and 2.9 m variation replace the repeating broad ripples.
float craftedPavingFootprint=max(length(dFdx(vCraftedWorld)),length(dFdy(vCraftedWorld)));
float craftedPavingResolved=1.0-smoothstep(.002,.012,craftedPavingFootprint);
float craftedPavingGrain=craftedGroundNoise(vCraftedWorld.xz*65.0);
float craftedPavingAge=craftedGroundNoise(vCraftedWorld.xz*.35+vec2(17.1,41.7));
diffuseColor.rgb*=mix(.97,1.03,craftedPavingAge)*(1.0+(craftedPavingGrain-.5)*.10*craftedPavingResolved);
// At most 0.35 mm signed shading relief, fading before individual grains alias.
float craftedRelief=(craftedPavingGrain-.5)*.0007*craftedPavingResolved*craftedNear;
`:`float craftedNoise = sin(vCraftedWorld.x*4.41+vCraftedWorld.z*2.35)*sin(vCraftedWorld.z*7.63-vCraftedWorld.x*1.14);
diffuseColor.rgb *= 1.0+craftedNoise*0.025;
float craftedRelief = 0.0;`}
${role === 'wall' ? (library ? '' : 'diffuseColor.rgb *= 1.0-craftedJoint*0.16; craftedRelief=craftedRow*0.003*craftedNear;') : plantedShrub ? SHRUB_FINISH_GLSL : role === 'leaf' ? 'diffuseColor.rgb *= 0.90+0.12*sin(vCraftedWorld.x*17.1+vCraftedWorld.y*12.7)*sin(vCraftedWorld.z*16.8-vCraftedWorld.y*6.2);' : ''}
${['brick','stone','shingle','roof'].includes(role) && !(library && ['roof','shingle','brick'].includes(role)) ? `
// A stable vertex normal avoids differentiating large world coordinates: tiny
// raster errors in that derivative rotated the brick grid and caused stippling.
vec3 craftedSurfaceNormal=normalize(vCraftedWorldNormal);
vec2 craftedTangent=vec2(-craftedSurfaceNormal.z,craftedSurfaceNormal.x);
craftedTangent=length(craftedTangent)>.01?normalize(craftedTangent):vec2(1.,0.);
float craftedAlong=dot(vCraftedWorld.xz,craftedTangent);
vec2 craftedUnit=vec2(${role==='brick'?'.225,.075':role==='stone'?'.62,.285':role==='shingle'?'.19,.20':'.33,.15'});
vec2 craftedSurface=${role==='roof'?'vCraftedWorld.xz':'vec2(craftedAlong,vCraftedWorld.y)'};
float craftedCourse=floor(craftedSurface.y/craftedUnit.y);
vec2 craftedCell=vec2(craftedSurface.x/craftedUnit.x+mod(craftedCourse,2.)*.5,craftedSurface.y/craftedUnit.y);
vec2 craftedTile=floor(craftedCell),craftedUV=fract(craftedCell);
vec2 craftedAA=max(fwidth(craftedCell),vec2(.004));
float craftedGrout=max(1.-smoothstep(.018,.027+craftedAA.x,craftedUV.x),1.-smoothstep(.022,.035+craftedAA.y,craftedUV.y));
float craftedDetail=craftedNear*(1.-smoothstep(.25,.65,max(craftedAA.x,craftedAA.y)));
float craftedVariation=fract(sin(dot(craftedTile,vec2(127.1,311.7)))*43758.5453);
diffuseColor.rgb*=mix(.965,1.035,craftedVariation*craftedDetail+.5*(1.-craftedDetail));
${role==='brick'||role==='stone'?'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.27,.255,.23),craftedGrout*.60*craftedDetail);':'diffuseColor.rgb*=1.-craftedGrout*.20*craftedDetail;'}
craftedRelief=(1.-craftedGrout)*${role==='stone'?'.006':'.002'}*craftedDetail;
` : ''}
${role==='stucco'||(role==='foundation'&&!library)?'craftedRelief=craftedNoise*.0006*craftedNear;':''}
`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>', `
#include <normal_fragment_maps>
vec3 craftedDx=dFdx(-vViewPosition),craftedDy=dFdy(-vViewPosition);
vec3 craftedR1=cross(craftedDy,normal),craftedR2=cross(normal,craftedDx);
float craftedDet=dot(craftedDx,craftedR1);
if(abs(craftedDet)>0.0000000001){
  vec3 craftedGradient=sign(craftedDet)*(dFdx(craftedRelief)*craftedR1+dFdy(craftedRelief)*craftedR2);
  normal=normalize(abs(craftedDet)*normal-craftedGradient);
}
`);
      if (library && librarySpec && installSurfaceChunks(shader, librarySpec.use, 'vCraftedWorld', librarySpec.albedo, 'vCraftedWorldNormal')) {
        applyFacadeWeather(shader, librarySpec.use.set);
      }
    };
    result.customProgramCacheKey = () => role==='paving'?'crafted-frontages-v4:paving':`crafted-frontages-v3:${role}${librarySpec ? `|surface-library-v1:${surfaceLibraryState(librarySpec.use.set)}` : ''}`;
  }
  if(role==='glass'){
    // Keep the authored hue and sky reflection; the diffuse interior is dark.
    result.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
outgoingLight -= totalDiffuse * .42;
#include <opaque_fragment>
`);};result.customProgramCacheKey=()=> 'crafted-frontages-v4:glass';
    // Every pane then opens onto a shallow authored room behind the glass.
    installOpeningMaterial(result, 'glass');
    // A curtain wall light can be narrower than a bedroom sash. Keep the
    // program identity and material pool separate from domestic glazing.
    if (glazing) {
      result.defines = { ...result.defines, TOWN_PUBLIC_GLASS: 1 };
      if (glazing === 'library') result.defines.TOWN_READING_ROOM = 1;
      if (glazing === 'postal') result.defines.TOWN_POST_LOBBY = 1;
      result.userData.glazing = glazing === 'postal' ? 'display' : glazing;
    }
  }
  // An observed door keeps its photographed colour under the panel relief.
  if (role === 'door') installOpeningMaterial(result, 'door', kept);
  return result;
}

export class Batch {
  readonly chunks = new Map<string, Chunk>();
  /** Only explicitly emitted ground strips suppress grass. The shared paving
   * role also serves other geometry and cannot itself identify lawn coverage. */
  readonly groundExclusions: number[][][] = [];
  readonly retainingWalls: RetainingWallPlacement[] = [];
  readonly constructionDetails: ConstructionDetail[] = [];
  readonly sidewalkEdges = new Map<string, number>();
  /** While set, default-coloured trim takes this observed house trim colour. */
  trimColor?: string;
  /** While set, window shutters take this colour. */
  shutterColor?: string;
  /** While set, door leaves keep their given colour instead of a period one. */
  keepOpeningColor = false;
  /** Vehicle doors added here, tile-local [x, y, z], so yard dressing keeps clear of them. */
  readonly garageDoors: number[][] = [];
  constructor(readonly origin: THREE.Vector3, readonly level: number, readonly terrain = new Map<string, number[][][]>()) {}

  geometry(frame: Frame, role: Role, position: ArrayLike<number>, normal: ArrayLike<number>, color = PALETTE[role]): void {
    // 168571_866677 is Kelly's registered footprint. Keep the roof lantern
    // and doors clear of the shelf treatment, which is height gated in GLSL.
    const glazing = role !== 'glass' ? undefined
      : frame.structId === '168571_866677' ? 'library'
      : frame.structId === '168461_866703' && frame.paneStyle === 'display' ? 'postal'
      : frame.paneStyle;
    const kept = role === 'door' && this.keepOpeningColor;
    const key = `${role}:${color}${kept ? ':kept' : ''}${glazing ? ':'+glazing : ''}`;
    let chunk = this.chunks.get(key);
    if (!chunk) { chunk = { positions: [], normals: [], ids: new Set(), role, color, ...(glazing ? { glazing } : {}), ...(kept ? { kept } : {}) }; this.chunks.set(key, chunk); }
    chunk.ids.add(frame.structId);
    const [tx, ty] = frame.tangent, [nx, ny] = frame.outward;
    // East/north facade frames can have either orientation. Converting north
    // to Three's -Z reflects one orientation; retain outward-facing triangles.
    const reflected = nx * ty - tx * ny < 0;
    for (let i = 0; i < position.length; i += 3) {
      const at = reflected ? i - i % 9 + [0, 6, 3][(i % 9) / 3] : i;
      const u = position[at], height = position[at+1], v = position[at+2];
      chunk.positions.push(frame.start[0]+tx*u+nx*v-this.origin.x, height-this.origin.y, -(frame.start[1]+ty*u+ny*v)-this.origin.z);
      const a = normal[at], b = normal[at+1], c = normal[at+2];
      chunk.normals.push(tx*a+nx*c, b, -ty*a-ny*c);
    }
  }

  box(f: Frame, role: Role, u: number, y: number, v: number, width: number, height: number, depth: number, color = PALETTE[role], yaw = 0): void {
    if (Math.min(width,height,depth) <= 0) return;
    if (role === 'trim' && this.trimColor && color === PALETTE.trim) color = this.trimColor;
    const p: number[] = [], n: number[] = [], c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = 0; i < boxPosition.length; i += 3) {
      const x = boxPosition[i]*width, z = boxPosition[i+2]*depth;
      p.push(u+x*c+z*s, y+boxPosition[i+1]*height, v-x*s+z*c);
      n.push(boxNormal[i]*c+boxNormal[i+2]*s,boxNormal[i+1],-boxNormal[i]*s+boxNormal[i+2]*c);
    }
    this.geometry(f,role,p,n,color);
  }

  polygon(f: Frame, role: Role, points: number[][], color = PALETTE[role]): void {
    if (points.length < 3) return;
    const a = new THREE.Vector3().fromArray(points[0]), b = new THREE.Vector3().fromArray(points[1]), c = new THREE.Vector3().fromArray(points[2]);
    const normal = b.sub(a).cross(c.sub(a)).normalize(), p: number[] = [], n: number[] = [];
    for (let j = 1; j < points.length-1; j++) for (const point of [points[0],points[j],points[j+1]]) { p.push(...point); n.push(normal.x,normal.y,normal.z); }
    this.geometry(f,role,p,n,color);
  }

  groundPolygon(f: Frame, role: Role, points: number[][]): void {
    const key = `${role}:${PALETTE[role]}`, start = this.chunks.get(key)?.positions.length ?? 0;
    this.polygon(f,role,points);
    if (role !== 'paving') return;
    const positions = this.chunks.get(key)?.positions;
    if (!positions) return;
    // Use the same reflected winding and Float32 coordinates as the GPU mesh,
    // in the east/north contract consumed by excludeGrassPolygons.
    for (let i = start; i + 8 < positions.length; i += 9) {
      const tri = [0,3,6].map(k => [Math.fround(positions[i+k])+this.origin.x, -Math.fround(positions[i+k+2])-this.origin.z]);
      const [a,b,c] = tri;
      if (tri.flat().every(Number.isFinite) && Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])) > 1e-8) this.groundExclusions.push(tri);
    }
  }

  window(f: Frame, u: number, bottom: number, width: number, height: number, v = 0, paired = false, shutters = false): void {
    this.box(f,'recess',u,bottom+height/2,v+.018,width+.17,height+.17,.08);
    this.box(f,'glass',u,bottom+height/2,v+.078,width,height,.035);
    const trim = .085;
    for (const sign of [-1,1]) this.box(f,'trim',u+sign*(width/2+.035),bottom+height/2,v+.14,trim,height+.16,.13);
    for (const h of [bottom-.04,bottom+height+.045]) this.box(f,'trim',u,h,v+.17,width+.22,.085,.20);
    if (this.level < 2) {
      this.box(f,'trim',u,bottom+height*.5,v+.135,width,.035,.045);
      if (paired) this.box(f,'trim',u,bottom+height/2,v+.145,.085,height,.055);
      // Louvred shutters are painted boards, one colour for the whole house.
      if (shutters) for (const sign of [-1,1]) {
        const x=u+sign*(width/2+.28),color=this.shutterColor??SHUTTER;this.box(f,'trim',x,bottom+height/2,v+.10,.37,height+.10,.075,color);
        if (!this.level) for (let j=0;j<8;j++) this.box(f,'trim',x,bottom+(j+.5)*height/8,v+.15,.31,.025,.035,color);
      }
    }
  }

  door(f: Frame, u: number, floor: number, v = 0, width = .98, color = PALETTE.door, observed = false): void {
    this.box(f,'recess',u,floor+1.1,v+.06,width+.20,2.24,.13);
    this.keepOpeningColor = observed;
    try { this.box(f,'door',u,floor+1.04,v+.14,width,2.08,.065,color); } finally { this.keepOpeningColor = false; }
    this.box(f,'glass',u,floor+1.42,v+.183,width*.65,.74,.02);
    for(const sign of [-1,1]) this.box(f,'trim',u+sign*(width/2+.07),floor+1.1,v+.20,.11,2.26,.15);
    this.box(f,'trim',u,floor+2.2,v+.2,width+.32,.14,.18);
    if (!this.level) this.box(f,'metal',u+width*.33,floor+1.04,v+.20,.032,.11,.03);
  }

  cornice(f: Frame, width: number, height: number, v = 0): void {
    this.box(f,'trim',width/2,height-.12,v+.10,width+.14,.20,.20);
    this.box(f,'trim',width/2,height+.04,v+.22,width+.36,.10,.43);
    if (!this.level) for(let x=.35;x<width-.2;x+=.9) this.box(f,'trim',x,height-.29,v+.11,.085,.23,.22);
  }

  finish(): { group: THREE.Group; triangles: number; bytes: number } {
    const group = new THREE.Group(); group.name = 'Crafted buildings and frontages';
    let triangles=0, bytes=0;
    for(const chunk of this.chunks.values()) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(chunk.positions,3));
      geometry.setAttribute('normal',new THREE.Float32BufferAttribute(chunk.normals,3));
      geometry.computeBoundingBox(); geometry.computeBoundingSphere();
      const mesh=new THREE.Mesh(geometry,frontageMaterial(chunk.role,chunk.color,chunk.kept,chunk.glazing));
      mesh.name=`Crafted building frontage | ${chunk.role}`; mesh.userData.sourceIds=[...chunk.ids].sort(); mesh.userData.category='crafted-frontages';
      mesh.userData.townCrafted=true;
      mesh.castShadow=!['glass','paving'].includes(chunk.role);mesh.receiveShadow=true;
      group.add(mesh);triangles+=chunk.positions.length/9;bytes+=(chunk.positions.length+chunk.normals.length)*4;
    }
    return {group,triangles,bytes};
  }
}

export function frontageGround(record: School, u: number, outward: number): number {
  const grid=record.support, d=-outward;
  const ix=THREE.MathUtils.clamp(Math.floor((u-grid.x[0])/2),0,grid.x.length-2), iy=THREE.MathUtils.clamp(Math.floor((d-grid.depth[0])/2),0,grid.depth.length-2);
  const fx=THREE.MathUtils.clamp((u-grid.x[ix])/2,0,1), fy=THREE.MathUtils.clamp((d-grid.depth[iy])/2,0,1), offset=iy*grid.x.length+ix;
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(grid.heights[offset],grid.heights[offset+1],fx),THREE.MathUtils.lerp(grid.heights[offset+grid.x.length],grid.heights[offset+grid.x.length+1],fx),fy);
}

/** Clip on the rendered triangle plane, retaining every source terrain crease. */
export function clipTerrainTriangle(triangle: number[][], bounds: readonly number[]): number[][] {
  let points=triangle.map(p=>p.slice());
  for(const [axis,edge,sign] of [[0,bounds[0],1],[0,bounds[1],-1],[2,bounds[2],1],[2,bounds[3],-1]]) {
    const clipped:number[][]=[];
    for(let i=0;i<points.length;i++) {
      const a=points[i],b=points[(i+1)%points.length],da=(a[axis]-edge)*sign,db=(b[axis]-edge)*sign;
      if(da>=0)clipped.push(a);
      if((da<0)!==(db<0)) {const t=da/(da-db);clipped.push(a.map((v,j)=>v+(b[j]-v)*t));}
    }
    points=clipped;if(points.length<3)return [];
  }
  points=points.filter((p,i)=>{const q=points[(i+1)%points.length];return Math.hypot(p[0]-q[0],p[2]-q[2])>1e-8;});
  points=points.filter((p,i)=>{const a=points[(i+points.length-1)%points.length],b=points[(i+1)%points.length];return Math.abs((p[0]-a[0])*(b[2]-p[2])-(p[2]-a[2])*(b[0]-p[0]))>1e-8;});
  if(points.length<3)return [];
  const area=points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[2]*q[0]-p[0]*q[2];},0);
  if(Math.abs(area)<1e-8)return [];
  if(area<0)points.reverse();
  return points.map(([u,y,v])=>[u,y+.04,v]);
}

function renderedFrontageTerrain(group: THREE.Object3D, origin: THREE.Vector3, rows: School[]): Map<string,number[][][]> {
  const result=new Map(rows.map(f=>[f.structId,[] as number[][][]]));
  if(!rows.length)return result;
  // A conservative world-XZ broad phase avoids transforming every town-ground
  // face into every house's local frame. Exact local clipping remains below.
  const frames=rows.map(frame=>{
    const [tx,ty]=frame.tangent,[nx,ny]=frame.outward,det=tx*ny-ty*nx;
    const corners=[[-5,-30],[-5,frame.approachM+1],[frame.width+5,-30],[frame.width+5,frame.approachM+1]].map(([u,v])=>[
      frame.start[0]+(u*ny-ty*v)/det,
      -frame.start[1]-(tx*v-u*nx)/det,
    ]);
    return{frame,bounds:[Math.min(...corners.map(p=>p[0]))-1e-9,Math.max(...corners.map(p=>p[0]))+1e-9,Math.min(...corners.map(p=>p[1]))-1e-9,Math.max(...corners.map(p=>p[1]))+1e-9]};
  });
  group.updateMatrixWorld(true);
  const world=new THREE.Vector3();
  group.traverse(object=>{
    if(!(object instanceof THREE.Mesh))return;
    const geometry=object.geometry,position=geometry.getAttribute('position');if(!position)return;
    const materials=Array.isArray(object.material)?object.material:[object.material],index=geometry.index,count=index?.count??position.count;
    for(const part of geometry.groups.length?geometry.groups:[{start:0,count,materialIndex:0}]) {
      if(!/^Realism aerial.*\| ground_/.test(materials[part.materialIndex??0]?.name??''))continue;
      for(let i=part.start;i<Math.min(count,part.start+part.count);i+=3) {
        const triangle=[0,1,2].map(j=>world.fromBufferAttribute(position,index?index.getX(i+j):i+j).applyMatrix4(object.matrixWorld).add(origin).clone());
        const x0=Math.min(triangle[0].x,triangle[1].x,triangle[2].x),x1=Math.max(triangle[0].x,triangle[1].x,triangle[2].x);
        const z0=Math.min(triangle[0].z,triangle[1].z,triangle[2].z),z1=Math.max(triangle[0].z,triangle[1].z,triangle[2].z);
        for(const {frame:f,bounds} of frames) {
          if(x1<bounds[0]||x0>bounds[1]||z1<bounds[2]||z0>bounds[3])continue;
          const local=triangle.map(p=>{const [u,v]=frontageCoordinates(f,p);return[u,p.y,v];});
          if(Math.max(...local.map(p=>p[0]))< -5||Math.min(...local.map(p=>p[0]))>f.width+5||Math.max(...local.map(p=>p[2]))< -30||Math.min(...local.map(p=>p[2]))>f.approachM+1)continue;
          result.get(f.structId)!.push(local);
        }
      }
    }
  });
  return result;
}

function groundStrip(batch: Batch, f: School, u0: number, u1: number, v0: number, v1: number, role: Role): void {
  const terrain=batch.terrain.get(f.structId);
  if(terrain?.length) {
    for(const triangle of terrain)batch.groundPolygon(f,role,clipTerrainTriangle(triangle,[u0,u1,v0,v1]));
    return;
  }
  for(let v=v0;v<v1-.001;v+=.8) {
    const end=Math.min(v1,v+.8), p=[[u0,frontageGround(f,u0,v)+.04,v],[u0,frontageGround(f,u0,end)+.04,end],[u1,frontageGround(f,u1,end)+.04,end],[u1,frontageGround(f,u1,v)+.04,v]];
    batch.groundPolygon(f,role,p);
  }
}

const RETAINING_EDGE_HOMES=new Set(['121','130','135','140','151','156']);

/** Dated exterior photos support low retaining edges, not their exact survey
 * line. The source sidewalk's property edge constrains our authored placement;
 * absence of a verified sidewalk or current ground omits the detail. */
export function renderedSidewalkEdges(group:THREE.Object3D,origin:THREE.Vector3,rows:School[]):Map<string,number>{
  const relevant=rows.filter(f=>RETAINING_EDGE_HOMES.has(f.number)),edges=new Map<string,number>();
  if(!relevant.length)return edges;
  const ranges=new Map<string,number[][]>(),world=new THREE.Vector3();group.updateMatrixWorld(true);
  group.traverse(object=>{
    if(!(object instanceof THREE.Mesh)||object.userData.townCrafted)return;
    const geometry=object.geometry,position=geometry.getAttribute('position'),index=geometry.index;if(!position)return;
    const count=index?.count??position.count,materials=Array.isArray(object.material)?object.material:[object.material];
    for(const part of geometry.groups.length?geometry.groups:[{start:0,count,materialIndex:0}]){
      if(!/^Streetscape \| (?:warm|cool|repaired) sidewalk concrete$/.test(materials[part.materialIndex??0]?.name??''))continue;
      for(let i=part.start;i<Math.min(count,part.start+part.count);i+=3){
        const tri=[0,1,2].map(k=>world.fromBufferAttribute(position,index?index.getX(i+k):i+k).applyMatrix4(object.matrixWorld).add(origin).clone());
        const normal=tri[1].clone().sub(tri[0]).cross(tri[2].clone().sub(tri[0]));
        if(normal.y<=0||normal.y/normal.length()<.85)continue;
        for(const f of relevant){
          const local=tri.map(p=>{const [u,v]=frontageCoordinates(f,p);return[u,p.y,v];});
          const clipped=clipTerrainTriangle(local,[.1,f.width-.1,.5,f.approachM+1]);if(!clipped.length)continue;
          const minU=Math.min(...clipped.map(p=>p[0])),maxU=Math.max(...clipped.map(p=>p[0]));
          if(maxU-minU<.35)continue;
          const edge=Math.min(...clipped.map(p=>p[2]));edges.set(f.structId,Math.min(edges.get(f.structId)??Infinity,edge));
          const list=ranges.get(f.structId)??[];list.push([minU,maxU]);ranges.set(f.structId,list);
        }
      }
    }
  });
  // A transverse walk or stray sliver cannot establish an entire frontage edge.
  for(const f of relevant){const intervals=(ranges.get(f.structId)??[]).sort((a,b)=>a[0]-b[0]);let length=0,end=-Infinity;for(const [a,b]of intervals){length+=Math.max(0,b-Math.max(a,end));end=Math.max(end,b);}if(length<f.width*.5)edges.delete(f.structId);}
  return edges;
}

function renderedGroundAt(batch:Batch,f:School,u:number,v:number):number|undefined{
  for(const t of batch.terrain.get(f.structId)??[]){
    const [a,b,c]=t,d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(d)<1e-10)continue;
    const p=((b[2]-c[2])*(u-c[0])+(c[0]-b[0])*(v-c[2]))/d,q=((c[2]-a[2])*(u-c[0])+(a[0]-c[0])*(v-c[2]))/d;
    if(p>=-1e-7&&q>=-1e-7&&p+q<=1+1e-7)return a[1]*p+b[1]*q+c[1]*(1-p-q);
  }
  return undefined;
}

function retainingEdge(batch:Batch,f:School,entry:number):void{
  const sidewalkV=batch.sidewalkEdges.get(f.structId),report:RetainingWallPlacement={structId:f.structId,number:f.number,status:'omitted-no-sidewalk',segments:[]};batch.retainingWalls.push(report);
  if(sidewalkV===undefined||sidewalkV<.85)return;
  const v=sidewalkV-.30;report.wallV=v;report.sidewalkV=sidewalkV;report.status='omitted-no-ground';
  const runs:number[][]=[];
  for(const [a,b]of [[.10,entry-.8],[entry+.8,f.width-.1]]){
    if(b-a<.5)continue;
    const ya=renderedGroundAt(batch,f,a,v),yb=renderedGroundAt(batch,f,b,v);if(ya===undefined||yb===undefined)continue;
    const points=(batch.terrain.get(f.structId)??[]).flatMap(t=>clipTerrainTriangle(t,[a,b,v-.18,v+.18])).map(p=>[p[0],p[1]-.04,p[2]]);
    if(!points.length)continue;
    // A buried continuous footing and a straight sloping cap make a built wall,
    // rather than reproducing each sub-metre terrain ripple as a masonry step.
    const base=Math.min(...points.map(p=>p[1]))-.035;
    const rise=.28+Math.max(0,...points.map(p=>p[1]-(ya+(yb-ya)*(p[0]-a)/(b-a))));
    runs.push([a,b,base,base,ya+rise,yb+rise]);
  }
  if(!runs.length)return;
  const before=new Map([...batch.chunks].map(([key,chunk])=>[key,chunk.positions.length/3]));
  const prism=(a:number,b:number,ya:number,yb:number,ta:number,tb:number,depth:number,role:Role,color?:string)=>{
    const p=[[a,ya,v-depth/2],[b,yb,v-depth/2],[b,yb,v+depth/2],[a,ya,v+depth/2]],q=[[a,ta,v-depth/2],[b,tb,v-depth/2],[b,tb,v+depth/2],[a,ta,v+depth/2]];
    for(const face of [[p[3],p[2],p[1],p[0]],[q[0],q[1],q[2],q[3]],[p[0],p[1],q[1],q[0]],[p[1],p[2],q[2],q[1]],[p[2],p[3],q[3],q[2]],[p[3],p[0],q[0],q[3]]])batch.polygon(f,role,face.reverse(),color);
  };
  for(const [a,b,ya,yb,ta,tb]of runs){prism(a,b,ya,yb,ta,tb,.28,'stone');prism(a,b,ta,tb,ta+.08,tb+.08,.36,'trim','#bbb9a8');report.segments.push([a,b,ya,yb,ta,tb]);}
  report.geometryRanges=[...batch.chunks].map(([key,chunk])=>({key,start:before.get(key)??0,count:chunk.positions.length/3-(before.get(key)??0)})).filter(r=>r.count>0);
  report.status='placed';
}

function approach(batch: Batch, f: School, entry: number): void {
  const width=1.15, reach=f.approachM, start=f.porchDepth ? -f.porchDepth : 0;
  groundStrip(batch,f,entry-width/2,entry+width/2,start,reach,'paving');
  const ground=frontageGround(f,entry,.8), rise=Math.max(0,f.floor-ground), risers=Math.max(1,Math.ceil(rise/.18));
  for(let i=0;i<Math.min(10,risers);i++) {
    const v=start+.2+i*.29, bottom=frontageGround(f,entry,v)-.07, top=f.floor-.04-i*.17;
    if(top>bottom+.07 && v<reach) batch.box(f,'stone',entry,(top+bottom)/2,v,1.4,top-bottom,.32);
  }
  if(RETAINING_EDGE_HOMES.has(f.number)) retainingEdge(batch,f,entry);
}

function porch(batch: Batch, f: School, enclosed: boolean, entry: number, solidPanels = false): void {
  const h=2.55, depth=f.porchDepth, floor=f.floor, width=f.width;
  batch.box(f,'foundation',width/2,floor-.12,-depth/2,width,.22,depth);
  batch.polygon(f,'roof',[[0,floor+h+.18,.18],[width,floor+h+.18,.18],[width,floor+h+.65,-depth-.15],[0,floor+h+.65,-depth-.15]]);
  batch.cornice(f,width,floor+h);
  if(enclosed) {
    const bays=Math.max(6,Math.round(width/1.12));
    for(let i=0;i<bays;i++) {
      const u=(i+.5)*width/bays;
      if(Math.abs(u-entry)<.65)continue;
      batch.window(f,u,floor+.55,width/bays-.15,1.70,0,false);
    }
    batch.box(f,'wall',width/2,floor+.25,.02,width,.49,.13,f.paint);
    batch.door(f,entry,floor,.03,.9);
  } else {
    const posts=Math.max(4,Math.round(width/2.3)+1);
    for(let i=0;i<posts;i++) {
      const u=.12+i*(width-.24)/(posts-1);
      batch.box(f,'trim',u,floor+h/2,.07,.13,h,.16);
      batch.box(f,'trim',u,floor+.18,.07,.25,.36,.28);
      batch.box(f,'trim',u,floor+h-.15,.07,.25,.20,.28);
    }
    for(const [a,b]of[[.15,entry-.68],[entry+.68,width-.15]]) if(b>a) {
      batch.box(f,'trim',(a+b)/2,floor+.94,.10,b-a,.075,.12);
      batch.box(f,'trim',(a+b)/2,floor+.19,.10,b-a,.08,.12);
      if(solidPanels) {
        // 140's April 2023 photograph shows solid lower porch panels.
        batch.box(f,'trim',(a+b)/2,floor+.56,.085,b-a,.66,.075);
        const panels=Math.max(1,Math.round((b-a)/1.2)),span=(b-a)/panels;
        for(let i=0;i<panels;i++) {
          const u=a+(i+.5)*span;
          batch.box(f,'wall',u,floor+.56,.13,Math.max(.1,span-.13),.49,.025,f.paint);
          for(const y of [floor+.285,floor+.835])batch.box(f,'trim',u,y,.15,span-.07,.055,.04);
        }
      } else if(batch.level<2)for(let u=a+.08;u<b;u+=.21)batch.box(f,'trim',u,floor+.56,.10,.035,.72,.035);
    }
    batch.door(f,entry,floor,-depth);
    for(const u of [width*.24,width*.78]) if(Math.abs(u-entry)>1)batch.window(f,u,floor+.95,1.0,1.30,-depth);
  }
}

function dormer(batch: Batch, f: School, u: number, bottom: number, width: number, roofDepth: number, shed = false): void {
  const v=-roofDepth, h=1.60;
  batch.box(f,'wall',u,bottom+h/2,v-.3,width+.22,h+.10,.7,f.paint);
  batch.window(f,u,bottom+.10,width-.1,1.38,v+.07);
  const top=bottom+h+.10;
  if(shed)batch.polygon(f,'roof',[[u-width/2-.2,top,v+.2],[u+width/2+.2,top,v+.2],[u+width/2+.2,top+.14,v-.85],[u-width/2-.2,top+.14,v-.85]]);
  else {
    batch.polygon(f,'trim',[[u-width/2-.15,top,v+.09],[u+width/2+.15,top,v+.09],[u,top+.40,v+.09]]);
    batch.polygon(f,'roof',[[u-width/2-.20,top,v+.18],[u,top+.45,v+.18],[u,top+.45,v-1.0],[u-width/2-.20,top,v-1.0]]);
    batch.polygon(f,'roof',[[u,top+.45,v+.18],[u+width/2+.20,top,v+.18],[u+width/2+.20,top,v-1.0],[u,top+.45,v-1.0]]);
  }
}

function planting(batch: Batch, f: School, entry: number): void {
  if(batch.level>1 || !['121','130','135','140','151','156','116'].includes(f.number))return;
  for(let u=.8;u<f.width-.6;u+=1.15) {
    if(Math.abs(u-entry)<1.25)continue;
    const v=.65,y=frontageGround(f,u,v), p: number[]=[],n: number[]=[];
    for(let i=0;i<shrubPosition.length;i+=3) {
      p.push(u+shrubPosition[i]*.54,y+.43+shrubPosition[i+1]*.48,v+shrubPosition[i+2]*.44);
      const normal=new THREE.Vector3(shrubNormal[i]/.54,shrubNormal[i+1]/.48,shrubNormal[i+2]/.44).normalize();n.push(normal.x,normal.y,normal.z);
    }
    batch.geometry(f,'leaf',p,n);
  }
}

/** Quiet, explicitly inferred construction on the registered photo front. Only
 * horizontal roof/porch eaves receive gutters; flat parapets and front gables
 * are not given a false drainage arrangement. Generic homes have their own kit. */
function constructionDetails(batch: Batch, f: School, entry: number): void {
  if(batch.level)return;
  const before=new Map([...batch.chunks].map(([key,chunk])=>[key,chunk.positions.length/3]));
  const report:ConstructionDetail={structId:f.structId,gutterMeters:0,downspouts:0,porchFixtures:0,geometryRanges:[],basis:'Authored construction details fitted to the observed porch/roof form. These fixtures, gutter sizes, drain outlets and colors are not verified individual-property observations.'};
  const porchRoof=['121','140','151','156'].includes(f.number),mainEave=['57','60','130'].includes(f.number);
  if(porchRoof||mainEave){
    const y=porchRoof?f.floor+2.68:f.roofMasses[0].eave+.01,v=porchRoof?.24:.27,a=.08,b=f.width-.08;
    // Open trough represented by its bottom, outer lip and two end caps.
    batch.box(f,'metal',(a+b)/2,y-.045,v,b-a,.035,.12);
    batch.box(f,'trim',(a+b)/2,y-.006,v+.055,b-a,.082,.025);
    for(const u of[a,b])batch.box(f,'trim',u,y-.006,v,.035,.082,.12);
    report.gutterMeters=b-a;
    for(const u of[f.width-.17]){
      const bottom=Math.max(f.floor-.10,frontageGround(f,u,.10)+.15),top=y-.07;
      if(top-bottom<1)continue;
      batch.box(f,'trim',u,(bottom+top)/2,.13,.065,top-bottom,.065);
      batch.box(f,'trim',u,top+.016,.19,.065,.06,.16);
      batch.box(f,'trim',u,bottom,.20,.065,.07,.20);
      for(let h=bottom+.55;h<top-.2;h+=1.65)batch.box(f,'metal',u,h,.168,.085,.03,.02);
      report.downspouts++;
    }
  }
  if(porchRoof){
    // Daytime, unlit soffit fitting above the doorway, not a glowing window or
    // an invented freestanding lamp. It stays inside the existing porch front.
    batch.box(f,'metal',entry,f.floor+2.435,.035,.24,.075,.20);
    batch.box(f,'trim',entry,f.floor+2.389,.035,.17,.021,.14);
    report.porchFixtures++;
  }
  if(report.gutterMeters||report.porchFixtures){report.geometryRanges=[...batch.chunks].map(([key,chunk])=>({key,start:before.get(key)??0,count:chunk.positions.length/3-(before.get(key)??0)})).filter(r=>r.count>0);batch.constructionDetails.push(report);}
}

function schoolShopfront(batch: Batch, f: School): void {
  const g=f.floor,w=f.width,bottom=g+.45,transom=g+2.08,top=g+2.64;
  // The July 2015 photograph has shop displays under a small-pane transom
  // band. Sizes are fitted; its dated tenant lettering is not reproduced.
  for(const u of [w*.22,w*.78]) {
    const width=w*.32;
    batch.box(f,'recess',u,(bottom+top)/2,.17,width+.17,top-bottom+.17,.08);
    batch.box(f,'glass',u,(bottom+transom)/2,.228,width,transom-bottom,.035);
    batch.box(f,'glass',u,(transom+top)/2,.228,width,top-transom,.035);
    for(const sign of [-1,1])batch.box(f,'trim',u+sign*(width/2+.035),(bottom+top)/2,.29,.085,top-bottom+.16,.13);
    for(const y of [bottom-.04,transom,top+.045])batch.box(f,'trim',u,y,.32,width+.22,.085,.20);
    for(let i=1;i<4;i++)batch.box(f,'trim',u-width/2+width*i/4,(transom+top)/2,.285,.05,top-transom,.055);
  }
  batch.door(f,w/2,g,.2,1.04,'#8b4738');
  batch.box(f,'glass',w/2,g+2.48,.29,1.04,.32,.035);
  batch.box(f,'trim',w/2,top+.045,.34,1.26,.085,.16);
  for(const sign of [-1,1])batch.box(f,'trim',w/2+sign*.575,g+2.48,.34,.085,.40,.12);
}

function schoolProjectingBay(batch: Batch, f: School, u: number): void {
  const g=f.floor,bottom=g+2.9,top=g+5.6;
  // 151's dated photo records projecting glazed bays and diamond panels.
  // The fitted faces stay within the previous frontage's maximum projection.
  batch.box(f,'wall',u,(bottom+top)/2,-f.porchDepth/2,2.6,top-bottom,f.porchDepth,f.paint);
  const plan=[[u-1.3,0],[u-.87,.60],[u+.87,.60],[u+1.3,0]];
  const at=(p:number[],y:number)=>[p[0],y,p[1]];
  batch.polygon(f,'wall',plan.map(p=>at(p,top)),f.paint);
  batch.polygon(f,'wall',[...plan].reverse().map(p=>at(p,bottom)),f.paint);
  for(let i=0;i<plan.length;i++) {
    const a=plan[i],b=plan[(i+1)%plan.length];
    batch.polygon(f,'wall',[at(a,bottom),at(b,bottom),at(b,top),at(a,top)],f.paint);
    if(i===3)continue;
    const du=b[0]-a[0],dv=b[1]-a[1],width=Math.hypot(du,dv);
    const face:Frame={...f,start:[f.start[0]+f.tangent[0]*a[0]+f.outward[0]*a[1],f.start[1]+f.tangent[1]*a[0]+f.outward[1]*a[1]],
      tangent:[(f.tangent[0]*du+f.outward[0]*dv)/width,(f.tangent[1]*du+f.outward[1]*dv)/width],
      outward:[(-f.tangent[0]*dv+f.outward[0]*du)/width,(-f.tangent[1]*dv+f.outward[1]*du)/width]};
    batch.window(face,width/2,g+3.48,i===1?1.34:.43,1.65,.008,i===1);
    batch.box(face,'trim',width/2,g+5.63,.06,width+.08,.18,.22);
    batch.box(face,'trim',width/2,g+2.96,.05,width+.04,.12,.15);
    for(const x of [.025,width-.025])batch.box(face,'trim',x,(bottom+top)/2,.055,.055,top-bottom,.10);

  }
  batch.polygon(f,'trim',[[u-1.32,g+5.73,.81],[u+1.32,g+5.73,.81],[u,g+6.57,.81]]);
  batch.polygon(f,'roof',[[u-1.32,g+5.73,.81],[u,g+6.57,.81],[u,g+6.57,-f.porchDepth],[u-1.32,g+5.73,-f.porchDepth]]);
  batch.polygon(f,'roof',[[u,g+6.57,.81],[u+1.32,g+5.73,.81],[u+1.32,g+5.73,-f.porchDepth],[u,g+6.57,-f.porchDepth]]);
}

function school(batch: Batch, f: School): void {
  for(const chunk of f.body)batch.geometry(f,chunk.role as Role,decode(chunk.position),decode(chunk.normal),chunk.role==='wall'?f.number==='116'?PALETTE.brick:f.paint:chunk.role==='roof'&&f.number==='130'?'#665b48':PALETTE[chunk.role as Role]);
  const w=f.width,g=f.floor;let entry=w*.5;
  const window=(u:number,bottom:number,width=.96,height=1.5,v=0,paired=false,shutters=false)=>batch.window(f,u,bottom,width,height,v,paired,shutters);
  if(f.number==='57') {
    for(const bottom of [g+.80,g+3.75])for(const u of [w*.25,w*.7])window(u,bottom,.98,1.63);
    batch.cornice(f,w,44.15);entry=w*.15;batch.door(f,entry,g);
    // Separate wing windows follow the registered long visible wall, not an
    // invented row copied around every elevation.
    const wing={...f,start:[f.start[0]+f.tangent[0]*6.7-f.outward[0]*15.3,f.start[1]+f.tangent[1]*6.7-f.outward[1]*15.3],tangent:[f.tangent[0]*.87-f.outward[0]*.50,f.tangent[1]*.87-f.outward[1]*.50],outward:[f.outward[0]*.87+f.tangent[0]*.50,f.outward[1]*.87+f.tangent[1]*.50]};
    for(let x=1.5;x<17;x+=3.4)for(const z of [g+.8,g+3.75])batch.window(wing,x,z,.95,1.6);
  } else if(f.number==='60') {
    entry=w*.20;for(const bottom of [g+.7,g+3.7])window(w*.66,bottom,1.8,1.4,0,true);
    window(w*.2,g+3.65,.85,1.65);batch.door(f,entry,g);batch.cornice(f,w,45.08);
    for(const u of [w*.30,w*.70])dormer(batch,f,u,45.45,1.22,.30,true);
  } else if(f.number==='79') {
    batch.box(f,'foundation',w/2,g+1.1,-.008,w,2.6,.12,'#7d7a6b');
    for(let level=0;level<3;level++)for(let i=0;i<5;i++)if(level||i!==2)window((i+.5)*w/5,g+.6+level*3.05,1.0,1.62);
    batch.door(f,entry,g);batch.cornice(f,w,48.92);
  } else if(f.number==='107') {
    batch.box(f,'trim',w/2,g+1.45,.02,w,3.1,.16,'#d9d7c5');
    schoolShopfront(batch,f);batch.cornice(f,w,42.55);
    batch.box(f,'trim',w/2,42.75,.03,w*.42,.42,.30);
  } else if(f.number==='116') {
    // The civic building sits behind a broad paved forecourt on School Street.
    // Its prior nearest-road field referred to High Street, not this approach.
    groundStrip(batch,f,-1.5,w+1.5,.5,Math.max(2,f.approachM-4),'paving');
    entry=w*.47;batch.box(f,'trim',w/2,47.12,.10,w+.28,.42,.31);
    for(let x=1;x<w;x+=2.0)if(Math.abs(x-entry)>2)window(x,g+2.15,1.34,.90);
    batch.box(f,'brick',entry,g+1.75,.40,3.1,3.5,1.1);batch.door(f,entry,g,1.0,1.24);
    batch.polygon(f,'roof',[[entry-1.85,g+3.65,1.12],[entry+1.85,g+3.65,1.12],[entry,g+4.65,-.20]]);
    batch.polygon(f,'roof',[[entry+1.85,g+3.65,1.12],[entry+1.85,g+3.65,-1.15],[entry,g+4.65,-.20]]);
    batch.polygon(f,'roof',[[entry-1.85,g+3.65,-1.15],[entry-1.85,g+3.65,1.12],[entry,g+4.65,-.20]]);
  } else if(f.number==='121') {
    entry=w*.78;porch(batch,f,true,entry);for(const u of [w*.25,w*.64])dormer(batch,f,u,45.65,1.40,2.65);
  } else if(f.number==='130') {
    for(let i=0;i<5;i++){window((i+.5)*w/5,g+3.55,1.02,1.58);if(i!==2)window((i+.5)*w/5,g+.60,1.02,1.58);}
    batch.door(f,entry,g);for(const sign of [-1,1])batch.box(f,'trim',entry+sign*.86,g+1.28,.72,.16,2.56,.18);
    batch.box(f,'trim',entry,g+2.66,.36,2.15,.20,1.18);batch.polygon(f,'roof',[[entry-1.17,g+2.74,1],[entry+1.17,g+2.74,1],[entry,g+3.2,1]]);
    batch.cornice(f,w,48.15);
  } else if(f.number==='135') {
    for(const bottom of [g+.65,g+3.6])for(const u of [w*.24,w*.76])window(u,bottom,1.05,1.53);
    window(w*.5,48.2,.68,1.0);batch.door(f,entry,g);batch.box(f,'trim',entry,g+2.39,.32,1.55,.15,.80);
  } else if(f.number==='140'||f.number==='156') {
    entry=w*.52;porch(batch,f,false,entry,f.number==='140');
    for(let i=0;i<3;i++)window((i+.5)*w/3,g+3.64,.96,1.53,-f.porchDepth,false,f.number==='140');
    window(w*.5,f.number==='140'?48.15:49.05,.58,.88,-f.porchDepth);
  } else if(f.number==='151') {
    porch(batch,f,true,entry);
    for(const u of [w*.24,w*.72])schoolProjectingBay(batch,f,u);
    // Tall diamonds sit at sash height on the recessed flat wall panels,
    // between/beside the projecting groups, as in the dated photograph.
    for(const center of [w*.40,w*.90]) {
      const y=g+4.3,v=-f.porchDepth+.075;
      const diamond=[[center-.20,y],[center,y+.48],[center+.20,y],[center,y-.48]];
      const inner=diamond.map(p=>[center+(p[0]-center)*.75,y+(p[1]-y)*.75]);
      for(let j=0;j<4;j++) {
        const k=(j+1)%4;
        batch.polygon(f,'trim',[[...diamond[j],v],[...diamond[k],v],[...inner[k],v],[...inner[j],v]].reverse());
      }
    }
  }
  // Quiet side elevations are inferred and subordinate to the observed front.
  if(!['57','116'].includes(f.number)) {
    const maxDepth=Math.max(...f.outline.map((point)=>point[1]));
    const side={...f,start:[f.start[0]-f.outward[0]*2.0,f.start[1]-f.outward[1]*2.0],tangent:[-f.outward[0],-f.outward[1]],outward:[-f.tangent[0],-f.tangent[1]]};
    for(let d=2;d<Math.min(maxDepth-3,15);d+=4.0)for(const bottom of [g+.80,g+3.7])if(bottom+1.3<f.roofMasses[0].eave-.2)batch.window(side,d,bottom,.88,1.3);
  }
  approach(batch,f,entry);planting(batch,f,entry);constructionDetails(batch,f,entry);
  if(['60','79','121','135','140','156'].includes(f.number)) {
    const left=f.number==='156', x=left?-2.15:w+1.75;
    groundStrip(batch,f,x-1.25,x+1.25,-Math.min(12,Math.max(...f.outline.map(p=>p[1]))),f.approachM,'paving');
  }
}

function commercial(batch: Batch, f: Commercial): void {
  const w=f.width, height=f.eave-f.floor, count=Math.max(2,Math.round(w/4.2)), bay=w/count, entry=Math.floor(count/2), floor=f.floor;
  const wallColor=f.structId==='168461_866703'?'#976f55':f.structId==='168378_866662'?'#aa8970':'#b6b09c';
  batch.box(f,'brick',w/2,floor+height/2,.012,w,height,.10,wallColor);
  for(let i=0;i<count;i++) {
    const u=(i+.5)*bay;
    if(i===entry)batch.door(f,u,floor,.15,Math.min(1.4,bay*.4));
    else batch.window(f,u,floor+.42,bay-.52,Math.min(2.35,height-.7),.10,true);
    batch.box(f,'trim',i*bay,floor+1.48,.18,.17,3.0,.28,'#c9c1ac');
    // Solid, unlettered sign/cornice fascia: no fabricated business names.
    batch.box(f,'door',u,floor+3.05,.18,bay-.15,.40,.27,'#525e58');
  }
  if(height>5.1) {
    const upperCount=Math.max(count,Math.floor(w/2.8)), rows=Math.max(1,Math.floor((height-3.6)/2.7));
    for(let level=0;level<rows;level++)for(let i=0;i<upperCount;i++)batch.window(f,(i+.5)*w/upperCount,floor+3.75+level*2.7,Math.min(1.3,w/upperCount-.40),Math.min(1.65,height-4.05-level*2.7),.10);
    batch.box(f,'trim',w/2,floor+3.48,.20,w+.1,.13,.29,'#c4bda9');
  }
  batch.cornice(f,w,f.eave+.1);
}

function frontageCoordinates(frame: Frame, world: THREE.Vector3): [number,number] {
  const dx=world.x-frame.start[0],dy=-world.z-frame.start[1];
  return [dx*frame.tangent[0]+dy*frame.tangent[1],dx*frame.outward[0]+dy*frame.outward[1]];
}

function inCommercialBand(frame: Commercial, world: THREE.Vector3): boolean {
  const [u,v]=frontageCoordinates(frame,world);
  return u>=-.50&&u<=frame.width+.50&&v>=-.26&&v<=.65&&world.y>=frame.floor-.5&&world.y<=frame.eave+.65;
}

/** Patch a just-decoded tile BEFORE TownWorld.acquireMaterials. Original source
 * GLBs stay untouched. Only the exclusive School material namespace or generic
 * detail triangles in the reviewed Main Street facade bands are removed.
 */
export function applyCraftedFrontages(group: THREE.Object3D, tileId: string, tileOrigin: readonly number[], level=0, excludedCommercialIds: readonly string[]=[]): FrontageReport | undefined {
  const existing=group.userData.craftedFrontages as FrontageReport|undefined;
  if(existing)return existing;
  const schoolRows=data.school.filter(r=>r.tileId===tileId),commercialRows=data.commercial.filter(r=>r.tileId===tileId&&!excludedCommercialIds.includes(r.structId));
  if(!schoolRows.length&&!commercialRows.length)return undefined;
  const origin=new THREE.Vector3().fromArray(tileOrigin),batch=new Batch(origin,level,renderedFrontageTerrain(group,origin,schoolRows));
  for(const [sid,edge]of renderedSidewalkEdges(group,origin,schoolRows))batch.sidewalkEdges.set(sid,edge);
  for(const row of schoolRows)school(batch,row);
  for(const row of commercialRows)commercial(batch,row);
  const built=batch.finish();
  group.updateMatrixWorld(true);
  const removedGeometries=new Set<THREE.BufferGeometry>(),oldMaterials=new Set<THREE.Material>();
  const meshes: THREE.Mesh[]=[];group.traverse(o=>{if(o instanceof THREE.Mesh)meshes.push(o);});
  let removedTriangles=0,schoolMaterialSeen=false;
  const world=new THREE.Vector3();
  for(const mesh of meshes) {
    const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material],geometry=mesh.geometry;
    for(const item of materials)oldMaterials.add(item);
    // Unrelated terrain, road and wall meshes cannot enter either removal
    // namespace. Avoid allocating a throwaway index for all of their triangles.
    const mayRemove=materials.some(mat=>mat&&((schoolRows.length>0&&/^Reference \| School (?:\d+ |observed |historic )/.test(mat.name))||(commercialRows.length>0&&/^V2 inferred \| (?:trim|glass|door)$/.test(mat.name))));
    if(!mayRemove&&materials.length&&materials.every(Boolean)&&geometry.groups.every(part=>!!materials[part.materialIndex??0]))continue;
    const position=geometry.getAttribute('position');if(!position)continue;
    const index=geometry.index, count=index?.count??position.count;
    const indices:number[]=[],groups:{start:number;count:number;materialIndex:number}[]=[];
    const originalGroups=geometry.groups.length?geometry.groups:[{start:0,count,materialIndex:0}];
    let didRemove=false;
    for(const part of originalGroups) {
      const materialIndex=part.materialIndex??0,mat=materials[materialIndex],start=indices.length;
      if(!mat)throw new Error('Crafted frontage found an unbound source material.');
      const schoolMatch=schoolRows.length>0&&/^Reference \| School (?:\d+ |observed |historic )/.test(mat.name);
      if(schoolMatch)schoolMaterialSeen=true;
      const genericDetail=/^V2 inferred \| (?:trim|glass|door)$/.test(mat.name);
      for(let i=part.start;i<Math.min(count,part.start+part.count);i+=3) {
        const ids=[index?index.getX(i):i,index?index.getX(i+1):i+1,index?index.getX(i+2):i+2];
        let remove=schoolMatch;
        if(!remove&&genericDetail&&commercialRows.length) {
          world.set(0,0,0);for(const id of ids)world.add(new THREE.Vector3().fromBufferAttribute(position,id));world.multiplyScalar(1/3).applyMatrix4(mesh.matrixWorld).add(origin);
          remove=commercialRows.some(row=>inCommercialBand(row,world));
        }
        if(remove){didRemove=true;removedTriangles++;}else indices.push(...ids);
      }
      if(indices.length>start)groups.push({start,count:indices.length-start,materialIndex});
    }
    if(!didRemove)continue;
    removedGeometries.add(geometry);
    if(!indices.length){mesh.removeFromParent();continue;}
    const replacement=new THREE.BufferGeometry();for(const [name,attribute]of Object.entries(geometry.attributes))replacement.setAttribute(name,attribute);
    replacement.setIndex(indices);for(const part of groups)replacement.addGroup(part.start,part.count,part.materialIndex);
    replacement.boundingBox=geometry.boundingBox?.clone()??null;replacement.boundingSphere=geometry.boundingSphere?.clone()??null;
    replacement.userData={...geometry.userData,craftedFrontageFilter:true};mesh.geometry=replacement;
  }
  if(schoolRows.length&&!schoolMaterialSeen) {
    built.group.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});
    throw new Error('School replacement namespace missing; refusing duplicate geometry.');
  }
  group.add(built.group);
  // Publish only after the source replacement has been accepted. Exclusions
  // follow the rendered strips, not their enclosing rectangles or source lawn.
  registerHardscapeGrassExclusions(group,batch.groundExclusions);
  const retainedGeometry=new Set<THREE.BufferGeometry>(),retainedMaterials=new Set<THREE.Material>(),retainedTextures=new Set<THREE.Texture>();
  group.traverse(o=>{if(o instanceof THREE.Mesh){retainedGeometry.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){retainedMaterials.add(m);for(const value of Object.values(m))if(value instanceof THREE.Texture)retainedTextures.add(value);}}});
  for(const geometry of removedGeometries)if(!retainedGeometry.has(geometry))geometry.dispose();
  const discardedTextures=new Set<THREE.Texture>();for(const m of oldMaterials)if(!retainedMaterials.has(m)){for(const value of Object.values(m))if(value instanceof THREE.Texture&&!retainedTextures.has(value))discardedTextures.add(value);m.dispose();}
  for(const texture of discardedTextures)texture.dispose();
  const report:FrontageReport={retainingWalls:batch.retainingWalls,constructionDetails:batch.constructionDetails,version:CRAFTED_FRONTAGE_VERSION,tileId,schoolIds:schoolRows.map(r=>r.structId),commercialIds:commercialRows.map(r=>r.structId),removedTriangles,addedTriangles:built.triangles,addedMeshes:built.group.children.length,geometryBytes:built.bytes};
  group.userData.craftedFrontages=report;return report;
}
