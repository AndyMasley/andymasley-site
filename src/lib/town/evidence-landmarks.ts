import * as THREE from 'three';
import source from '../../../data/derived/town/landmark-evidence.json';
import { Batch, type Frame, type Role } from './crafted-frontages';

export type EvidenceLandmark = {
  id: string; structId: string; name: string; tileId: string; outline: number[][];
  frame: Omit<Frame, 'structId' | 'tileId'> & { width: number; depth: number };
  frames: Array<Omit<Frame, 'structId' | 'tileId'> & { width: number; front: boolean }>;
  base: number; floor: number; eave: number; peak: number; ridge: number;
  replaceBody: boolean; signature: string | null; material: Role | null; paint: string | null;
  evidenceIds: string[]; applicationIds: string[]; cautions: string[]; sharedOutline: boolean;
  renderHints: Record<string, unknown>; protectedNamespaces: string[];
  currentExteriorVerified: false;
};
export const LANDMARK_EVIDENCE_ROWS = source.rows as unknown as EvidenceLandmark[];
export const LANDMARK_EVIDENCE_PROVENANCE = { version: source.version, ledgerSha256: source.sourceLedgerSha256, architectureSha256: source.sourceArchitectureSha256, rules: source.rules };
const byTile = new Map<string, EvidenceLandmark[]>();
for (const row of LANDMARK_EVIDENCE_ROWS) byTile.set(row.tileId, [...(byTile.get(row.tileId) ?? []), row]);
export function landmarkRows(tileId: string): EvidenceLandmark[] { return byTile.get(tileId) ?? []; }

