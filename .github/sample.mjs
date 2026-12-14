import fs from 'node:fs';
const root='public/games/oneill-massachusetts/',read=file=>fs.readFileSync(root+'data/'+file);
const code='(() => {\n'+fs.readFileSync(root+'game.js','utf8').split('// src/streets_data.js')[1].split('// src/palette_webster.js')[0];
const {World,decodePNG,parseGround,parseRegion,unpackWebster,RS,setDecks,setLanes}=Function('return '+code+'return {World,decodePNG,parseGround,parseRegion,unpackWebster,RS:ROOT/4,setDecks,setLanes};})()')();
const meta=JSON.parse(read('world.json')), files=meta.files,names=JSON.parse(read('names.json'));
setDecks(true);
const lanes=JSON.parse(read(files.lanes.file)).r;
setLanes(new Map(Object.keys(lanes).map(k=>[Number(k),new Map(Object.entries(lanes[k]).map(([r,row])=>[Number(r),row]))])));
async function decode(file) {
 const b=read(file);return decodePNG(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));
}
let model={aux:(await decode(files.aux.file)).data};
for(let [field,kind] of [['level','level'],['base','heightHi'],['sdf','sdfHi'],['zone','zone']]){
 const im=await decode(files[kind].file);
 const [w,h]=({level:['lw','lh'],base:['bw','bh'],sdf:['sdfW','sdfH'],zone:['zoneW','zoneH']})[field];
 model[field]=im.data;model[w]=im.w;model[h]=im.h;
}
model.zoneRange=files.zone.range;model.bScale=files.heightHi.scale;
Object.assign(model,unpackWebster(meta,await decode(files.websterH.file),await decode(files.websterW.file)));
const world=new World(meta,model);
world.setOverrides(JSON.parse(read(files.landmarks.file)).rec);
world.setWalls([...JSON.parse(read(files.walls.file)),...JSON.parse(read(files.seawalls.file))]);
world.setDams(JSON.parse(read(files.dams.file)));
console.log('POND',world.huntsPool,world.levelAt(135178,162343),world.walls.n);
for(const k of fs.readdirSync(root+'data/r2').filter(x=>x.endsWith('.png')).sort()){
 const [x,y]=k.slice(0,-4).split('_').map(Number);
 const d=(await decode('r2/'+k)).data;
 const r=parseRegion(d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength),x,y);
 if(fs.existsSync(root+'data/g3/'+k))r.ground=parseGround((await decode('g3/'+k)).data);
 world.applyOverrides(r);
 world.addRegion(x,y,r);
}

const r=world.regionAt(220748,143860),rnd=x=>Math.round(x*100)/100;
for(let i=0;i<r.nRoads;i++){
 let o={}; if(world.wayAt(r,i,220774,143892,o)>75)continue;
 const path=[];
 for(let q=r.rStart[i];q<r.rStart[i]+r.rCount[i];q++){
  const x=r.px[q]+r.x0,y=r.py[q]+r.y0;
  if(Math.hypot(x-220774,y-143892)<145)path.push([q-r.rStart[i],rnd(x),rnd(y),rnd(r.pz[q])]);
 }
 console.log("ROUTE",i,names[r.rName[i]],r.rCls[i],r.rCount[i],r.rEnd[i],r.rTun[i],rnd(r.rHw[i]),JSON.stringify(path));
}
const src=fs.readFileSync(root+'worker.js','utf8').split('// src/feat.js')[0];
const {cellBuildings,buildHouseTile,parseReal}=Function('return '+src+'return {cellBuildings,buildHouseTile,parseReal};})()')();

