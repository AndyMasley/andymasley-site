import * as THREE from 'three';
import { twilight, wetness, rainfall } from './weather';

/**
 * Desktop Automatic draws the street exactly once. One fullscreen triangle
 * resolves the unmultisampled HDR buffer, including the light in the sky.
 * Depth is sampled in this same pass. There is no depth prepass, history,
 * normal buffer, mip chain, blur target or extra draw of the town.
 */
export const DRIVE_LENS_FRAGMENT = /* glsl */ `
uniform sampler2D radiance;
uniform sampler2D sceneDepth;
uniform vec2 pixel;
uniform vec2 clip;
uniform vec2 sunUV;
uniform float sunWeight;
uniform float focalPixels;
uniform float detail;
uniform float evening;
uniform float shower;
uniform float damp;
varying vec2 imagePoint;

vec3 source(vec2 uv) {
  vec3 v = texture2D(radiance,uv).rgb;
  // An overbright material can otherwise contaminate all its neighbours.
  return all(greaterThanEqual(v,vec3(0.0))) ? min(v,vec3(24.0)) : vec3(0.0);
}
float value(vec3 c) { return dot(c,vec3(.2126,.7152,.0722)); }
// Estimate contrast under a soft shoulder. A single reflected sun pixel
// must not choose the entire edge direction or bleach a darker neighbour.
float printValue(vec3 c) {
  float y=value(c);
  return y/(.225+y);
}
vec3 compressed(vec3 c) { return c/(1.+value(c)); }
vec3 expandPrint(vec3 c) { return c/max(.04,1.-value(c)); }
float distanceAt(vec2 uv) {
  float d = texture2D(sceneDepth,uv).r;
  return clip.x / max(1.e-7,(1.0-d)+d*clip.y);
}

// Opposite directions on a plane have exactly opposite slopes in inverse
// depth. Their sum cancels on the highway, even looking along the ground.
// Only a concavity removes ambient light. Reject discontinuities beyond
// the local radius so a foreground car cannot shadow a distant wall.
float horizonPair(vec2 delta, float radius, float z) {
  float a = distanceAt(imagePoint + delta);
  float b = distanceAt(imagePoint - delta);
  vec2 heights = z - vec2(a,b);
  vec2 slopes = heights * z / (max(vec2(.08),vec2(a,b))*radius);
  vec2 s = slopes * inversesqrt(1.0 + slopes*slopes);
  float reach = max(.34,2.4*radius);
  float nearest = min(abs(heights.x),abs(heights.y));
  float blocker = max(heights.x,heights.y);
  return max(0.0,.5*(s.x+s.y)-.045) * (1.0-smoothstep(reach*.4,reach,blocker))
    * (1.0-smoothstep(.30,1.20,nearest));
}
float contact(float z) {
  if (z > 105.0) return 1.0;
  float metresPerPixel = z / focalPixels;
  float r = clamp(.32/metresPerPixel,2.0,14.0);
  vec2 d = pixel*r;
  float outer = r*metresPerPixel;
  float ao = horizonPair(vec2(d.x,0.),outer,z) + horizonPair(vec2(0.,d.y),outer,z);
  vec2 small = pixel*max(1.,r*.27);
  float inner = max(1.,r*.27)*1.414214*metresPerPixel;
  ao += horizonPair(small,inner,z) + horizonPair(vec2(small.x,-small.y),inner,z);
  if (detail > .5) {
    ao += .62*horizonPair(d*.67,outer*.94752,z);
    ao += .62*horizonPair(vec2(d.x,-d.y)*.67,outer*.94752,z);
  }
  return 1.0-min(.49,ao*mix(.32,.265,detail))*(1.-smoothstep(45.,105.,z));
}

float skyAt(vec2 uv) {
  return smoothstep(.99980,.99998,texture2D(sceneDepth,uv).r);
}
vec3 sunlight(vec2 uv) {
  if (sunWeight <= 0.0) return vec3(0.);
  vec2 diff = (uv-sunUV)*vec2(pixel.y/pixel.x,1.0);
  float r2 = dot(diff,diff);
  if (r2>.40) return vec3(0.);
  vec2 disk = pixel * max(1.0,.00465*focalPixels);
  float visible = .25 * (skyAt(sunUV+disk)+skyAt(sunUV-disk)
      + skyAt(sunUV+vec2(disk.x,-disk.y))+skyAt(sunUV+vec2(-disk.x,disk.y)));
  // Light shafts can pass through a gap in leaves even when the solar
  // disk is hidden. Only the sky visible along this radial slice emits.
  float rays = 0.;
  if (detail > .5) {
    vec2 ray = sunUV-uv;
    rays = (skyAt(uv+ray*.19)+skyAt(uv+ray*.37)+skyAt(uv+ray*.55)
        +skyAt(uv+ray*.73)+skyAt(uv+ray*.90))*.2;
  }
  float glare = visible*(.028/(1.+r2*23.)+.18/(1.+r2*440.)) + rays*.023/(1.+r2*22.);
  return vec3(1.,.64,.31)*glare*sunWeight*(1.-smoothstep(.20,.40,r2));
}
void main() {
  vec2 uv=imagePoint;
  vec3 c=source(uv);
  vec3 n=source(uv+vec2(0.,pixel.y)), s=source(uv-vec2(0.,pixel.y));
  vec3 e=source(uv+vec2(pixel.x,0.)), w=source(uv-vec2(pixel.x,0.));
  vec3 lo=min(c,min(min(n,s),min(e,w))), hi=max(c,max(max(n,s),max(e,w)));
  float contrast=(value(hi)-value(lo))/(.055+value(hi));
  vec3 mean=.25*(n+s+e+w);
  // Recover fine surface contrast and blend along high contrast edges.
  // Clamping to this pixel's neighbourhood prevents a bright sky fringe.
  vec3 clean = clamp(c+(c-mean)*(.44*(1.-smoothstep(.20,.68,contrast))),lo,hi);
  if(contrast>.32) {
    // Distinguish a jagged diagonal from a thin wire or a one pixel
    // window bar. Sample across the ledge only on a true staircase.
    float yc=printValue(c);
    vec4 y=vec4(printValue(e),printValue(w),printValue(n),printValue(s));
    float range=max(max(y.x,y.y),max(y.z,y.w))-min(min(y.x,y.y),min(y.z,y.w));
    vec2 grad=y.xz-y.yw;
    float axis=max(abs(grad.x),abs(grad.y));
    float ledge=smoothstep(.036,.26,axis);
    float diag=min(abs(grad.x),abs(grad.y))/max(.001,axis);
    vec2 tangent=vec2(-grad.y,grad.x)/max(.001,axis);
    vec2 offset=tangent*pixel*(.81-.26*diag);
    vec3 along=.5*(compressed(source(uv+offset))+compressed(source(uv-offset)));
    vec3 core=compressed(c);
    vec3 across=.25*(compressed(e)+compressed(w)+compressed(n)+compressed(s));
    float isolated=abs(yc-dot(y,vec4(.25)));
    float fine=smoothstep(.08,.41,isolated);
    float edge=smoothstep(.05,.36,max(range,isolated));
    // Narrow near the horizon, more generous along sloping rooflines.
    vec3 guided=mix(core,along,(.60+.20*diag)*ledge);
    guided=mix(guided,across,.095+.23*fine);
    clean=clamp(expandPrint(mix(compressed(clean),guided,edge)),lo,hi);
  }
  float z=distanceAt(uv);
  float shade=contact(z);
  clean *= mix(vec3(shade),vec3(1.),smoothstep(.36,2.0,value(clean))*.55);
  // A broad overcast keeps the low sun behind the storm cloud.
  if (shower < .999) clean += sunlight(uv)*(1.-evening)*(1.-shower);
  // Small bright emitters scatter into their immediate surroundings. This
  // samples existing scene radiance only, never another render of the town.
  if(evening>.01 && detail>.5) {
    vec2 glow = pixel*3.4;
    vec3 flare = max(mean-vec3(.72),vec3(0.))*.094;
    flare += max(source(uv+glow)-vec3(.91),vec3(0.))*.012;
    flare += max(source(uv-glow)-vec3(.91),vec3(0.))*.012;
    glow.x = -glow.x;
    flare += max(source(uv+glow)-vec3(.91),vec3(0.))*.012;
    flare += max(source(uv-glow)-vec3(.91),vec3(0.))*.012;
    clean += flare*evening;
  }
  if(detail>.5 && value(hi)>.75) clean += max(mean-vec3(.84),vec3(0.))*.025;
  // Keep highlights coloured even under the low sun, while opening up
  // brick and vegetation in the deepest shade. No exposure pumping on turns.
  float power=value(clean);
  float glint=max(0.,power-1.05);
  clean *= (1.+.117*(1.-smoothstep(.013,.18,power)))*(1.+.13*shower);
  clean *= (1.+glint*.038)/(1.+glint*.169);
  gl_FragColor=vec4(clean,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // A print curve with a gentle toe, cool sky shadows and honey highlights.
  vec3 printColor = clamp(gl_FragColor.rgb,0.,1.);
  float lum = value(printColor);
  vec3 split = mix(vec3(.968,1.,1.049),vec3(1.044,1.009,.963),smoothstep(.23,.83,lum));
  printColor = mix(vec3(lum),printColor,1.068+.048*damp-.112*shower);
  split = mix(split,vec3(.98,.992,1.032),evening*.66);
  split = mix(split,vec3(.985,1.015,1.02),shower*.75);
  printColor = mix(printColor,smoothstep(vec3(0.),vec3(1.),printColor),.205);
  printColor = printColor*split+vec3(.009,.013,.018)*(1.-lum);
  vec2 lens=(uv-.5)*vec2(1.,.83);
  printColor *= 1.-.117*smoothstep(.047,.46,dot(lens,lens));
  float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  gl_FragColor = vec4(clamp(printColor+(dither-.5)/255.,0.,1.),1.);
}
`;

