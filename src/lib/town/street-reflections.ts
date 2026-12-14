import * as THREE from 'three';
import type { TownWorld } from './world';

// The block surrounding the car, encoded in one 64 KiB texture. Coordinates
// are snapped to a fixed world lattice. Rebuilding at the next intersection
// cannot shift previously visible cells or require another scene render.
const SIDE = 128, PITCH = .75, HALF = SIDE * PITCH / 2;
const HALF_SPAN = 12;
type Tile = { group: THREE.Group; treeRows?: number[][]; treeExcluded?: Set<number> };
type Range = { start: number; end: number; x: number; z: number; x1: number; z1: number };

export class StreetMirror {
  // Pavement and clearcoat share one raster per renderer. A renderer that
  // never creates this field (e.g. mobile) needs no extra texture unit.
  private static readonly owners = new WeakMap<THREE.WebGLRenderer,StreetMirror>();
  static pavement(renderer: THREE.WebGLRenderer) {
    return StreetMirror.owners.get(renderer)?.uniforms;
  }

  private readonly pixels = new Uint8Array(SIDE * SIDE * 4);
  private readonly field = new THREE.DataTexture(this.pixels, SIDE, SIDE);
  private readonly center = new THREE.Vector3();
  private readonly enabled = {value: 0};
  private readonly uniforms = {
    streetHeights: { value: this.field as THREE.DataTexture | null },
    streetCenter: { value: this.center },
    streetActive: this.enabled,
  };
  private readonly ranges: Range[] = [];
  private source?: THREE.BufferGeometry;
  private released = false;
  private nextRefresh = 0;

  constructor(car: THREE.Group, private readonly renderer?: THREE.WebGLRenderer) {
    if (renderer?.capabilities?.isWebGL2 && renderer.capabilities.maxTextures >= 16) {
      StreetMirror.owners.set(renderer,this);
    }
    this.field.name = 'Webster nearby roofs and crowns';
    this.field.magFilter = this.field.minFilter = THREE.LinearFilter;
    this.field.generateMipmaps = false;
    this.field.needsUpdate = true;
    const seen = new Set<THREE.MeshPhysicalMaterial>();
    car.traverse(node => {
      if (!(node instanceof THREE.Mesh) || !(node.material instanceof THREE.MeshPhysicalMaterial)) return;
      const m = node.material;
      if (seen.has(m) || m.clearcoat < .5) return;
      seen.add(m);
      const compile = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.onBeforeCompile = (shader, renderer) => {
        compile.call(m, shader, renderer);
        Object.assign(shader.uniforms,this.uniforms);
        shader.fragmentShader = STREET_UNIFORMS + shader.fragmentShader.replace('#include <opaque_fragment>', STREET_RAY);
      };
      m.customProgramCacheKey = () => key + '|street-mirror-2';
    });
  }

  /** The overview is organized by tile, but the rendering code does not
   * guarantee ordering. Index contiguous runs without assuming a sort. */
  private index(g: THREE.BufferGeometry): void {
    this.ranges.length = 0;
    const pos = g.getAttribute('position'), owners = g.getAttribute('townOverviewTile'), ix = g.index;
    if (!pos || !owners || !ix) return;
    // The overview uses contiguous, unnormalized attributes. Walk each
    // packed array directly during warmup, avoiding six method calls per
    // triangle. The index still owns the authoritative triangle order.
    if (pos.itemSize !== 3 || owners.itemSize !== 1 || !(pos instanceof THREE.BufferAttribute)
      || !(owners instanceof THREE.BufferAttribute) || pos.normalized || owners.normalized) return;
    const index = ix.array, owner = owners.array, points = pos.array;
    let current: Range | undefined, id = -1;
    for (let j = 0; j < ix.count; j += 3) {
      const source = owner[index[j]];
      if (!current || id !== source) {
        id = source;
        current = { start: j, end: j, x: Infinity, x1: -Infinity, z: Infinity, z1: -Infinity };
        this.ranges.push(current);
      }
      current.end = j + 3;
      for (let k = j; k < j + 3; k++) {
        const v = index[k] * 3, x = points[v], z = points[v + 2];
        if (x < current.x) current.x = x; if (z < current.z) current.z = z;
        if (x > current.x1) current.x1 = x; if (z > current.z1) current.z1 = z;
      }
    }
    this.source = g;
  }

  private stamp(i: number, low: number, high: number, shade: number, leaf: number): void {
    const top = Math.min(255, Math.round(4 * (high - this.center.y) + 64));
    if (top <= this.pixels[i+1]) return;
    // Alpha is occupancy. Empty texels are transparent black, so hardware
    // filtering now supplies fractional edge coverage as the camera turns.
    // Roof columns extend to the base of the field. Reserve floor zero for
    // those columns, retaining an open interval below hanging leaf clusters.
    this.pixels[i] = leaf ? Math.max(1, Math.min(top, Math.round(4 * (low - this.center.y) + 64))) : 0;
    this.pixels[i+1] = top;
    this.pixels[i+2] = shade;
    this.pixels[i+3] = 255;
  }

