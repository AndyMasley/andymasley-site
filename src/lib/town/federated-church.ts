import * as THREE from 'three';
import data from '../../../data/derived/town/church-roof-finish.json';
import { Batch, type Frame, frontageMaterial } from './crafted-frontages';

/**
 * UCC Federated, 4 Church Street. The exported tower and the source hip
 * share these axes. Lengths are in metres and heights are town elevations.
 * WEB.204 (Webster Office of Community Development, June 2000) records the
 * blocked Main Street pavilion with a cross, five triple hung lights, granite
 * sills, open pediment and round tower windows. Their exact profiles, colours
 * and the rebuilding of the approach are interpretations. No photo textures.
 */
export const FEDERATED_BASIS = {
  inventory: 'https://mhc-macris.net/Documents/WEB/PDFs/WEB_204.pdf',
  photograph: data.sourceUrl,
  interpretation: 'Original footprint, tower position and roof envelope. Mouldings, glazing, stair heights and inaccessible elevations inferred.',
};
const [tx, tn] = data.tangent;
const east: Frame = { structId:data.structId, tileId:data.tileId, start:data.center, tangent:data.tangent, outward:[tn,-tx] };
const north: Frame = { ...east, tangent:[-tn,tx], outward:[tx,tn] };
const pale='#dfded5', ivory='#bfc1b8', brass='#bc934e', granite='#aba89c', bronze='#353733', brick='#8b4a39';

function panel(b:Batch,f:Frame,x:number,y:number,v:number,w:number,h:number,c:string,glass=false) {
  const l=x-w/2,r=x+w/2,lo=y-h/2,hi=y+h/2;
  b.polygon(f,glass?'glass':'trim',[[l,lo,v],[r,lo,v],[r,hi,v],[l,hi,v]],c);
}
function rake(b:Batch,f:Frame,x:number,y:number,u:number,z:number,v:number,d:number,h:number,c:string){
  const a=[x,y,v],e=[u,z,v],l=[x,y+h,v],r=[u,z+h,v];
  const back=(p:number[])=>[p[0],p[1],p[2]-d];
  b.polygon(f,'trim',[a,e,r,l],c);
  b.polygon(f,'trim',[l,r,back(r),back(l)],c);
  b.polygon(f,'trim',[e,a,back(a),back(e)],ivory);
  b.polygon(f,'trim',[a,l,back(l),back(a)],c);
  b.polygon(f,'trim',[r,e,back(e),back(r)],c);
}

/** One glazing sheet behind the sashes, with upper lights picking up the
 * sky and dark shading on the inside edges of the wood stops. Cover the
 * old inferred double sash without affecting its source buffer. */
function light(b:Batch,f:Frame,u:number,y:number,v:number,w:number,h:number) {
  const bottom=y-h/2;
  panel(b,f,u,y,v,w+.09,h+.09,bronze);
  const cols=w<1.1?3:4, sashes=h<3?2:3;
  const colours=['#354545','#48575a','#607077'];
  for(let i=0;i<sashes;i++){
    const lo=bottom+i*h/sashes, sh=h/sashes;
    panel(b,f,u,lo+sh/2,v+.009,w-.033,sh-.041,colours[i],true);
    if(i) b.box(f,'trim',u,lo,v+.046,w,.089,.085,pale);
    if(b.level<2)for(let j=1;j<3;j++)panel(b,f,u,lo+j*sh/3,v+.032,w,.028,ivory);
  }
  if(b.level<2)for(let j=1;j<cols;j++) panel(b,f,u+w*(j/cols-.5),y,v+.036,.032,h,pale);
  for(const s of [-1,1]){
    b.box(f,'trim',u+s*(w/2+.03),y,v-.055,.079,h+.14,.227,pale);
    b.box(f,'trim',u,y+s*(h/2+.03),v-.055,w+.16,.084,.227,pale);
  }
  b.box(f,'trim',u,bottom-.112,v-.056,w+.30,.141,.349,granite);
  b.box(f,'trim',u,bottom-.05,v+.068,w+.30,.043,.132,ivory);
}

/** The low Main Street projection in the original roofprint clips the
 * inferred end windows by more than a metre. Keep that footprint and carry
 * the small gable back into the original hip. The historic entry is blind. */
