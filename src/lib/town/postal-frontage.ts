import * as THREE from 'three';
import type { Batch, Frame } from './crafted-frontages';

// Main Street elevation reference, viewed December 2026
// https://cdn.mapsof.net/images/495/4954677/webster-image_282832.jpg
// Pale lettering on red brick, a continuous silver head and a glazed grid.
// Letterforms, bay spacing and the interior are illustrative. Keep these in
// the original institutional material batches, including both sides of the
// vestibule and the cast returns of each letter.
const aluminum='#c5cac6', panel='#667b80', gasket='#303f3f', ivory='#e7e6d9';

type Point=[number,number];
type Letter=Point[][];
function arc(cx:number,cy:number,x:number,y:number,a:number,b:number,steps:number):Point[]{
  return Array.from({length:steps+1},(_,i):Point=>{
    const angle=(a+(b-a)*i/steps)*Math.PI/180;
    return [cx+x*Math.cos(angle),cy+y*Math.sin(angle)];
  });
}

// Twenty unit cap, proportional counters. Single outlines prevent doubled
// strokes and coplanar joints, particularly in the S and the bowls.
const letters:Record<string,Letter>={
  U:[[[0,20],[0,7],...arc(7.5,7,7.5,7,198,360,9),[15,20],[12,20],[12,7],
      ...arc(7.5,7,4.5,4.2,-18,-180,9),[3,20]]],
  N:[[[0,0],[0,20],[3,20],[12,5.3],[12,20],[15,20],[15,0],[12,0],[3,14.7],[3,0]]],
  I:[[[0,0],[0,20],[3.1,20],[3.1,0]]],
  T:[[[0,20],[14,20],[14,17.2],[8.5,17.2],[8.5,0],[5.5,0],[5.5,17.2],[0,17.2]]],
  E:[[[0,20],[12.5,20],[12.5,17.2],[3,17.2],[3,11.6],[11.5,11.6],[11.5,8.8],
      [3,8.8],[3,2.8],[12.5,2.8],[12.5,0],[0,0]]],
  D:[[[0,0],[0,20],...arc(6,10,9.5,10,90,-90,12)],
     [[3,2.8],[3,17.2],...arc(6,10,6.4,7.2,90,-90,10)]],
  S:[[[13.3,14.6],[10.3,14.6],[9.8,16.1],[8.4,17.1],[6.6,17.4],[4.8,17.1],[3.6,16.1],[3.3,14.8],
      [3.7,13.6],[5.2,12.7],[10.6,10.9],[12.5,9.6],[13.6,7.9],[13.9,5.7],[13.4,3.4],[12,1.6],[9.8,.4],
      [7,0],[4.2,.4],[2,1.6],[.5,3.6],[0,6.1],[3.1,6.1],[3.6,4.5],[5,3.3],[7,2.9],[9,3.2],[10.3,4.3],
      [10.7,5.9],[10.2,7.3],[8.8,8.2],[3.5,10],[1.6,11.3],[.5,13],[.2,14.9],[.8,17.1],[2.2,18.7],
      [4.2,19.7],[6.7,20],[9.4,19.7],[11.5,18.5],[12.9,16.6]]],
  A:[[[0,0],[6.1,20],[9.9,20],[16,0],[12.8,0],[11.3,5],[4.7,5],[3.2,0]],[[5.5,7.8],[8,16.3],[10.5,7.8]]],
  P:[[[0,0],[0,20],...arc(7.6,13.9,6.5,6.1,90,-90,10),[3,7.8],[3,0]],
     [[3,10.6],[3,17.2],...arc(7.6,13.9,3.4,3.3,90,-90,8)]],
  O:[arc(8,10,8,10,0,342,19),arc(8,10,4.9,7.2,0,342,19)],
  F:[[[0,0],[0,20],[12,20],[12,17.2],[3,17.2],[3,11.3],[10.8,11.3],[10.8,8.5],[3,8.5],[3,0]]],
  C:[[...arc(8,10,8,10,27,333,17),...arc(8,10,4.9,7.2,337,23,16)]],
};

