// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { mineralFragment } from '../mineral-finish';
import { ROAD_WEAR_GLSL, WALK_WEAR_GLSL } from '../road-wear';

const mix = (a:number,b:number,t:number) => a+(b-a)*t;
function smooth(a:number,b:number,t:number) {
  const k = Math.max(0,Math.min(1,(t-a)/(b-a)));
  return k*k*(3-2*k);
}

describe('paving work along a mapped road', () => {
  it('keeps transverse cuts inside the run and leaves clearance at the crown and curb', () => {
    expect(ROAD_WEAR_GLSL).toContain('townHalfLength + 1. + (39.-2.*townHalfLength)');
    expect(ROAD_WEAR_GLSL).toContain('townHalfWidth = mix(townHalfWidth,townRoadHalf*.5-.15,townPassWork)');
    expect(ROAD_WEAR_GLSL).toContain('townWork = townPatchInside*townRoadDetail');
    // Extreme values of every independent random field, including the
    // narrowest eligible streets and the broad downtown carriageways.
    for (const pass of ['repair','trench','lane']) for (const half of [1.6,2.44,3,5.18,10]) {
      for (const span of [0,.5,1]) for (const age of [0,1]) for (const offset of [0,1]) {
        const trench=pass==='trench', lane=pass==='lane';
        const length=mix(.94,2.46,span)+(trench?mix(2,7,span):lane?mix(4,11,span):0);
        const station=length+1+(39-2*length)*offset;
        expect(Math.min(station,41-station)-length).toBeGreaterThan(.54);
        const width=lane?half*.5-.15:Math.min(.33+.62*age-(trench?.15:0),half*.32);
        const across=lane?half*.5:mix(width+.15,half-width-.16,span);
        expect(Math.min(across,half-across)-width).toBeGreaterThan(.14);
        expect(width).toBeGreaterThan(.17);
      }
    }
  });

  it('keeps a joint coherent on adjacent pours and fades subpixel grooves', () => {
    expect(WALK_WEAR_GLSL).toContain('floor(townWalkPhase+.5)');
    expect(WALK_WEAR_GLSL).toContain('1.65*townSlot/townWalkAA');
    expect(WALK_WEAR_GLSL).toContain('smoothstep(.0,townWalkAA,townPanelEdge)');
    const joint = (p:number,pixel:number) => {
      const aa=Math.max(.002,pixel*.55);
      const index=Math.floor(p+.5), edge=Math.abs(p-index)*1.524;
      const slot=index%2?.008:.021;
      return (1-smooth(slot-aa,slot+aa,edge))*Math.min(1,1.65*slot/aa);
    };
    for (const phase of [-157,0,3919]) {
      expect(joint(phase,.003)).toBe(1);
      expect(joint(phase,.078)).toBeGreaterThan(.1);
      expect(joint(phase,.078)).toBeGreaterThan(joint(phase,.39));
      for (const pixel of [.005,.062,.23,.61]) {
        expect(joint(phase-.001,pixel)).toBeCloseTo(joint(phase+.001,pixel),9);
        expect(joint(phase+.50,pixel)).toBe(0);
      }
    }
  });

  it('spends no extra texture or geometry work and rejects invisible detail before hashing', () => {
    const asphalt=mineralFragment('asphalt'), curb=mineralFragment('granite');
    expect(curb).toContain('townCurbVertical');
    expect(mineralFragment('concrete')).not.toContain('townCurbVertical');
    expect(asphalt).toContain('if (townSealVisible*townSealAged > 0.0)');
    expect(asphalt).toMatch(/if \(townMineralResolved > 0\.\)\s+townStoneGrain = townArtNoise/);
    expect(asphalt).toMatch(/if \(townAggregateResolved > 0\.\)\s+townStoneAggregate = townArtNoise/);
    expect(ROAD_WEAR_GLSL).toContain('if (townTreadFilter > 0.)');
    expect(ROAD_WEAR_GLSL).toContain('townRoadMottle -= townWork');
    expect(asphalt+curb+ROAD_WEAR_GLSL+WALK_WEAR_GLSL).not.toMatch(/sampler|texture\w*\(|discard|gl_FragDepth|gl_FragCoord|townArtTime/);
  });
});