function pavilion(b:Batch) {
  const u=7.02, edge=27.865, eave=43.81, apex=45.33;
  b.box(north,'brick',u,40.12,26.97,8.61,7.38,2*(edge-26.97),brick);
  b.box(north,'trim',u,eave,edge,8.86,.25,.36,pale);
  b.box(north,'trim',u,eave-.19,edge-.04,8.75,.134,.25,ivory);
  b.box(north,'trim',u,38.063,edge-.017,8.72,.173,.224,granite);
  b.polygon(north,'trim',[[u-4.34,eave,edge],[u+4.34,eave,edge],[u,apex,edge]],ivory);
  for(const sign of [-1,1]){
    const x=u+sign*4.38;
    if(sign<0)rake(b,north,x,eave,u,apex,edge+.19,.27,.165,pale);
    else rake(b,north,u,apex,x,eave,edge+.19,.27,.165,pale);
    const slope=[[x,eave+.147,edge+.16],[u,apex+.147,edge+.16],[u,apex+.147,23.47],[x,eave+.147,23.47]];
    b.polygon(north,'trim',sign<0?slope:slope.reverse(),'#565958');
    b.box(north,'trim',x-sign*.076,eave-.014,26.95,.27,.212,2.1,pale);
    light(b,north,u+sign*3.045,40.84,edge+.12,1.342,3.935);
    b.box(north,'trim',u+sign*1.39,40.88,edge+.09,.117,4.28,.16,pale);
  }
  if(b.level<2)for(let i=1;i<8;i++){
    const y=eave+.18*i;
    panel(b,north,u,y,edge+.014,8.55*(apex-y)/(apex-eave),.026,'#848a83');
  }
  panel(b,north,u,40.88,edge+.014,2.73,4.19,'#723d33');
  for(const sign of [-1,1])b.box(north,'trim',u,40.88+sign*2.099,edge+.098,2.98,.131,.2,granite);
  b.box(north,'trim',u,40.91,edge+.14,.245,3.395,.22,pale);
  b.box(north,'trim',u,41.56,edge+.149,1.875,.221,.222,pale);
}

function entrance(b:Batch) {
  // The old steps finish at 37.22. The exported land is 39.09 at the
  // threshold and falls to about 38.28 towards the Church Street walk.
  const walk=39.225;
  b.box(east,'trim',0,38.09,3.91,3.43,(walk-38.09)*2,2.61,granite);
  for(let i=0;i<6;i++) {
    const h=walk-(i+1)*.154;
    b.box(east,'trim',0,h-.59,5.385+i*.34,3.34,1.18,.341,granite);
    b.box(east,'trim',0,h-.029,5.548+i*.34,3.35,.061,.067,ivory);
  }
  // Cover the buried lintel, transom and short pediment with a single
  // supported surround. The working door sits on the landing.
  b.box(east,'trim',0,walk+1.503,2.899,3.26,3.018,.52,pale);
  panel(b,east,0,walk+1.394,3.17,2.59,2.794,bronze);
  for(const side of [-1,1]){
    const x=side*.616;
    b.box(east,'trim',x,walk+1.192,3.188,1.203,2.351,.056,pale);
    for(const [y,h] of [[.445,.525],[1.235,.774],[2.037,.463]]){
      panel(b,east,x,walk+y,3.224,.974,h,ivory);
      if(b.level===0){
        panel(b,east,x,walk+y,3.233,.908,h-.061,'#a4a69f');
        panel(b,east,x,walk+y-.025,3.24,.855,h-.122,pale);
      }
    }
    b.box(east,'trim',side*1.438,walk+1.389,3.159,.311,2.777,.199,pale);
    for(const y of [.11,2.73])b.box(east,'trim',side*1.438,walk+y,3.176,.381,.19,.248,ivory);
    b.box(east,'trim',side*.123,walk+1.16,3.257,.055,.391,.09,bronze);
    const start=side<0?-1.718:.493,end=side<0?-.493:1.718;
    rake(b,east,start,walk+(side<0?3.086:3.952),end,walk+(side<0?3.952:3.086),3.441,.659,.166,pale);
    if(b.level<2){
      b.box(east,'trim',side*1.214,walk+2.53,3.245,.157,.24,.171,bronze);
      panel(b,east,side*1.214,walk+2.53,3.342,.109,.154,'#e7d2a7');
    }
  }
  panel(b,east,0,walk+2.574,3.196,2.18,.316,'#3d4444',true);
  for(let i=-2;i<=2;i++)panel(b,east,i*.365,walk+2.574,3.211,.039,.318,pale);
  b.box(east,'trim',0,walk+2.992,3.02,3.467,.21,.821,pale);
  b.box(east,'trim',0,walk+3.533,3.155,.213,.881,.203,bronze);
  b.box(east,'trim',0,walk+3.839,3.157,.341,.36,.361,brass);
  // Side elevation runs along +v, so the local x of this frame is -v.
  for(const side of [-1,1]){
    const z=side*1.599;
    b.box(east,'trim',z,walk+.891,4.318,.066,.073,1.84,bronze);
    const rail=north;
    // Long rail has both faces. Its ends tie into the posts.
    const a=walk+.891,c=a-.924;
    rake(b,rail,-7.274,c,-5.237,a,z+.029,.058,.062,bronze);
    b.polygon(rail,'trim',[[-5.237,a,z-.029],[-7.274,c,z-.029],[-7.274,c+.062,z-.029],[-5.237,a+.062,z-.029]],bronze);
    for(let i=0;i<=6;i++){
      if (b.level===2 && i%3) continue;
      b.box(east,'trim',z,walk+.383-i*.154,5.237+i*.34,.049,1.105,.049,bronze);
    }
    b.box(east,'trim',z,walk+.451,3.435,.065,.925,.065,bronze);
  }
}

