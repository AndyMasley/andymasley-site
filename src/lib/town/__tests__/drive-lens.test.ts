// @vitest-environment node
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { DriveLens, projectSun } from '../drive-lens';

function setup() {
  const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(55,1.6,.08,350000);
  const prior=new THREE.WebGLRenderTarget(8,8);
  let target=prior;
  const renderer={
    getDrawingBufferSize:(o:THREE.Vector2)=>o.set(1160,725),
    getRenderTarget:()=>target, getActiveMipmapLevel:()=>1, getActiveCubeFace:()=>3,
    setRenderTarget:vi.fn((next:THREE.WebGLRenderTarget)=>{target=next;}),
    getContext:()=>({FRAMEBUFFER_COMPLETE:1,FRAMEBUFFER:2,checkFramebufferStatus:()=>1}),
    render:vi.fn(), compile:vi.fn(()=>new Set<THREE.Material>()),
  };
  const lens=new DriveLens(renderer as unknown as THREE.WebGLRenderer,scene,camera,new THREE.Vector3(-291,79,124));
  return {renderer,prior,lens,scene,camera};
}
describe('street lens',()=>{
  it('keeps the sun at infinity, fades near a screen edge and rejects the rear hemisphere',()=>{
    const c=new THREE.PerspectiveCamera(90,1,.08,350000), v=new THREE.Vector3(), p=new THREE.Vector2();
    const dir=new THREE.Vector3(0,0,-1);
    c.position.set(-2900,60,930); c.updateMatrixWorld();
    expect(projectSun(c,dir,v,p)).toBe(1);
    expect(p.toArray()).toEqual([.5,.5]);
    c.position.set(5000,2000,8); c.updateMatrixWorld();
    expect(projectSun(c,dir,v,p)).toBe(1);
    expect(p.toArray()).toEqual([.5,.5]);
    const edge=projectSun(c,new THREE.Vector3(.95,0,-1),v,p);
    expect(edge).toBeGreaterThan(0); expect(edge).toBeLessThan(1);
    c.rotateY(Math.PI); c.updateMatrixWorld();
    expect(projectSun(c,dir,v,p)).toBe(0);
  });
  it('has one street draw, one resolve, no multisampling, no per frame target recreation',()=>{
    const {lens,renderer,scene,camera,prior}=setup();
    expect(lens.resize()).toBe(true);
    const target=renderer.setRenderTarget.mock.calls[0][0];
    expect(target.width).toBe(1160);expect(target.height).toBe(725);
    expect(target.depthTexture).toBeInstanceOf(THREE.DepthTexture);
    expect(target.samples).toBe(0);
    lens.resize(); expect(renderer.setRenderTarget).toHaveBeenCalledTimes(2);
    lens.compile(); expect(renderer.getRenderTarget()).toBe(prior);
    lens.render(true);
    expect(renderer.render).toHaveBeenCalledTimes(2);
    expect(renderer.render).toHaveBeenNthCalledWith(1,scene,camera);
    const triangle=renderer.render.mock.calls[1][0];
    expect(triangle.geometry.attributes.position.count).toBe(3);
    expect(triangle.material.uniforms.detail.value).toBe(1);
    lens.render(false);
    expect(triangle.material.uniforms.detail.value).toBe(0);
    expect(renderer.getRenderTarget()).toBe(prior);
    const free=vi.fn(); target.addEventListener('dispose',free);
    lens.dispose();lens.dispose();expect(free).toHaveBeenCalledTimes(1);
    prior.dispose();
  });
  it('restores the active target on an interrupted draw',()=>{
    const {lens,renderer,prior}=setup();
    lens.resize();
    renderer.render.mockImplementationOnce(()=>{throw new Error('lost');});
    expect(()=>lens.render(true)).toThrow('lost');
    expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(prior,3,1);
    lens.dispose();prior.dispose();
  });
});