  /** Conservative roof raster. Discard vertical walls and take the top
   * envelope so another roof plane can hide its own gable. */
  private roofs(g: THREE.BufferGeometry, automatic: boolean): void {
    const index = g.index, p = g.getAttribute('position'), col = g.getAttribute('color');
    if (!index || !p) return;
    const x0 = this.center.x - HALF, z0 = this.center.z - HALF;
    const faces = index.array, points = p.array;
    // The four Automatic probes reach 22.5 m, with another 12 m reserved
    // for car travel and 3 m for the body. Avoid touching the unused rim.
    const start = automatic ? 13 : 0, limit = SIDE - 1 - start;
    for (const r of this.ranges) {
      if (r.x > x0+2*HALF || r.x1 < x0 || r.z > z0+2*HALF || r.z1 < z0) continue;
      for (let j = r.start; j < r.end; j+=3) {
        const a = 3*faces[j], b = 3*faces[j+1], c = 3*faces[j+2];
        const ax = (points[a]-x0)/PITCH, az = (points[a+2]-z0)/PITCH;
        const bx = (points[b]-x0)/PITCH, bz = (points[b+2]-z0)/PITCH;
        const cx = (points[c]-x0)/PITCH, cz = (points[c+2]-z0)/PITCH;
        const det = (bx-ax)*(cz-az)-(bz-az)*(cx-ax);
        if (Math.abs(det)<.01) continue;
        const minX = Math.max(start,Math.floor(Math.min(ax,bx,cx))), maxX = Math.min(limit,Math.floor(Math.max(ax,bx,cx)));
        if (maxX < minX) continue;
        const minZ = Math.max(start,Math.floor(Math.min(az,bz,cz))), maxZ = Math.min(limit,Math.floor(Math.max(az,bz,cz)));
        if (maxZ < minZ) continue;
        const y = points[a+1], dy = points[b+1]-y, ey = points[c+1]-y;
        const shade = col ? Math.round(255*Math.min(1,Math.sqrt(Math.max(0,col.getX(a/3))))) : 96;
        for (let z=minZ;z<=maxZ;z++) for (let x=minX;x<=maxX;x++) {
          const u = ((x+.5-ax)*(cz-az)-(z+.5-az)*(cx-ax))/det;
          const v = ((z+.5-az)*(bx-ax)-(x+.5-ax)*(bz-az))/det;
          if (u>=0 && v>=0 && u+v<=1) this.stamp(4*(z*SIDE+x),this.center.y-16,y+u*dy+v*ey,shade,0);
        }
      }
    }
  }

  private trees(tiles: Iterable<Tile>): void {
    for (const {group,treeRows,treeExcluded} of tiles) {
      if (!treeRows) continue;
      const origin = group.position;
      const dx = origin.x-this.center.x, dz = origin.z-this.center.z;
      if (dx > HALF+25 || dz < -HALF-25 || dx+250 < -HALF-25 || dz-250 > HALF+25) continue;
      for (let j=0;j<treeRows.length;j++) {
        const row = treeRows[j], x = dx+row[0], z = dz+row[2], y = origin.y+row[1];
        const r = Math.min(12,Math.max(row[3],row[5])*.91);
        if (!(r>0) || Math.abs(x)>HALF+r || Math.abs(z)>HALF+r || treeExcluded?.has(j)) continue;
        const x1 = Math.min(SIDE-1,Math.floor((x+r+HALF)/PITCH)), z1 = Math.min(SIDE-1,Math.floor((z+r+HALF)/PITCH));
        for (let iz=Math.max(0,Math.floor((z-r+HALF)/PITCH));iz<=z1;iz++) {
          for (let ix=Math.max(0,Math.floor((x-r+HALF)/PITCH));ix<=x1;ix++) {
            const d = 1 - (((ix+.5)*PITCH-HALF-x)**2 + ((iz+.5)*PITCH-HALF-z)**2)/(r*r);
            if (d <= 0) continue;
            const h = row[4]*Math.sqrt(d);
            this.stamp(4*(iz*SIDE+ix),y-h,y+h,95+((ix*13+iz*47)%65),255);
          }
        }
      }
    }
  }

  update(world: Pick<TownWorld,'root'|'loaded'>, car: THREE.Vector3, now: number, active: boolean, automatic = false): void {
    if (!active || this.released) { this.enabled.value = 0; return; }
    if (this.enabled.value === (automatic ? 2 : 1) && Math.abs(car.x-this.center.x)<HALF_SPAN && Math.abs(car.z-this.center.z)<HALF_SPAN
      && Math.abs(car.y-this.center.y)<6 && now<this.nextRefresh) return;
    if (!this.source) {
      const mesh = world.root.getObjectByName('Distant town buildings');
      if (mesh instanceof THREE.Mesh) this.index(mesh.geometry);
    }
    this.center.set(Math.round(car.x/PITCH)*PITCH,Math.round(car.y),Math.round(car.z/PITCH)*PITCH);
    this.pixels.fill(0);
    if (this.source) this.roofs(this.source,automatic);
    this.trees(world.loaded.values());
    this.field.needsUpdate = true;
    this.enabled.value = automatic ? 2 : 1;
    this.nextRefresh = now + 2000;
  }