function tower(b:Batch) {
  light(b,east,0,45.10,2.846,1.43,2.32);
  for (const xs of [-1,1]) for (const zs of [-1,1]) {
    const x=xs*2.025,z=zs*2.025;
    b.box(east,'trim',x,53.62,z,.427,.282,.427,pale);
    const r=.252;
    for(let i=0;i<4;i++){
      const p=(a:number)=>[x+Math.cos(a*Math.PI/2)*r,53.759,z+Math.sin(a*Math.PI/2)*r];
      b.polygon(east,'trim',[p(i+1),p(i),[x,54.459,z]],ivory);
    }
  }
  // A stepped octagonal drip mould closes the open lip at the base of
  // the taper. The gilded cross finishes at the existing 65.90 m tip.
  for(let i=0;i<8;i++) {
    const p=(j:number,r:number,h:number)=>[Math.cos((j+.5)*Math.PI/4)*r,h,Math.sin((j+.5)*Math.PI/4)*r];
    for(const [a,c,y,z] of [[1.555,1.141,57.145,57.229],[2.041,1.845,53.767,53.815],[2.103,1.830,56.235,56.167]]) {
      const pts=[p(i,a,y),p(i,c,z),p(i+1,c,z),p(i+1,a,y)];
      b.polygon(east,'trim',z>y?pts:pts.reverse(),pale);
    }
  }
  b.box(east,'trim',0,65.282,0,.193,1.236,.193,brass);
  b.box(east,'trim',0,65.50,0,1.012,.178,.183,brass);
  for(let i=0;i<4;i++){
    const angle=i*Math.PI*.5, c=Math.cos(angle), s=Math.sin(angle);
    const f:Frame={...east,tangent:[tx*c+tn*s,tn*c-tx*s],outward:[tn*c-tx*s,-tx*c-tn*s]};
    for(const h of [48.368,52.998])b.box(f,'trim',0,h,h<50?2.671:2.10,h<50?5.56:4.42,.115,.219,ivory);
    // Project the four granite keys around each oculus, as in the
    // official photograph. The original circular light remains visible.
    if(b.level<2)for (const sign of [-1,1]){
      b.box(f,'trim',sign*.626,51,2.199,.274,.193,.179,pale);
      b.box(f,'trim',0,51+sign*.626,2.199,.193,.274,.179,pale);
    }
  }
}

