import * as THREE from 'three';

export const FOLIAGE_CLUSTER_BASIS = 'VC-0184/0205/0207: authored late-summer branch-cluster shading, with rounded bough lighting, darker interiors and light-catching leaf tips. Authored twig profiles retain atlas UVs, topology, crown envelope and habitat inference; no individual species is asserted.';

type Card = { ids: number[]; center: THREE.Vector3; normal: THREE.Vector3; radius: number; cluster: THREE.Vector3; skyGap: THREE.Vector3; depth: number };

// Light cools through interleaved, shaded layers. The darker pine tint applies
// to both detailed leaf cards and distant crown hulls. It is a palette choice,
// not an identification of the source tree or a claim of needle geometry.
export const EVERGREEN_TINT = [0.94, 0.965, 1.045] as const;

// Four connected vertices identify one planar spray in the fixed atlas.
// Ignore unrecognized components rather than treating a solid as a twig.
export function leafCardIndices(geometry: THREE.BufferGeometry): number[][] {
  const position = geometry.getAttribute('position');
  const parent = Array.from({ length: position.count }, (_, i) => i), index = geometry.index;
  const find = (n: number): number => { while (parent[n] !== n) { parent[n] = parent[parent[n]]; n = parent[n]; } return n; };
  for (let i = 0; i + 2 < (index?.count ?? position.count); i += 3) {
    const ids = [0, 1, 2].map(k => index?.getX(i + k) ?? i + k);
    for (const id of ids) parent[find(id)] = find(ids[0]);
  }
  const components = new Map<number, number[]>();
  for (let i = 0; i < position.count; i++) { const key = find(i), ids = components.get(key) ?? []; ids.push(i); components.set(key, ids); }
  return [...components.values()].filter(ids => ids.length === 4);
}

/** Bake curved cluster lighting into an OWNED copy of an existing leaf mesh.
 * The original leaf atlas supplies the leaf edges. This supplies the volume:
 * normals vary across each card and neighboring twig cards share a light field.
 * No per-frame shader work, new vertices, texture, material, or draw call. */