const inspect=world.regionAt(215754,126413);
for(const [name,x,y,dx,dy,door] of [[39,215749.23,126416.31,13.42,3.91,2.19],[40,215735.22,126412.23,14.01,4.09,12.40]]){
 const l=Math.hypot(dx,dy); let gap=Infinity;
 for(let i=-1.228;i<=1.23;i+=.04){
   const X=x+dx*(door+i)/l+dy*2.451/l,Y=y+dy*(door+i)/l-dx*2.451/l;
   gap=Math.min(gap,world.nearestRoad(X,Y));
 }
 console.log('SIDEWALK',name,gap);
 if(gap<0)throw Error('Step extends into a lane');
}
const fcode=src.replace(/const edgeDoor = /, `if(Math.hypot(env.mx-215734,env.my-126421)<59) {
 let poly=[];for(let l=0;l<nv;l++){
  let u=P2[l*3],v=P2[l*3+1];poly.push([env.mx+u*env.ca-v*env.sa,env.my+u*env.sa+v*env.ca]);
 }
 if(id===50838 && (porches || cls!==14))throw Error('Terrace misclassified');
 console.log("FACADE", JSON.stringify({id,beacon,x:env.mx,y:env.my,cls,mat,front,frontLay,porches,seed,y0,g,found,core:env.core(0,0),profile:Array.from(B.slice(k+4,k+14)),poly},(key,v)=>typeof v==="number"?Math.round(v*100)/100:v));
} const edgeDoor = `);
const diagnose=Function('return '+fcode+'return buildHouseTile;})()')();
{
 const r=inspect,d=(await decode('b3/'+r.rx+'_'+r.ry+'.png')).data;
 r.real=parseReal(d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength));
 for(let i=0;i<r.cells*r.cells;i++){
  const list=cellBuildings(r,i%r.cells,Math.floor(i/r.cells));if(!list) continue;
  const sel=[];
  for(let k=0;k<list.length;k+=16)if(Math.hypot(list[k]-215734,list[k+1]-126421)<59)sel.push(k);
  if (!sel.length)continue;
  const t=list[1]/30000;
  diagnose(world,list,sel,list[0]-meta.L/2,-30000*Math.cos(t),-30000*Math.sin(t),t,r);
 }
 r.real=null;
}
for(let j=-68;j<182;j+=4) {
 const X=220748+.766*j,Y=143860+.643*j;
 let out=[];
 for(let i=-31;i<27;i++){
  let x=X+i*.643,y=Y-i*.766;
  const z=world.groundH(x,y,true);
  out.push([world._nr.road,rnd(z),rnd(world._nr.d-world._nr.hw)]);
 }
 console.log('CUT',j,JSON.stringify(out));
}
let hist={},meas=0,tot=0,err=0;let total=0,wall=0,bay=0,roof=0,built=0,regs=0,tris=0,bad=0,layout=0,verts=0;
for(const r of world.regions.values()){
 if(!r.nBld)continue;
 total+=r.nBld;
 for(let i=0;i<r.nBld;i++){
   wall+=r.wall?.[i]>0;bay+=!!((r.fac?.[4*i+3]||0)&4080);roof+=r.roof?.[i]>0;
 }
 const file='b3/'+r.rx+'_'+r.ry+'.png';
 if(!fs.existsSync(root+'data/'+file))continue;
 const d=(await decode(file)).data;
 r.real=parseReal(d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength));
 regs++;
 for(const F of (r.real?.fronts||[])){ if (!F?.win)continue;for(const a of F.win)hist[a.length]=(hist[a.length]||0)+1;}
 let take=0;
 for(let l=0;l<r.cells*r.cells&&take<6;l++){
   const cell=(l*587+155)%(r.cells*r.cells);
   const list=cellBuildings(r,cell%r.cells,Math.floor(cell/r.cells));if(!list)continue;
   const sel=Array.from({length:Math.min(list.length/16,16)},(_,i)=>i*16);
   let a=list[1]/30000;
   const m=buildHouseTile(world,list,sel,list[0]-meta.L/2,-30000*Math.cos(a),-30000*Math.sin(a),a,r);
   if(!m.pos.every(Number.isFinite)||!m.uv.every(Number.isFinite)||!m.w.every(Number.isFinite)||!m.idx.every(i=>i<m.n))bad++;
   if(m.l)layout++;
   take++;built+=m.count;tris+=m.idx.length/3;verts+=m.n;
 }
 r.real=null;
}
console.log('SAMPLE',JSON.stringify({total,wall,bay,roof,regs,built,bad,tris,verts,layout}));
if(bad)process.exitCode=1;
console.log('HIST',hist);
{
const counts={},first=[],worst={},traces=[];
const rnd=x=>Math.round(x*100)/100;
for(const r of world.regions.values())for(let i=0;i<r.nRoads;i++){
 const type=r.rCls[i];if(type>3)continue;
 const a=r.rStart[i], end=a+r.rCount[i]-1, kind=r.rEnd[i]?'deck':r.rTun[i]?'tunnel':'ground';
 const group=type+' '+kind, stat=counts[group]??={n:0,ways:0,steep:0,rawJumps:0,steps:0,large:0,wrong:0,biggest:0};
 const road=names[r.rName[i]],tag=r.rx+'_'+r.ry+'/'+i;
 for(const side of [0,.62,-.62]){
  let prev=null,seen=false;const shift=side*r.rHw[i];
  for(let j=a;j<end;j++){
   const dx=r.px[j+1]-r.px[j],dy=r.py[j+1]-r.py[j],d=Math.hypot(dx,dy);
   if(d<.05)continue;
   const n=Math.ceil(d),dz=r.pz[j+1]-r.pz[j];
   for(let u=0;u<n;u++){
    const t=(u+.5)/n,X=r.px[j]+t*dx+dy/d*shift,Y=r.py[j]+t*dy-dx/d*shift,x=X+r.x0,y=Y+r.y0;
    if(X<0||Y<0||X>=RS||Y>=RS)continue;
    if(!seen) {seen=true;stat.ways++}
    const z=r.pz[j]+t*dz,h=world.driveH(x,y,z,kind,{reg:r,road:i}),g=world.g;
    const actual=g.onDeck?'deck':g.onTunnel?'tunnel':'ground',b=g.onDeck?g.deckRoad:g.road;
    stat.n++;if(Math.abs(h-z)>.6)stat.wrong++;
    if(Math.abs(dz/d)>.12)stat.steep++;
    if(Math.abs(dz/d)>.25)stat.rawJumps++;
    if(prev){
      const dist=Math.hypot(prev.x-x,prev.y-y),step=Math.abs(h-prev.h);
      if(dist<1.6 && step>Math.max(.2,.25*dist)){
       stat.steps++;if(step>.5)stat.large++;
       stat.biggest=Math.max(stat.biggest,rnd(step));
       const category=group+' '+(Math.abs(z-prev.z)>.2?'raw':actual!==prev.actual?prev.actual+' to '+actual:b!==prev.b?'way change':'same way');
       const entry={tag,road,side,x:rnd(x),y:rnd(y),z:rnd(z),h:rnd(h),b,actual,step:rnd(step),before:[rnd(prev.h),rnd(prev.z),prev.b,prev.actual],other:b>=0?[r.rCls[b],names[r.rName[b]]]:null};
       const flag=worst[category]??={count:0,examples:[]};flag.count++;
       const ex=flag.examples;
       if(ex.length<7||ex.at(-1).step<step){ex.push(entry);ex.sort((a,b)=>b.step-a.step);ex.length=Math.min(ex.length,7);}
       if(first.length<15 && type===0 && side===0)first.push(entry);
      }
    }
    prev={x,y,h,z,b,actual};
   }
  }
 }
}
console.log('TOTALS',JSON.stringify(counts));
console.log('EXAMPLES',JSON.stringify(first));
for(const [k,v] of Object.entries(worst)) console.log('ISSUE',k,JSON.stringify(v));
// Roll across the ends of decks and tunnels in both directions, carrying
// forward the layer actually chosen with no knowledge of the next one.
const rims={};
for (const r of world.regions.values()) for (let i=0;i<r.nRoads;++i) {
 if (r.rCls[i]>3 || !(r.rEnd[i] || r.rTun[i])) continue;
 const a=r.rStart[i], b=a+r.rCount[i]-1;
 const kind=r.rTun[i]?'tunnel':'deck';
 for (const [q,j] of [[a,a+1],[b,b-1]]) {
  if(q===j || r.px[q]<10 || r.py[q]<10 || r.px[q]>=RS-10 || r.py[q]>=RS-10)continue;
  const x=r.x0+r.px[q],y=r.y0+r.py[q],dx=r.px[j]-r.px[q],dy=r.py[j]-r.py[q],d=Math.hypot(dx,dy);
  if (d<.4)continue;
  for(const side of [0,.58,-.58]){
   const stat=rims[kind+(side?' outside':' centre')]??={runs:0,jumps:0,large:0,worst:[]};
   let bad=0,h=r.pz[q],from=kind,keep={reg:r,road:i};
   for(let v=2;v>=-3;v-=.25){
    const mx=x+(dx*v+dy*r.rHw[i]*side)/d,my=y+(dy*v-dx*r.rHw[i]*side)/d;
    const z=world.driveH(mx,my,h,from,keep),g=world.g;
    if(v<2)bad=Math.max(bad,Math.abs(z-h));
    h=z;from=g.onDeck?'deck':g.onTunnel?'tunnel':'ground';
    keep.reg=g.onDeck?g.deckReg:g.reg;
    keep.road=g.onDeck?g.deckRoad:g.road;
   }
   stat.runs++;
   if(bad>.3) stat.jumps++;
   if(bad>.8){
    stat.large++;
    stat.worst.push([rnd(bad),r.rx,r.ry,i,rnd(x),rnd(y),side,names[r.rName[i]]]);
    stat.worst.sort((a,b)=>b[0]-a[0]);stat.worst.length=Math.min(5,stat.worst.length);
   }
  }
 }
}
console.log('RIMS',JSON.stringify(rims));
}