const STONE = '#85877f', CUT_STONE = '#b2b3a5', SLATE = '#535d60', COPPER = '#68847b', GLASS = '#354e55', DARK = '#303b3a';
function frame(row: EvidenceLandmark): Frame { return { ...row.frame, structId: row.id, tileId: row.tileId }; }
function facade(row: EvidenceLandmark, f: EvidenceLandmark['frames'][number]): Frame { return { ...f, structId: row.id, tileId: row.tileId }; }
function outline(row: EvidenceLandmark): number[][] {
  const f = row.frame;
  return row.outline.map(p => { const x=p[0]-f.start[0], y=p[1]-f.start[1]; return [x*f.tangent[0]+y*f.tangent[1],x*f.outward[0]+y*f.outward[1]]; });
}
function horizontal(batch: Batch, row: EvidenceLandmark, points: number[][], height: (u:number,v:number)=>number, role: Role, color: string): void {
  const triangles=THREE.ShapeUtils.triangulateShape(points.map(p=>new THREE.Vector2(p[0],p[1])),[]);
  for(const indices of triangles) {
    const p=indices.map(i=>[points[i][0],height(points[i][0],points[i][1]),points[i][1]]);
    const normal=new THREE.Vector3().fromArray(p[1]).sub(new THREE.Vector3().fromArray(p[0])).cross(new THREE.Vector3().fromArray(p[2]).sub(new THREE.Vector3().fromArray(p[0])));
    if(normal.y<0)p.reverse();
    batch.polygon(frame(row),role,p,color);
  }
}
function split(points: number[][], axis: number, position: number, keep: number): number[][] {
  const result:number[][]=[];
  for(let i=0;i<points.length;i++) {
    const a=points[i],b=points[(i+1)%points.length],da=(a[axis]-position)*keep,db=(b[axis]-position)*keep;
    if(da>=0)result.push(a);
    if((da<0)!==(db<0)){const t=da/(da-db);result.push(a.map((x,j)=>x+(b[j]-x)*t));}
  }
  return result.filter((p,i)=>{const q=result[(i+1)%result.length];return Math.hypot(p[0]-q[0],p[1]-q[1])>1e-8;});
}
function shell(batch: Batch,row: EvidenceLandmark,role: Role,color: string): void {
  for(const f of row.frames) {
    const ff=facade(row,f);
    batch.box(ff,'foundation',f.width/2,(row.base+row.floor)/2,-.08,f.width,row.floor-row.base,.24,'#817f73');
    batch.box(ff,role,f.width/2,(row.floor+row.eave)/2,-.075,f.width,row.eave-row.floor,.20,color);
  }
}
function roof(batch: Batch,row: EvidenceLandmark,pitched: boolean): void {
  const p=outline(row),w=row.frame.width;
  const top=(u:number)=>pitched?row.eave+(row.ridge-row.eave)*Math.max(0,1-Math.abs(u-w/2)/(w/2)):row.eave+.16;
  for(const side of [-1,1]) {
    const clipped=split(p,0,w/2,side);
    if(clipped.length>=3)horizontal(batch,row,clipped,top,'roof',SLATE);
  }
  for(const f of row.frames) {
    const ff=facade(row,f),a=f.start,b=[a[0]+f.tangent[0]*f.width,a[1]+f.tangent[1]*f.width];
    const localU=(v:readonly number[])=>(v[0]-row.frame.start[0])*row.frame.tangent[0]+(v[1]-row.frame.start[1])*row.frame.tangent[1];
    const ua=localU(a),ub=localU(b),cuts=[0,f.width];
    if(pitched&&(ua-w/2)*(ub-w/2)<0)cuts.splice(1,0,f.width*(w/2-ua)/(ub-ua));
    for(let i=0;i<cuts.length-1;i++){
      const left=cuts[i],right=cuts[i+1],ha=top(ua+(ub-ua)*left/f.width),hb=top(ua+(ub-ua)*right/f.width);
      if(Math.max(ha,hb)<row.eave+1e-7)continue;
      const strip=[[left,row.eave,-.075],[right,row.eave,-.075],[right,hb,-.075],[left,ha,-.075]].filter((p,j,all)=>Math.hypot(p[0]-all[(j+1)%all.length][0],p[1]-all[(j+1)%all.length][1])>1e-8);
      batch.polygon(ff,row.material??'brick',strip,row.paint??STONE);
    }
    batch.box(ff,'trim',f.width/2,row.eave,.03,f.width,.15,.25,'#b2b1a4');
  }
}
function arch(batch: Batch,f: Frame,u:number,bottom:number,width:number,height:number,v=0,color=CUT_STONE,louver=false):void {
  const radius=width/2,spring=bottom+height-radius,points=[[u-radius,bottom,v+.13],[u+radius,bottom,v+.13],[u+radius,spring,v+.13]];
  const segments=batch.level===2?8:12;
  for(let i=1;i<=segments;i++){const angle=i*Math.PI/segments;points.push([u+Math.cos(angle)*radius,spring+Math.sin(angle)*radius,v+.13]);}
  batch.polygon(f,louver?'recess':'glass',points,louver?DARK:GLASS);
  for(const sign of [-1,1])batch.box(f,'trim',u+sign*(radius+.07),(bottom+spring)/2,v+.17,.15,spring-bottom,.18,color);
  for(let i=0;i<segments;i++){
    const a=i*Math.PI/segments,b=(i+1)*Math.PI/segments,r=radius+.16;
    batch.polygon(f,'trim',[[u+Math.cos(a)*radius,spring+Math.sin(a)*radius,v+.22],[u+Math.cos(a)*r,spring+Math.sin(a)*r,v+.22],[u+Math.cos(b)*r,spring+Math.sin(b)*r,v+.22],[u+Math.cos(b)*radius,spring+Math.sin(b)*radius,v+.22]],color);
  }
  batch.box(f,'trim',u,bottom+.06,v+.22,width+.36,.15,.23,color);
  if(!louver && batch.level<2){batch.box(f,'metal',u,bottom+height*.48,v+.24,.05,height*.94,.05,DARK);for(let i=1;i<4;i++)batch.box(f,'metal',u,bottom+i*(height-radius)/4,v+.23,width,.045,.045,DARK);}
}
function cylinder(batch:Batch,f:Frame,role:Role,u:number,y:number,v:number,base:number,top:number,height:number,color:string,sides=12):void {
  const indexed=new THREE.CylinderGeometry(top,base,height,sides,1),geometry=indexed.toNonIndexed(),position=geometry.getAttribute('position'),normal=geometry.getAttribute('normal'),p:number[]=[];
  indexed.dispose();
  if (sides===4) geometry.rotateY(Math.PI/4);
  geometry.computeVertexNormals();
  for(let i=0;i<position.count;i++)p.push(u+position.getX(i),y+position.getY(i),v+position.getZ(i));
  batch.geometry(f,role,p,normal.array,color);geometry.dispose();
}
function inside(points:number[][],u:number,v:number):boolean {
  let result=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++) {const a=points[i],b=points[j];if((a[1]>v)!==(b[1]>v)&&u<(b[0]-a[0])*(v-a[1])/(b[1]-a[1])+a[0])result=!result;}
  return result;
}
function towerFoot(row:EvidenceLandmark,desiredU:number,size:number):{u:number;v:number;width:number}|null {
  const points=outline(row),w=row.frame.width,d=row.frame.depth;
  for(const scale of [1,.85,.7]){
    const s=size*scale;
    for(let depth=s/2+.25;depth<Math.min(d*.45,16);depth+=.5) for(const shift of [0,-.5,.5,-1,1,-2,2]) {
      const u=Math.max(s/2+.2,Math.min(w-s/2-.2,desiredU+shift)),v=-depth;
      if([-1,1].every(a=>[-1,1].every(b=>inside(points,u+a*s/2,v+b*s/2))))return{u,v,width:s};
    }
  }
  return null;
}
function cross(batch:Batch,f:Frame,u:number,top:number,v:number,size:number):void {
  batch.box(f,'metal',u,top-size*.45,v,.08,size*.9,.08,'#888b81');
  batch.box(f,'metal',u,top-size*.36,v,size*.46,.07,.08,'#888b81');
}
/** WEB.175 and WEB.178 identify the oculi, rose and dressed granite.
 * Tracery is a radial interpretation, not a copy of any historic glass. */