export function finishLeafClusters(geometry: THREE.BufferGeometry, bounds: THREE.Box3, evergreen = false): { cards: number; vertices: number } {
  const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv'), normal = geometry.getAttribute('normal');
  if (!position || !uv || !normal || !position.count) return { cards: 0, vertices: 0 };
  const cards: Card[] = [], point = new THREE.Vector3();
  for (const ids of leafCardIndices(geometry)) {
    const center = new THREE.Vector3(), direction = new THREE.Vector3();
    for (const id of ids) { center.add(point.fromBufferAttribute(position, id)); direction.add(point.fromBufferAttribute(normal, id)); }
    center.multiplyScalar(1 / ids.length);
    if (direction.lengthSq() < 1e-10) continue;
    direction.normalize();
    const radius = Math.max(...ids.map(id => point.fromBufferAttribute(position, id).distanceTo(center)));
    if (!Number.isFinite(radius) || radius < 1e-6) continue;
    cards.push({ ids, center, normal: direction, radius, cluster: center.clone(), skyGap: new THREE.Vector3(), depth: 0 });
  }
  if (!cards.length) return { cards: 0, vertices: 0 };
  // The source places five cards around each authored twig. Nearest-card groups
  // are shading neighborhoods only; they never create measured branch claims.
  for (const card of cards) {
    const neighbors: { other: Card; distance: number }[] = [];
    for (const other of cards) {
      const distance = other.center.distanceToSquared(card.center);
      // Integrate the projected upper hemisphere while visiting card pairs.
      // The squared angular radius saturates for close, overlapping sprays.
      // Coverage is an approximation of the porous leaf atlas. No raycasts,
      // sun direction, shadow-map samples or per-instance data are needed.
      const rise = other.center.y - card.center.y;
      if (rise > 0 && distance > 1e-10) {
        const dx = other.center.x - card.center.x, dz = other.center.z - card.center.z;
        const facing = Math.abs(other.normal.x * dx + other.normal.y * rise + other.normal.z * dz);
        const area = other.radius * other.radius;
        const inverseLength = 1 / Math.sqrt(distance);
        const coverage = .09 * area / (distance + .65 * area) * rise * (.55 * inverseLength + .90 * facing / distance);
        card.depth += coverage;
        // The first angular moment of the open sky points away from the
        // upper layers of branches. Opposite neighbours cancel, asymmetric
        // gaps pull the soft normal toward the exposed side of the spray.
        card.skyGap.x -= dx * inverseLength * coverage;
        card.skyGap.z -= dz * inverseLength * coverage;
      }
      if (neighbors.length === 5 && distance >= neighbors[4].distance) continue;
      let at = neighbors.findIndex(n => n.distance > distance); if (at < 0) at = neighbors.length;
      neighbors.splice(at, 0, { other, distance }); if (neighbors.length > 5) neighbors.pop();
    }
    card.cluster.set(0, 0, 0); let weight = 0;
    for (const { other, distance } of neighbors) { const w = 1 / (1 + distance / (card.radius * card.radius * 2)); card.cluster.addScaledVector(other.center, w); weight += w; }
    card.cluster.multiplyScalar(1 / weight);
  }
  const center = bounds.getCenter(new THREE.Vector3()), size = bounds.getSize(new THREE.Vector3());
  if (![size.x, size.y, size.z].every(v => Number.isFinite(v) && v > 0)) throw new Error('Leaf shading needs finite crown bounds.');
  const originalColors = geometry.getAttribute('color'), colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) colors.set([originalColors?.getX(i) ?? 1, originalColors?.getY(i) ?? 1, originalColors?.getZ(i) ?? 1], i * 3);
  const crown = new THREE.Vector3(), lobe = new THREE.Vector3(), direction = new THREE.Vector3();
  for (const card of cards) {
    const t = THREE.MathUtils.clamp((card.center.y - bounds.min.y) / size.y, 0, 1);
    crown.set((card.center.x - center.x) / size.x, (card.center.y - center.y) / size.y * .68 + .18, (card.center.z - center.z) / size.z).normalize();
    card.skyGap.multiplyScalar(1 / (.55 + card.depth));
    crown.addScaledVector(card.skyGap, .85).normalize();
    const orientation = crown.dot(card.normal) < 0 ? -1 : 1;
    const radius = Math.hypot((card.center.x - center.x) / size.x, (card.center.z - center.z) / size.z);
    const exposure = THREE.MathUtils.clamp(radius * 1.8 + t * .40, 0, 1);
    // Broad, continuous branch-scale variation is baked once. Neighbouring
    // cards share a tone while the individual source leaf edges remain intact.
    const cx = (card.cluster.x - center.x) / size.x, cy = (card.cluster.y - center.y) / size.y, cz = (card.cluster.z - center.z) / size.z;
    const clusterTone = Math.sin(cx * 7.1 + cy * 2.3) * Math.cos(cz * 6.7 - cy * 3.1);
    // A sheltered spray has reflected ground/sky fill even when directly below
    // several opaque-looking branches. Never turn the interior into black cards.
    // A gap facing outward lets the lower boughs catch light from the side.
    // Keep a cool shaded core and warm tips without a uniform yellow lid.
    const sky = Math.exp(-card.depth);
    const opening = Math.min(1, sky + (1 - sky) * card.skyGap.length() * .58);
    const shade = (.80 + .34 * exposure) * (1 + .078 * clusterTone) * (.69 + .365 * opening);
    for (const id of card.ids) {
      point.fromBufferAttribute(position, id);
      lobe.copy(point).sub(card.cluster); lobe.y += card.radius * .30; lobe.normalize();
      direction.copy(crown).multiplyScalar(.42).addScaledVector(lobe, .58).normalize().multiplyScalar(orientation);
      // Keep the bent normals in the original card's hemisphere, so double-
      // sided alpha leaves retain a consistent front/back lighting response.
      const facing = direction.dot(card.normal);
      if (facing < .5) direction.addScaledVector(card.normal, -facing).normalize().multiplyScalar(Math.sqrt(.75)).addScaledVector(card.normal, .5);
      direction.multiplyScalar(.90).addScaledVector(card.normal, .10).normalize();
      normal.setXYZ(id, direction.x, direction.y, direction.z);
      const tip = .965 + .075 * THREE.MathUtils.clamp(.5 + (point.y - card.center.y) / (2 * card.radius), 0, 1);
      colors[id * 3] *= shade * tip * (.917 + .11 * opening + t * .024 + .025 * clusterTone) * (evergreen ? EVERGREEN_TINT[0] : 1);
      colors[id * 3 + 1] *= shade * tip * 1.025 * (evergreen ? EVERGREEN_TINT[1] : 1);
      colors[id * 3 + 2] *= shade * tip * (1.095 - .14 * opening + (1 - t) * .02 - .012 * clusterTone) * (evergreen ? EVERGREEN_TINT[2] : 1);
    }
  }
  normal.needsUpdate = true;
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.userData.townLeafClusters = { cards: cards.length, basis: FOLIAGE_CLUSTER_BASIS };
  return { cards: cards.length, vertices: cards.reduce((n, c) => n + c.ids.length, 0) };
}
