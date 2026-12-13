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
const rnd=x=>Math.round(x*100)/100;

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