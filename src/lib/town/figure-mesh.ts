import * as THREE from 'three';

// Shapes follow the local Y axis. The walker looks along negative Z. Use
// irregular cross sections and garment seams in vertex color, so a sidewalk
// full of people does not need a texture atlas or a material per outfit.
type Section = [y:number, halfWidth:number, halfDepth:number, centerZ:number, color:number];
type Sculpt = (v: THREE.Vector3, side: number, front: number, level: number, color: THREE.Color) => void;

class Tailor {
  private xyz: number[] = [];
  private rgb: number[] = [];
  private faces: number[] = [];
  private point = new THREE.Vector3();
  private tint = new THREE.Color();

  loft(count: number, profile: Section[], sculpt?: Sculpt) {
    const start = this.xyz.length / 3;
    for (let ring = 0; ring < profile.length; ring++) {
      const [y, w, d, z, hex] = profile[ring];
      for (let i = 0; i < count; i++) {
        const a = (i / count) * 2 * Math.PI, side = Math.sin(a), front = Math.cos(a);
        this.point.set(w * side, y, z - d * front);
        this.tint.setHex(hex);
        sculpt?.(this.point, side, front, ring, this.tint);
        this.xyz.push(this.point.x, this.point.y, this.point.z);
        this.rgb.push(this.tint.r, this.tint.g, this.tint.b);
        const j = start + ring * count + i, k = start + ring * count + (i + 1) % count;
        if (ring) this.faces.push(j-count, j, k, j-count, k, k-count);
      }
    }
    const end = start + (profile.length - 1) * count;
    for (let i = 1; i < count - 1; i++) {
      this.faces.push(start, start+i, start+i+1, end, end+i+1, end+i);
    }
  }

  oval(x: number, y: number, z: number, w: number, h: number, d: number, color: number, angle = 0) {
    this.loft(6, [[y-h,w*.48,d*.5,z,color], [y,w,d,z,color], [y+h,w*.45,d*.45,z,color]],
      p => { p.y += angle * p.x; p.x += x; });
  }

  finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz,3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb,3));
    g.setIndex(this.faces);
    g.computeVertexNormals();
    return g;
  }
}

function shirt() {
  const g = new Tailor();
  // Side seams, hanging hem, lower folds, waist, chest and sloped shoulder.
  g.loft(14, [
    [-.244,.168,.119,.009,0x898a90],[-.234,.173,.125,.009,0xeeeeee],
    [-.213,.174,.124,.004,0xe6e6e6],[-.192,.169,.113,.003,0xbfc0c3],
    [-.161,.175,.121,.002,0xf9f9f9],[-.114,.155,.112,.001,0xdddddd],
    [-.066,.161,.116,0,0xf1f1f1],[.052,.185,.13,0,0xffffff],
    [.114,.196,.134,-.006,0xfafafa],[.179,.216,.108,.002,0xf5f5f6],
    [.209,.188,.097,.005,0xffffff],[.236,.103,.081,.004,0xf3f3f3],
    [.247,.082,.072,.004,0x929399],[.258,.081,.069,.004,0xcecfd0],
    [.261,.068,.065,.004,0xbbbdc1]
  ], (p,x,f,i,c) => {
    p.x *= 1 + .12*f*f;
    if (i < 6) p.y += .008*Math.sin(5*x + f + i*.35) - .011*Math.max(0,-f);
    if (i >= 11) p.y -= .031*Math.max(f,0);
    const fold = Math.sin(x*18+2.2*f+i*.33);
    if (i < 10) p.z -= .003*f*fold;
    c.multiplyScalar(1-.16*Math.abs(x)**8-.055*(1+fold));
  });
  return g.finish();
}

// Proximal end points up. A fuller muscle at the top, cloth drape, slight
// cuff and flattened ends give overlap at the elbow, knee and shoe collar.
function limb() {
  const g = new Tailor();
  g.loft(8, [
    [-.5,.48,.50,0,0x9a9a9c],[-.463,.728,.773,0,0xd0d1d2],
    [-.401,.773,.79,0,0xe2e3e4],[-.354,.726,.753,0,0xc1c2c4],
    [-.16,.794,.84,.05,0xe6e6e7],[.115,.964,1,.04,0xffffff],
    [.28,1,.987,0,0xf1f1f1],[.425,.881,.854,0,0xe8e9e9],
    [.5,.47,.466,0,0xc2c2c4]
  ]);
  return g.finish();
}