// Generate each distinct face once, including the negative space in A D O P.
function cast(rings:Letter) {
  const loops=rings.map((ring,i)=>{
    const loop=ring.map(([x,y])=>new THREE.Vector2(x,y));
    return THREE.ShapeUtils.isClockWise(loop)===(i===0) ? loop.reverse() : loop;
  });
  const faces=THREE.ShapeUtils.triangulateShape(loops[0],loops.slice(1));
  const vertices=loops.flat();
  for(const face of faces)if(THREE.ShapeUtils.isClockWise(face.map(i=>vertices[i])))face.reverse();
  return {loops,faces,vertices,width:Math.max(...vertices.map(p=>p.x))};
}
const typeface:Record<string,ReturnType<typeof cast>>=Object.fromEntries(Object.entries(letters).map(([key,rings])=>[key,cast(rings)] as const));
function postalSign(b:Batch,f:Frame,y:number) {
  const scale=.032,depth=.032;
  let x=1.512;
  for(const c of 'UNITED STATES POST OFFICE'){
    if(c===' '){x+=.41;continue;}
    const {loops,faces,vertices,width}=typeface[c];
    const at=(p:THREE.Vector2,z:number)=>[x+p.x*scale,y+5.215+p.y*scale,z];
    for(const face of faces)b.polygon(f,'trim',face.map(i=>at(vertices[i],depth)),ivory);
    // Recessed dark returns leave visible separation when approached at
    // a low angle. Distant views keep the identical face and open counters.
    if(!b.level)for(const loop of loops)loop.forEach((p,i)=>{
      const q=loop[(i+1)%loop.length];
      b.polygon(f,'metal',[at(p,-.004),at(q,-.004),at(q,depth),at(p,depth)],panel);
    });
    x+=width*scale+.172;
  }
}

export function postOfficeFront(b:Batch,face:Frame,w:number,y:number,eave:number) {
  const f:Frame={...face,paneStyle:'display'};
  const span=w-1.42,pitch=span/14,left=.71,top=y+4.61,bottom=y+.665,center=w/2;
  const step='#939284',glass='#354e52';
  // Let the entrance return into the opening. All fourteen lights retain
  // one shared transom height and a continuous room in postal coordinates.
  b.box(f,'recess',center,(top+bottom)/2,.001,span+.14,top-bottom+.12,.036,gasket);
  b.box(f,'stone',center,y+.21,.073,span+.25,.64,.25,step);
  for(let i=0;i<14;i++){
    const u=left+(i+.5)*pitch,entry=i===7;
    const sill=bottom+(entry?.02:.68);
    b.box(f,'glass',u,(sill+top)/2,entry?.054:.127,pitch-.047,top-sill,.035,glass);
    b.box(f,'metal',u,y+3.045,.196,pitch,.08,.12,aluminum);
    if(!entry){
      // A raised sill and two narrow returns give the continuous infill
      // panel a visible lower edge, including where the street falls away.
      b.box(f,'metal',u,y+.89,.126,pitch,.89,.092,panel);
      b.box(f,'metal',u,sill,.189,pitch,.085,.155,aluminum);
      b.box(f,'metal',u,y+1.93,.173,pitch,.044,.06,aluminum);
      b.box(f,'metal',u,y+.53,.185,pitch,.07,.1,aluminum);
      if(!b.level){
        b.box(f,'recess',u,sill-.066,.18,pitch,.05,.024,gasket);
        b.box(f,'metal',u,sill+.024,.26,pitch,.036,.027,aluminum);
      }
      continue;
    }
    // Framed double doors, reveal, header, door sweep, rails, closer and
    // a pair of framed notices. The doorway stays clear of the footpath.
    b.box(f,'metal',u,y+1.856,.13,.096,2.37,.112,aluminum);
    b.box(f,'metal',u,y+2.96,.125,pitch,.135,.119,panel);
    for(const sign of [-1,1]){
      const x=u+sign*pitch*.25;
      b.box(f,'metal',x,y+.79,.133,pitch*.5,.218,.092,aluminum);
      b.box(f,'metal',x,y+1.45,.134,pitch*.5,.078,.095,aluminum);
      b.box(f,'metal',u+sign*.147,y+1.50,.256,.034,.48,.044,aluminum);
      for(const a of [-.205,.205])b.box(f,'metal',u+sign*.147,y+1.50+a,.185,.036,.036,.144,aluminum);
      b.box(f,'metal',u+sign*(pitch/2-.065),y+1.86,.13,.075,2.39,.17,aluminum);
      b.box(f,'metal',u+sign*(pitch/2+.062),y+1.865,.266,.093,2.40,.42,panel);
      b.box(f,'metal',x,y+2.835,.144,pitch*.5,.12,.084,aluminum);
      if(b.level===0){
        b.box(f,'metal',x+sign*.226,y+2.825,.204,.32,.081,.096,panel);
        b.box(f,'metal',x,y+.92,.156,pitch*.49,.022,.066,panel);
        const notice=x+sign*.209;
        b.box(f,'trim',notice,y+2.08,.09,.254,.332,.013,ivory);
        for(let k=0;k<5;k++)b.box(f,'metal',notice,y+2.192-.042*k,.102,k?.153:.209,k?.009:.039,.013,panel);
      }
    }
    b.box(f,'metal',u,y+3.106,.351,pitch+.24,.10,.718,panel);
    b.box(f,'metal',u,y+3.105,.704,pitch+.25,.125,.044,aluminum);
    b.box(f,'stone',u,bottom-.078,.29,pitch+.18,.155,.665,step);
    b.box(f,'metal',u,bottom+.004,.225,pitch,.013,.307,aluminum);
    // Door to the angled sidewalk. Retain the original walk and its exact
    // grass exclusion, rising from the inner sidewalk edge to the sill.
    const a=u-1.63,z=u+1.63;
    b.groundPolygon(f,'paving',[[a,bottom-.012,.36],[a,y+.615,3.54],[z,y+.65,3.18],[z,bottom-.012,.36]]);
  }
  for(let i=0;i<=14;i++){
    const major=i%3===1||i===0||i===14;
    const u=left+i*pitch,mid=(top+y+.505)/2,h=top-y-.46;
    b.box(f,'metal',u,mid,.193,major?.137:.074,h,major?.22:.135,aluminum);
    if(!b.level&&major)b.box(f,'metal',u,mid,.314,.082,h,.032,aluminum);
  }
  // Silver cap, drip return, shadow line and roof coping. Avoid sharing a
  // face with the original parapet trim even on far detail levels.
  b.box(f,'metal',center,top+.068,.18,span+.23,.155,.39,aluminum);
  b.box(f,'metal',center,top+.174,.088,span+.18,.057,.205,panel);
  b.box(f,'metal',center,top+.037,.39,span+.25,.11,.037,aluminum);
  b.box(f,'metal',center,eave-.045,.113,w,.097,.272,panel);
  postalSign(b,f,y);
}

