import { MathUtils, Vector3 } from 'three';

/** An offset in the moving frame, applied before camera collision checks.
 * Drag distance is relative to the canvas, independent of the render scale. */
export class DriveOrbit {
  private yaw = 0;
  private lift = 0;
  private look = new Vector3();
  get active(): boolean { return this.yaw !== 0 || this.lift !== 0; }
  reset(): void { this.yaw = this.lift = 0; }
  drag(dx:number,dy:number,width:number,height:number): void {
    if (!(width>0 && height>0) || !Number.isFinite(dx+dy)) return;
    this.yaw += dx / width * 2 * Math.PI;
    this.lift = MathUtils.clamp(this.lift + dy/height * 9,-2.08,5.5);
  }
  release(elapsed:number): void {
    const damping = Math.exp(-Math.max(0,elapsed) * 5.5);
    this.yaw = Math.atan2(Math.sin(this.yaw),Math.cos(this.yaw))*damping;
    this.lift *= damping;
    if (Math.abs(this.yaw)+Math.abs(this.lift)<.0007) this.reset();
  }
  apply(car:Vector3,forward:Vector3,right:Vector3,eye:Vector3,target:Vector3):void {
    if (!this.active) return;
    const up=eye.y-car.y;
    const radius=Math.hypot(eye.x-car.x,eye.z-car.z);
    const lookDistance=Math.hypot(target.x-car.x,target.z-car.z);
    const at=target.y-car.y;
    this.look.copy(forward).setY(0).normalize().multiplyScalar(Math.cos(this.yaw)).addScaledVector(right,Math.sin(this.yaw));
    // Pull the aim back to the cabin when viewing the car in profile.
    const focus = MathUtils.smoothstep(Math.abs(Math.sin(.5*this.yaw)) + .17*Math.abs(this.lift),0,.55);
    eye.copy(car).addScaledVector(this.look,-radius);
    eye.y += Math.max(1.04,up+this.lift);
    target.copy(car).addScaledVector(this.look,MathUtils.lerp(lookDistance,.15,focus));
    target.y += MathUtils.lerp(at,1.14,focus);
  }
}
