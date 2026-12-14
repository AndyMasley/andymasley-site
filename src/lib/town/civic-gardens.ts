import * as THREE from 'three';
import institutions from '../../../data/derived/town/institutional-completion.json';
import { Batch, type Frame } from './crafted-frontages';
import type { V3 } from './contracts';

// 339 Main Street is the registration frame for both verges. The municipal
// district nomination describes maintained shrubs and green space. The local
// Main Street research notes infer a flag at the post office and seating by
// the civic green. Plant choices, the cloth pose and placements are estimates.
const post = institutions.rows.find(row => row.id === '168461_866703')!;
const point = (u: number, v: number) => post.frame.start.map((x,i) =>
  x + u * post.frame.tangent[i] + v * post.frame.outward[i]);
type Footing = { min: number; max: number };
type Support = (ring: number[][]) => Footing | undefined;
type Place = Frame & Footing;

function mast(batch: Batch, f: Place) {
  const y = f.max;
  const metal = '#b6b9b2', chalk = '#ebe9dd';
  function taper(radius: number, top: number, a: number, b: number, color: string) {
    const g = new THREE.CylinderGeometry(top,radius,b-a,batch.level ? 6 : 10).translate(0,(a+b)/2,0);
    const flat = g.toNonIndexed();
    batch.geometry(f,'metal',flat.getAttribute('position').array,flat.getAttribute('normal').array,color);
    flat.dispose(); g.dispose();
  }
  taper(.32,.31,f.min-.05,y+.105,'#929186');
  taper(.21,.087,y+.10,y+.24,'#636861');
  taper(.072,.041,y+.20,y+7.46,metal);
  taper(.058,.09,y+7.45,y+7.54,'#a1844a');
  taper(.09,.024,y+7.54,y+7.62,'#c8ad68');
  if (!batch.level) {
    batch.box(f,'metal',-.078,y+4.35,0,.009,6.18,.009,chalk);
    batch.box(f,'metal',-.082,y+1.32,0,.065,.2,.032,metal);
  }
  // The folded fly and canton share seams. Subdivide in stripe space, so
  // the stars lie on their parent facets even at grazing angles.
  const cloth = (x: number, t: number) => [
    .035 + x*1.58, y+7.36 - t*1.12 - .34*x + .06*x*Math.sin(x*10),
    -1.23*x + .13*Math.sin(10*x)
  ];
  const navy = '#203e65', red = '#bc3640';
  const cuts = batch.level ? 2 : 6;
  for(let i=0;i<cuts;i++){
    const l=.4*i/cuts, r=.4*(i+1)/cuts;
    batch.polygon(f,'metal',[cloth(l,0),cloth(r,0),cloth(r,7/13),cloth(l,7/13)],navy);
  }
  for(let i=0;i<13;i++){
    for(let j=i<7?cuts:0;j<cuts*2.5;j++){
      const a=.4*j/cuts,b=.4*(j+1)/cuts;
      batch.polygon(f,'metal',[cloth(a,i/13),cloth(b,i/13),cloth(b,(i+1)/13),cloth(a,(i+1)/13)],i%2?chalk:red);
    }
  }
  if(batch.level) return;
  for(let row=0;row<9;row++) for(let column=0;column<6-row%2;column++){
    const x=(column+.5+.5*(row%2))*.4/6, t=(row+1)*7/130;
    const star=(a:number,r:number)=>{
      const u=x+r*Math.sin(a)/1.58, v=t-r*Math.cos(a)/1.12;
      const s=Math.floor(u*15)/15;
      const p=cloth(u,v);
      for(const k of [1,2]) p[k]=THREE.MathUtils.lerp(cloth(s,v)[k],cloth(s+1/15,v)[k],(u-s)*15);
      return p;
    };
    for(let i=0;i<5;i++){
      const a=2*Math.PI*i/5;
      for(const sign of [-1,1]){
        const points=[star(a-.628,.011),star(a,.027),star(a+.628,.011),star(0,0)];
        for(const p of points)p[2]+=.004*sign;
        batch.polygon(f,'metal',points,chalk);
      }
    }
  }
}

function bench(batch: Batch, f: Place) {
  const iron='#273b35', wood=['#936844','#aa8059','#a7764c'];
  const y=f.max;
  for(const side of [-1,1]){
    const u=.69*side;
    for(const v of [-.19,.19]){
      batch.box(f,'metal',u,(f.min+y+.42)/2,v,.073,y-f.min+.51,.073,iron);
      batch.box(f,'metal',u,y+.55,v,.046,.25,.046,iron);
    }
    batch.box(f,'metal',u,y+.675,0,.062,.05,.48,iron);
    batch.box(f,'metal',u,y+.405,0,.068,.065,.54,iron);
    batch.box(f,'metal',u,y+.67,.277,.058,.57,.056,iron);
  }
  for(let j=0;j<5;j++){
    batch.box(f,'metal',0,y+.465,-.197+j*.098,1.78,.05,.085,wood[j%3]);
    if(j<4) batch.box(f,'metal',0,y+.59+j*.103,.222,1.78,.09,.045,wood[(j+1)%3]);
  }
}

