import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Keep the packed car's wheelbase, four tyre contacts and bay envelope.
 * Scale only its sprung parts, from a low saloon to a taller crossover.
 * One stable choice per placement or traffic ID, including across LODs.
 */
export function fleetBodyMatrix(out: THREE.Matrix4, matrix: THREE.Matrix4, id: number): THREE.Matrix4 {
  const height = [.956, 1, 1.068, 1.135][id & 3];
  out.copy(matrix);
  for (let i = 4; i <= 6; i++) out.elements[i] *= height;
  return out;
}

function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const result = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!result) throw new Error('Incompatible fleet trim geometry');
  return result;
}

function shade(geometry: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const color = new THREE.Color(hex), colors = new Float32Array(geometry.getAttribute('position').count * 3);
  for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function block(x: number, y: number, z: number, w: number, h: number, d: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d).deleteAttribute('uv').translate(x, y, z);
}

function disc(side: number, x: number, z: number, r: number, color: number): THREE.BufferGeometry {
  const face = new THREE.CircleGeometry(r, 24).deleteAttribute('uv');
  return shade(face.rotateY(side * Math.PI / 2).translate(side * x, .342, z), color);
}

/** The source has an open axle and a metal ring but no wheel face.
 * Attach sidewall, barrel, machined spokes and cap to the unsprung tyre. */
export function fitWheels(tyres: THREE.BufferGeometry, distant: boolean): THREE.BufferGeometry {
  if (distant) return shade(tyres, 0x1d1c1a);
  const parts = [shade(tyres, 0x1d1c1a)];
  for (const side of [-1, 1]) for (const z of [-1.325, 1.325]) {
    parts.push(disc(side, .948, z, .337, 0x131416), disc(side, 1.008, z, .245, 0x83888b),
      disc(side, 1.009, z, .222, 0x26292b), disc(side, 1.016, z, .068, 0xa8acad),
      disc(side, 1.017, z, .034, 0x44494b));
    for (let j = 0; j < 8; j++) {
      const spoke = new THREE.PlaneGeometry(.032, .167).deleteAttribute('uv')
        .rotateY(side * Math.PI / 2).translate(0, .143, 0)
        .rotateX(j * Math.PI / 4).translate(side * 1.012, .342, z);
      parts.push(shade(spoke, 0xb8bfc0));
    }
  }
  return join(parts);
}

/** Move the front lamp strips into the same draw as the brightwork.
 * This pays for a dedicated contact shade without a new material draw. */
export function fitBrightwork(metal: THREE.BufferGeometry, lights: THREE.BufferGeometry): THREE.BufferGeometry {
  const pos = metal.getAttribute('position'), index = metal.index!;
  // Remove the four rings which now move with their tyres.
  const keep: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    if (Math.abs(pos.getX(a)) > .98 && pos.getY(a) < .7) continue;
    keep.push(a, index.getX(i + 1), index.getX(i + 2));
  }
  metal.setIndex(keep);
  const parts = [shade(metal, 0xa7abad), shade(lights, 0xfff7df)];
  for (const side of [-1, 1]) {
    parts.push(shade(block(side * .531, .788, 2.258, .19, .013, .006), 0xe5dfce));
    parts.push(shade(block(side * .575, .45, 2.267, .121, .026, .01), 0xa32719));
    parts.push(shade(block(side * .653, .773, -2.253, .03, .03, .015), 0xe19547));
  }
  // A small reflective registration panel with fictional, unreadable marks.
  parts.push(shade(block(0, .695, 2.239, .486, .167, .006), 0x202226),
    shade(block(0, .695, 2.244, .308, .14, .006), 0xefeede));
  for (const x of [-.1, -.062, -.024, .045, .078, .108]) {
    parts.push(shade(block(x, .694, 2.249, .017, .055, .005), 0x8a383a));
  }
  return join(parts);
}

/** Dark light housings, pillars, window gaskets and a high stop lamp recess. */
export function fitTrim(trim: THREE.BufferGeometry): THREE.BufferGeometry {
  const parts = [trim, block(0, 1.449, 1.111, .434, .039, .039)];
  for (const side of [-1, 1]) {
    parts.push(block(side * .527, .79, 2.226, .392, .127, .021));
    const gasket = (a: number[], b: number[], thickness: number) => {
      const start = new THREE.Vector3(side * a[0], a[1], a[2]);
      const end = new THREE.Vector3(side * b[0], b[1], b[2]);
      const line = new THREE.LineCurve3(start, end);
      parts.push(new THREE.TubeGeometry(line, 1, thickness, 5, false).deleteAttribute('uv'));
    };
    gasket([.75, 1.09, 1.48], [.65, 1.46, 1.105], .016);
    gasket([.765, 1.065, -.76], [.665, 1.435, -.1], .012);
    gasket([.806, 1.065, .28], [.69, 1.435, .28], .013);
    gasket([.808, 1.065, .37], [.694, 1.435, .37], .013);
    gasket([.79, 1.065, 1.38], [.681, 1.435, 1.01], .016);
    gasket([0, 1.09, 1.48], [.75, 1.09, 1.48], .015);
  }
  return join(parts);
}

export function fitLamps(lamps: THREE.BufferGeometry): THREE.BufferGeometry {
  return join([lamps, block(0, 1.449, 1.132, .374, .017, .009)]);
}
