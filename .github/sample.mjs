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
const reg=world.regionAt(209650,165368),pos=reg.rStart[1769];console.log('JOINT',reg.px[pos]+reg.x0,reg.py[pos]+reg.y0,world.driveH(209650,165368,16.9,'ground'));
const rnd=x=>Math.round(x*100)/100;
for(const [x,y] of [[220801,143915],[220833,143941],[220724,143846],[220763,143881]]){
const r=world.regionAt(x,y);console.log('ELEV',x,y,world.groundH(x,y,false));
console.log('CROSS',x,y);
for(let i=0;i<r.nRoads;i++){
 const o={};if(world.wayAt(r,i,x,y,o)>32+r.rHw[i])continue;
 let path=[];
 for(let q=r.rStart[i];q<r.rStart[i]+r.rCount[i];q++){
   const u=r.px[q]+r.x0,v=r.py[q]+r.y0;
   if(q===r.rStart[i] || q===r.rStart[i]+r.rCount[i]-1 || Math.hypot(x-u,y-v)<60)path.push([q-r.rStart[i],rnd(u),rnd(v),rnd(r.pz[q])]);
 }
 console.log("WAY",i,names[r.rName[i]],r.rCls[i],r.rCount[i],r.rEnd[i],r.rTun[i],rnd(r.rHw[i]),JSON.stringify(path));
}}

for(let s=-90;s<=122;s+=2){
 const a=[],rd=[];
 for (let t=-16;t<=16;t+=1) {
   const x=220774+s*.742+t*.67,y=143892+s*.67-t*.742;
   const h=world.groundH(x,y,true);
   a.push(rnd(h));
   rd.push(world.g.road)
 }
 console.log('GRADE',s,JSON.stringify(a),JSON.stringify(rd));
}