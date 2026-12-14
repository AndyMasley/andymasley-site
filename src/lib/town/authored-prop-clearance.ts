import registration from '../../../data/derived/town/authored-prop-clearance.json';

type Position = { x: number; n: number; z: number };
export type AuthoredPropKind = 'pole' | 'hydrant' | 'sign' | 'utility';
export type AuthoredPropCorrections = Record<string, readonly number[] | null>;

/** Main Street has an extra strip of parallel parking between the road and
 * sidewalk. Sampled the upper concrete triangles from the pinned detailed
 * street meshes (37fbef34bc2a), checking a 30 cm footprint for curb/apron
 * overlap. The pole near Town Hall also shifts 3.2 m along the walk for
 * tree clearance. These are plausible placements, not a utility survey.
 * Values are east, north and sidewalk top, all in local world metres. */
const sidewalkAnchors: Record<string, readonly [number, number, number]> = {
  'pole:-3236.234:-988.977': [-3236.8994, -991.5426, 30.6770],
  'pole:-3205.690:-996.146': [-3206.2411, -998.7376, 31.3705],
  'pole:-3164.542:-1004.930': [-3165.1554, -1007.5086, 32.3612],
  'pole:-3074.149:-1008.256': [-3073.7996, -1010.8831, 34.9983],
  'pole:-2896.191:-958.971': [-2895.5197, -961.5344, 36.4757],
  'pole:-2801.048:-919.865': [-2802.5175, -923.5216, 38.4263],
  'hydrant:-3250.174:-973.315': [-3249.5086, -970.7500, 30.5775],
  'hydrant:-3156.968:-994.743': [-3156.3549, -992.1652, 32.3925],
  'hydrant:-2919.408:-952.938': [-2920.0641, -950.3706, 36.1784],
  'hydrant:-2807.614:-910.218': [-2809.0336, -907.9805, 38.4642],
};

/** Offline final-pavement/terrain clearance for authored decorations only.
 * Exact original anchors gate every record; source-mapped utility objects never
 * call this function. Null omits an unsupported or superseded decoration, including its wires.
 */
export function clearAuthoredProp<T extends Position>(kind: AuthoredPropKind, point: T, rows: AuthoredPropCorrections = registration.rows): (T & { sidewalkTop?: number }) | undefined {
  const key = `${kind}:${point.x.toFixed(3)}:${point.n.toFixed(3)}`;
  const sidewalk = rows === registration.rows ? sidewalkAnchors[key] : undefined;
  const corrected = sidewalk ?? rows[key];
  if (corrected === null) return undefined;
  if (!corrected || corrected.length !== 3 || !corrected.every(Number.isFinite) || Math.hypot(corrected[0] - point.x, corrected[1] - point.n) > 6.002) return point;
  const result = { ...point, x: corrected[0], n: corrected[1], z: corrected[2] };
  return sidewalk ? { ...result, sidewalkTop: sidewalk[2] } : result;
}

/** Wires share the registered endpoint even across packet/tile boundaries. */
export function clearAuthoredWireEnd(end: number[], rows: AuthoredPropCorrections = registration.rows, heightDeltas: Record<string, number> = (registration as { heightDeltas?: Record<string, number> }).heightDeltas ?? {}): number[] | undefined {
  const key = `utility:${end[0].toFixed(3)}:${end[1].toFixed(3)}`;
  const original = { x: end[0], n: end[1], z: end[2] };
  const point = clearAuthoredProp('utility', original, rows);
  if (!point) return undefined;
  if (point === original) return end;
  const delta = heightDeltas[key] ?? 0;
  return point.x === end[0] && point.n === end[1] && !delta ? end : [point.x, point.n, end[2] + (Number.isFinite(delta) ? delta : 0)];
}