function sanctuary(b:Batch) {
  for(const u of [6.2,10.6,15,19.4,23.8])light(b,east,u,40.70,-.322,1.46,4.1);
  for(const u of [-10.41,-9.25,-8.09])light(b,east,u,40.40,5.58,1.012,4.12);
  light(b,east,-3.92,40.55,5.597,1.47,3.75);
  // White fascia, shadow course, gutter and downpipes along Church Street.
  for(const [x,w,z] of [[14.55,23.59,-.38],[-7.535,9.787,5.451]]) {
    b.box(east,'trim',x,43.707,z-.142,w,.177,.385,ivory);
    b.box(east,'trim',x,43.871,z-.032,w,.157,.421,pale);
    b.box(east,'trim',x,43.972,z+.141,w,.089,.153,'#777d79');
    for(const u of [x-w*.5+.224,x+w*.5-.235]){
      b.box(east,'trim',u,40.63,z-.023,.101,6.504,.136,ivory);
      if(b.level<2)for(const y of [38.92,41.44,43.57])b.box(east,'trim',u,y,z-.023,.137,.069,.157,bronze);
    }
  }
  b.box(east,'trim',14.61,38.231,-.485,23.61,.128,.283,granite);
}

// All the joinery shares one vertex coloured draw, including dark rails,
// door relief and the finials. Glazing and brick each have one material.
function finish(b:Batch) {
  const group=new THREE.Group();
  group.name='UCC Federated | Main Street and Church Street';
  group.userData.townCrafted=true;
  group.userData.sourceStructId=data.structId;
  group.userData.evidence=FEDERATED_BASIS;
  let triangles=0;
  for (const role of ['trim','glass','brick'] as const) {
    const chunks=[...b.chunks.values()].filter(c=>c.role===role);
    const count=chunks.reduce((n,c)=>n+c.positions.length,0);
    const geometry=new THREE.BufferGeometry();
    const positions=new Float32Array(count),normals=new Float32Array(count),colours=new Float32Array(count);
    let j=0;
    for(const chunk of chunks){
      positions.set(chunk.positions,j);normals.set(chunk.normals,j);
      const color=new THREE.Color(chunk.color);
      for(let i=0;i<chunk.positions.length;i+=3){colours[j+i]=color.r;colours[j+i+1]=color.g;colours[j+i+2]=color.b;}
      j+=chunk.positions.length;
    }
    geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
    geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3));
    if(role!=='brick')geometry.setAttribute('color',new THREE.BufferAttribute(colours,3));
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const material=role==='brick'?frontageMaterial('brick',brick):new THREE.MeshStandardMaterial({
      vertexColors:true,roughness:role==='trim'?.74:.195,metalness:role==='trim'?.02:.274,envMapIntensity:role==='trim'?.16:.73,
    });
    material.userData.townCrafted=true;
    material.name='Federated Church | '+role;
    const mesh=new THREE.Mesh(geometry,material);
    mesh.name=material.name;mesh.userData.category='federated-church';mesh.userData.townCrafted=true;
    mesh.userData.sourceIds=[data.structId];mesh.castShadow=role!=='glass';mesh.receiveShadow=true;
    group.add(mesh);triangles+=count/9;
  }
  group.userData.triangles=triangles;
  return group;
}

/** Called only after the roof preflight has verified the matching tile.
 * The Blender assembly used a left handed horizontal pair for its boxes,
 * but ordinary front facing winding for arches and discs. This put the
 * outside faces of the timber bars behind their own glazing. Preserve
 * the authored geometry and render both sides of these few mixed meshes.
 * This happens before the renderer pools materials by identity. */
export function finishFederatedChurch(group:THREE.Group,level:number):void{
  if(group.userData.federatedChurch) return;
  const roles=['red brick','white trim','window glass','dark reveal','stone steps','pale metal spire'];
  const materials=new Set<THREE.Material>();
  group.traverse(o=>{
    if(!(o instanceof THREE.Mesh)||Array.isArray(o.material)||o.parent?.name!=='landmarks')return;
    if(roles.some(r=>o.material.name==='Reference | church '+r))materials.add(o.material);
  });
  if(materials.size!==roles.length||!roles.every(r=>[...materials].some(m=>m.name==='Reference | church '+r)))return;
  const b=new Batch(new THREE.Vector3(...data.origin),level);
  pavilion(b);entrance(b);tower(b);sanctuary(b);
  const result=finish(b);
  for (const material of materials)material.side=THREE.DoubleSide;
  group.add(result);
  group.userData.federatedChurch={triangles:result.userData.triangles,meshes:result.children.length};
}
