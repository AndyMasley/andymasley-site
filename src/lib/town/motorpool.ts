import * as THREE from 'three';

/**
 * Original, unbranded models on the authored fleet wheelbase. The two lofts
 * share station indices. A single instanced draw per finish can therefore
 * contain both a swept fastback and an upright long roof, with a saloon and
 * a touring wagon between. Coordinates in metres, negative Z is forward.
 */
type V = [number, number, number];
type Part = 'paint' | 'glass' | 'metal' | 'trim' | 'lamp' | 'wheel';
const top: V = [0, 1, 0], nose: V = [0, 0, -1], tail: V = [0, 0, 1];
function between(a: V, b: V, t: number): V {
  return [a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t, a[2] + (b[2]-a[2])*t];
}

// Quads share a normal across the diagonal. Winding follows the outward
// direction, including the mirrored side. No backface or transparency pass.
class Skin {
  readonly points: number[] = [];
  readonly rgb: number[] = [];
  readonly faces: number[] = [];
  private readonly tint = new THREE.Color();
  quad(out: V, a: V, b: V, c: V, d: V, color = 0xffffff, upper = color) {
    const i = this.points.length / 3;
    const x = c[0]-a[0], y = c[1]-a[1], z = c[2]-a[2];
    const u = d[0]-b[0], v = d[1]-b[1], w = d[2]-b[2];
    const direct = out[0]*(y*w-z*v) + out[1]*(z*u-x*w) + out[2]*(x*v-y*u) > 0;
    this.points.push(...a, ...b, ...c, ...d);
    if (direct) this.faces.push(i,i+1,i+2, i,i+2,i+3);
    else this.faces.push(i,i+2,i+1, i,i+3,i+2);
    this.tint.setHex(color).toArray(this.rgb, i*3); this.tint.toArray(this.rgb, i*3+3);
    this.tint.setHex(upper).toArray(this.rgb, i*3+6); this.tint.toArray(this.rgb, i*3+9);
  }
  box(x: number,y: number,z: number,w: number,h: number,d: number,color = 0xffffff) {
    const p = (i:number,j:number,k:number):V => [x+i*w/2,y+j*h/2,z+k*d/2];
    for (const s of [-1,1]) {
      this.quad([s,0,0],p(s,-1,-1),p(s,-1,1),p(s,1,1),p(s,1,-1),color);
      this.quad([0,s,0],p(-1,s,-1),p(1,s,-1),p(1,s,1),p(-1,s,1),color);
      this.quad([0,0,s],p(-1,-1,s),p(1,-1,s),p(1,1,s),p(-1,1,s),color);
    }
  }
  build() {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position',new THREE.Float32BufferAttribute(this.points,3));
    geom.setAttribute('color',new THREE.Float32BufferAttribute(this.rgb,3));
    geom.setIndex(this.faces);
    geom.computeVertexNormals();
    return geom;
  }
}

/** Round the highlight across individual body stamps while keeping the
 * arch returns and belt crease sharp. Bake into each of the two existing
 * normal streams once, before any fleet instances are made. */
function shapeReflections(geometry:THREE.BufferGeometry, part:Part) {
  if(part!=='paint' && part!=='glass' && part!=='wheel')return;
  const points=geometry.getAttribute('position'), normals=geometry.getAttribute('normal');
  const n=new THREE.Vector3();
  for (let i=0;i<normals.count;i++){
    const x=points.getX(i), y=points.getY(i), z=points.getZ(i);
    n.fromBufferAttribute(normals,i);
    if(part==='wheel'){
      // Radial tyre normals maintain the specular arc through each turn.
      const dy=y-.342, dz=Math.abs(z)-1.325, r=Math.hypot(dy,dz);
      if(r<.306 || Math.abs(n.x)>.98)continue;
      const s=Math.sqrt(1-n.x*n.x)/r;
      n.set(n.x,dy*s,Math.sign(z)*dz*s);
    }else if(part==='glass'){
      if (Math.abs(n.z)>.4) {
        n.x=.115*x;
        n.y+=.21*(y-1.19);
      } else if(Math.abs(n.x)>.6) {
        n.z+=.062*(z-.25);
        n.y+=.17*(y-1.2);
      }
    }else if(Math.abs(x)<.96){
      if(n.y>.63){
        n.x+=x*.103;
        n.z+=(z-.27)*.037;
      }else if(Math.abs(n.z)>.97){
        n.x+=x*.24;
        n.y+=.42*(y-.51);
      }else if(Math.abs(n.x)>.76){
        n.y+=.22*(y-.58);
        n.z+=.082*z;
      }
    }
    n.normalize();
    normals.setXYZ(i,n.x,n.y,n.z);
  }
}