  dispose(): void {
    if (this.released) return;
    this.released = true;
    if (this.renderer && StreetMirror.owners.get(this.renderer) === this) StreetMirror.owners.delete(this.renderer);
    this.uniforms.streetHeights.value = null;
    this.enabled.value = 0; this.field.dispose();
    this.ranges.length = 0; this.source = undefined;
  }
}

export const STREET_UNIFORMS = `
uniform sampler2D streetHeights;
uniform vec3 streetCenter;
uniform float streetActive;
const float streetWidth = ${(HALF*2).toFixed(1)};
const float streetReach = ${(HALF-13*PITCH).toFixed(2)};
// Resolve coverage before height. Otherwise a small, distant part of a
// branch will appear lower than its height, stretching down to the road.
vec2 streetSpan(vec4 cell) {
  return cell.rg*(63.75/max(cell.a,.003922))-16.;
}
float streetShade(vec4 cell) {
  return cell.b/max(cell.a,.003922);
}
float streetFoliage(vec4 cell) {
  return smoothstep(0.,.12*max(cell.a,.003922),cell.r);
}
`;
// Only attenuate the indirect sky lobe. Sun, brake lamps, direct reflections
// and the car's own pigment survive an obstruction in the distant environment.
const STREET_RAY = `
if (streetActive > 0.5) {
  vec3 mirrorView = normalize(vViewPosition);
  vec3 mirrorRay = inverseTransformDirection(reflect(-mirrorView,normal),viewMatrix);
  vec3 mirrorOrigin = cameraPosition - (vec4(vViewPosition,0.0)*viewMatrix).xyz - streetCenter;
  if (mirrorRay.y > -0.24) {
    float mirrorAmount = 0.0;
    vec3 mirrorColor = vec3(0.);
    // On Automatic follow only four positions along the reflection ray.
    // This runs on visible lacquer and glass, never on the whole image.
    bool mirrorQuick = streetActive > 1.5;
    int mirrorCount = mirrorQuick ? 4 : 14;
    for(int mirrorIndex=0; mirrorIndex<mirrorCount; mirrorIndex++){
      float mirrorStep = float(mirrorIndex);
      float mirrorT = mirrorQuick ? 3.7 + mirrorStep*(2.6+1.22*mirrorStep)
                                 : 1.6 + mirrorStep*(.85+.12*mirrorStep);
      vec3 mirrorPoint = mirrorOrigin + mirrorT*mirrorRay;
      vec4 mirrorCell = texture2D(streetHeights,mirrorPoint.xz/streetWidth+0.5);
      vec2 mirrorSpan = streetSpan(mirrorCell);
      float mirrorEdge = min(mirrorSpan.y-mirrorPoint.y,mirrorPoint.y-mirrorSpan.x);
      float mirrorFeather = mirrorQuick ? .68 : .39;
      float mirrorHit = smoothstep(-mirrorFeather,mirrorFeather,mirrorEdge) * (1.0-smoothstep(21.0,34.0,mirrorT)) * mirrorCell.a;
      if (mirrorHit > mirrorAmount) {
        mirrorAmount = mirrorHit;
        // A dark eave and alternating bays break up the reflected facade.
        // Determine positions in street space so that turning the vehicle
        // changes the reflected view without dragging the pattern around.
        vec3 mirrorWorld = streetCenter + mirrorPoint;
        float bay = fract(dot(mirrorWorld.xz,vec2(.47,.39)));
        float floorY = fract(mirrorWorld.y * .295);
        float windowMask = smoothstep(.16,.32,bay)*(1.-smoothstep(.65,.84,bay))
          * smoothstep(.14,.29,floorY)*(1.-smoothstep(.75,.88,floorY));
        vec3 masonry = mix(vec3(.32,.216,.163),vec3(.077,.105,.14),windowMask);
        mirrorColor = mix(masonry,vec3(.056,.106,.049),streetFoliage(mirrorCell))*streetShade(mirrorCell);
      }
      if (mirrorAmount>.98) break;
    }
    float mirrorF = .044 + .956*pow(1.0-clamp(abs(dot(normal,mirrorView)),0.,1.),5.);
    float mirrorWeight = mirrorAmount * smoothstep(-.24,.02,mirrorRay.y);
    vec3 mirrorSky = reflectedLight.indirectSpecular;
    #ifdef USE_CLEARCOAT
      mirrorSky += clearcoatSpecularIndirect * material.clearcoat;
    #endif
    outgoingLight = max(outgoingLight-mirrorSky*(.87*mirrorWeight),outgoingLight*.26)
      + mirrorColor*(mirrorF*mirrorWeight);
  }
}
#include <opaque_fragment>
`;
