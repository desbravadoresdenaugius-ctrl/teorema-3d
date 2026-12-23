import * as THREE from "three";
import { CharacterRig3D } from "../characters/CharacterRig3D";
import { AnimationTimeline3D } from "../engine/AnimationTimeline3D";
import type { AnimationEventClip, FighterState } from "../types";

export interface FighterConfig {
  id: string;
  name: string;
  faction: "heroes" | "enemies";
  isPlayer?: boolean;
  isAllyBot?: boolean;
  isBoss?: boolean;
  maxHp: number;
  baseAtk: number;
  maxSpecial: number;
  walkSpeed: number;
  jumpVelocity: number;
  gravity: number;
  radius: number;
  height: number;
  reach: number;
  defenseType: "dodge_roll" | "guard_parry" | "none";
  attackCooldown?: number;
  telegraphSec?: number;
  clips: {
    combo1: AnimationEventClip;
    combo2: AnimationEventClip;
    combo3: AnimationEventClip;
    airAttack: AnimationEventClip;
    special: AnimationEventClip;
    defense: AnimationEventClip;
    grabThrow: AnimationEventClip;
  };
}

/**
 * Runtime 3D Fighter entity combining normalized event timeline,
 * CharacterRig3D (procedural or Tripo GLB), and The Bouncer bowling throw physics.
 */
export class FighterEntity3D {
  public readonly timeline = new AnimationTimeline3D();
  public readonly pos = new THREE.Vector3();
  public readonly vel = new THREE.Vector3();
  public readonly extVel = new THREE.Vector3();
  public facing = new THREE.Vector3(1, 0, 0);

  public hp: number;
  public special: number;
  public state: FighterState = "Idle";
  public comboStep = 0;
  public attackBuffered = false;
  public stateTimer = 0;
  public grounded = true;
  public hitThisSwing = new Set<FighterEntity3D>();

  // Grab / Throw state (The Bouncer)
  public grabbedTarget: FighterEntity3D | null = null;
  public isThrownProjectile = false;
  public throwVictims = new Set<FighterEntity3D>();
  public throwSourceFaction: "heroes" | "enemies" = "heroes";

  // AI fields
  public aiCooldown = 0.6;
  public aiTelegraph = 0;
  public aiOrbitAngle = 0;
  public isPhase2 = false;
  public koTimer = 0;

  constructor(
    public readonly config: FighterConfig,
    public readonly rig: CharacterRig3D,
    startX: number,
    startZ: number
  ) {
    this.hp = config.maxHp;
    this.special = config.faction === "heroes" ? 65 : 0;
    this.pos.set(startX, 0, startZ);
    this.rig.root.position.copy(this.pos);
    this.facing.set(config.faction === "heroes" ? 1 : -1, 0, 0);
    this.rig.modelContainer.rotation.y = Math.atan2(this.facing.x, this.facing.z);
  }

  public get isKO(): boolean {
    return this.state === "KO";
  }

  public get isInvulnerable(): boolean {
    return (
      (this.state === "Defense" &&
        this.config.defenseType === "dodge_roll" &&
        this.timeline.isHitboxActive) ||
      this.state === "Getup"
    );
  }

  public startClip(nextState: FighterState, clip: AnimationEventClip): void {
    this.state = nextState;
    this.attackBuffered = false;
    this.hitThisSwing.clear();
    this.timeline.start(clip);
  }

  public requestJump(): void {
    if (this.grounded && (this.state === "Idle" || this.state === "Move")) {
      this.vel.y = this.config.jumpVelocity;
      this.grounded = false;
      this.state = "Jump";
    }
  }

  public requestAttack(): void {
    if (this.isKO || this.state === "Hitstun" || this.state === "Knockdown" || this.state === "Getup" || this.state === "Grabbed" || this.state === "Thrown") {
      return;
    }

    if (!this.grounded && this.state === "Jump") {
      this.startClip("AirAttack", this.config.clips.airAttack);
      return;
    }

    if (this.state === "AttackCombo") {
      if (this.timeline.canCancel && this.comboStep < 3) {
        this.comboStep++;
        const clip = this.comboStep === 2 ? this.config.clips.combo2 : this.config.clips.combo3;
        this.startClip("AttackCombo", clip);
      } else {
        this.attackBuffered = true;
      }
      return;
    }

    if (this.state === "Idle" || this.state === "Move") {
      this.comboStep = 1;
      this.startClip("AttackCombo", this.config.clips.combo1);
    }
  }