function shells(wagon: boolean, far: boolean) {
  const paint = new Skin(), glass = new Skin(), metal = new Skin(), trim = new Skin(), lamp = new Skin(), wheel = new Skin();
  const rear = wagon ? 2.058 : 1.595, roofEnd = wagon ? 1.805 : .778;
  const roofStart = wagon ? -.47 : -.31, wind = -1.058;
  const crown = wagon ? 1.526 : 1.47;
  // Wheel openings are cut into the actual side panels. Leave a margin for
  // the lowest suspension height of .956 at the 342 mm axle.
  const stations = [-2.222,-2.186,-2.078,-1.88];
  const steps = far ? 6 : 12;
  for (const axle of [-1.325, 1.325]) {
    for (let i = 0; i <= steps; i++) stations.push(axle - .4*Math.cos(i*Math.PI/steps));
    if (axle < 0) stations.push(-.8,0,.8);
  }
  stations.push(1.88,2.078,2.186,2.222);
  const width = (z:number) => .927 + .022 * Math.exp(-((Math.abs(z)-1.33)**2)*10) - .187*Math.pow(Math.max(0,Math.abs(z)-1.88)/.342,2);
  for (const s of [-1,1]) {
    const side:V = [s,0,0];
    function section(z:number): V[] {
      const r = Math.abs(z)-1.325, arch = Math.abs(r) < .4001;
      const x = s*width(z), y = arch ? .346 + Math.sqrt(Math.max(0,.16-r*r)) : .235;
      const hood = z < wind ? (wind-z)*(wagon?.069:.121) : z > rear ? (z-rear)*.07 : 0;
      const shoulder = .945-hood, lid = shoulder + .057;
      const haunch = Math.exp(-Math.pow((z-1.3)*2.4,2));
      return [[x*.963,y,z],[x,y+.028,z],[x*(wagon?.994:.966)+s*.013*haunch,
        .8*shoulder+.2*(y+.028)-.044*(1-haunch)*(wagon?.34:1),z],
        [x,shoulder-.029,z],[x*.969,shoulder,z],[s*.852 * Math.min(1,width(z)/.9),lid-.018,z],[0,lid,z]];
    }
    for (let i = 1; i < stations.length; i++) {
      const z = stations[i-1], next = stations[i], a = section(z), b = section(next);
      for(let k=0;k<6;k++) {
        const normal:V = k>=4 ? top : side;
        if(k===0) {
          (far ? paint : trim).quad(normal,a[k],b[k],b[k+1],a[k+1],0x191c1f,0x303238);
        } else paint.quad(normal,a[k],b[k],b[k+1],a[k+1],k===1 ? 0x858990 : k===2 ? 0xc4c9ce : 0xffffff, k===1 ? 0xc0c5ca : 0xffffff);
      }
      const inside = (p:V):V => [s*.63,p[1],p[2]];
      trim.quad([0,-1,0],a[0],b[0],inside(b[0]),inside(a[0]),0x17191c);
      if (!far && Math.abs(Math.abs((z+next)/2)-1.325)<.4)
        trim.quad(side,[s*.632,.23,z],[s*.632,.23,next],inside(b[0]),inside(a[0]),0x17191d);
    }
    // Beltline and pillars wrap the side glass. A lower edge tint and an
    // upper sky tint help the window read even on a fully shaded street.
    const front: V = [s*.845,.981,wind], back: V = [s*.845,.981,rear];
    const first: V = [s*.693,crown-.039,roofStart], last: V = [s*.693,crown-.039,roofEnd];
    const edge = (u:number,v:number):V => between(between(front,back,u),between(first,last,u),v);
    const panel = (part:Skin,u:number,t:number,v:number,w:number,col:number,hi=col) =>
      (far && part===trim ? glass : part).quad(side,edge(u,v),edge(t,v),edge(t,w),edge(u,w),col,hi);
    const b = wagon ? .343 : .394, c = wagon ? .727 : .92;
    panel(paint,0,.031,0,1,0xffffff);
    panel(metal,.031,c,0,.037,0x9ba1a5);
    panel(trim,.031,c,.037,.071,0x151619);
    panel(glass,.031,b,.071,.96,0x939599,0xffffff);
    panel(trim,b,b+.052,.071,.96,0x15171c);
    panel(glass,b+.052,c,.071,.96,0x5d6770,0xc5d0dd);
    panel(trim,.031,c,.96,1,0x24282c);
    panel(paint,c,c+.034,0,1,0xffffff);
    panel(glass,c+.034,.964,0,1,0x596067,0xc2cfda);
    panel(paint,.964,1,0,1,0xffffff);
    const midroof = (roofStart+roofEnd)*.5;
    const roof = (t:number,z:number):V => [s*.693*t,crown-.039*t*t-.027*((z-midroof)/(roofStart-midroof))**2,z];
    const cross = [roofStart,midroof,roofEnd];
    for(let i=1;i<cross.length;i++) for(const [a,b] of [[0,.87],[.87,1]]) {
      const za = cross[i-1], zb = cross[i];
      // Return the outer edge to the same roof seam as the pillars.
      const p = (t:number,z:number):V => t===1 ? [s*.693,crown-.039,z] : roof(t,z);
      paint.quad(top,p(a,za),p(a,zb),p(b,zb),p(b,za));
    }
    for (const end of [-1,1]) {
      const frontEnd = end<0, near = frontEnd ? front : back, cap = frontEnd ? first : last;
      const rim = (t:number,f:number):V => {
        const low:V = [near[0]*t,1.006-.025*t,near[2]+end*.038*(1-t)];
        const high:V = [cap[0]*t,crown-.027-.012*t,cap[2]];
        return between(low,high,f);
      };
      const screen = (part:Skin,l:number,r:number,a:number,b:number,c:number,d=c) =>
        (far && part===trim ? glass : part).quad([0,.1,end],rim(l,a),rim(r,a),rim(r,b),rim(l,b),c,d);
      screen(paint,.938,1,0,1,0xffffff);
      screen(trim,.913,.938,0,1,0x17191b);
      screen(trim,0,.913,0,.05,0x202226);
      screen(glass,0,.913,.05,.946,frontEnd ? 0x9ca1aa : 0x59636d,0xf4f9ff);
      screen(trim,0,.913,.946,1,0x191b1f);
    }
    // Bumper returns and the deck taper into the ends of the broad panels.
    for(const end of [-1,1]) {
      const z = end*2.222, row=section(z);
      for(let i=0;i<5;i++) {
        const center = (p:V):V => [0,p[1],p[2]];
        (i===0 && !far ? trim : paint).quad([0,0,end],row[i],center(row[i]),center(row[i+1]),row[i+1],i===0 ? 0x242528 : 0xffffff);
      }
      paint.quad([0,0,end],row[5],[0,row[5][1],z],row[6],[s*.14,row[6][1]-.004,z]);
    }

    if(!far) {
      // Door seams and handles, mirror housings and a sill reveal.
      for (const z of [-.819,.157,.881]) {
        const x=s*(width(z)+.001);
        trim.quad(side,[x,.275,z],[x,.275,z+.009],[x,.921,z+.009],[x,.921,z],0x45464a);
      }
      trim.box(s*.912,.276,0,.063,.061,1.824,0x202329);
      // Recessed warm reflector and satin exhaust finisher in each corner.
      metal.box(s*.538,.308,2.246,.211,.067,.011,0x9ea09f);
      trim.box(s*.538,.31,2.253,.173,.044,.008,0x1a1c1d);
      // Stamped hood creases fade back toward the cowl.
      const ridge = (t:number,u:number):V => [s*(.62-.145*t+.055*u),.994-(wagon?.080:.140)*t-.001*u+(.009*(1-u)),wind-1.154*t];
      paint.quad(top, ridge(.09,0),ridge(.96,0),ridge(.96,1),ridge(.09,1),0xe5e7e9);
      for(const z of [-.031,.774]) {
        trim.box(s*width(z),.876,z,.018,.048,.207,0x343638);
        metal.box(s*(width(z)+.013),.882,z,.021,.024,.18,0xc1c6c8);
      }
      trim.box(s*.897,1.023,-.72,.166,.039,.058,0x1c1e20);
      paint.box(s*1.006,1.061,-.722,.185,.104,.142);
      glass.box(s*1.006,1.063,-.649,.16,.078,.009,0xc3c8d5);
      // Roof rails are flush on the fastback and raised on the long roof.
      const h=wagon ? .06 : .01;
      trim.box(s*.582,crown-.046+h,midroof,.041,h+.012,roofEnd-roofStart-.12,0x35373a);
      metal.box(s*.579,crown-.037+1.5*h,midroof,.027,.008,roofEnd-roofStart-.16,0x8c9193);
    }
    // Smoked light bezels with stepped LED ribbons wrapping the corners.
    for(const end of [-1,1]) {
      const band = (part:Skin,start:number,stop:number,y:number,rise:number,h:number,z:number,color:number) => {
        const pt = (x:number,d:number):V => [s*x,y+rise*(x-start)/(stop-start)+d,end*z];
        part.quad([0,0,end],pt(start,0),pt(stop,0),pt(stop,h),pt(start,h),color);
      };
      const back = end>0;
      const edge=back&&wagon?.515:.344;
      const rise=wagon?.006:.039;
      const high=back?(wagon?.59:.707):.63;
      band(trim,edge,.741,high,rise,back&&wagon?.312:.153,2.229,0x15171b);
      if(back) {
        band(lamp,edge+.014,.725,wagon?.831:.793,rise,.047,2.24,0xf23025);
        band(lamp,wagon?.667:.613,.725,wagon?.622:.743,.014,wagon?.21:.052,2.24,0xd82b15);
        band(lamp,edge+.075,wagon?.67:.64,wagon?.61:.721,wagon?.006:.018,.024,2.241,0xcb1521);
        band(metal,edge+.045,wagon?.634:.566,wagon?.746:.75,wagon?.005:.017,.026,2.237,0xd1c6ba);
        band(metal,.537,.705,.363,.008,.028,2.239,0xb1221f);
      } else {
        band(metal,.355,.728,.725,rise,.032,2.243,0xfff6db);
        band(metal,.697,.728,.663,.003,wagon?.057:.093,2.243,0xe99626);
        band(metal,.355,.385,.659,.003,.071,2.244,0xfff9e8);
        for(const x of [.429,.548]) band(metal,x-.04,x+.04,.659+(x-.42)*.1,0,.066,2.242,0xcbd7d8);
        band(trim,.425,.685,.354,.009,.077,2.24,0x111417);
        band(metal,.446,.613,.383,.004,.021,2.249,0xe1e7e5);
      }
      const y = back ? (wagon?.643:.781) : .686;
      const elbow = (u:number):V => [s*(.738+.178*u),y+.016*u,end*(2.234-.211*u+.125*u*(1-u))];
      for(const t of [0,.5]){
        const a=elbow(t),b=elbow(t+.5),h=back&&wagon?.223:.074;
        (back ? lamp : metal).quad([s,0,end],a,b,[b[0],b[1]+h*(.8-.4*t),b[2]],[a[0],a[1]+h*(1-.4*t),a[2]],back ? 0xc92d22 : 0xf5b14b);
      }
    }

    // Turned tyre shoulder, recessed alloy face, dark rotor and tapered spokes.
    for(const z of [-1.325,1.325]) {
      const pt=(x:number,r:number,t:number):V => [s*x,.342+r*Math.cos(t),z+r*Math.sin(t)];
      const loops=far?10:18;
      const ring=(x:number,r:number,w:number,q:number,col:number,col2=col) => {
        for(let j=0;j<loops;j++) {
          const a=j*Math.PI*2/loops,b=(j+1)*Math.PI*2/loops,t=(a+b)/2;
          wheel.quad([s*(r-q),Math.cos(t)*(w-x),Math.sin(t)*(w-x)],pt(x,r,a),pt(x,r,b),pt(w,q,b),pt(w,q,a),col,col2);
        }
      };
      ring(.709,.336,.898,.336,0x1a1c1d);
      ring(.898,.336,.926,.313,0x222427);
      ring(.926,.313,.928,.238,0x131517);
      ring(.928,.238,.929,.208,0xc0c4c6,0x686b72);
      ring(.925,.208,.925,.013,0x22242a);
      if(!far) {
        ring(.939,.061,.94,.004,0x85898d,0xe5e5e3);
        for(let j=0;j<10;j++){
          const a=j*Math.PI/5, rake=j%2?.13:-.13;
          wheel.quad(side,pt(.937,.056,a-.24),pt(.937,.056,a+.24),pt(.932,.222,a+.088+rake),pt(.932,.222,a-.088+rake),0x777c85,0xe4e9ef);
          wheel.quad(side,pt(.937,.056,a+.24),pt(.926,.056,a+.264),pt(.928,.222,a+.114+rake),pt(.932,.222,a+.088+rake),0x42474d,0x93989c);
        }
      }
    }
  }
  trim.box(0,.328,0,1.403,.202,4.33,0x181a1e);
  trim.box(0,.564,-2.231,.693,.36,.025,0x121415);
  // Stamped brightwork and enamel use only their visible faces. A
  // different rake at each end gives the two grille families a distinct
  // silhouette without spending triangles on the hidden inside faces.
  for(let j=0;j<6;j++) {
    const w=wagon ? .334 : .245+.015*j, y=.419+j*.057;
    metal.quad(nose,[-w,y,-2.257],[w,y,-2.257],[w,y+.012,-2.254],[-w,y+.012,-2.254],0x686f74,0xb8bfc3);
  }
  trim.box(0,.319,2.227,1.438,.12,.037,0x232528);
  metal.box(0,.823,2.237,.698,.024,.017,0xa5acb1);
  for(const side of [-1,1]) {
    trim.box(0,.604,side*2.247,.423,.182,.018,0x242629);
    metal.box(0,.604,side*2.259,.317,.153,.008,0xfffcea);
    const face=side>0 ? tail:nose, z=side*2.266;
    for(const x of [-.109,-.077,-.04,.026,.064,.104]) {
      metal.quad(face,[x-.008,.574,z],[x+.008,.574,z],[x+.008,.633,z],[x-.008,.633,z],0x96282b);
      metal.quad(face,[x-.008,.627,z],[x+.017,.627,z],[x+.017,.635,z],[x-.008,.635,z],0x96282b);
    }
    metal.quad(face,[-.124,.652,z],[.124,.652,z],[.124,.657,z],[-.124,.657,z],0x2d4056);
  }
  // Stop bar sits under the rear glass. Both the housing and luminous
  // insert move with the deck regardless of the order of the brake slots.
  trim.box(0,1.017,rear+.034,.452,.034,.038,0x1d2126);
  lamp.box(0,1.019,rear+.056,.395,.017,.007,0xff2818);
  return {paint,glass,metal,trim,lamp,wheel};
}