function roundLight(batch: Batch, f: Frame, u: number, y: number, v: number, r: number, rose = false): void {
  const point = (angle: number, radius: number, offset: number) =>
    [u + Math.cos(angle)*radius, y + Math.sin(angle)*radius, v + offset];
  const n = batch.level === 2 ? 16 : rose ? 48 : 24;
  const rim = rose ? .19 : .095;
  batch.polygon(f, 'glass', Array.from({length:n}, (_,i) => point(i*2*Math.PI/n, r, 0)), GLASS);
  for (let i = 0; i < n; i++) {
    const a = i*2*Math.PI/n, b = (i+1)*2*Math.PI/n;
    batch.polygon(f, 'trim', [point(a,r,.10),point(a,r+rim,.10),point(b,r+rim,.10),point(b,r,.10)], CUT_STONE);
    if (batch.level === 2) continue;
    batch.polygon(f, 'trim', [point(a,r,0),point(a,r,.10),point(b,r,.10),point(b,r,0)], CUT_STONE);
    batch.polygon(f, 'trim', [point(a,r+rim,.10),point(a,r+rim,-v),point(b,r+rim,-v),point(b,r+rim,.10)], CUT_STONE);
    if (rose) for (const radius of [.22,.81]) {
      const inner = radius*r;
      batch.polygon(f, 'metal', [point(a,inner,.055),point(a,inner+.054,.055),point(b,inner+.054,.055),point(b,inner,.055)], DARK);
    }
  }
  if (!rose || batch.level === 2) return;
  for (let i = 0; i < 12; i++) {
    const a = i*Math.PI/6;
    batch.polygon(f, 'metal', [point(a-.075,r*.22,.065),point(a-.019,r,.065),point(a+.019,r,.065),point(a+.075,r*.22,.065)], DARK);
    if (batch.level) continue;
    // Curved lead cames divide the outer petals into pairs of cusps.
    for (const sign of [-1,1]) {
      const mid = a + Math.PI/12;
      const petal = (t: number, offset: number) => point(mid + sign*.21*Math.sin(t*Math.PI) + offset, r*(.24+.55*t), .048);
      for (let j = 0; j < 6; j++) {
        batch.polygon(f,'metal',[petal(j/6,-.016),petal((j+1)/6,-.016),petal((j+1)/6,.016),petal(j/6,.016)],DARK);
      }
    }
  }
}

function belfry(batch:Batch,row:EvidenceLandmark,foot:{u:number;v:number;width:number},bottom:number,top:number):void {
  const f=frame(row),s=foot.width;
  batch.box(f,'stone',foot.u,(row.floor+bottom)/2,foot.v,s,bottom-row.floor,s,STONE);
  batch.box(f,'stone',foot.u,(bottom+top)/2,foot.v,s*.86,top-bottom,s*.86,STONE);
  batch.box(f,'trim',foot.u,bottom,foot.v,s+.28,.22,s+.28,CUT_STONE);
  batch.box(f,'trim',foot.u,top,foot.v,s+.32,.22,s+.32,CUT_STONE);
  for(let i=0;i<4;i++) {
    const angle=i*Math.PI/2,t=[Math.cos(angle),Math.sin(angle)],n=[-Math.sin(angle),Math.cos(angle)];
    const start=[foot.u-t[0]*s*.43+n[0]*s*.43,foot.v-t[1]*s*.43+n[1]*s*.43];
    const face:Frame={...f,start:[f.start[0]+f.tangent[0]*start[0]+f.outward[0]*start[1],f.start[1]+f.tangent[1]*start[0]+f.outward[1]*start[1]],tangent:[f.tangent[0]*t[0]+f.outward[0]*t[1],f.tangent[1]*t[0]+f.outward[1]*t[1]],outward:[f.tangent[0]*n[0]+f.outward[0]*n[1],f.tangent[1]*n[0]+f.outward[1]*n[1]]};
    const u = s*.43, radius = s*.21;
    const spring = top-.37-radius;
    arch(batch,face,u,bottom+.38,2*radius,top-bottom-.75,0,CUT_STONE,true);
    if (row.signature === 'sacred-heart') roundLight(batch, face, u, bottom-.76, s*.07+.08, .44);
    if (batch.level === 2) continue;
    for (const sign of [-1,1]) {
      const x = u+sign*(radius+.18);
      const shaftHeight = spring-bottom-.4;
      cylinder(batch,face,'trim',x,spring-shaftHeight/2,.17,.135,.115,shaftHeight,CUT_STONE,8);
      batch.box(face,'trim',x,spring,.17,.39,.16,.40,CUT_STONE);
      batch.box(face,'trim',x,bottom+.34,.17,.36,.18,.36,CUT_STONE);
    }
    for (let y = bottom+.54; y < top-.4; y+=batch.level ? .25 : .14) {
      const width = 2*Math.sqrt(Math.max(0, radius*radius - Math.max(0, y-spring)**2));
      batch.box(face,'metal',u,y,.20,width,.068,.115,DARK);
    }
  }
}

