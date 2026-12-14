import * as THREE from 'three';
import { figureMeshes } from './figure-mesh';

export interface HumanoidAppearance { skin: string; shirt: string; trousers: string; hair: string; height: number; style?: number }
export interface HumanoidAnimation {
  time: number; speed: number; flying?: boolean; jetpackActive?: boolean; jetpackEquipped?: boolean;
  /** Total path length is independent of changing speeds and time spent stopped. */
  distance?: number; far?: boolean; look?: number; grade?: number;
}
export interface HumanoidPose extends HumanoidAnimation { position: THREE.Vector3; yaw: number; appearance: HumanoidAppearance }

const skins = ['#c48f70', '#8d5b41', '#e2b491', '#664330', '#ac7858', '#dab39a'];
const shirts = ['#235765', '#a74c3d', '#d0aa55', '#d8d5c8', '#3f536e', '#526e58', '#795e77', '#6b767e', '#332f37', '#865e49', '#6d93a8', '#843743'];
const trousers = ['#28323e', '#555a60', '#73695a', '#344e65', '#383b3f', '#9b9580', '#4b6271'];
const hair = ['#29221d', '#493326', '#796042', '#c7ae7e', '#383534', '#988b79'];
const shoes = ['#f7f1ed','#948f89','#b6bcca','#726f6a'];
function hash(seed: number): number { let n = Math.imul(seed ^ 0x45d9f3b, 0x45d9f3b); n = Math.imul(n ^ n >>> 16, 0x45d9f3b); return (n ^ n >>> 16) >>> 0; }
export function humanoidAppearance(seed: number): HumanoidAppearance {
  const n = hash(seed);
  return { skin: skins[n % skins.length], shirt: shirts[(n >>> 4) % shirts.length], trousers: trousers[(n >>> 8) % trousers.length], hair: hair[(n >>> 12) % hair.length], height: .94 + (n % 13) * .01, style: n >>> 16 };
}

const up = new THREE.Vector3(0,1,0), still = new THREE.Quaternion();
const tau = Math.PI * 2;
const stride = 1.09, support = .56;

/** Six draws across the entire crowd. All joint temporaries live on the
 * batch so an approaching group never allocates hundreds of vectors per frame. */
