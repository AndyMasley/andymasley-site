import fs from 'node:fs';
const root='public/games/oneill-massachusetts/',read=file=>fs.readFileSync(root+'data/'+file);
const mode=0;
const [POWER,PRIORITY,ENDWEIGHT]=[[2,2,90],[3,1,500],[2,6,1600],[4,1,3600],[2,1,10],[3,3,225]][mode];
console.log('TRIAL',mode,POWER,PRIORITY,ENDWEIGHT);
const config={};
const code='(() => {\n'+fs.readFileSync(root+'game.js','utf8').split('// src/streets_data.js')[1].split('// src/palette_webster.js')[0];
const src=code.replace('cls <= 3 && edge < 0 ? highwayBed','nr2.hwOverlap && edge < 0 ? highwayBed')
  .replace('umin = 1e9, bcls = 99','umin = 1e9, bcls = 99, hwOverlap = false')
  .replace('if (!deck && edge < umin','if (!deck && edge < 0 && rCls[ri3] <= 3) hwOverlap = true; if (!deck && edge < umin')
  .replace('o.u = umin;', 'o.hwOverlap = hwOverlap; o.u = umin;');
const {World,decodePNG,parseGround,parseRegion,unpackWebster,RS,setDecks,setLanes}=Function('config','return '+src+"// At a diverge or an overpass the painted polygons can overlap even\n// though the measured carriageways do not. The rank used for line paint\n// is a poor height selector: a centimetre of a wider road's shoulder was\n// enough to lift a ramp by several metres. Work in fractions of the\n// carriageway so the transition stays in the gore or the shoulders.\n// Measure each way only once even if a curve has closely spaced vertices.\nfunction highwayBed(reg, lx, ly, main, scratch) {\n  const {px,py,pz,rHw,rCls,rEnd,rTun,segR,gitems,gstart,gw}=reg;\n  const cell=Math.floor((ly+RM)/RCELL)*gw+Math.floor((lx+RM)/RCELL);\n  const end=gstart[cell+1], ids=scratch.ids, ds=scratch.ds, zs=scratch.zs;\n  const caps=scratch.caps || (scratch.caps=[]);\n  let count=0,lo=Infinity,hi=-Infinity;\n  scratch.mixed=false;\n  for (let k=gstart[cell]; k<end; k++) {\n    const j=gitems[k], i=segR[j];\n    if (rCls[i]>9 || rEnd[i] || rTun[i]) continue;\n    const hw=rHw[i], dx=px[j+1]-px[j], dy=py[j+1]-py[j];\n    const x=lx-px[j], y=ly-py[j];\n    if (x < Math.min(0,dx)-hw || x > Math.max(0,dx)+hw ||\n        y < Math.min(0,dy)-hw || y > Math.max(0,dy)+hw) continue;\n    const dd=dx*dx+dy*dy;\n    if (dd<.0001) continue;\n    const u=(x*dx+y*dy)/dd, t=Math.max(0,Math.min(1,u));\n    const ex=x-t*dx, ey=y-t*dy;\n    let d2=ex*ex+ey*ey;\n    if (d2>=hw*hw) continue;\n    const cap=(t!==u && ((t===0 && j===reg.rStart[i]) || (t===1 && j+2===reg.rStart[i]+reg.rCount[i])));\n    const f=1-Math.sqrt(d2)/hw;\n    let b=0;\n    while(b<count && ids[b]!==i) b++;\n    if (b===count) { ids[b]=i; count++; }\n    else if (f<=ds[b]) continue;\n    ds[b]=f; zs[b]=pz[j]+(pz[j+1]-pz[j])*t;\n    caps[b]=cap?Math.abs(u-t)*Math.sqrt(dd):0;\n  }\n  if (count<2) return main.z;\n  let dominant=0,through=0;\n  for(let j=0;j<count;j++){\n    if(ids[j]===main.road)dominant=j;\n    if(ds[j]-caps[j]*2>ds[through]-caps[through]*2)through=j;\n    lo=Math.min(lo,zs[j]);hi=Math.max(hi,zs[j]);\n  }\n  if(hi-lo<.08)return main.z;\n  scratch.mixed=true;\n  if(hi-lo>config.cut) {\n    if(config.rule===0)return caps[dominant]>.05?zs[through]:main.z;\n    if(config.rule===1)return zs[through];\n    if(config.rule===2)return lo;\n    if(config.rule===3)return main.z;\n    if(config.rule===4)return caps[dominant]>.05||ds[dominant]<.31?zs[through]:main.z;\n  }\n  let weight=0,height=0;\n  for (let j=0;j<count;j++) {\n    const f=ds[j], cl=rCls[ids[j]];\n    const bias=cl===0||cl===2 ? config.bias : 1;\n    const w=bias*f*f;\n    height+=w*zs[j]; weight+=w;\n  }\n  return weight>1e-8 ? height/weight : main.z;\n}\n"+'return {World,decodePNG,parseGround,parseRegion,unpackWebster,RS:ROOT/4,setDecks,setLanes};})()')(config);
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
const modes=[.65,1.3,2.4].flatMap(cut=>[0,1,2,3,4].flatMap(rule=>[1,6].map(bias=>({cut,rule,bias}))));
const stats=modes.map(m=>[0,0,0,0,0,0,0,0,0]);
const hlist=new Float64Array(modes.length),prevs=hlist.slice();
const counts={};
const rnd=x=>Math.round(x*100)/100;
for(const r of world.regions.values())for(let i=0;i<r.nRoads;i++){
 const type=r.rCls[i];if(type>3)continue;
 if(r.rTun[i]||r.rEnd[i])continue;const a=r.rStart[i], end=a+r.rCount[i]-1, kind=r.rEnd[i]?'deck':r.rTun[i]?'tunnel':'ground';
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
    const z=r.pz[j]+t*dz;
    world._bed.mixed=false;
    Object.assign(config,modes[0]);
    const h=world.driveH(x,y,z,kind);
    hlist[0]=h;
    if(world._bed.mixed)for(let m=1;m<modes.length;m++){Object.assign(config,modes[m]);hlist[m]=world.driveH(x,y,z,kind)}
    else hlist.fill(h);
    const dist=prev?Math.hypot(prev.x-x,prev.y-y):100;
    for(let m=0;m<modes.length;m++){
      const step=Math.abs(hlist[m]-prevs[m]),ss=stats[m],delta=Math.abs(hlist[m]-z);
      if(dist<1.6 && step>Math.max(.2,.25*dist)){
        ss[0]++;if(step>.5)ss[1]++;if(step>1)ss[2]++;ss[3]=Math.max(ss[3],rnd(step));if(type===0)ss[4]++;if(type===2)ss[5]++;
      }
      if(delta>.6)ss[6]++; if(type===0&&delta>.6)ss[7]++;if(type===2&&delta>.6)ss[8]++;
    }
    prevs.set(hlist);prev={x,y};
   }
  }
 }
}
stats.forEach((s,i)=>console.log('METRIC',JSON.stringify([modes[i],s])));