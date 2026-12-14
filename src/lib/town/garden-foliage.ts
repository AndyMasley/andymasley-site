import * as THREE from 'three';
import type { Frame } from './crafted-frontages';

/** Compact opaque strips share the flagpole and bench draw. All positions
 * are inside the already checked plot. Plant type, form, flowers, colour and
 * leaf detail are illustrative. The existing registration is the authority. */
export type GardenBuffers = { positions: number[]; normals: number[]; colors: number[]; foliage: number[] };
type Plot = Frame & { min: number; max: number };
type Point = [x:number, y:number, z:number, nx:number, ny:number, nz:number, light:number];

export function plantGardenShrub(data: GardenBuffers, origin: THREE.Vector3, f: Plot, radius: number, seed: number, level: number) {
  const [tx, ty] = f.tangent, [nx, ny] = f.outward;
  const reflected = nx * ty - tx * ny < 0;
  const y = f.min - .048;
  const height = f.max - y + radius * (.89 + .16 * Math.sin(seed * 1.37));
  const green = new THREE.Color(['#588046','#798c48','#668349','#547344','#738444'][seed % 5]);
  const warm = seed % 2 === 1;
  const flower = new THREE.Color(warm ? '#e9dbb6' : '#bdc2dc');
  function emit(p: Point, tint: THREE.Color) {
    const [u,h,v,a,b,c,light] = p;
    data.positions.push(f.start[0]+tx*u+nx*v-origin.x, y+h-origin.y, -(f.start[1]+ty*u+ny*v)-origin.z);
    const inv = 1 / Math.hypot(a,b,c);
    data.normals.push((tx*a+nx*c)*inv,b*inv,-(ty*a+ny*c)*inv);
    data.colors.push(tint.r*light,tint.g*light,tint.b*light);
    data.foliage.push(tint === flower ? 135 : 255);
  }
  function triangle(a:Point, b:Point, c:Point, tint = green) {
    emit(a,tint); emit(reflected ? c : b,tint); emit(reflected ? b : c,tint);
  }
  // One continuous, irregular crown. The darker lower skirts enter the
  // ground. Shared rings carry continuous normals and colours across seams.
  const sides = level ? 6 : 9;
  const rings: Point[][] = [];
  const shoulder = .45 + .10 * Math.sin(seed * 1.9);
  const drift = .09 * Math.cos(seed * 2.2);
  const rotation = seed * 2.39996;
  for (let j=0;j<4;j++) {
    const ring: Point[] = [];
    const h = [0, shoulder * .68, shoulder + .19, .88][j];
    for (let i=0;i<sides;i++) {
      const a = rotation + Math.PI * 2 * i / sides + .135*j;
      const ripple = .68*Math.cos(3*a + seed + h) + .32*Math.sin(5*a + seed*.74 - h);
      const r = radius * [.71,.80,.68,.38][j] * (.965 + .125*ripple);
      const rise = j === 0 ? 0 : (h + .108*ripple)*height;
      const light = [.16,.43,.77,1.04][j] * (1 + .22*ripple);
      ring.push([Math.cos(a)*r+radius*drift*h,rise,Math.sin(a)*r,
        Math.cos(a),[-.35,.02,.63,1.53][j]+ripple*.15,Math.sin(a),light]);
    }
    rings.push(ring);
  }
  const peak:Point = [radius * drift, height, 0, .07,1,.1,1.12];
  for (let i=0;i<sides;i++) {
    const next = (i + 1) % sides;
    for (let j=0;j<3;j++) {
      const p=rings[j], q=rings[j+1];
      triangle(p[i],q[i],q[next]); triangle(p[i],q[next],p[next]);
    }
    triangle(rings[3][i],peak,rings[3][next]);
  }

  if (!level) {
    // Folded leaves open in fans. Each fan emerges from an existing crown
    // vertex and carries a dim base, asymmetric crease and sunlit tip.
    for (let i=0;i<sides;i++) for (let j=1;j<=3;j++) {
      const [x,h,z,c,,s] = rings[j][i];
      const angle = i*2.17+j*1.46+seed;
      const w = radius*(.068+.015*Math.cos(angle));
      const fan = radius*.14*Math.sin(angle);
      const lift = radius*(.13 + .098*Math.cos(angle*.75));
      const forward = Math.min(radius*.19, Math.max(.04*radius, radius*.96-Math.hypot(x,z)));
      const light = .57 + j*.18 + .16*Math.sin(angle);
      const fold = w * .34;
      const node = (t:number,side:number,k:number):Point => {
        const across = -side*.34*forward, out = side*.34*fan-lift;
        return [
          x+c*forward*t-s*(t*fan+side*w), h+t*lift+(side ? fold : 0), z+s*forward*t+c*(t*fan+side*w),
          c*out-s*across, forward, s*out+c*across,light*k
        ];
      };
      const base = node(0,0,.44), tip = node(1,0,1.2);
      triangle(base,node(.54,1,.88),tip); triangle(base,tip,node(.47,-1,.73));
    }
  }

  if (seed % 4 !== 1 && seed % 4 !== 2) return;
  // Offset small domes of uneven petals instead of one pointed pyramid.
  const heads = level ? 2 : 3, petals = level ? 4 : 7;
  for(let j=0;j<heads;j++) {
    const i = (seed + Math.floor(j*sides/heads)) % sides;
    const [x,h,z,c,,s] = rings[j===1?3:2][i];
    const r = radius * (.13 + .026*Math.sin(seed*4.7 + j));
    const high:Point = [x+c*r*.23,h+r*1.47,z+s*r*.23,.12,1,.09,1.06];
    const low:Point = [x-c*r*.28,h-r*.39,z-s*r*.28,c,-.7,s,.40];
    const petal = (k:number):Point => {
      const a=k*2*Math.PI/petals + rotation;
      const u=Math.cos(a),v=Math.sin(a),t=.88+.12*Math.sin(3*a+seed);
      return [x+t*r*u,h+r*(.69+.2*Math.cos(3*a)),z+t*r*v,u,.36,v,.60+.28*t];
    };
    for (let k=0;k<petals;k++) {
      const p=petal(k), q=petal((k+1)%petals);
      triangle(p,high,q,flower); triangle(p,q,low,flower);
    }
  }
}

