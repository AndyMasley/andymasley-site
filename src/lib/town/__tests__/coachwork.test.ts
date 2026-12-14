// @vitest-environment node
import { expect, it } from 'vitest';
import * as THREE from 'three';
import { createTouringCar } from '../vehicle';
import { StreetMirror } from '../street-reflections';
import { applyArtMaterial } from '../art-materials';
import { TemplateFleet } from '../parked-life';
import { wetness } from '../weather';

function program(m: THREE.MeshStandardMaterial) {
  const shader = { ...(m instanceof THREE.MeshPhysicalMaterial ? THREE.ShaderLib.physical : THREE.ShaderLib.standard), uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  m.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return shader;
}

it('seats the glass into a real roof opening and keeps the water film under local reflections', () => {
  const car = createTouringCar(), mirror = new StreetMirror(car.root);
  try {
    car.root.updateMatrixWorld(true);
    const ray = (x:number) => new THREE.Raycaster(new THREE.Vector3(x,3,.5),new THREE.Vector3(0,-1,0))
      .intersectObject(car.root,true).filter(hit=>hit.point.y>1.475);
    for(const x of [-.395,0,.395]){
      const roof=ray(x);
      expect(roof[0].object.name).toBe('Touring | smoked automotive glass');
      expect(roof.some(hit=>hit.object.name.includes('teal metallic'))).toBe(false);
    }
    expect(ray(.626)[0].object.name).toBe('Touring | deep mineral teal metallic');
    for(const name of ['smoked automotive glass','deep mineral teal metallic']){
      const pane=car.root.getObjectByName('Touring | '+name) as THREE.Mesh<THREE.BufferGeometry,THREE.MeshPhysicalMaterial>;
      const shader=program(pane.material);
      expect(shader.uniforms.touringWater).toBe(wetness);
      expect(shader.vertexShader).toContain('touringFilmUV = (position.xz');
      expect(shader.fragmentShader).toContain('filmFootprint');
      expect(shader.fragmentShader.indexOf('clearcoatNormal = normalize')).toBeLessThan(shader.fragmentShader.indexOf('vec3 mirrorRay'));
    }
    expect(car.resources().drawCalls).toBeLessThanOrEqual(34);
    expect(car.resources().triangles).toBeLessThan(53000);
  } finally { mirror.dispose();car.dispose(); }
});

it('separates the tall and low rear lamps and keeps cabin parallax through material registration', () => {
  const fleet=new TemplateFleet(2,'Traffic');
  try {
    const light=fleet.brakes.geometry;
    const minY=(key:string)=>{
      const p=light.getAttribute(key);
      let low=Infinity;
      for(let i=0;i<p.count;i++)low=Math.min(low,p.getY(i));
      return low;
    };
    expect(minY('position')-minY('longRoof')).toBeGreaterThan(.095);
    const glass=fleet.materials.find(m=>m.name.includes('glass'))!;
    const paint=fleet.materials.find(m=>m.name.includes('graphite'))!;
    applyArtMaterial(glass);applyArtMaterial(paint);
    const shader=program(glass);
    expect(shader.vertexShader.indexOf('transformed = mix(position')).toBeLessThan(shader.vertexShader.indexOf('fleetPane = transformed'));
    expect(shader.fragmentShader).toContain('offsetSeat');
    expect(program(paint).uniforms.fleetWetness).toBe(wetness);
  } finally { fleet.dispose(); }
});
