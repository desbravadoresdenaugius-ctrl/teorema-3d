import * as THREE from "three";

/**
 * Elevated 3/4 co-op camera (~38 deg pitch) matching CoopCameraRig3D.cs.
 * Frames 1-4 players/bots cleanly with dynamic spread-based zoom and impact shake.
 */
export class CoopCamera3D {
  public readonly camera: THREE.PerspectiveCamera;
  private focus = new THREE.Vector3(0, 1.2, 0);
  private shakeIntensity = 0;
  private shakeDuration = 0;

  public minFocusX = -10;
  public maxFocusX = 100;
  public maxFocusZ = 3.2;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(44, aspect, 0.2, 260);
    this.camera.position.set(0, 10.5, 14.5);
    this.camera.lookAt(0, 1.1, 0);
  }

  public triggerShake(intensity: number, duration: number): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(this.shakeDuration, duration);
  }

  public setAspect(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  public update(targets: THREE.Vector3[], dt: number): void {
    if (targets.length === 0) return;

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const t of targets) {
      if (t.x < minX) minX = t.x;
      if (t.x > maxX) maxX = t.x;
      if (t.z < minZ) minZ = t.z;
      if (t.z > maxZ) maxZ = t.z;
    }

    const cx = THREE.MathUtils.clamp((minX + maxX) * 0.5, this.minFocusX, this.maxFocusX);
    const cz = THREE.MathUtils.clamp((minZ + maxZ) * 0.5, -this.maxFocusZ, this.maxFocusZ);
    const spread = Math.hypot(maxX - minX, maxZ - minZ);

    const desiredFocus = new THREE.Vector3(cx, 1.15, cz);
    this.focus.lerp(desiredFocus, Math.min(1, dt * 6.5));

    // Elevated 3/4 framing (~38° pitch)
    const dist = THREE.MathUtils.clamp(13.8 + spread * 0.55, 13.8, 22.5);
    const pitchRad = THREE.MathUtils.degToRad(38);
    const camOffset = new THREE.Vector3(
      0,
      Math.sin(pitchRad) * dist,
      Math.cos(pitchRad) * dist
    );

    const targetPos = this.focus.clone().add(camOffset);
    this.camera.position.lerp(targetPos, Math.min(1, dt * 6.5));

    if (this.shakeDuration > 0) {
      this.shakeDuration = Math.max(0, this.shakeDuration - dt);
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity * 2;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 2;
      this.shakeIntensity = THREE.MathUtils.lerp(this.shakeIntensity, 0, Math.min(1, dt * 10));
    }

    this.camera.lookAt(this.focus);
  }
}