const cache = new Map<boolean,Map<Part,THREE.BufferGeometry>>();
/** Build each cut once. A tile owns its own buffers, so eviction of another
 * tile never deletes a resident VAO or reuploads the whole fleet. */
export function coachwork(part:Part,far=false): THREE.BufferGeometry {
  let variants=cache.get(far);
  if(!variants){
    variants=new Map();
    const lo=shells(false,far),hi=shells(true,far);
    for(const key of Object.keys(lo) as Part[]){
      const geometry=lo[key].build(), target=hi[key].build();
      shapeReflections(geometry,key);
      shapeReflections(target,key);
      if(key!=='wheel') {
        geometry.setAttribute('longRoof',target.getAttribute('position'));
        geometry.setAttribute('longNormal',target.getAttribute('normal'));
      }
      geometry.computeBoundingBox();
      target.computeBoundingBox();
      geometry.boundingBox!.union(target.boundingBox!);
      geometry.boundingSphere=geometry.boundingBox!.getBoundingSphere(new THREE.Sphere());
      variants.set(key,geometry);
      target.dispose();
    }
    cache.set(far,variants);
  }
  return variants.get(part)!.clone();
}

export function fleetPart(name:string):Part {
  if(/deep teal/.test(name))return 'paint';
  if(/glass/.test(name))return 'glass';
  if(/aluminum/.test(name))return 'metal';
  if(/tail lamps/.test(name))return 'lamp';
  if(/rubber/.test(name))return 'wheel';
  return 'trim';
}
