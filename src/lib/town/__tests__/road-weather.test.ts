// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { ROAD_WEAR_GLSL, ROAD_PAINT_GLSL } from '../road-wear';

function smooth(lo: number, hi: number, x: number) {
  const t = Math.min(1, Math.max(0, (x-lo)/(hi-lo)));
  return t*t*(3-2*t);
}

describe('road weather at driving distance', () => {
  it('retains a longitudinal joint seen grazing the pavement and attenuates subpixel seams', () => {
    // For one pixel covering 2 by 20 cm, a joint down the road is still
    // two pixels across. A transverse joint at the same range is subpixel.
    const kernel = ROAD_WEAR_GLSL.match(/townLineAA = max\(([.\d]+)\*townRoadPixel,vec2\(([.\d]+)\)\)/);
    const limit = ROAD_WEAR_GLSL.match(/vec2\(([.\d]+)\)\/townLineAA/);
    if (!kernel || !limit) throw Error('Missing directional seal filter');
    const centre = (pixel: number, inner: number, outer: number) => {
      const aa = Math.max(+kernel[1]*pixel, +kernel[2]);
      return (1-smooth(inner-aa,outer+aa,0))*Math.min(1,+limit[1]/aa);
    };
    expect(ROAD_WEAR_GLSL).toContain('townJointOn*townLineCoverage.x');
    expect(ROAD_WEAR_GLSL).toContain('townTransverseD))*townLineCoverage.y');
    expect(centre(.02,.012,.027)).toBeGreaterThan(.9);
    const across = centre(.20,.016,.036);
    expect(across).toBeGreaterThan(.1);
    expect(across).toBeLessThan(.3);
    expect(centre(.40,.016,.036)).toBeLessThan(across);
    expect(centre(0,.016,.036)).toBe(1);
    expect(ROAD_WEAR_GLSL).toContain('max(townOldSeal,townPatchSeam) * townRoadDetail');
  });

  it('keeps the scatter at intersections independent of either lane direction', () => {
    const field = ROAD_WEAR_GLSL.slice(ROAD_WEAR_GLSL.indexOf('if (townRoadHalf'), ROAD_WEAR_GLSL.indexOf('if (townRoadWeight'));
    expect(field).toContain('townRoadHalf > 1.0');
    expect(field).toContain('vTownArtWorld.xz');
    expect(field).toContain('townArtHeight +=');
    expect(field).not.toMatch(/townRoadWeight|townRoadAlong|townRoadLat|vTownRoadLane/);
    expect(ROAD_WEAR_GLSL.match(/townArtNoise\(/g)).toHaveLength(8);
    expect(ROAD_PAINT_GLSL.match(/townArtNoise\(/g)).toHaveLength(3);
    expect(ROAD_PAINT_GLSL + ROAD_WEAR_GLSL).not.toMatch(/texture\w*\(|discard|gl_FragDepth|diffuseColor\.a\s*=/);
  });

  it('preserves the average of the small pits when only the rubbed paint is resolved', () => {
    const flake = ROAD_PAINT_GLSL.match(/townStripeFlake = mix\(([.\d]+),smoothstep\(([.\d]+),([.\d]+),townScuff\)/);
    if (!flake) throw Error('Missing stripe filter');
    // Integrate the same smooth bilinear value noise as townArtNoise over
    // uniformly distributed corner samples. No time or random seed required.
    let sum = 0, n = 0;
    const corners = [.0625,.1875,.3125,.4375,.5625,.6875,.8125,.9375];
    for (const a of corners) for (const b of corners) for (const c of corners) for (const d of corners) {
      for (const x of [.125,.375,.625,.875]) for (const y of [.125,.375,.625,.875]) {
        const u = smooth(0,1,x), v = smooth(0,1,y);
        sum += smooth(+flake[2],+flake[3], (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v);
        n++;
      }
    }
    expect(Math.abs(sum/n - +flake[1])).toBeLessThan(.05);
  });
});
