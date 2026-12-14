import type * as THREE from 'three';
import { StreetMirror, STREET_UNIFORMS } from './street-reflections';
import { twilight } from './weather';

/** Share the car's block map. Only a close, visible pane can enter the
 * march. A ray that crosses open ground all the way to the edge must see
 * sky there, even where the generic distance treatment draws a tree.
 * Height, ground position and crown clearance come from the neighbourhood.
 * Colours and reflected facade divisions are estimates. */
export const REFLECT_BLOCK = /* glsl */ `
#if defined(TOWN_BLOCK_GLASS) && defined(USE_SHADOWMAP)
  vec3 blockStart = vTownArtWorld - streetCenter;
  float extent = streetActive > 1.5 ? streetReach : streetWidth*.5;
  float startRadius = max(abs(blockStart.x),abs(blockStart.z));
  float blockMix = smoothstep(0.,11.,extent-startRadius) *
    (1.-smoothstep(16.,33.,length(townOpenView))) * smoothstep(-.15,.07,townMirror.y);
  if(streetActive>.5 && blockMix>.005 && townMirror.y<.92) {
    float surfaceHit = 0.;
    vec3 tint = vec3(0.);
    float coverage = 0.;
    float hitLight = 1.-.81*blockEvening;
    // A shorter first stride clears trim and the opening's own eave.
    // Check the actual gap between tree canopy and pavement too.
    for(int passNo=0;passNo<6;passNo++){
      float i = float(passNo);
      float t = 2.2+i*(2.24+.50*i);
      vec3 point = blockStart+townMirror*t;
      float margin = extent-max(abs(point.x),abs(point.z));
      if(margin<=0.)break;
      vec4 cell=textureLod(streetHeights,point.xz/streetWidth+.5,0.);
      vec2 span=streetSpan(cell);
      float blur=.136+t*.019;
      float silhouette=min(span.y-point.y,point.y-span.x);
      float hit = cell.a*smoothstep(-blur,blur,silhouette)*smoothstep(.0,4.,margin);
      coverage=max(coverage,smoothstep(5.,19.,t));
      if(hit>surfaceHit){
        surfaceHit=hit;
        vec3 world=streetCenter+point;
        float tree=streetFoliage(cell);
        float edge=1.-smoothstep(.0,.65,span.y-point.y);
        vec2 bay=abs(fract(vec2(dot(world.xz,vec2(.33,.27)),world.y*.307))-.5);
        float pane=(1.-smoothstep(.145,.253,bay.x))*(1.-smoothstep(.17,.301,bay.y));
        vec3 facade=mix(vec3(.46,.318,.214),vec3(.066,.113,.17),pane);
        vec3 crown=mix(vec3(.043,.076,.028),vec3(.29,.343,.121),edge);
        tint=mix(facade,crown,tree)*hitLight*(.4+streetShade(cell));
      }
      if(surfaceHit>.96)break;
    }
    vec3 mapped=mix(townReflection,townFresnel*tint,.94*surfaceHit);
    townMirrorScene=mix(townMirrorScene,mapped,blockMix*max(surfaceHit,coverage));
  }
#endif
`;

export function installBlockGlass(shader:THREE.WebGLProgramParametersWithUniforms, renderer:THREE.WebGLRenderer):void {
  const field=StreetMirror.pavement(renderer);
  if(!field || shader.uniforms.streetHeights)return;
  Object.assign(shader.uniforms,field,{blockEvening:twilight});
  shader.fragmentShader='#define TOWN_BLOCK_GLASS\nuniform float blockEvening;\n'+STREET_UNIFORMS+shader.fragmentShader;
}