  public requestSpecial(): boolean {
    if (this.isKO) return false;
    const cost = this.config.clips.special.specialCost ?? 40;
    if (this.config.faction === "heroes" && this.special < cost) return false;
    if (
      this.state === "Idle" ||
      this.state === "Move" ||
      (this.state === "AttackCombo" && this.timeline.canCancel)
    ) {
      if (this.config.faction === "heroes") {
        this.special = Math.max(0, this.special - cost);
      }
      this.startClip("Special", this.config.clips.special);
      return true;
    }
    return false;
  }

  public requestDefense(moveInput: THREE.Vector3): void {
    if (this.isKO || this.config.defenseType === "none") return;
    if (this.state === "Hitstun" || this.state === "Knockdown") return;
    if (
      this.state === "Idle" ||
      this.state === "Move" ||
      (this.state === "AttackCombo" && this.timeline.canCancel)
    ) {
      this.startClip("Defense", this.config.clips.defense);
      if (this.config.defenseType === "dodge_roll") {
        const dir = moveInput.lengthSq() > 0.01 ? moveInput.clone().normalize() : this.facing.clone();
        this.facing.copy(dir);
        this.extVel.copy(dir.multiplyScalar(this.config.clips.defense.lungeSpeed));
      }
    }
  }

  public requestGrab(enemies: FighterEntity3D[]): boolean {
    if (this.isKO || (this.state !== "Idle" && this.state !== "Move")) return false;
    const grabOrigin = this.pos.clone().addScaledVector(this.facing, 1.0);
    let best: FighterEntity3D | null = null;
    let bestDist = 1.85;
    for (const e of enemies) {
      if (e.isKO || e.faction === this.config.faction || e.state === "Knockdown" || e.config.isBoss) continue;
      const d = Math.hypot(e.pos.x - grabOrigin.x, e.pos.z - grabOrigin.z);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    if (!best) return false;
    this.grabbedTarget = best;
    best.state = "Grabbed";
    this.startClip("Grabbing", this.config.clips.grabThrow);
    return true;
  }

  public receiveDamage(
    damage: number,
    dir: THREE.Vector3,
    knockH: number,
    knockV: number,
    hitstopSec: number,
    knockdown: boolean
  ): boolean {
    if (this.isKO || this.isInvulnerable) return false;

    if (this.state === "Defense" && this.config.defenseType === "guard_parry") {
      this.hp = Math.max(1, this.hp - damage * 0.2);
      this.special = Math.min(this.config.maxSpecial, this.special + 12);
      this.timeline.triggerHitstop(0.055);
      this.extVel.copy(dir).setY(0).normalize().multiplyScalar(knockH * 0.3);
      this.rig.triggerHitFlash();
      return true;
    }

    this.hp = Math.max(0, this.hp - damage);
    this.rig.triggerHitFlash();
    const push = dir.clone().setY(0);
    if (push.lengthSq() > 0.001) push.normalize();
    else push.set(1, 0, 0);

    // Boss resists light knockdown unless big special/throw
    const actualKnockdown = this.config.isBoss ? knockdown && damage >= 36 : knockdown;
    const kbScale = this.config.isBoss ? 0.45 : 1.0;

    this.extVel.copy(push).multiplyScalar(knockH * kbScale);
    if (knockV > 0) {
      this.vel.y = Math.max(this.vel.y, knockV * kbScale);
      this.grounded = false;
    }
    this.timeline.triggerHitstop(hitstopSec);

    if (this.hp <= 0) {
      this.state = "KO";
      this.koTimer = 0;
      return true;
    }

    if (actualKnockdown) {
      this.state = "Knockdown";
      this.stateTimer = 0.72;
    } else if (!this.config.isBoss || damage >= 22) {
      this.state = "Hitstun";
      this.stateTimer = 0.24;
    }
    return true;
  }

  public get faction(): "heroes" | "enemies" {
    return this.config.faction;
  }

  public syncTransform(minX: number, maxX: number, halfDepth: number): void {
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, minX, maxX);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, -halfDepth, halfDepth);
    if (this.pos.y <= 0) {
      this.pos.y = 0;
      if (this.vel.y < 0) this.vel.y = 0;
      this.grounded = true;
      if (this.state === "Jump" || this.state === "AirAttack") {
        this.state = "Idle";
        this.timeline.stop();
      }
    }

    this.rig.root.position.set(this.pos.x, 0, this.pos.z);
    this.rig.modelContainer.position.y += this.pos.y;
    const targetYaw = Math.atan2(this.facing.x, this.facing.z);
    this.rig.modelContainer.rotation.y += targetYaw;
    const shadowScale = THREE.MathUtils.clamp(1 - this.pos.y * 0.14, 0.45, 1.0);
    this.rig.shadowDisc.scale.setScalar(shadowScale);
  }
}
