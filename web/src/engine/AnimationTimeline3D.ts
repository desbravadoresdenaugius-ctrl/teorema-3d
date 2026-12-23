import type { AnimationEventClip, AnimationPhase } from "../types";

/**
 * Normalized (0..1) event-driven animation timeline mirroring NormalizedActionClock (C#).
 * Completely independent of discrete sprite frame counts or rendering FPS.
 */
export class AnimationTimeline3D {
  public currentClip: AnimationEventClip | null = null;
  public normalizedTime = 0;
  public elapsedSeconds = 0;
  public isPlaying = false;
  public hitstopRemaining = 0;

  public start(clip: AnimationEventClip): void {
    this.currentClip = clip;
    this.elapsedSeconds = 0;
    this.normalizedTime = 0;
    this.isPlaying = true;
    this.hitstopRemaining = 0;
  }

  public stop(): void {
    this.isPlaying = false;
    this.currentClip = null;
    this.normalizedTime = 0;
    this.elapsedSeconds = 0;
    this.hitstopRemaining = 0;
  }

  public triggerHitstop(seconds: number): void {
    this.hitstopRemaining = Math.max(this.hitstopRemaining, seconds);
  }

  public get phase(): AnimationPhase {
    if (!this.currentClip) return "Recovery";
    if (this.normalizedTime < this.currentClip.hitboxStart) return "Startup";
    if (this.normalizedTime <= this.currentClip.hitboxEnd) return "Active";
    return "Recovery";
  }

  public get isHitboxActive(): boolean {
    if (!this.isPlaying || !this.currentClip) return false;
    return (
      this.normalizedTime >= this.currentClip.hitboxStart &&
      this.normalizedTime <= this.currentClip.hitboxEnd
    );
  }

  public get canCancel(): boolean {
    if (!this.isPlaying || !this.currentClip) return false;
    return this.normalizedTime >= this.currentClip.comboCancelStart;
  }

  public tick(dt: number): { finished: boolean; inHitstop: boolean } {
    if (this.hitstopRemaining > 0) {
      this.hitstopRemaining = Math.max(0, this.hitstopRemaining - dt);
      return { finished: false, inHitstop: true };
    }
    if (!this.isPlaying || !this.currentClip) {
      return { finished: false, inHitstop: false };
    }

    const dur = Math.max(0.05, this.currentClip.durationSec);
    this.elapsedSeconds += dt;
    this.normalizedTime = Math.min(1, this.elapsedSeconds / dur);

    if (this.normalizedTime >= 1) {
      this.isPlaying = false;
      return { finished: true, inHitstop: false };
    }
    return { finished: false, inHitstop: false };
  }
}