/** A single byte distinguishes flowering heads, green leaves and the
 * furniture. The two filtered relief fields are stationary in tile space. */
export function gardenMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.82});
  material.customProgramCacheKey = () => 'webster-civic-leaf-v1';
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float townGardenLeaf;\nvarying vec4 vGarden;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvGarden=vec4(position,townGardenLeaf);');
    shader.fragmentShader = `
varying vec4 vGarden;
float gardenSeed(vec2 p){
  vec3 s=fract(p.xyx*vec3(.1031,.0973,.1030));
  s+=dot(s,s.yzx+33.33);
  return fract((s.x+s.y)*s.z);
}
float gardenClump(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(gardenSeed(i),gardenSeed(i+vec2(1.,0.)),f.x),
    mix(gardenSeed(i+vec2(0.,1.)),gardenSeed(i+vec2(1.)),f.x),f.y);
}
` + shader.fragmentShader.replace('#include <color_fragment>', `
#include <color_fragment>
float gardenPixel=max(length(dFdx(vGarden.xyz)),length(dFdy(vGarden.xyz)));
float gardenRelief=0.;
if(vGarden.w>.25){
  vec2 gardenUV=vGarden.xz+vec2(.62,-.78)*vGarden.y;
  float gardenMass=(gardenClump(gardenUV*6.4)-.5)*(1.-smoothstep(.046,.19,gardenPixel));
  vec2 spray=vec2(vGarden.x+.8*vGarden.z,vGarden.y-.56*vGarden.z)*vec2(27.,38.);
  float gardenEdge=(smoothstep(.23,.72,gardenClump(spray+2.5*gardenMass))-.5)*(1.-smoothstep(.009,.053,gardenPixel));
  float gardenShade=.76*gardenMass+.61*gardenEdge;
  diffuseColor.rgb*=1.+gardenShade*mix(.54,1.,vGarden.w);
  gardenRelief=.032*gardenMass+.009*gardenEdge;
}
`).replace('#include <normal_fragment_maps>', `
#include <normal_fragment_maps>
vec3 gardenDx=dFdx(-vViewPosition), gardenDy=dFdy(-vViewPosition);
vec3 gardenS=cross(gardenDy,normal), gardenT=cross(normal,gardenDx);
float gardenDet=dot(gardenDx,gardenS);
vec2 gardenSlope=vec2(dFdx(gardenRelief),dFdy(gardenRelief));
if(abs(gardenDet)>1e-10 && vGarden.w>.25)
  normal=normalize(abs(gardenDet)*normal-sign(gardenDet)*(gardenSlope.x*gardenS+gardenSlope.y*gardenT));
`);
  };
  return material;
}