// A shallow inner row of doors behind the exterior pair, vertical shades
// behind the eastern service bays and directional daylight. Everything
// is projected in the same lobby frame as the desk and mailbox bank, so the
// interior drifts behind the silver mullions even at a low grazing angle.
const postalInterior=`
vec2 postalRear=townEntry.xy+townRay.xy*(1.55/townRay.z);
vec2 postalAA=max(vec2(.006),fwidth(postalRear)*.6);
float postalX=abs(postalRear.x-16.724);
float postalFrame=min(abs(postalX-1.12),postalX);
float postalVisible=step(1.55,townHit.z)*(1.-smoothstep(1.26,1.28+postalAA.x,postalX))
    *(1.-smoothstep(2.31,2.34+postalAA.y,postalRear.y));
float postalJamb=1.-smoothstep(.035-postalAA.x,.035+postalAA.x,postalFrame);
float postalRail=1.-smoothstep(.04-postalAA.y,.04+postalAA.y,min(abs(postalRear.y-.94),abs(postalRear.y-2.24)));
vec3 postalEntry=mix(townInterior*.57+vec3(.015,.028,.036),vec3(.21,.205,.18),max(postalJamb,postalRail));
townInterior=mix(townInterior,postalEntry,postalVisible*townResolvedRoom);
vec2 postalScreen=townEntry.xy+townRay.xy*(.18/townRay.z);
vec2 postalFilter=max(vec2(.004),fwidth(postalScreen));
float postalEast=smoothstep(20.95,21.06,postalScreen.x);
float postalEnd=1.-smoothstep(4.94,5.08,postalScreen.x);
float postalHem=mix(2.39,1.63,postalEast);
float postalOpacity=max(postalEast,postalEnd)*smoothstep(postalHem-postalFilter.y,postalHem+postalFilter.y,postalScreen.y)
    *step(.18,townHit.z);
float postalLouver=fract(postalScreen.x*8.);
float postalRipple=(postalLouver-.5)*(1.-smoothstep(.017,.11,postalFilter.x));
vec3 postalShade=vec3(.28,.292,.277)*(.77+postalRipple*.39-.26*(1.-smoothstep(.0,.07,postalScreen.y-postalHem)));
townInterior=mix(townInterior,postalShade,postalOpacity*.78);
`;

export function finishPostalGlass(material:THREE.MeshStandardMaterial) {
  if (!material.defines?.TOWN_POST_LOBBY) return;
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    previous.call(material,shader,renderer);
    const afterDesk='townInterior = mix(townInterior,townDeskWood,townDeskIn);';
    if (!shader.fragmentShader.includes(afterDesk))return;
    shader.fragmentShader=shader.fragmentShader.replace(afterDesk,afterDesk+postalInterior);
  };
  material.customProgramCacheKey=()=>key+'|postal-entry-v1';
  material.userData.postalInterior='Estimated vestibule and shades on the Main Street elevation';
}
