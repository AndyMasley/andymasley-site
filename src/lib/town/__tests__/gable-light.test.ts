// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { prepareWallHeights } from '../wall-heights';
import { applyFacadeWeather } from '../facade-weather';
import { DOOR_PANEL_GLSL, GLASS_NORMAL_GLSL, WINDOW_INTERIOR_GLSL } from '../opening-detail';

function panels(points: number[][]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(),3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(points.flatMap(()=>[0,0,1]),3));
  const m = new THREE.MeshStandardMaterial();
  m.name = 'Crafted frontage | wall | #eeeeee';
  m.userData.townCrafted = true;
  m.userData.surfaceRole = 'wall';
  prepareWallHeights(new THREE.Mesh(g,m));
  const a = g.getAttribute('townWallEdges');
  const values = points.map((_,i)=>[a.getX(i),a.getY(i)]);
  const shader = { ...THREE.ShaderLib.standard };
  m.onBeforeCompile(shader as Parameters<THREE.Material['onBeforeCompile']>[0],{} as THREE.WebGLRenderer);
  g.dispose(); m.dispose();
  return { values, shader };
}

describe('Webster residential lighting',()=>{
  it('tracks both roof and floor across a diagonal with split vertices, independent of triangle order',()=>{
    const a = [2,38,0], b = [8,39,0], c = [8,45,0], d = [2,42,0];
    const left = [a,b,c], right = [a,c,d];
    const l = [[0,4000],[0,6000],[6000,0]], r = [[0,4000],[6000,0],[4000,0]];
    expect(panels([...left,...right]).values).toEqual([...l,...r]);
    expect(panels([...right,...left]).values).toEqual([...r,...l]);
  });
  it('keeps adjacent façades, including stepped and stacked roofs, independent',()=>{
    const quad = (base:number, high:number, z:number) => {
      const a=[0,base,z], b=[6,base,z], c=[6,high,z], d=[0,high,z];
      return [a,b,c,a,c,d];
    };
    const {values}=panels([...quad(35,40,0),...quad(40,43,0),...quad(35,42,.001)]);
    expect(values.map(([lo,hi])=>lo+hi)).toEqual([...[5000,3000,7000].flatMap(h=>Array(6).fill(h))]);
  });
  it('casts a finite shadow at grazing angles without sampling another texture',()=>{
    const {shader}=panels([[0,0,0],[5,0,0],[0,4,0]]);
    const fragment=shader.fragmentShader;
    const expression=fragment.match(/float wallCast = ([^;]+);/)![1];
    const cast=new Function('wallSun','wallIncidence','min','max','return '+expression);
    for (const y of [-1,0,.27,.95]) {
      const samples=[0,.05,.15,.4,.8].map(c=>cast({y},c,Math.min,Math.max));
      expect(samples.every(n=>n>=0 && n<=.95)).toBe(true);
      expect(samples).toEqual([...samples].sort((a,b)=>b-a));
    }
    expect(fragment.indexOf('wallUmbra')).toBeLessThan(fragment.indexOf('vec3 totalDiffuse'));
    expect(fragment).not.toMatch(/texture2D|gl_FragCoord|discard/);
  });
  it('matches the siding, cedar shake and asphalt shingle courses in the material library',()=>{
    for (const [family,count] of [['clapboard',20],['cedar',16],['shingles',28]] as const) {
      const shader={fragmentShader:'#include <color_fragment>\n#include <lights_fragment_end>'};
      applyFacadeWeather(shader,family);
      expect(shader.fragmentShader.replace(/\s/g,'')).toContain('townLibST.y*'+count+'.');
      expect(shader.fragmentShader).not.toMatch(/texture2D|gl_FragCoord|discard/);
      if (family!=='shingles') expect(shader.fragmentShader).toContain('boardShadow');
    }
  });
  it('keeps sash reflections off public glazing and garage embossing off entry doors',()=>{
    expect(GLASS_NORMAL_GLSL).toMatch(/#ifndef TOWN_PUBLIC_GLASS[^#]*glazingPitch/);
    expect(WINDOW_INTERIOR_GLSL).toMatch(/#ifndef TOWN_PUBLIC_GLASS[^#]*lowerSash/);
    expect(WINDOW_INTERIOR_GLSL).toContain('townHang + slope*.23');
    expect(DOOR_PANEL_GLSL.indexOf('fwidth(')).toBeLessThan(DOOR_PANEL_GLSL.indexOf('if (townOpenKnown)'));
    expect(DOOR_PANEL_GLSL).toMatch(/townDoorW>2.2[^}]+float groove/);
  });
});
