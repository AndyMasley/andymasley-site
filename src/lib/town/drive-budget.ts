import type { Object3D } from 'three';

// A few late frames while an intersection arrives are not a useful estimate of
// the sustained pixel cost. React to a slow majority, including while streaming.
export class DriveBudget {
  private n=0;
  private slow=0;
  private verySlow=0;
  private fast=0;
  private stable=0;
  private since=0;
  ceiling=1;
  ratio=1;

  reset(now:number, dpr:number, width:number, height:number):void {
    this.ceiling=Math.min(dpr,1.16,Math.sqrt(1550000/Math.max(1,width*height)));
    this.ratio=this.ceiling=Math.max(.72,this.ceiling);
    this.clear(now);
    this.stable=0;
  }
  private clear(now:number):void{
    this.n=this.fast=this.slow=this.verySlow=0;
    this.since=now;
  }
  sample(now:number, ms:number):number|undefined{
    if(!Number.isFinite(ms)||ms<=0||ms>350){this.clear(now);return;}
    this.n++;
    if(ms>24)this.slow++;
    if(ms>36)this.verySlow++;
    if(ms<19)this.fast++;
    if(this.n<12||now-this.since<850)return;
    let target=this.ratio;
    if(this.slow>this.n*.55){
      target=Math.max(.72,this.ratio*(this.verySlow>this.n*.5?.76:.88));
      this.stable=0;
    }else if(this.fast>this.n*.91){
      if(++this.stable>=7){target=Math.min(this.ceiling,this.ratio+.075);this.stable=0;}
    }else this.stable=0;
    this.clear(now);
    if(Math.abs(target-this.ratio)<.024)return;
    return this.ratio=target;
  }
}

// The sun is fixed in Webster. Reuse its depth map between reprojections and
// keep the light transform fixed for the *same* interval, including in turns.
export class StreetShadowCache {
  private x=Infinity;
  private z=Infinity;
  private time=-Infinity;
  invalidate():void {this.time=-Infinity;}
  refresh(x:number,z:number,now:number):boolean{
    if((x-this.x)**2+(z-this.z)**2<144 && now-this.time<1700)return false;
    this.x=x;this.z=z;this.time=now;
    return true;
  }
}

// Moving objects have their own contact shading. They can cross a street
// without leaving a silhouette baked into the pavement behind them.
export function staticSunPass(actors:readonly Object3D[],render:()=>void):void{
  const hidden:Object3D[]=[];
  for(const root of actors)root.traverseVisible(o=>{if(o.castShadow){hidden.push(o);o.castShadow=false;}});
  try{render();}finally{for(const o of hidden)o.castShadow=true;}
}
