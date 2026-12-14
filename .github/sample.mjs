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
let model={};
for(let [field,kind] of [['level','level'],['base','heightHi'],['sdf','sdfHi'],['zone','zone']]){
 const im=await decode(files[kind].file);
 const [w,h]=({level:['lw','lh'],base:['bw','bh'],sdf:['sdfW','sdfH'],zone:['zoneW','zoneH']})[field];
 model[field]=im.data;model[w]=im.w;model[h]=im.h;
}
model.zoneRange=files.zone.range;model.bScale=files.heightHi.scale;
Object.assign(model,unpackWebster(meta,await decode(files.websterH.file),await decode(files.websterW.file)));
const world=new World(meta,model);
world.setWalls([...JSON.parse(read(files.walls.file)),...JSON.parse(read(files.seawalls.file))]);
world.setDams(JSON.parse(read(files.dams.file)));
for(const k of fs.readdirSync(root+'data/r2').filter(x=>x.endsWith('.png')).sort()){
 const [x,y]=k.slice(0,-4).split('_').map(Number);
 const d=(await decode('r2/'+k)).data;
 const r=parseRegion(d.buffer.slice(d.byteOffset,d.byteOffset+d.byteLength),x,y);
 if(fs.existsSync(root+'data/g3/'+k))r.ground=parseGround((await decode('g3/'+k)).data);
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
for(let s=-5;s<120;s++){
 const x=220748+s*.766,y=143860+s*.643;let a=[];
 for(let t=-9;t<=9;t++){
  const X=x+t*.643,Y=y-t*.766,z=world.driveH(X,Y,36.7,'ground'),g=world.g;a.push([rnd(z),g.road,g.onDeck?g.deckRoad:-1,g.onTunnel]);
 }
 console.log('SECTION',s,JSON.stringify(a));
}
const src=fs.readFileSync(root+'worker.js','utf8').split('// src/feat.js')[0];
const {cellBuildings,buildHouseTile,parseReal}=Function('return '+src+'return {cellBuildings,buildHouseTile,parseReal};})()')();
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