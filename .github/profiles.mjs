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
const r=world.regionAt(209650,165368);const z=x=>Math.round(x*10)/10;
const x0=209650,y0=165368;
for(let i=0;i<r.nRoads;i++){
 const o={};if(r.rCls[i]>13||world.wayAt(r,i,x0,y0,o)>36)continue;
 let points=[];
 for(let j=r.rStart[i];j<r.rStart[i]+r.rCount[i];j++){
 const x=r.x0+r.px[j]-x0,y=r.y0+r.py[j]-y0;
 if(Math.hypot(x,y)<68||r.rCount[i]===2)points.push([z(x),z(y),z(r.pz[j])]);}
 console.log('LINK',i,names[r.rName[i]],'class',r.rCls[i],'hw',r.rHw[i],'end',r.rEnd[i],'tun',r.rTun[i],JSON.stringify(points))
}
let o={};world.wayAt(r,1779,x0,y0,o);console.log('LOCATION',o.d,o.side,o.tx,o.ty,o.hw);
for(let i=-20;i<=22;i+=2){
 let arr=[];
 for(let j=-10;j<=10;j++){let x=x0+i*o.tx+j*o.ty,y=y0+i*o.ty-j*o.tx,h=world.groundH(x,y);arr.push(z(h)+'/'+world.g.road+(world.g.deckRoad>=0?'d':'_'))}
 console.log('GRID',i,arr.join(' '))
}