function churchOpenings(batch:Batch,row:EvidenceLandmark,customFront=false):void {
  for(const f of row.frames) {
    if(f.width<4)continue;
    if(customFront&&f.outward[0]*row.frame.outward[0]+f.outward[1]*row.frame.outward[1]>.7)continue;
    const count=Math.max(1,Math.floor(f.width/4.8)),height=Math.max(2,Math.min(4.8,row.eave-row.floor-2.5));
    for(let i=0;i<count;i++)arch(batch,facade(row,f),(i+.5)*f.width/count,row.floor+1.55,Math.min(1.6,f.width/count*.43),height);
    if(batch.level<2)for(let i=1;i<count;i++)batch.box(facade(row,f),'stone',i*f.width/count,row.floor+(row.eave-row.floor)*.45,.24,.42,(row.eave-row.floor)*.9,.62,STONE);
  }
}
function portal(batch:Batch,f:Frame,u:number,bottom:number,width:number,height:number,v:number):void {
  arch(batch,f,u,bottom,width,height,v);
  const doors=Math.min(2.65,height-width/2-.08);
  batch.box(f,'door',u,bottom+doors/2,v+.28,width-.14,doors,.09,'#554d3e');
  batch.box(f,'metal',u,bottom+doors/2,v+.34,.055,doors,.04,'#888675');
  if(batch.level<2)for(const sign of [-1,1]){
    batch.box(f,'trim',u+sign*width*.255,bottom+doors*.48,v+.335,width*.33,doors*.72,.025,'#655b48');
    batch.box(f,'metal',u+sign*.13,bottom+1.1,v+.37,.035,.18,.03,'#b7b097');
  }
}
function quoins(batch:Batch,f:Frame,u:number,v:number,width:number,bottom:number,top:number):void {
  for(let y=bottom+.25,i=0;y<top-.12;y+=.64,i++)for(const sign of [-1,1])batch.box(f,'trim',u+sign*(width/2-.13),y,v+.1,i%2?.40:.58,.25,.22,CUT_STONE);
}
/** Authored entrance landings fitted to the retained LOD 0 ground triangles
 * in tiles -11_-4 and -10_-2, release 37fbef34bc2a. Rises are the approximate
 * vertical differences at the foot of each run. No surveyed path is implied. */
function stoop(batch: Batch, f: Frame, row: EvidenceLandmark, u: number, sill: number,
  width: number, landing: number, rise: number, existingLanding = false): void {
  const steps = Math.ceil(rise/.18), tread = .34, step = rise/steps;
  const slab = (v: number, depth: number, y: number) => {
    batch.box(f, 'foundation', u, (row.base+y)/2, v, width, y-row.base, depth, '#817f73');
    if (batch.level < 2) batch.box(f, 'trim', u, y-.018, v+depth/2, width+.015, .039, .072, CUT_STONE);
  };
  if (!existingLanding) slab(landing/2, landing, sill);
  for (let i = 1; i < steps; i++) slab(landing+(i-.5)*tread, tread, sill-i*step);
  if (batch.level === 2) return;
  const run = (steps-1)*tread;
  for (const sign of [-1,1]) {
    const x = u+sign*(width/2-.17);
    for (const i of [0,steps-1]) {
      const y = sill-i*step;
      batch.box(f,'metal',x,y+.44,landing-.13+tread*i,.045,.9,.045,DARK);
    }
    // Keep the handrail aligned to the stair pitch, including the underside.
    const begin = landing-.13, end = begin+run;
    const rail = (v: number, y: number) => [[x-.025,y-.026,v],[x+.025,y-.026,v],[x+.025,y+.026,v],[x-.025,y+.026,v]];
    const a = rail(begin,sill+.91), b = rail(end,sill+.91-(steps-1)*step);
    for(let i=0;i<4;i++) batch.polygon(f,'metal',[a[i],a[(i+1)%4],b[(i+1)%4],b[i]],DARK);
    batch.polygon(f,'metal',a.reverse(),DARK);
    batch.polygon(f,'metal',b,DARK);
  }
}

/** MACRIS WEB.175, https://mhc-macris.net/Documents/WEB/PDFs/WEB_175.pdf
 * Use the shallow front returns of the measured plan, including the different
 * side bay widths. Do not impose a symmetrical grid over the projecting tower. */
