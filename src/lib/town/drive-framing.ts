import { MathUtils } from 'three';

// The portrait display puts the speed and route over the lower quarter of
// the picture. Frame the full rear axle above them without cropping the road.
// Interpolate across split view widths. Hood, walking and wide are independent.
export function chaseFraming(aspect:number) {
  const landscape=MathUtils.smoothstep(aspect,.73,1.46);
  return {
    back:MathUtils.lerp(10.2,7.35,landscape),
    up:MathUtils.lerp(2.68,3.13,landscape),
    lookHeight:MathUtils.lerp(.40,1.08,landscape),
  };
}
