import * as THREE from 'three';

/**
 * A soft occlusion footprint, common to the player car and both fleets.
 * The anchor stays between the bumpers, independent of suspension travel.
 * Only the diffuse penumbra reaches past the physical edge of the vehicle.
 */
export function contactGeometry(): THREE.BufferGeometry {
  const plane = new THREE.PlaneGeometry(2.16, 4.42);
  const geometry = plane.toNonIndexed();
  plane.dispose();
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, .008, 0);
  // Conservative culling bounds for the expanded penumbra.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .008, 0), 3.2);
  return geometry;
}

export function finishContact(material: THREE.MeshBasicMaterial | THREE.MeshStandardMaterial): void {
  material.transparent = true;
  material.depthWrite = false;
  material.polygonOffset = true;
  material.polygonOffsetFactor = -2;
  material.polygonOffsetUnits = -3;
  material.onBeforeCompile = shader => {
    if (!shader.vertexShader.includes('#include <begin_vertex>') || !shader.fragmentShader.includes('#include <opaque_fragment>')) throw new Error('Touring contact shader anchors changed.');
    shader.vertexShader = 'varying vec2 touringContact;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
#include <begin_vertex>
transformed.xz *= vec2(1.46, 1.24);
touringContact = transformed.xz;
`);
    shader.fragmentShader = 'varying vec2 touringContact;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
vec2 contactM = abs(touringContact);
// Rounded rectangle, with stronger contact under the axles than at the ends.
vec2 boxM = contactM - vec2(.49, 1.46);
float edgeM = length(max(boxM, 0.0)) + min(max(boxM.x, boxM.y), 0.0) - .4;
float chassis = 1.0 - smoothstep(-.38, .63, edgeM);
vec2 tyreM = (contactM - vec2(.85, 1.325)) / vec2(.22, .38);
float tyre = exp(-dot(tyreM, tyreM));
diffuseColor.a = chassis * .69 + tyre * .36;
outgoingLight = vec3(.0025, .003, .004);
#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'touring-ground-contact-v2';
}
