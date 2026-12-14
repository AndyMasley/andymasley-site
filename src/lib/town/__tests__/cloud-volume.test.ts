// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { createSummerSky, installAerialPerspective } from '../atmosphere';
import { cloudTexture, CLOUD_VOLUME } from '../cloud-volume';
import { installSkyArt } from '../sky-art';

const sun = new THREE.Vector3(-291,79,124);

describe('summer cloud column', () => {
  it('keeps all four frequency bands continuous across the tile boundary', () => {
    const texture = cloudTexture();
    try {
      expect(texture.wrapS).toBe(THREE.RepeatWrapping);
      expect(texture.wrapT).toBe(THREE.RepeatWrapping);
      expect(texture.generateMipmaps).toBe(true);
      const {width, height, data} = texture.image;
      expect(width).toBe(height);
      expect(data.byteLength).toBe(65536);
      let previous = 0;
      for (let band = 0; band < 4; band++) {
        const at = (x:number,y:number) => data[((y%height)*width + (x%width))*4+band];
        let variation = 0, seam = 0, lo = 255, hi = 0;
        for(let y=0; y<height; y++) for(let x=0; x<width; x++) {
          const v = at(x,y), dx = Math.abs(v-at(x+1,y)), dy = Math.abs(v-at(x,y+1));
          variation += dx+dy;
          if(x===width-1) seam = Math.max(seam,dx);
          if(y===height-1) seam = Math.max(seam,dy);
          lo = Math.min(lo,v); hi = Math.max(hi,v);
        }
        expect(hi-lo).toBeGreaterThan(220);
        expect(variation).toBeGreaterThan(previous*1.4);
        expect(seam).toBeLessThanOrEqual(2 << band);
        previous = variation;
      }
    } finally { texture.dispose(); }
  });

  it('shares the density bytes but releases visible and reflection GPU resources independently', () => {
    const visible = createSummerSky(sun);
    const reflection = createSummerSky(sun, {surroundings:true});
    const a:THREE.DataTexture = visible.material.uniforms.townCloudField.value;
    const b:THREE.DataTexture = reflection.material.uniforms.townCloudField.value;
    expect(a).not.toBe(b);
    expect(a.image.data).toBe(b.image.data);
    const releaseA = vi.spyOn(a,'dispose'), releaseB = vi.spyOn(b,'dispose');
    reflection.material.dispose(); reflection.geometry.dispose();
    expect(releaseB).toHaveBeenCalledOnce();
    expect(releaseA).not.toHaveBeenCalled();
    visible.material.dispose(); visible.geometry.dispose();
    expect(releaseA).toHaveBeenCalledOnce();
  });

  it('keeps the same four taps and wind clock when photographic artwork arrives', () => {
    const sky = createSummerSky(sun), art = new THREE.Texture();
    try {
      expect(CLOUD_VOLUME.match(/texture2D\(/g)).toHaveLength(4);
      expect(CLOUD_VOLUME).not.toMatch(/\b(for|while)\s*\(/);
      const field = sky.material.uniforms.townCloudField.value;
      sky.material.uniforms.townWindTime.value = 71;
      for (const loaded of [false,true]) {
        if (loaded) installSkyArt(sky,art);
        expect(sky.material.fragmentShader).toContain(CLOUD_VOLUME);
        expect(sky.material.fragmentShader).toContain('townCloudColumn(direction,sunDirection,elevation)');
        expect(sky.material.uniforms.townWindTime.value).toBe(71);
        expect(sky.material.uniforms.townCloudField.value).toBe(field);
      }
    } finally { sky.geometry.dispose(); sky.material.dispose(); art.dispose(); }
  });

  it('evaluates low mist at both observer and terrain height before the display transform', () => {
    const restore = installAerialPerspective(sun);
    try {
      const tone = THREE.ShaderChunk.tonemapping_fragment;
      expect(tone).toContain('cameraPosition.y+vTownFogRay.y');
      expect(tone).toContain('smoothstep(90.,520.,cameraPosition.y)');
      expect(tone.indexOf('float townValley')).toBeLessThan(tone.indexOf('float fogFactor'));
    } finally { restore(); }
  });
});