function shrub(batch: Batch, f:Place, radius:number, seed:number) {
  const y=f.min-.035, height=f.max-y+radius*(.92+.17*Math.sin(seed));
  const foliage=seed%3 ? ['#263921','#465932','#637a40','#809449'] : ['#263a28','#415b3a','#547844','#849151'];
  const sides=batch.level?7:11;
  function crown(i:number,j:number){
    const a=2*Math.PI*i/sides;
    const r=radius*[.62,.87,.66,.24][j]*(.94+.06*Math.cos(seed+5*a+j));
    return [Math.cos(a)*r,y+height*([0,.37,.77,.96][j]+.05*Math.sin(3*a+seed+j)),Math.sin(a)*r];
  }
  for(let i=0;i<sides;i++){
    for(let j=0;j<3;j++)batch.polygon(f,'leaf',[crown(i,j),crown(i+1,j),crown(i+1,j+1),crown(i,j+1)],foliage[j]);
    batch.polygon(f,'leaf',[crown(i,3),crown(i+1,3),[0,y+height,0]],foliage[3]);
    if(batch.level)continue;
    // Small fans break up the trimmed silhouette. Hydrangea heads are
    // individual clusters with darker lower petals, never alpha cards.
    const [x,h,z]=crown(i,2);
    const flower=(seed%4===1||seed%4===2)&&i%2===1;
    const r=radius*(flower ? .161 : .112);
    const tip=[x*1.13,h+1.22*r,z*1.13];
    for(let k=0;k<5;k++){
      const p=(n:number)=>[x+r*Math.cos(n*Math.PI*.4),h,z+r*Math.sin(n*Math.PI*.4)];
      const shade=flower?(seed%2?'#d8ceac':'#a4add0'):foliage[(i+k)%2+2];
      batch.polygon(f,'leaf',[p(k),p(k+1),tip],shade);
      if(flower)batch.polygon(f,'leaf',[p(k),p(k+1),[x,h-r,z]],seed%2?'#ada88c':'#717e99');
    }
  }
}

/** All additions share one opaque, vertex coloured draw and no textures.
 * Only emitted footprints are removed from grass. The original measured
 * lantern and hedge group retains its independent provenance and budget. */
export function civicGardens(group:THREE.Group, origin:V3, level:number, support:Support) {
  if(level>1) return;
  const batch=new Batch(new THREE.Vector3(...origin),level);
  const masks:number[][][]=[], ids:string[]=[];
  const site=(id:string,u:number,v:number,w:number,d:number):Place|undefined=>{
    const ring=[point(u-w,v-d),point(u+w,v-d),point(u+w,v+d),point(u-w,v+d)];
    const h=support(ring);
    if(!h||!Number.isFinite(h.min+h.max)||h.max<h.min||h.max-h.min>.20||h.min<37||h.max>39)return;
    masks.push(ring);ids.push(id);
    return {...post.frame,start:point(u,v),structId:id,tileId:post.tileId,...h};
  };
  const pole=site('postal-flag',7.3,2.92,.35,.35);
  if(pole)mast(batch,pole);
  const seat=site('green-seat',-4.6,26.32,.94,.37);
  if(seat)bench(batch,seat);
  // Leave the 3.26 m post office approach clear. The two planting groups
  // across the street are set inside the lawn, clear of the mail collection box.
  const beds=[[2.8,1.16,5,.63],[11.9,1.17,3,.69],[20.35,1.04,4,.58],
    [25.2,.96,4,.46],[-10.4,28.7,4,.84],[-2.64,28.6,5,.71],[-19.5,28.15,4,.76]];
  let seed=0;
  for(const [start,v,count,scale] of beds)for(let i=0;i<count;i++){
    seed++;
    const r=scale*(.94+.06*Math.cos(seed*4));
    const f=site('green-shrub-'+seed,start+i*scale*1.54,v+.085*Math.sin(seed*2),r,r);
    if(f)shrub(batch,f,r,seed);
  }
  if(!ids.length)return;
  const positions:number[]=[],colors:number[]=[];
  for(const chunk of batch.chunks.values()){
    const c=new THREE.Color(chunk.color);
    for(let i=0;i<chunk.positions.length;i+=3) {
      positions.push(chunk.positions[i],chunk.positions[i+1],chunk.positions[i+2]);
      colors.push(c.r,c.g,c.b);
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.82});
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name=material.name='Main Street | civic gardens and postal flag';
  mesh.userData.townCrafted=material.userData.townCrafted=true;
  mesh.userData.category='civic-gardens';
  mesh.userData.appearanceBasis='Main Street streetscape estimates. Not a survey of planting, seating or flags.';
  mesh.receiveShadow=mesh.castShadow=true;
  group.add(mesh);
  (group.userData.environmentGrassExclusions??=[]).push(...masks);
  return {ids,triangles:positions.length/9,geometryBytes:positions.length*12};
}