export const DRIVE_LENS_VERTEX = /* glsl */ `
varying vec2 imagePoint;
void main(){
  gl_Position=vec4(position.xy,0.,1.);
  imagePoint=position.xy*.5+.5;
}
`;

/** Coordinates of a directional source at infinity, with a soft fade as
 * the disc crosses an edge. No camera translation enters the calculation. */
export function projectSun(camera: THREE.PerspectiveCamera, direction: THREE.Vector3, temp: THREE.Vector3, uv: THREE.Vector2): number {
  temp.copy(direction).transformDirection(camera.matrixWorldInverse);
  if (temp.z>=-.001) return 0;
  temp.applyMatrix4(camera.projectionMatrix);
  uv.set(temp.x*.5+.5,temp.y*.5+.5);
  return THREE.MathUtils.smoothstep(Math.min(uv.x,uv.y,1-uv.x,1-uv.y),0,.045);
}

export class DriveLens {
  private readonly target = new THREE.WebGLRenderTarget(1,1,{
    type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1,1,THREE.UnsignedIntType),
    samples: 0, depthBuffer: true, stencilBuffer: false, generateMipmaps: false,
  });
  private readonly size = new THREE.Vector2();
  private readonly direction = new THREE.Vector3();
  private readonly uniforms = {
    radiance: {value:this.target.texture}, sceneDepth: {value:this.target.depthTexture},
    clip:{value:new THREE.Vector2()}, pixel:{value:new THREE.Vector2()}, sunUV:{value:new THREE.Vector2()},
    sunWeight:{value:0}, evening:twilight, shower:rainfall, damp:wetness, focalPixels:{value:1}, detail:{value:1},
  };
  private readonly screenCamera = new THREE.Camera();
  private readonly triangle = new THREE.Mesh(
    new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3)),
    new THREE.ShaderMaterial({name:'Webster single pass lens', uniforms:this.uniforms,
      vertexShader:DRIVE_LENS_VERTEX,fragmentShader:DRIVE_LENS_FRAGMENT,
      depthTest:false,depthWrite:false,toneMapped:true}),
  );
  private disposed = false;
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera, private readonly sun: THREE.Vector3) {
    this.triangle.frustumCulled=false;
    this.target.texture.name='Webster street radiance';
  }

  private inTarget<T>(fn:()=>T):T{
    const r=this.renderer, saved=r.getRenderTarget(), face=r.getActiveCubeFace(), level=r.getActiveMipmapLevel();
    try { r.setRenderTarget(this.target); return fn(); }
    finally { r.setRenderTarget(saved,face,level); }
  }

  resize():boolean{
    if (this.disposed) return false;
    this.renderer.getDrawingBufferSize(this.size);
    const w=Math.max(1,this.size.x), h=Math.max(1,this.size.y);
    if(w===this.target.width&&h===this.target.height&&this.uniforms.pixel.value.x>0)return true;
    this.target.setSize(w,h);
    this.uniforms.pixel.value.set(1/w,1/h);
    return this.inTarget(()=>{
      const gl=this.renderer.getContext();
      return gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    });
  }

  compile():Set<THREE.Material>{
    const materials=this.inTarget(()=>this.renderer.compile(this.scene,this.camera));
    for(const mat of this.renderer.compile(this.triangle,this.screenCamera))materials.add(mat);
    return materials;
  }

  render(fullDetail:boolean):void{
    if(this.disposed)return;
    this.inTarget(()=>this.renderer.render(this.scene,this.camera));
    const u=this.uniforms,c=this.camera;
    u.clip.value.set(c.near,c.near/c.far);
    u.focalPixels.value=.5*this.size.y*c.projectionMatrix.elements[5];
    u.sunWeight.value=projectSun(c,this.sun,this.direction,u.sunUV.value);
    u.detail.value=fullDetail?1:0;
    this.renderer.render(this.triangle,this.screenCamera);
  }

  dispose():void{
    if(this.disposed)return;
    this.disposed=true;
    this.triangle.geometry.dispose();
    this.triangle.material.dispose();
    this.target.dispose();
  }
}
