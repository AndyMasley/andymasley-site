import * as THREE from 'three';
import crossing from '../../../data/derived/town/main-street-crossing.json';

/**
 * The 2025 MassGIS downtown aerial crop (sha256 d2715bf19508804b4710bc2c56fac2bd3ec50e02e77c2909bd6a34218483694b)
 * shows white STOP lettering on the inbound side of Church, below the ladder
 * near pixel (1224,358). OSM 10915053211 records the matching approach.
 * Fit the stencil to the retained crossing and 2.4 m driving offset. The
 * typeface, dimensions and setback are estimates, independent of routing.
 */
export function churchStopStencil() {
  const pieces:number[][][]=[];
  const {center,tangent,roadAxis}=crossing;
  // From the incoming driver's viewpoint, +u is right and +v is back.
  const project=(u:number,v:number)=>center.map((a,k)=>a+tangent[k]*u+roadAxis[k]*v);
  pieces.push([[.22,1.81],[5.21,1.81],[5.21,2.18],[.22,2.18]].map(([u,v])=>project(u,v)));
  function letter(index:number,outline:number[][],hole?:number[][]) {
    const path=(ring:number[][])=>ring.map(([x,y])=>new THREE.Vector2(x,y));
    const points=hole?outline.concat(hole):outline;
    for(const face of THREE.ShapeUtils.triangulateShape(path(outline),hole?[path(hole)]:[])){
      pieces.push(face.map(id=>{
        const [x,y]=points[id];
        return project(2.4+(index-1.5)*.82+(x-4)*.083,2.72+y*.148);
      }));
    }
  }
  letter(0,[[2,0],[6,0],[8,2],[8,4],[6,4],[6,2],[2,2],[2,6],[6,6],[8,8],[8,14],[6,16],[2,16],[0,14],[0,12],[2,12],[2,14],[6,14],[6,8],[2,8],[0,6],[0,2]]);
  letter(1,[[0,0],[8,0],[8,2],[5,2],[5,16],[3,16],[3,2],[0,2]]);
  letter(2,[[2,0],[6,0],[8,2],[8,14],[6,16],[2,16],[0,14],[0,2]],[[2,2],[2,14],[6,14],[6,2]]);
  letter(3,[[0,0],[6,0],[8,2],[8,7],[6,9],[2,9],[2,16],[0,16]],[[2,2],[2,7],[6,7],[6,2]]);
  return pieces;
}

// Registered apron strips from the MassGIS crop. Left panels run from the
// road outward and right panels run in reverse winding. These are face IDs
// in the immutable, stamp-checked streetscape_8 source, not world indices.
// Map gutter to -2.51 m and inner edge to zero, preserving the apron fade.
export function apronOffset(face:number,corner:number) {
  const left=face<73 || (face>=127&&face<221) || face===265 || face===266;
  const far=face%2===1 ? corner===2 : corner!==0;
  return left===far ? -2.51 : 0;
}

/** Parking tees use the same 6.7 m bay spacing as CurbParking. The first
 * road's aerial correction lengthens its west end by three metres. Gutter
 * staining and cast iron inlet dimensions are authored surface details.
 * No decals, depth bias, light sources or additional texture fetches. */
export const CIVIC_PARKING_GLSL=`
vec2 bayAA=max(fwidth(vTownMainCoord)*.55,vec2(.0005));
float bayAcross=-vTownMainCoord.y;
float bayStation=vTownMainCoord.x;
float bayS=bayStation<96.86 ? bayStation+3.0 : bayStation-96.86;
float bayDelta=abs(mod(bayS+3.35,6.7)-3.35);
float bayAllowed=step(15.,bayStation)*step(bayStation,153.)*
  (1.-step(19.,bayStation)*step(bayStation,29.))*
  (1.-step(83.,bayStation)*step(bayStation,109.));
float bayResolved=1.-smoothstep(.065,.25,max(bayAA.x,bayAA.y));
float bayStroke=(1.-smoothstep(.045-bayAA.x,.045+bayAA.x,bayDelta))*
  (1.-smoothstep(.49-bayAA.y,.49+bayAA.y,abs(bayAcross-.93)));
float bayCap=(1.-smoothstep(.044-bayAA.y,.044+bayAA.y,abs(bayAcross-.45)))*
  (1.-smoothstep(.48-bayAA.x,.48+bayAA.x,bayDelta));
float bayPaint=max(bayStroke,bayCap)*bayAllowed*bayResolved;
float bayGutter=smoothstep(2.02,2.49,bayAcross);
diffuseColor.rgb*=1.-bayGutter*.38;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.65,.60),bayPaint*(.63+.24*mainCrackSeed));
townArtHeight+=.001*bayPaint;
// Inlet slots, outer lip and the sediment darkening directly below the curb.
vec2 bayDrain=abs(vec2(mod(bayS+1.45,26.8)-1.45,bayAcross-2.14));
float bayBox=max(bayDrain.x-.39,bayDrain.y-.235);
float bayFilter=max(bayAA.x,bayAA.y);
float bayIron=(1.-smoothstep(-bayFilter,bayFilter,bayBox))*bayAllowed*bayResolved;
float baySlot=abs(fract(bayDrain.x*13.)-.5);
float bayVoid=(1.-smoothstep(.235-bayAA.x*13.,.235+bayAA.x*13.,baySlot))*
  (1.-smoothstep(-.066,-.046,bayBox))*(1.-smoothstep(.008,.043,bayFilter));
float bayRim=smoothstep(-.045,-.023,bayBox);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.084,.073,.061)*(1.+.49*bayRim-.92*bayVoid),bayIron);
townArtHeight-=bayIron*(.002+.004*bayVoid-.003*bayRim);
`;
