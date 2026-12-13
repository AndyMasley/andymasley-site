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
const {World,decodePNG,parseGround,parseRegion,unpackWebster,RS,setDecks,setLanes}=Function('config','return '+src+"// At a diverge or an overpass the painted polygons can overlap even\n// though the measured carriageways do not. The rank used for line paint\n// is a poor height selector: a centimetre of a wider road's shoulder was\n// enough to lift a ramp by several metres. Work in fractions of the\n// carriageway so the transition stays in the gore or the shoulders.\n// Measure each way only once even if a curve has closely spaced vertices.\nfunction highwayBed(reg, lx, ly, main, scratch) {\n  const {px,py,pz,rHw,rCls,rEnd,rTun,segR,gitems,gstart,gw}=reg;\n  const cell=Math.floor((ly+RM)/RCELL)*gw+Math.floor((lx+RM)/RCELL);\n  const end=gstart[cell+1], ids=scratch.ids, ds=scratch.ds, zs=scratch.zs;\n  let count=0;\n  for (let k=gstart[cell]; k<end; k++) {\n    const j=gitems[k], i=segR[j];\n    if (rCls[i]>9 || rEnd[i] || rTun[i]) continue;\n    const hw=rHw[i], dx=px[j+1]-px[j], dy=py[j+1]-py[j];\n    const x=lx-px[j], y=ly-py[j];\n    if (x < Math.min(0,dx)-hw || x > Math.max(0,dx)+hw ||\n        y < Math.min(0,dy)-hw || y > Math.max(0,dy)+hw) continue;\n    const dd=dx*dx+dy*dy;\n    if (dd<.0001) continue;\n    const u=(x*dx+y*dy)/dd, t=Math.min(1,Math.max(0,u));\n    const ex=x-t*dx, ey=y-t*dy;\n    let d2=ex*ex+ey*ey;\n    if (d2>=hw*hw) continue;\n    // A circular cap at a bridge approach can reach across the road\n    // below. Where there is a through road, retire the cap quickly.\n    if (t!==u && ((t===0 && j===reg.rStart[i]) || (t===1 && j+2===reg.rStart[i]+reg.rCount[i]))) {\n      d2 += Math.min(hw*hw,config.ENDWEIGHT*(u-t)*(u-t)*dd);\n    }\n    const f=Math.max(0,1-Math.sqrt(d2)/hw);\n    if (f<=0) continue;\n    let b=0;\n    while(b<count && ids[b]!==i) b++;\n    if (b===count) { ids[b]=i; count++; }\n    else if (f<=ds[b]) continue;\n    ds[b]=f; zs[b]=pz[j]+(pz[j+1]-pz[j])*t;\n  }\n  if (count<2) return count ? zs[0] : main.z;\n  let weight=0,height=0, nearest=0;\n  for (let j=0;j<count;j++) if (ds[j]>ds[nearest]) nearest=j;\n  for (let j=0;j<count;j++) {\n    const z=zs[j], f=ds[j], f2=f*f;\n    // A true merge eases across the shared pavement. Adjacent roads at\n    // distinct levels stay independent except at the dividing edge.\n    const cl=rCls[ids[j]];\n    const bias=(cl===0||cl===2)?config.PRIORITY:1;\n    const w=bias*Math.pow(f,config.POWER);\n    height+=w*z; weight+=w;\n  }\n  return weight>1e-8 ? height/weight : main.z;\n}\n"+'return {World,decodePNG,parseGround,parseRegion,unpackWebster,RS:ROOT/4,setDecks,setLanes};})()')(config);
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
for(const [idx,[POWER,PRIORITY,ENDWEIGHT]] of [[2,1,1200],[2,6,150],[3,1,10],[1.4,3,75]].entries()) {
Object.assign(config,{POWER,PRIORITY,ENDWEIGHT}); console.log('ROUND',idx,JSON.stringify(config));
// Probe each paved highway along three tracks at intervals of at most one metre.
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
}