function sacredHeart(batch: Batch, row: EvidenceLandmark): void {
  shell(batch,row,'stone',STONE);
  roof(batch,row,true);
  churchOpenings(batch,row,true);
  const f=frame(row), front=row.frames.find(x=>x.front)!;
  const projections = row.frames.filter(side => side.outward[0]*f.outward[0]+side.outward[1]*f.outward[1] > .92)
    .map(side => {
      const x = side.start[0]+side.tangent[0]*side.width/2-f.start[0];
      const z = side.start[1]+side.tangent[1]*side.width/2-f.start[1];
      return { side, u: x*f.tangent[0]+z*f.tangent[1], v: x*f.outward[0]+z*f.outward[1] };
    }).filter(p => p.v > -2.5).sort((a,b) => a.u-b.u);
  const center = projections.find(p=>p.side===front)!;
  const s = front.width-.34, u = center.u, face = center.v+.22;
  const central = {u,v:face-s/2,width:s};
  const belfryTop=row.peak-6.43, belfryBase=belfryTop-3.3;
  belfry(batch,row,central,belfryBase,belfryTop);
  cylinder(batch,f,'roof',u,(belfryTop+row.peak-.55)/2,central.v,s*.56,.025,row.peak-.55-belfryTop,SLATE,8);
  cross(batch,f,u,row.peak,central.v,.9);
  portal(batch,f,u,row.floor+.12,2.65,4.25,face);
  stoop(batch,f,row,u,row.floor+.10,4.28,1.68,.72);
  for(const sign of [-1,1])arch(batch,f,u+sign*1.12,row.floor+5.05,1.35,2.95,face);
  arch(batch,f,u,row.floor+8.8,1.75,2.52,face);
  quoins(batch,f,u,face,s,row.floor,belfryBase);
  for(const y of [row.floor+4.5,row.floor+8.25])batch.box(f,'trim',u,y,face+.1,s+.15,.16,.26,CUT_STONE);

  for (const [i,p] of projections.entries()) {
    if (p === center) continue;
    if (i > 0 && i < projections.length-1) {
      const bay = facade(row,p.side);
      portal(batch,bay,p.side.width/2,row.floor+.12,1.9,3.65,.04);
      stoop(batch,bay,row,p.side.width/2,row.floor+.10,2.58,1.16,i===1?.56:.67);
      arch(batch,bay,p.side.width/2,row.floor+4.2,1.35,3.6,.04);
      batch.box(bay,'trim',p.side.width/2,row.floor+3.98,.125,p.side.width,.16,.26,CUT_STONE);
      // An interrupted pediment wraps the gabled wall between the three
      // towers. Sample the actual roof pitch so no daylight opens below it.
      const steps = batch.level === 2 ? 5 : 12;
      const profile = (k: number, offset: number, v: number) => {
        const t = k/steps, x = p.u+(t-.5)*p.side.width;
        const roofY = row.eave + (row.ridge-row.eave)*(1-Math.abs(2*x/row.frame.width-1));
        return [t*p.side.width, roofY+.33+.26*Math.cos(t*2*Math.PI)+offset, v];
      };
      for (let j=0;j<steps;j++) {
        batch.polygon(bay,'stone',[profile(j,-.73,.025),profile(j+1,-.73,.025),profile(j+1,0,.025),profile(j,0,.025)],STONE);
        batch.polygon(bay,'stone',[profile(j,0,-.26),profile(j+1,0,-.26),profile(j+1,-.73,-.26),profile(j,-.73,-.26)],STONE);
        batch.polygon(bay,'trim',[profile(j,-.12,.16),profile(j+1,-.12,.16),profile(j+1,.07,.16),profile(j,.07,.16)],CUT_STONE);
        batch.polygon(bay,'trim',[profile(j,.07,.16),profile(j+1,.07,.16),profile(j+1,.07,-.30),profile(j,.07,-.30)],CUT_STONE);
      }
      continue;
    }
    const width = p.side.width-.34, depth = p.v+.20-width/2;
    const top = row.eave + (row.ridge-row.eave)*.58;
    batch.box(f,'stone',p.u,(row.floor+top)/2,depth,width,top-row.floor,width,STONE);
    quoins(batch,f,p.u,p.v+.20,width,row.floor,top);
    batch.box(f,'trim',p.u,top,depth,width+.26,.22,width+.26,CUT_STONE);
    // Concave bell hips, unlike the tall pre 1928 turrets. Rotate four
    // sided rings by 45 degrees so the cap sits square to the walls.
    const profile = batch.level===2 ? [[.10,1.10],[1,.59],[2.25,.08]]
      : [[.10,1.10],[.24,1.11],[.36,.94],[.65,.75],[1.1,.57],[1.83,.38],[2.17,.14],[2.25,.08]];
    for (let j=1;j<profile.length;j++) {
      const [y0,r0]=profile[j-1], [y1,r1]=profile[j];
      cylinder(batch,f,'metal',p.u,top+(y0+y1)/2,depth,width*r0/Math.SQRT2,width*r1/Math.SQRT2,y1-y0,COPPER,4);
    }
    cross(batch,f,p.u,top+2.70,depth,.55);
  }
}