export class HumanoidBatch {
  readonly group = new THREE.Group();
  readonly meshes: THREE.InstancedMesh[] = [];
  private readonly material = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors:true, roughness: .86, metalness: 0, envMapIntensity: .35 });
  private readonly counts = [0, 0, 0, 0, 0, 0];
  private readonly root = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly rotation = new THREE.Quaternion();
  private readonly angle = new THREE.Euler(0,0,0,'YXZ');
  private readonly center = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly direction = new THREE.Vector3();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly head = new THREE.Vector3();
  private readonly headTurn = new THREE.Quaternion();
  private readonly color = new THREE.Color();
  private disposed = false;

  constructor(readonly capacity: number, label = 'Sidewalk pedestrians') {
    this.group.name = label;
    this.material.name = label + ' | matte clothing and skin';
    const geometries = figureMeshes();
    const perPerson = [1, 12, 1, 1, 2, 3];
    for (let i = 0; i < geometries.length; i++) {
      const mesh = new THREE.InstancedMesh(geometries[i], this.material, capacity * perPerson[i]);
      mesh.name = label + ' | ' + ['shirts', 'articulated limbs', 'faces', 'hair', 'shoes', 'personal details'][i];
      mesh.count = 0; mesh.castShadow = i < 5; mesh.receiveShadow = true; mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.userData.townCrafted = true;
      mesh.setColorAt(0,this.color); mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      this.meshes.push(mesh); this.group.add(mesh);
    }
  }

  begin(): void { this.counts.fill(0); }

  private part(kind: number, center: THREE.Vector3, size: THREE.Vector3, color: string, rotation = still): void {
    const mesh = this.meshes[kind], index = this.counts[kind]++;
    this.local.compose(center, rotation, size).premultiply(this.root);
    mesh.setMatrixAt(index, this.local); mesh.setColorAt(index, this.color.set(color));
  }

  private bone(top: THREE.Vector3, end: THREE.Vector3, radius: number, color: string, overlap = 1.42): void {
    const direction = this.direction.subVectors(top,end), length = direction.length();
    this.rotation.setFromUnitVectors(up, direction.multiplyScalar(1 / Math.max(length, 1e-6)));
    this.part(1, this.center.addVectors(top,end).multiplyScalar(.5), this.scale.set(radius, length + radius * overlap, radius), color, this.rotation);
  }

  private haircut(x:number,y:number,z:number,w:number,h:number,d:number,color:string,tilt=0) {
    this.center.set(x,y,z).applyQuaternion(this.headTurn).add(this.head);
    this.rotation.setFromEuler(this.angle.set(tilt,0,0)).premultiply(this.headTurn);
    this.part(5,this.center,this.scale.set(w,h,d),color,this.rotation);
  }

  set(pose: HumanoidPose): void {
    if (this.disposed || this.counts[0] >= this.capacity) return;
    const { appearance: a, flying, time } = pose;
    const style = a.style ?? 0, cut = style & 3, sleeves = (style >> 3) & 3;
    const width = .91 + .027 * ((style >> 7) & 7);
    const scale = this.scale, turn = this.rotation, p = this.center;
    const moving = flying ? 0 : THREE.MathUtils.clamp(pose.speed / .78, 0, 1);
    // A supporting foot travels backward by exactly the distance the root
    // moves forward. During swing it follows a smooth arc into heel strike.
    const travel = pose.distance ?? time * Math.min(pose.speed,2.4);
    const cycles = travel / (stride * a.height), phase = cycles - Math.floor(cycles);
    const swing = Math.cos(tau*phase)*moving, passing = Math.sin(tau*phase)*moving;
    const sway = .027*passing + .005*Math.sin(time*1.2+style)*(1-moving);
    const bob = moving*(.003 - .024*Math.cos(2*tau*phase)) + (flying ? .015 : 0);
    const breath = .0035*Math.sin(2.4*time+style);
    const chest = .45*sway, chestY = 1.184 + bob + breath;
    const grade = flying ? 0 : pose.grade ?? 0;
    const lean = flying ? .114 : .024 + moving*.028, twist = -.138*swing;
    this.root.compose(pose.position, turn.setFromAxisAngle(up,pose.yaw), scale.setScalar(a.height));
    // Hips and ribs counterrotate over the standing leg.
    this.part(0,p.set(chest,chestY,-.014),scale.set(width,1,width),
      a.shirt,turn.setFromEuler(this.angle.set(-lean,twist,.03*passing)));
    this.part(1,p.set(sway,.896+bob,.007),scale.set(.163*width,.157,.095*width),
      a.trousers,turn.setFromEuler(this.angle.set(0,.096*swing,-.034*passing)));
    this.bone(this.a.set(chest,1.533+bob,-.049),this.b.set(chest,1.395+bob,-.025),.061*width,a.skin);
    this.head.set(.31*sway,1.597+bob+breath,-.052-.011*moving);
    const scan = .133*Math.sin(time*.91+style) + .049*Math.sin(time*1.77+style);
    this.headTurn.setFromEuler(this.angle.set(-.066-.018*passing,scan+(pose.look??0),.022*passing));
    const face = .956+((style>>11)&7)*.012;
    this.part(2,this.head,scale.set(face,1,1),a.skin,this.headTurn);
    const cap = cut===3, full = cut===1 || cut===2;
    this.part(3,this.head,scale.set(face*(full?1.087:1),full?1.085:1,full?1.071:1),cap ? a.trousers : a.hair,this.headTurn);
    if (!pose.far) {
      if (cap) {
        this.haircut(0,.076,-.109,.093,.009,.067,a.trousers,.1);
        this.haircut(.015,.131,.002,.012,.009,.012,a.trousers);
        this.haircut(0,.102,-.079,.014,.016,.012,'#cac4b8');
      } else if (cut===1) {
        this.haircut(0,-.057,.092,.098,.129,.056,a.hair,-.21);
        this.haircut(.084,-.068,.035,.029,.12,.071,a.hair,-.1);
        this.haircut(-.084,-.062,.038,.028,.116,.071,a.hair,-.1);
      } else if (cut===2) {
        this.haircut(0,.035,.111,.043,.044,.036,a.hair);
        this.haircut(0,.022,.13,.031,.026,.039,'#393338');
        this.haircut(.011*passing,-.052,.143,.045,.111,.036,a.hair,-.18+.06*swing);
      } else {
        this.haircut(-.02,.099,-.049,.065,.032,.05,a.hair,-.22);
        this.haircut(.041,.094,-.06,.047,.029,.043,a.hair,-.1);
        this.haircut(-.06,.075,-.048,.026,.038,.049,a.hair,-.14);
      }
    }

    const shoulder = this.a, elbow = this.b, wrist = this.c;
    for (let s=-1; s<=1; s+=2) {
      // Relaxed elbow flexion; moving the whole arm as a straight rod makes
      // a walk look like a march. Opposite arm leads the forward knee.
      const arm = swing*s, upper = .075+.31*arm, lower = -.224+.397*arm;
      const lateral = .201 + (width-1)*.12;
      shoulder.set(chest+s*lateral,1.345+bob+.005*passing*s,-.021+.029*arm);
      elbow.set(chest+s*(flying ? .322 : lateral+.043), shoulder.y-.292*Math.cos(upper), flying ? -.117 : shoulder.z+.292*Math.sin(upper));
      wrist.set(chest+s*(flying ? .382 : lateral+.05), flying ? 1.113+bob : elbow.y-.239*Math.cos(lower), flying ? -.303 : elbow.z+.239*Math.sin(lower));
      this.bone(shoulder,elbow,.064*width,a.shirt);
      this.bone(elbow,wrist,(sleeves===0 ? .057 : .049)*width,sleeves===0?a.shirt:a.skin);
      this.direction.subVectors(wrist,elbow).normalize();
      this.part(1,p.copy(wrist).addScaledVector(this.direction,.043),scale.set(.034,.126,.044),a.skin,turn);

      const hip = this.a, knee = this.b, ankle = this.c;
      const t = (phase + (s<0 ? .5 : 0)) % 1;
      const u = Math.max(0,(t-support)/(1-support)), air = Math.sin(Math.PI*u);
      const offset = t<=support ? t-support*.5 :
        support*(.5-u*u*(3-2*u))+(1-support)*u*(1-u)*(1-2*u);
      const pitch = flying ? -.35 : moving*(.13*Math.max(0,1-t/.098) +
        air*(-.30+.47*u) + .13*u*u);
      // Roll about the heel or toe, never through the pavement.
      const lift = flying ? .16 : .104*air*air*moving + Math.sin(pitch)*(pitch>0 ? .079 : -.193);
      const z = flying ? .169 : stride*offset*moving + s*.028*(1-moving);
      this.part(4,p.set(s*(.103-.021*moving),lift-grade*z,z),scale.set(width,1,1),
        shoes[(style>>5)&3],turn.setFromEuler(this.angle.set(pitch+Math.atan(grade),-s*.068,0,'YXZ')));
      ankle.set(0,.086,0).applyQuaternion(turn).add(p);
      hip.set(s*.093*width+sway,.899+bob,-s*.012*swing);
      const delta = this.direction.subVectors(ankle,hip);
      const bend = Math.sqrt(Math.max(.00038,.426**2-delta.lengthSq()*.25));
      // Solve two equal length leg segments, with the bending plane pointed
      // along the walking direction. The terminal contact is the shoe ankle.
      knee.addVectors(hip,ankle).multiplyScalar(.5);
      knee.addScaledVector(p.set(-.055*s,-delta.z,delta.y).normalize(),bend);
      this.bone(hip,knee,.091*width,a.trousers);
      const shorts = ((style>>13)&3)===3;
      this.bone(knee,ankle,(shorts ? .059 : .073)*width, shorts ? a.skin : a.trousers,1.22);
    }
  }

  commit(): void {
    for (let i = 0; i < this.meshes.length; i++) {
      const mesh = this.meshes[i]; mesh.count = this.counts[i];
      if (!mesh.count) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const mesh of this.meshes) { mesh.geometry.dispose(); mesh.dispose(); }
    this.material.dispose(); this.group.removeFromParent();
  }
}

