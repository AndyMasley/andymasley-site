import * as THREE from 'three';

/** Distances to a wall's own lower and upper edges. A tile can contain many
 * buildings on sloping land in a single mesh. Deriving a single grade from
 * the mesh box puts painted bands straight across their upper storeys.
 * Duplicate vertices from surveyed roof and footing outlines share their
 * vertical range. Unpaired points fall back to local triangles. This is a
 * shading estimate, not a claim about surveyed grade or water damage. */
const attribute = 'townWallEdges';
const treatments = new Map<string, string>([
  ['V2 inferred | siding', 'wall'], ['V2 inferred | brick', 'wall'],
  ['V2 inferred | concrete_wall', 'wall'], ['V2 inferred | foundation', 'base'],
  ['Estimated buildings | neutral walls', 'cast'],
  ['Reference | church red brick', 'masonry'], ['Reference | mill weathered red brick', 'masonry'],
  ['Town Hall | approximate red brick', 'masonry'],
  ['wall', 'wall'], ['brick', 'wall'], ['shingle', 'wall'], ['stucco', 'cast'], ['foundation', 'base'],
]);
const installed = new WeakSet<THREE.Material>();
function treatment(m: THREE.Material) {
  return treatments.get(m.userData.townCrafted ? m.userData.surfaceRole : m.name);
}

// Fine vertical runoff with a broad, less regular edge. The wall coordinates
// are stationary across camera turns. No screen taps or additional shadow map.
const runoff = `
varying vec2 vTownWallEdges;
varying vec3 vTownWallPoint;
float wallDrop(float x) {
  vec2 n=fract(vec2(floor(x),floor(x)+1.)*.1031);
  n*=n+33.33; n*=n+n;
  return mix(fract(n.x),fract(n.y),smoothstep(0.,1.,fract(x)));
}
`;

function shade(m: THREE.Material, kind: string): void {
  if (installed.has(m)) return;
  installed.add(m);
  const prior = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + '|local-wall-shade-v1:' + kind;
  m.onBeforeCompile = function(shader, renderer) {
    prior.call(this, shader, renderer);
    shader.vertexShader = `attribute vec2 ${attribute};
varying vec2 vTownWallEdges;
varying vec3 vTownWallPoint;
${shader.vertexShader}`.replace('#include <project_vertex>', `
#include <project_vertex>
vTownWallEdges = ${attribute} * .001;
vTownWallPoint = (modelMatrix * vec4(transformed,1.)).xyz;
`);
    shader.fragmentShader = runoff + shader.fragmentShader.replace('#include <aomap_fragment>', `
#include <aomap_fragment>
float wallHeight = vTownWallEdges.x + vTownWallEdges.y;
float wallPixel = max(.001, fwidth(vTownWallEdges.y));
float wallWeight = smoothstep(${kind === 'base' ? '.075,.38' : '1.6,2.7'}, wallHeight)
  * (1.-smoothstep(115.,245.,vViewPosition.z));
if(wallWeight > 0.) {
  vec3 wallNormal = (vec4(nonPerturbedNormal,0.)*viewMatrix).xyz;
  wallWeight *= 1.-smoothstep(.08,.43,abs(wallNormal.y));
  float wallU = abs(wallNormal.z)>abs(wallNormal.x) ? vTownWallPoint.x : vTownWallPoint.z;
  float wallDrip = wallDrop(wallU*.77 + 15.8);
  float wallWash = wallDrop(wallU*4.3 + wallDrip*.32);
  float wallLower = 1.-smoothstep(0.,.62+.64*wallDrip,vTownWallEdges.x);
  float wallUpper = 1.-smoothstep(0.,.62,vTownWallEdges.y);
  float wallDirt = 1.-smoothstep(.012,.12+.19*wallWash+.20*wallDrip,vTownWallEdges.x);
  float wallTrail = (1.-smoothstep(.12,1.05+1.75*wallDrip,vTownWallEdges.y))
        * smoothstep(.46,.98,wallWash) * (1.-smoothstep(35.,100.,vViewPosition.z));
  vec3 wallTone = mix(vec3(1.),vec3(.76,.78,.72),wallDirt)
    * (1.-.115*wallTrail-.09*wallLower-.13*wallUpper);
  ${kind === 'cast' || kind === 'masonry' ? `
  // Weather only the underlying envelope. Preserve photographed brick UVs,
  // the colour of its fired faces and any authored relief.
  float wallPatch = wallDrop(wallU*.22 + .085*vTownWallPoint.y);
  wallTone *= 1.+.17*(wallPatch-.5)+.065*(wallDrip-.5);
  ` : ''}
  wallTone = mix(vec3(1.),wallTone,wallWeight);
  float wallOcclusion = 1.-wallWeight*(.24*wallLower+.34*wallUpper+.12*wallDirt);
  reflectedLight.indirectDiffuse *= wallTone*wallOcclusion;
  reflectedLight.indirectSpecular *= wallOcclusion;
  reflectedLight.directDiffuse *= wallTone;
  ${kind === 'wall' ? `
  // Under a boxed cornice the brightest part of the sky is screened out.
  // Let the warm ground bounce survive, even on the shaded side of a house.
  float wallHead = vTownWallEdges.y;
  float wallShelter = wallWeight * (1.-smoothstep(.015,.57,wallHead));
  reflectedLight.indirectDiffuse *= mix(vec3(1.),vec3(.71,.62,.55),wallShelter);
  reflectedLight.indirectSpecular *= 1.-.47*wallShelter;
  #if NUM_DIR_LIGHTS == 1
    // Project a shallow overhang along the same afternoon sun as the scene.
    // The real shadow map already attenuates direct light wherever present.
    vec3 wallSun = inverseTransformDirection(directLight.direction,viewMatrix);
    float wallIncidence = dot(wallNormal,wallSun);
    float wallCast = min(.95, .065+.29*max(wallSun.y,0.)/max(.075,wallIncidence));
    float wallSoft = .019+.062*wallCast+.55*wallPixel;
    float wallUmbra = (1.-smoothstep(wallCast-wallSoft,wallCast+wallSoft,wallHead))
      * smoothstep(.025,.15,wallIncidence) * smoothstep(0.,.09,wallSun.y)
      * (1.-smoothstep(.18,.5,wallPixel)) * wallWeight;
    reflectedLight.directDiffuse *= 1.-.79*wallUmbra;
    reflectedLight.directSpecular *= 1.-.90*wallUmbra;
  #endif
  ` : ''}
}
`);
  };
}