/** MACRIS WEB.178, https://mhc-macris.net/Documents/WEB/PDFs/WEB_178.pdf
 * A pointed arch, double doors and a 1919 rose. Glass is ahead of both the
 * eave cornice and the granite gable so its lower half stays visible. */
function firstBaptist(batch: Batch,row: EvidenceLandmark): void {
  shell(batch,row,'stone',STONE);
  roof(batch,row,true);
  churchOpenings(batch,row,true);
  const f=frame(row), w=row.frame.width, floor=row.floor;
  const foot=towerFoot(row,w*.84,Math.min(4.1,w*.26));
  if (foot) {
    const top=row.peak-4.4;
    foot.v = .16-foot.width/2;
    belfry(batch,row,foot,top-2.5,top);
    cylinder(batch,f,'roof',foot.u,(top+row.peak-.55)/2,foot.v,foot.width*.62,.025,row.peak-.55-top,SLATE,8);
    cross(batch,f,foot.u,row.peak,foot.v,.8);
    for (const sign of [-1,1]) {
      const x = foot.u+sign*(foot.width/2-.12);
      batch.box(f,'stone',x,(floor+top-2.5)/2,.29,.49,top-2.5-floor,.6,STONE);
      for (const y of [floor+.58, floor+4.4, row.eave+.76, top-2.63]) {
        batch.box(f,'trim',x,y,.29,.56,.16,.67,CUT_STONE);
      }
    }
    arch(batch,f,foot.u,floor+4.92,1.10,3.34,.18);
  }
  const u = w*.47, y = row.eave+.50, radius=Math.min(1.53,w*.095);
  roundLight(batch,f,u,y,.23,radius,true);
  // The retained terrain stands .43 to .53 m above the original floor datum
  // at the doorway. Raise only this threshold, leaving the source body fixed.
  const bottom = floor+.65, spring=bottom+3.11, r=1.44;
  batch.box(f,'foundation',u,(row.base+bottom)/2,.68,3.8,bottom-row.base,1.42,'#817f73');
  batch.box(f,'recess',u,bottom+1.555,.11,2*r,3.11,.13,DARK);
  const point = (angle: number, side: number, inset: number, v: number) =>
    [u+side*((2*r+inset)*Math.cos(angle)-r),spring+(2*r+inset)*Math.sin(angle),v];
  for (const sign of [-1,1]) {
    batch.box(f,'trim',u+sign*(r+.115),bottom+1.55,.155,.23,3.10,.35,CUT_STONE);
    batch.box(f,'trim',u+sign*(r+.115),spring,.17,.44,.15,.39,CUT_STONE);
    const steps = batch.level === 2 ? 5 : 12;
    for (let i=0;i<steps;i++) {
      const a=i*Math.PI/(3*steps), b=(i+1)*Math.PI/(3*steps);
      const glass = [[u,spring,.17],point(a,sign,0,.17),point(b,sign,0,.17)];
      const edge = [point(a,sign,0,.32),point(a,sign,.23,.32),point(b,sign,.23,.32),point(b,sign,0,.32)];
      if (i===steps-1) edge[2][0]=u;
      batch.polygon(f,'glass',sign===1?glass:glass.reverse(),GLASS);
      batch.polygon(f,'trim',sign===1?edge:edge.reverse(),CUT_STONE);
    }
    const x = u+sign*r*.49;
    batch.box(f,'door',x,bottom+1.49,.23,r*.96,2.96,.085,'#554d3e');
    if (batch.level === 0) {
      // Diagonal sheathing terminates inside each leaf, below the hinges.
      for (let j=0;j<12;j++) {
        const l = bottom+.16+j*.17, h = l+.77;
        const a = [x-sign*.645,l,.28], b = [x+sign*.645,h,.28];
        const strip = [a,b,[b[0],h+.016,.28],[a[0],l+.016,.28]];
        batch.polygon(f,'metal',sign===1?strip:strip.reverse(),DARK);
      }
    }
    if (batch.level === 2) continue;
    for (const y of [bottom+.43,bottom+2.48]) {
      batch.box(f,'metal',x+sign*.19,y,.302,.97,.059,.034,DARK);
      batch.box(f,'metal',x-sign*.25,y,.308,.08,.16,.035,DARK);
    }
    batch.box(f,'metal',u+sign*.17,bottom+1.12,.335,.04,.28,.06,CUT_STONE);
  }
  batch.box(f,'trim',u,spring-.03,.24,2*r,.14,.19,CUT_STONE);
  arch(batch,f,w*.18,floor+1.51,1.36,4.55);
}
/** Batch a real curtain wall as separate panes. Keeping pane boundaries apart
 * also gives the opening shader an opening per light rather than one room the
 * size of the building. Widths, finishes and the grid are design estimates. */