function head() {
  const g = new Tailor();
  // Jaw to crown. The occiput sits behind the neck while the chin,
  // cheekbones, orbital recesses, nose bridge and brow project forward.
  g.loft(14, [
    [-.113,.028,.039,-.051,0xb09c94],[-.098,.05,.068,-.03,0xe4cebf],
    [-.075,.066,.086,-.011,0xf5e3d9],[-.042,.075,.097,-.005,0xffedde],
    [-.01,.083,.099,-.003,0xfff7ea],[.009,.08,.095,0,0xe7d5c9],
    [.028,.083,.102,0,0xfff9f4],[.064,.081,.095,.006,0xf9eee8],
    [.096,.065,.075,.008,0xe6d9d3],[.114,.036,.046,.007,0xcac0bb]
  ], (p,x,f,i,c) => {
    if (f > 0) p.z -= .017*x*x*f;
    if (i===5 && f>.6) c.multiplyScalar(.77);
    if (i===4 && f>.6) p.z -= .005*Math.abs(x);
  });
  g.loft(6,[[-.042,.015,.013,-.097,0xb09383],[-.031,.016,.018,-.103,0xffeee5],
    [.003,.008,.009,-.096,0xeedbd1],[.022,.008,.007,-.093,0xf6efe8]]);
  for (const side of [-1,1]) {
    g.oval(.081*side,-.014,.002,.014,.028,.016,0xe2c3b8);
    g.oval(.033*side,.004,-.092,.013,.0045,.006,0x423d3b,side*.07);
    g.oval(.034*side,.019,-.096,.018,.0042,.004,0x685448,-side*.08);
  }
  g.oval(0,-.059,-.099,.021,.0039,.004,0x95615b);
  return g.finish();
}

function hair() {
  const g = new Tailor();
  // An asymmetrical hairline clears the temples and sweeps down the nape.
  g.loft(14, [
    [-.034,.079,.106,.01,0xaaa8a7],[.004,.089,.111,.01,0xededed],
    [.058,.094,.111,.008,0xffffff],[.098,.08,.087,.003,0xffffff],
    [.121,.053,.058,.002,0xf3f1ef],[.131,.024,.024,.003,0xe3e2e1]
  ], (p,x,f,i,c) => {
    const line = Math.max(0,f), t = i===0 ? 1 : i===1 ? .78 : i===2 ? .27 : 0;
    p.y += t*(.108*line**.55-.024*Math.max(0,-f)+.009*Math.sin(5*x+.3));
    p.x += Math.max(i-2,0)*.005;
    p.z += .003*Math.cos(14*x);
    c.multiplyScalar(.91+.09*Math.sin(15*x+.4*i));
  });
  return g.finish();
}

function sneaker() {
  const g = new Tailor();
  // The heel pivot is at the ankle. A rolled toe, midsole, upper, tongue,
  // lacing and heel patch stay in the same draw as the shoe.
  g.loft(10, [
    [.001,.052,.128,-.057,0x514e49],[.011,.056,.135,-.057,0x858582],
    [.014,.057,.136,-.057,0xfff9ee],[.027,.057,.135,-.057,0xd9d8d4],
    [.03,.056,.134,-.057,0x464853],[.054,.055,.125,-.054,0x656674],
    [.069,.052,.105,-.041,0x555965],[.093,.049,.077,-.016,0x55555d],
    [.119,.048,.061,-.002,0x38393f],[.128,.045,.056,0,0x939698]
  ], (p,x,f,i) => {
    p.y += .013*Math.max(0,f)**9;
    p.x *= 1+.26*f*f+.073*f;
    if(i>5) p.y -= .017*Math.max(0,f);
  });
  for(let i=0;i<3;i++) g.oval(0,.072+.008*i,-.132+.018*i,.032,.0025,.0035,0xb5b6b9);
  return g.finish();
}

// Tied hair, brims and accessories use this small secondary volume. Colors
// and transformations change per walker, geometry and material stay shared.
function detail() {
  const g = new Tailor();
  g.loft(8,[[-1,.47,.43,.1,0xb7b8bc],[-.59,.93,.84,.04,0xd8d9da],
    [.06,1,1,0,0xfafafa],[.67,.84,.92,0,0xffffff],[1,.49,.53,-.05,0xe4e5e6]]);
  return g.finish();
}

export function figureMeshes(): THREE.BufferGeometry[] {
  return [shirt(), limb(), head(), hair(), sneaker(), detail()];
}