/**
 * A measured gable is a strip of triangles, often with split vertices. The
 * high end of one triangle may be halfway down the adjacent one's slope.
 * Using that triangle's bounding box for shade paints a conspicuous diagonal
 * seam. Gather the actual vertical spans in a temporary table of indices.
 * Test unrounded positions so opposite faces and nearby houses stay apart.
 * The retained attribute remains two unsigned shorts per vertex.
 */
function joinWallColumns(p: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, edges: Uint16Array): void {
  let size = 16;
  while (size < p.count * 1.5) size *= 2;
  const columns = new Uint32Array(2 * size), split = new Uint8Array(size);
  const slot = (i: number) => {
    const x = p.getX(i), z = p.getZ(i);
    let h = (Math.imul(Math.round(x*1000), 73856093) ^ Math.imul(Math.round(z*1000), 19349663)) & (size-1);
    while (columns[2*h]) {
      const other = columns[2*h]-1;
      if (p.getX(other) === x && p.getZ(other) === z) break;
      h = (h+1) & (size-1);
    }
    return 2*h;
  };
  for (let i=0; i<p.count; ++i) {
    if (edges[2*i]+edges[2*i+1] < 1400) continue;
    const s = slot(i), y = p.getY(i);
    if (columns[s]) {
      const a = p.getY(columns[s]-1), b = p.getY(columns[s+1]-1);
      if (a !== b && y !== a && y !== b) split[s/2] = 1;
    }
    if (!columns[s] || p.getY(columns[s]-1) > y) columns[s] = i+1;
    if (!columns[s+1] || p.getY(columns[s+1]-1) < y) columns[s+1] = i+1;
  }
  for (let i=0; i<p.count; ++i) {
    if (edges[2*i]+edges[2*i+1] < 1400) continue;
    const s = slot(i), y = p.getY(i);
    if (split[s/2]) continue;
    const lo = p.getY(columns[s]-1), hi = p.getY(columns[s+1]-1);
    if (hi-lo < 1.4 || hi-lo > 65.535) continue;
    edges[2*i] = Math.round((y-lo)*1000);
    edges[2*i+1] = Math.round((hi-y)*1000);
  }
}

/** Once per adopted wall mesh. Two millimetre distances take four bytes per
 * vertex. Index buffers, source geometry, UVs and the pooled maps stay intact. */
export function prepareWallHeights(mesh: THREE.Mesh): void {
  if (mesh instanceof THREE.InstancedMesh || mesh instanceof THREE.SkinnedMesh) return;
  const material = mesh.material;
  if (Array.isArray(material) ? !material.some(treatment) : !treatment(material)) return;
  const g = mesh.geometry, p = g.getAttribute('position'), normal = g.getAttribute('normal');
  if (!p || !normal || normal.count !== p.count) return;
  if (!g.hasAttribute(attribute)) {
    // Union the ranges of adjacent vertical triangles at each vertex. Avoid
    // maps or per-vertex objects during streaming. The horizontal roof and
    // soffit faces are excluded, including on multi-material geometry.
    const edges = new Uint16Array(p.count*2), index=g.index?.array;
    const count = index ? index.length : p.count;
    for(let i=0;i+2<count;i+=3) {
      const a=index?index[i]:i, b=index?index[i+1]:i+1, c=index?index[i+2]:i+2;
      if(Math.abs(normal.getY(a))>.43 || Math.abs(normal.getY(b))>.43 || Math.abs(normal.getY(c))>.43) continue;
      const ay=p.getY(a), by=p.getY(b), cy=p.getY(c);
      const lo=Math.min(ay,by,cy), hi=Math.max(ay,by,cy);
      if(hi-lo<.075 || hi-lo>65.535) continue;
      edges[2*a]=Math.max(edges[2*a],Math.round((ay-lo)*1000));
      edges[2*a+1]=Math.max(edges[2*a+1],Math.round((hi-ay)*1000));
      edges[2*b]=Math.max(edges[2*b],Math.round((by-lo)*1000));
      edges[2*b+1]=Math.max(edges[2*b+1],Math.round((hi-by)*1000));
      edges[2*c]=Math.max(edges[2*c],Math.round((cy-lo)*1000));
      edges[2*c+1]=Math.max(edges[2*c+1],Math.round((hi-cy)*1000));
    }
    if (Array.isArray(material) ? material.some(m=>treatment(m)==='wall') : treatment(material)==='wall') {
      joinWallColumns(p,edges);
    }
    g.setAttribute(attribute,new THREE.BufferAttribute(edges,2));
  }
  if (Array.isArray(material)) {
    for(const m of material) { const kind=treatment(m); if(kind) shade(m,kind); }
  } else shade(material,treatment(material)!);
}
