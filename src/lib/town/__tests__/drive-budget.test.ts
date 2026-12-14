// @vitest-environment node
import { expect,it } from 'vitest';
import * as THREE from 'three';
import { DriveBudget, StreetShadowCache, staticSunPass } from '../drive-budget';
import { softenSunShadows,streetScattering } from '../summer-optics';

it('reacts to a run of slow frames, ignores single hitches and cautiously restores resolution',()=>{
 const b=new DriveBudget();
 b.reset(0,2,1280,720);
 const cap=b.ceiling;
 expect(cap).toBeLessThanOrEqual(1.16);
 let t=0;
 for(let i=0;i<60;i++){const dt=i===8?125:16;b.sample(t+=dt,dt);}
 expect(b.ratio).toBe(cap);
 for(let i=0;i<43;i++)b.sample(t+=44,44);
 expect(b.ratio).toBeLessThan(cap);
 for(let i=0;i<150;i++)b.sample(t+=44,44);
 expect(b.ratio).toBeCloseTo(.72);
 for(let i=0;i<520;i++)b.sample(t+=16,16);
 expect(b.ratio).toBeGreaterThan(.72);
 expect(b.ratio).toBeLessThanOrEqual(cap);
});
it('holds the same solar projection through a turn and refreshes after travel or a jump',()=>{
 const c=new StreetShadowCache();
 expect(c.refresh(0,0,0)).toBe(true);
 expect(c.refresh(5,7,841)).toBe(false);
 expect(c.refresh(13,0,890)).toBe(true);
 expect(c.refresh(14,0,2630)).toBe(true);
 c.invalidate();expect(c.refresh(14,0,2631)).toBe(true);
});
it('restores actor shadow flags even after an interrupted draw',()=>{
 const g=new THREE.Group(),a=new THREE.Object3D(),b=new THREE.Object3D();
 a.castShadow=true;g.add(a,b);
 expect(()=>staticSunPass([g],()=>{expect(a.castShadow).toBe(false);throw Error('stop');})).toThrow('stop');
 expect(a.castShadow).toBe(true);expect(b.castShadow).toBe(false);
});
it('gives Automatic four depth taps and leaves extra sun rays on High',()=>{
 const src=softenSunShadows(THREE.ShaderChunk.shadowmap_pars_fragment);
 const fast=src.slice(src.indexOf('vec2 townSubpixel'),src.indexOf('vec2 townShadowStep'));
 expect(fast.match(/texture2DCompare/g)).toHaveLength(4);
 expect(streetScattering(new THREE.Vector3(2,5,3))).toContain('defined(SHADOWMAP_TYPE_PCF_SOFT)');
});