export interface PlayerHumanoid { group: THREE.Group; update(state: HumanoidAnimation): void; dispose(): void }
export function createPlayerHumanoid(seed = 17): PlayerHumanoid {
  const batch = new HumanoidBatch(1, 'Player on foot'), group = batch.group, appearance = humanoidAppearance(seed), zero = new THREE.Vector3();
  const metal = new THREE.MeshStandardMaterial({ color: '#586770', roughness: .36, metalness: .62 });
  const trim = new THREE.MeshStandardMaterial({ color: '#252d32', roughness: .62 });
  const plume = new THREE.MeshBasicMaterial({ color: '#ffa847', transparent: true, opacity: .88, depthWrite: false });
  const core = new THREE.MeshBasicMaterial({ color: '#fff2c3', transparent: true, opacity: .94, depthWrite: false });
  const pack = new THREE.Group(); pack.name = 'Player | compact jetpack'; pack.scale.setScalar(appearance.height); group.add(pack);
  const geometries: THREE.BufferGeometry[] = [];
  const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material, position: number[]) => {
    geometries.push(geometry); const object = new THREE.Mesh(geometry, material); object.position.fromArray(position); object.castShadow = material === metal || material === trim; pack.add(object); return object;
  };
  mesh(new THREE.BoxGeometry(.25, .37, .11), trim, [0, 1.16, .19]);
  const flames: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    mesh(new THREE.CylinderGeometry(.066, .066, .40, 10), metal, [side * .11, 1.15, .25]);
    mesh(new THREE.CylinderGeometry(.045, .057, .075, 8), trim, [side * .11, .925, .25]);
    const outer = mesh(new THREE.ConeGeometry(.048, .30, 7), plume, [side * .11, .742, .25]); outer.rotation.x = Math.PI;
    const inner = mesh(new THREE.ConeGeometry(.025, .23, 7), core, [side * .11, .77, .25]); inner.rotation.x = Math.PI;
    flames.push(outer, inner);
  }
  let disposed = false, distance = 0, previousTime = 0;
  const update = (state: HumanoidAnimation) => {
    if (disposed) return;
    if (!state.flying) distance += THREE.MathUtils.clamp(state.time-previousTime,0,.1) * Math.min(state.speed,2.45);
    previousTime = state.time;
    batch.begin(); batch.set({ ...state, position: zero, yaw: 0, appearance, distance }); batch.commit();
    pack.visible = !!state.jetpackEquipped;
    for (let i = 0; i < flames.length; i++) { const flame = flames[i]; flame.visible = !!state.jetpackActive; flame.scale.y = .92 + .12 * Math.sin(state.time * 37 + i); }
  };
  update({ time: 0, speed: 0 });
  return { group, update, dispose() { if (disposed) return; disposed = true; batch.dispose(); for (const geometry of geometries) geometry.dispose(); metal.dispose(); trim.dispose(); plume.dispose(); core.dispose(); } };
}