const MULLION = '#465357', FASCIA = '#90938c';
function glazedWall(batch: Batch, f: Frame, center: number, width: number, bottom: number,
  top: number, v: number, bays: number, floors: number): void {
  const left = center - width / 2, pitch = width / bays, h = (top - bottom) / floors;
  for (let i = 0; i <= bays; i++) {
    const u = left + i * pitch;
    batch.box(f, 'metal', u, (top + bottom) / 2, v, i % 3 === 0 ? .10 : .061, top - bottom, .18, MULLION);
    if (i === bays) continue;
    for (let j = 0; j < floors; j++) {
      const y = bottom + h * j;
      batch.polygon(f, 'glass', [[u+.026,y,v], [u+pitch-.026,y,v], [u+pitch-.026,y+h-.025,v], [u+.026,y+h-.025,v]], GLASS);
    }
  }
  for (let i = 0; i <= floors; i++) {
    batch.box(f, 'metal', center, bottom + h * i, v + .02, width, i > 0 && i < floors ? .34 : .12, .18, MULLION);
    if (i < floors && batch.level < 2) {
      batch.box(f, 'metal', center, bottom + h * (i + .74), v + .015, width, .06, .11, MULLION);
    }
  }
}

function glazedEntry(batch: Batch, f: Frame, u: number, floor: number, v: number, width: number): void {
  const h = 2.42;
  for (const side of [-1,1]) {
    const x = u + side * width / 4;
    batch.box(f, 'metal', x, floor+h/2, v, width/2-.015, h, .12, MULLION);
    batch.box(f, 'glass', x, floor+h/2+.055, v+.07, width/2-.16, h-.28, .03, GLASS);
    if (batch.level < 2) {
      batch.box(f, 'metal', x, floor+.105, v+.093, width/2-.11, .13, .025, FASCIA);
      batch.box(f, 'metal', u+side*.13, floor+1.12, v+.19, .035, .58, .04, FASCIA);
      for (const y of [.86,1.38]) batch.box(f, 'metal', u+side*.13, floor+y, v+.13, .035, .035, .12, FASCIA);
    }
  }
  batch.box(f, 'metal', u, floor+h, v, width+.18, .13, .21, MULLION);
}

function saintLouis(batch: Batch, row: EvidenceLandmark): void {
  // WEB.206 documents the 1971 brick replacement. The entrance arrangement is
  // inferred. Anchor it to the projecting wall, not the bounding box centre
  // which falls in the notch between the two wings of this cruciform plan.
  shell(batch,row,'brick','#997760');
  roof(batch,row,false);
  for (const side of row.frames) {
    const f = facade(row, side);
    if (!side.front) {
      if (side.width < 4) continue;
      const n = Math.max(1, Math.floor(side.width/3.65));
      for (let i = 0; i < n; i++) {
        glazedWall(batch, f, side.width*(i+.5)/n, 1.12, row.floor+1, row.eave-.86, .115, 2, 1);
      }
      continue;
    }
    const u = side.width/2;
    glazedWall(batch, f, u, 6.48, row.floor+.04, row.floor+3.02, .12, 6, 1);
    glazedEntry(batch, f, u, row.floor, .29, 2.16);
    stoop(batch, f, row, u, row.floor, 5.72, 1.76, .68);
    batch.box(f, 'roof', u, row.floor+3.19, .83, 7.12, .19, 1.98, '#686c64');
    batch.box(f, 'metal', u, row.floor+3.20, 1.83, 7.14, .24, .08, MULLION);
    cross(batch, f, u, row.eave-.35, .12, 1.77);
    for (const side of [-1,1]) {
      batch.box(f, 'metal', u+side*3.37, (row.base+row.floor+3.11)/2, 1.52, .115, row.floor+3.11-row.base, .115, MULLION);
      glazedWall(batch, f, u+side*5.55, 1.12, row.floor+1, row.eave-.86, .115, 2, 1);
    }
  }
}

