import type { Batch, Frame } from './crafted-frontages';

/**
 * Props are interpretations, never observations. Fit only to the final open
 * floor built by the porch renderer, after road setbacks, stair placement,
 * beam heights and upper enclosures have been resolved. Local v runs from
 * back to front, including negative v for a recess in the measured body.
 */
export type PorchFloor = {
  left: number; right: number; back: number; front: number; y: number;
  passages: readonly number[];
};

function seedFor(f: Frame, floor: PorchFloor): number {
  let h = 2166136261;
  for (const c of f.structId) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= Math.imul(Math.round(floor.y * 100), 374761393);
  h ^= Math.imul(Math.round(floor.left * 100), 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Leave a full door swing, the step approach, side rails and post bases clear. */
export function openBays(floor: PorchFloor): [number, number][] {
  let left = floor.left + .26;
  const right = floor.right - .26;
  const bays: [number, number][] = [];
  for (const door of [...floor.passages].sort((a,b) => a - b)) {
    if (door - .92 > left) bays.push([left, Math.min(door - .92, right)]);
    left = Math.max(left, door + .92);
    if (left >= right) break;
  }
  if (left < right) bays.push([left, right]);
  return bays.filter(([a,b]) => b - a >= .64);
}

const cedar = '#8c7f6c';
const iron = '#2e3133';
const clay = '#a65e42';

/** Painted spindle chair with open slatted back. Slightly turn it toward the house entrance. */
function chair(batch: Batch, f: Frame, u: number, y: number, v: number, yaw: number, paint: string) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const piece = (x:number, h:number, z:number, w:number, rise:number, d:number) =>
    batch.box(f, 'trim', u + x*c + z*s, y + h, v - x*s + z*c, w, rise, d, paint, yaw);
  for (const side of [-1,1]) {
    piece(side*.265, .51, -.23, .044, 1.02, .044);
    piece(side*.265, .31, .205, .045, .62, .045);
    piece(side*.265, .635, .016, .08, .039, .56);
    piece(side*.265, .16, -.01, .028, .03, .41);
  }
  piece(0,.407,0,.51,.058,.49);
  piece(0,.994,-.23,.505,.062,.04);
  for (let i=-2; i<=2; i++) piece(i*.091,.70,-.23,.054,.535,.025);
}

/** Round flower crock with a turned lip, soil, radiating folded leaves and
 * a few pale or russet flower heads. Reuse the tile's existing role batches. */
function planter(batch: Batch, f: Frame, u: number, y: number, v: number, seed: number) {
  const pot = seed & 4 ? clay : iron;
  const h = .30 + (seed % 5)*.022;
  const ring = (i:number, height:number, radius:number) => {
    const a = Math.PI * i / 5;
    return [u + Math.cos(a)*radius, y + height, v + Math.sin(a)*radius];
  };
  for (let i=0; i<10; i++) {
    for (const [base,top,r0,r1] of [[0,h-.04,.12,.188],[h-.04,h,.2,.2]]) {
      batch.polygon(f,'trim',[ring(i,base,r0),ring(i,top,r1),ring(i+1,top,r1),ring(i+1,base,r0)],pot);
    }
    batch.polygon(f,'trim',[ring(i,h-.04,.188),ring(i,h-.04,.2),ring(i+1,h-.04,.2),ring(i+1,h-.04,.188)],pot);
    batch.polygon(f,'trim',[ring(i,h,.2),ring(i+1,h,.2),[u,y+h,v]].reverse(),iron);
  }
  for (let i=0; i<18; i++) {
    const a = (seed%11) + 2.39996*i, x = Math.cos(a), z = Math.sin(a);
    const reach = .26 - (i%3)*.055, rise = .155 + (i%3)*.069;
    const stem = [u,y+h-.01,v], ridge = [u+x*reach*.67,y+h+rise,v+z*reach*.67];
    const tip = [u+x*reach,y+h+rise-.095,v+z*reach];
    for (const side of [-1,1]) {
      const flank = [ridge[0]-z*.067*side,ridge[1]-.036,ridge[2]+x*.067*side];
      // Front and back, since the batch culls reverse faces.
      batch.polygon(f,'leaf',[stem,ridge,flank]);
      batch.polygon(f,'leaf',[stem,flank,ridge]);
      batch.polygon(f,'leaf',[ridge,tip,flank]);
      batch.polygon(f,'leaf',[ridge,flank,tip]);
    }
    if (i%3===2 && seed%3!==0) {
      const bloom = seed & 8 ? '#dedbd0' : clay;
      const bud = [ridge[0],ridge[1]+.045,ridge[2]];
      const points = Array.from({length:5}, (_,k) => [bud[0]+.042*Math.cos(k*1.257),ridge[1]-.007,bud[2]+.042*Math.sin(k*1.257)]);
      for (let k=0;k<5;k++) batch.polygon(f,'trim',[points[k],bud,points[(k+1)%5]],bloom);
    }
  }
}

/** The entry and second floor use independent layouts, stable across tile
 * reloads. Never fill both ends of a porch or duplicate on distant LODs. */
export function furnishPorch(batch: Batch, f: Frame, floor: PorchFloor) {
  if (batch.level !== 0 || floor.front - floor.back < 1.22) return;
  const seed = seedFor(f, floor);
  if (seed % 10 < 3) return;
  const bays = openBays(floor);
  if (!bays.length) return;
  const bay = bays[(seed >>> 4) % bays.length];
  const [a,b] = bay, w = b-a, dir = (a+b < floor.left+floor.right) ? 1 : -1;
  const start = dir > 0 ? a : b, center = (floor.front+floor.back)/2;
  if (w >= .85 && floor.front-floor.back >= 1.38 && (seed >>> 6)%4 !== 0) {
    const paint = [cedar,iron,'#dedbd0'][(seed >>> 9)%3];
    chair(batch,f,start+dir*.43,floor.y,center,dir*.17,paint);
    if (w >= 1.8 && (seed & 512)) chair(batch,f,start+dir*1.37,floor.y,center,-dir*.11,paint);
    else if (w >= 1.6 && (seed & 2048)) planter(batch,f,start+dir*1.22,floor.y,center+.06,seed);
  } else {
    planter(batch,f,start+dir*.32,floor.y,center,seed);
  }
}

/** Interior uprights must not bisect a flight of steps. Repartition only
 * the obstructed bay, keeping the two corner posts and aligning each stack. */
export function supportPositions(left:number, right:number, count:number, door:number): number[] {
  const result: number[] = [];
  for (let i=0; i<count; i++) {
    const x = left + (right-left)*i/(count-1);
    if (i===0 || i===count-1 || Math.abs(x-door) >= .81) result.push(x);
    else for (const edge of [door-.81,door+.81]) {
      const spacing = (right-left)/(count-1);
      if (edge > left+.38 && edge < right-.38 && Math.abs(edge-x) < spacing-.38 && edge > result[result.length-1]+.38) result.push(edge);
    }
  }
  return result;
}