function kellyLibrary(batch: Batch, row: EvidenceLandmark): void {
  // Oudens Ello Architecture, Webster Public Library (2018), project account
  // and plan. Preserve the construction era polygon including its 2.3 m step
  // and the return at the street corner. Member sizes and colours inferred.
  // https://www.oudens-ello.com/project/webster-public-library
  shell(batch, row, 'brick', '#975b48');
  roof(batch, row, false);
  const f = frame(row), floor = row.floor, top = row.eave, h = top-floor;
  const front = row.frames.find(side => side.front);
  if (!front) return;
  const porch = facade(row, front), span = front.width - 1.10, center = front.width/2;
  glazedWall(batch, porch, center, span, floor+.09, top-.32, .115, 16, 2);
  glazedEntry(batch, porch, center, floor, .30, span/8);
  // The soffit returns to the wall at the northern bay and spans the recessed
  // half of the green frontage. All columns terminate on the slab below.
  const depth = 2.29;
  stoop(batch, porch, row, center, floor, 7.36, depth+.155, .90, true);
  batch.box(porch, 'roof', center, top-.025, depth/2, span+.85, .33, depth+.24, SLATE);
  batch.box(porch, 'trim', center, top-.038, depth+.14, span+.85, .42, .10, FASCIA);
  batch.box(porch, 'trim', center, top-.20, depth/2, span+.72, .065, depth+.13, '#b38456');
  batch.box(porch, 'foundation', center, (floor+row.base)/2, depth/2, span+.72, floor-row.base, depth+.31, '#817f73');
  for (let i = 0; i <= 3; i++) {
    const u = center + (i-1.5)*span/3;
    batch.box(porch, 'metal', u, floor+h/2-.08, depth-.16, .22, h-.14, .22, FASCIA);
    if (batch.level < 2) {
      batch.box(porch, 'metal', u, floor+.12, depth-.16, .26, .23, .26, MULLION);
      if (i < 3) batch.box(porch, 'trim', u+span/6, top-.24, depth*.52, 1.05, .022, .13, '#d4c8ac');
    }
  }
  if (batch.level === 0) {
    for (let i = 1; i <= 13; i++) batch.box(porch, 'metal', center, top-.237, i*depth/14, span+.7, .011, .017, MULLION);
  }
  // Reading rooms turn the actual NW corner. Find both joined faces by
  // projected position rather than relying on the order of the outline.
  for (const side of row.frames) {
    if (side.front || side.width < 4) continue;
    const face = facade(row, side);
    const along = (side.start[0]-f.start[0])*f.tangent[0] + (side.start[1]-f.start[1])*f.tangent[1];
    const across = (side.start[0]-f.start[0])*f.outward[0] + (side.start[1]-f.start[1])*f.outward[1];
    const green = Math.abs(along) < .1 && Math.abs(across) < .1;
    const street = Math.abs(along) < .1 && across < -1;
    let start = 0;
    if (green || street) {
      const width = green ? side.width*.48 : side.width;
      const u = green ? width/2 : side.width-width/2;
      glazedWall(batch, face, u, width, floor+.18, top-.31, .34, 8, 2);
      for (const y of [floor+.12, floor+h/2, top-.11]) {
        batch.box(face, 'metal', u, y, .21, width+.27, y === floor+h/2 ? .32 : .20, .52, FASCIA);
      }
      batch.box(face, 'roof', u, top+.02, .32, width+.45, .18, .86, SLATE);
      batch.box(face, 'metal', green ? width : 0, floor+h/2, .17, .14, h, .35, MULLION);
      if (street) continue;
      // Solid corner post seals the gap where both projected wall faces end.
      batch.box(face, 'metal', -.13, floor+h/2, .14, .53, h, .55, MULLION);
      start = width;
    }
    const count = Math.max(1, Math.floor((side.width-start)/5.6));
    for (let i = 0; i < count; i++) {
      const u = start + (i+.5)*(side.width-start)/count;
      const width = Math.min(3.6, (side.width-start)/count*.68);
      for (let j = 0; j < 2; j++) glazedWall(batch, face, u, width, floor+j*h/2+.74, floor+(j+1)*h/2-.66, .10, 3, 1);
    }
  }
  // Clerestory centred inside the large uninterrupted roof plane, clear of
  // the porch. A dark curb, framed glass and a shallow coping cap its sides.
  const u = row.frame.width*.54, v = -row.frame.depth*.43;
  const rise = Math.min(2.28, row.peak-top-.30), w = 8.6, d = 6.25;
  batch.box(f,'metal',u,top+.28,v,w+.20,.26,d+.20,MULLION);
  batch.box(f,'glass',u,top+rise/2+.18,v,w,rise-.36,d,GLASS);
  batch.box(f,'roof',u,top+rise,v,w+.40,.18,d+.40,FASCIA);
  if (batch.level < 2) for (const sign of [-1,1]) {
    for (let i = 0; i <= 6; i++) batch.box(f, 'metal', u+(i/6-.5)*w, top+rise/2+.18, v+sign*d/2, .07, rise-.32, .12, MULLION);
    for (let i = 1; i < 4; i++) batch.box(f, 'metal', u+sign*w/2, top+rise/2+.18, v+(i/4-.5)*d, .12, rise-.32, .07, MULLION);
  }
}
export function buildEvidenceLandmarks(batch:Batch,rows:EvidenceLandmark[]):void {
  for(const row of rows) {
    if(!row.replaceBody)continue;
    if(row.signature==='sacred-heart')sacredHeart(batch,row);
    else if(row.signature==='first-baptist')firstBaptist(batch,row);
    else if(row.signature==='saint-louis')saintLouis(batch,row);
    else if(row.signature==='kelly-library')kellyLibrary(batch,row);
  }
}
