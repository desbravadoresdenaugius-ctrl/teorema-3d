import * as THREE from "three";
import "./styles.css";
import rosterData from "@shared/teorema3d_roster.json";
import stageData from "@shared/stage01_promenado.json";
import { CharacterRig3D } from "./characters/CharacterRig3D";
import { FighterEntity3D, type FighterConfig } from "./combat/FighterEntity3D";
import { CoopCamera3D } from "./engine/CoopCamera3D";
import { buildStage01Scene, spawnPickupOrb, type BreakableProp3D, type PickupOrb3D } from "./stages/Stage01Promenado";
import { HudUI } from "./ui/HudUI";
import type { AnimationEventClip, HeroRosterEntry, Stage01Document } from "./types";

const stage01 = stageData as unknown as Stage01Document;
const heroes = (rosterData as unknown as { heroes: HeroRosterEntry[] }).heroes;

const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
const uiRoot = document.getElementById("ui-root") as HTMLElement;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#4f86c6");
scene.fog = new THREE.Fog("#d9b892", 32, 78);

// Lighting (Cel-Shading friendly strong key + cool ambient fill)
const hemiLight = new THREE.HemisphereLight("#d8ecff", "#5c4138", 0.95);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight("#fff1d6", 2.0);
sunLight.position.set(16, 26, 18);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -45;
sunLight.shadow.camera.right = 115;
sunLight.shadow.camera.top = 24;
sunLight.shadow.camera.bottom = -24;
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 90;
scene.add(sunLight);

const camRig = new CoopCamera3D(window.innerWidth / window.innerHeight);

// Game state
let screen: "title" | "playing" | "victory" | "defeat" = "title";
let selectedHeroId = "grace";
let inspectorOpen = false;
let comboCount = 0;
let comboDecay = 0;
let throwsPerformed = 0;

let areaIndex = 0;
let waveIndex = 0;
let arenaLocked = false;
let areaClearedFlags = stage01.areas.map(() => false);
let breakables: BreakableProp3D[] = [];
let pickups: PickupOrb3D[] = [];
let activeStageGroup = new THREE.Group();
scene.add(activeStageGroup);

let player!: FighterEntity3D;
let ally!: FighterEntity3D;
let enemies: FighterEntity3D[] = [];
let globalAttackTokens = 0;
const MAX_ENEMY_TOKENS = 2;

const keys = new Set<string>();

function defaultEnemyClips(reach: number, durationScale = 1): FighterConfig["clips"] {
  const mk = (name: string, dur: number, dmg: number, kbH: number, kbV: number, kd: boolean): AnimationEventClip => ({
    clipName: name,
    durationSec: dur * durationScale,
    blendInSec: 0.06,
    hitboxStart: 0.34,
    hitboxEnd: 0.62,
    comboCancelStart: 0.8,
    hitstopSec: kd ? 0.075 : 0.045,
    damageMult: dmg,
    rangeMeters: reach,
    angleDeg: 120,
    knockback3D: { horizontal: kbH, vertical: kbV },
    lungeSpeed: 2.2,
    canGrab: false,
    knockdown: kd,
  });
  return {
    combo1: mk("Enemy_Attack1", 0.56, 1.0, 3.2, 1.0, false),
    combo2: mk("Enemy_Attack2", 0.62, 1.25, 4.4, 1.6, false),
    combo3: mk("Enemy_Heavy", 0.78, 1.6, 8.2, 4.2, true),
    airAttack: mk("Enemy_Air", 0.5, 1.0, 3.0, 1.0, false),
    special: {
      ...mk("Boss_Shockwave", 0.92, 1.9, 10.5, 5.2, true),
      rangeMeters: reach + 2.2,
      angleDeg: 360,
    },
    defense: mk("Enemy_Def", 0.4, 0, 0, 0, false),
    grabThrow: mk("Enemy_Grab", 0.5, 0, 0, 0, false),
  };
}

function buildHeroEntity(heroId: string, isPlayer: boolean, startX: number, startZ: number): FighterEntity3D {
  const def = heroes.find((h) => h.id === heroId) ?? heroes[0];
  const palette = def.palette ?? {
    primary: "#c75b3f",
    secondary: "#3e6b48",
    accent: "#43d9f0",
    skin: "#f2cdb4",
    weapon: "#eef3fa",
    hair: "#b83b28",
    trim: "#f0c850",
  };
  const rig = new CharacterRig3D({
    id: def.id,
    heightMeters: def.dimensions3D.heightMeters,
    radiusMeters: def.dimensions3D.radiusMeters,
    colors: palette,
    glbUrl: `/${def.tripo.glbPath}`,
    weaponKind: def.id === "barbarof" ? "axe" : "rapier",
    isHeavy: def.id === "barbarof",
  });
  scene.add(rig.root);

  const cfg: FighterConfig = {
    id: def.id,
    name: def.name,
    faction: "heroes",
    isPlayer,
    isAllyBot: !isPlayer,
    maxHp: def.stats.hp,
    baseAtk: def.stats.atk,
    maxSpecial: def.stats.specialMax,
    walkSpeed: def.movement3D?.walkSpeed ?? 6.0,
    jumpVelocity: def.movement3D?.jumpVelocity ?? 9.5,
    gravity: def.movement3D?.gravity ?? 26,
    radius: def.dimensions3D.radiusMeters,
    height: def.dimensions3D.heightMeters,
    reach: def.dimensions3D.reachMeters,
    defenseType: def.defenseType === "guard_parry" ? "guard_parry" : "dodge_roll",
    clips: def.animations!,
  };
  return new FighterEntity3D(cfg, rig, startX, startZ);
}

function spawnEnemy(archetypeKey: string, x: number, z: number, orbitAngle: number): FighterEntity3D {
  const arch = stage01.enemyArchetypes[archetypeKey] ?? stage01.enemyArchetypes.escama_draconica;
  const weaponKind =
    archetypeKey === "cao_guarda"
      ? "quadruped"
      : arch.isBoss
        ? "boss_halberd"
        : archetypeKey === "kobold_servo"
          ? "dagger"
          : "spear";
  const rig = new CharacterRig3D({
    id: archetypeKey,
    heightMeters: arch.heightMeters,
    radiusMeters: arch.radiusMeters,
    colors: { ...arch.palette, weapon: "#cfd8e3" },
    glbUrl: arch.tripo?.glbPath ? `/${arch.tripo.glbPath}` : undefined,
    weaponKind,
    isHeavy: archetypeKey === "escama_draconato_elite",
    isBoss: arch.isBoss,
  });
  scene.add(rig.root);

  const entity = new FighterEntity3D(
    {
      id: archetypeKey,
      name: arch.name,
      faction: "enemies",
      isBoss: arch.isBoss,
      maxHp: arch.hp,
      baseAtk: arch.atk,
      maxSpecial: 100,
      walkSpeed: arch.speed,
      jumpVelocity: 8.5,
      gravity: 26,
      radius: arch.radiusMeters,
      height: arch.heightMeters,
      reach: arch.reachMeters,
      defenseType: "none",
      attackCooldown: arch.attackCooldown,
      telegraphSec: arch.telegraphSec,
      clips: defaultEnemyClips(arch.reachMeters, arch.isBoss ? 1.1 : 1.0),
    },
    rig,
    x,
    z
  );
  entity.aiOrbitAngle = orbitAngle;
  enemies.push(entity);
  return entity;
}

function clearEntities(): void {
  if (player) scene.remove(player.rig.root);
  if (ally) scene.remove(ally.rig.root);
  for (const e of enemies) scene.remove(e.rig.root);
  enemies = [];
  for (const p of pickups) scene.remove(p.mesh);
  pickups = [];
  scene.remove(activeStageGroup);
  activeStageGroup = new THREE.Group();
  scene.add(activeStageGroup);
  breakables = [];
}

function resetStage(startHeroId: string): void {
  clearEntities();
  selectedHeroId = startHeroId;
  areaIndex = 0;
  waveIndex = 0;
  arenaLocked = false;
  areaClearedFlags = stage01.areas.map(() => false);
  comboCount = 0;
  comboDecay = 0;
  throwsPerformed = 0;
  globalAttackTokens = 0;

  const tempScene = new THREE.Scene();
  const built = buildStage01Scene(tempScene, stage01);
  while (tempScene.children.length > 0) {
    activeStageGroup.add(tempScene.children[0]);
  }
  breakables = built.props;

  const allyId = startHeroId === "grace" ? "barbarof" : "grace";
  player = buildHeroEntity(startHeroId, true, -6, 0.8);
  ally = buildHeroEntity(allyId, false, -8.5, -1.6);

  // Immediately preview a couple of enemies ahead in the plaza during title view
  if (screen === "title") {
    spawnEnemy("escama_draconica", 3.5, -1.2, 0);
    spawnEnemy("kobold_servo", 5.2, 2.0, 120);
  }
}

function triggerWave(areaIdx: number, wIdx: number): void {
  const area = stage01.areas[areaIdx];
  if (!area || !area.waves[wIdx]) return;
  const centerX = (area.startX + area.endX) * 0.5;
  area.waves[wIdx].enemies.forEach((sp, i) => {
    spawnEnemy(sp.archetype, centerX + sp.offsetX, sp.z, (i * 115) % 360);
  });
}

function swapHero(targetId?: string): void {
  if (screen !== "playing") return;
  const nextId = targetId ?? (player.config.id === "grace" ? "barbarof" : "grace");
  if (nextId === player.config.id) return;
  const pPos = player.pos.clone();
  const aPos = ally.pos.clone();
  const pHpRatio = player.hp / player.config.maxHp;
  const aHpRatio = ally.hp / ally.config.maxHp;

  scene.remove(player.rig.root);
  scene.remove(ally.rig.root);
  player = buildHeroEntity(nextId, true, pPos.x, pPos.z);
  ally = buildHeroEntity(nextId === "grace" ? "barbarof" : "grace", false, aPos.x, aPos.z);
  player.hp = Math.max(1, player.config.maxHp * aHpRatio);
  ally.hp = Math.max(1, ally.config.maxHp * pHpRatio);
  selectedHeroId = nextId;
}

const hud = new HudUI(uiRoot, {
  onSelectHero: (id) => {
    selectedHeroId = id;
    resetStage(id);
  },
  onStart: () => {
    screen = "playing";
    resetStage(selectedHeroId);
  },
  onRestart: () => {
    screen = "playing";
    resetStage(selectedHeroId);
  },
  onToggleInspector: () => {
    inspectorOpen = !inspectorOpen;
  },
});

window.addEventListener("keydown", (e) => {
  const code = e.code;
  keys.add(code);
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab", "F1"].includes(code)) {
    e.preventDefault();
  }
  if (code === "F1") {
    inspectorOpen = !inspectorOpen;
    return;
  }
  if (screen !== "playing") return;

  if (code === "Space") player.requestJump();
  if (code === "KeyJ" || code === "KeyZ") player.requestAttack();
  if (code === "KeyK" || code === "KeyX") player.requestSpecial();
  if (code === "KeyL" || code === "ShiftLeft" || code === "ShiftRight") {
    player.requestDefense(getPlayerMoveVector());
  }
  if (code === "KeyU" || code === "KeyE") {
    if (player.requestGrab(enemies)) throwsPerformed++;
  }
  if (code === "Tab") swapHero();
  if (code === "Digit1") swapHero("grace");
  if (code === "Digit2") swapHero("barbarof");
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
});

window.addEventListener("resize", () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camRig.setAspect(window.innerWidth / window.innerHeight);
});

function getPlayerMoveVector(): THREE.Vector3 {
  const v = new THREE.Vector3();
  if (keys.has("KeyA") || keys.has("ArrowLeft")) v.x -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) v.x += 1;
  if (keys.has("KeyW") || keys.has("ArrowUp")) v.z -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) v.z += 1;
  if (v.lengthSq() > 0) v.normalize();
  return v;
}

function resolveHitbox(attacker: FighterEntity3D, targets: FighterEntity3D[]): void {
  const clip = attacker.timeline.currentClip;
  if (!clip || !attacker.timeline.isHitboxActive) return;

  for (const target of targets) {
    if (target === attacker || target.isKO || target.faction === attacker.faction) continue;
    if (attacker.hitThisSwing.has(target)) continue;

    const dx = target.pos.x - attacker.pos.x;
    const dz = target.pos.z - attacker.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > clip.rangeMeters + target.config.radius) continue;

    if (clip.angleDeg < 359 && dist > 0.05) {
      const toTarget = new THREE.Vector3(dx / dist, 0, dz / dist);
      const dot = THREE.MathUtils.clamp(attacker.facing.dot(toTarget), -1, 1);
      const angle = THREE.MathUtils.radToDeg(Math.acos(dot));
      if (angle > clip.angleDeg * 0.5) continue;
    }

    attacker.hitThisSwing.add(target);
    const dir = dist > 0.01 ? new THREE.Vector3(dx / dist, 0, dz / dist) : attacker.facing.clone();
    const landed = target.receiveDamage(
      attacker.config.baseAtk * clip.damageMult,
      dir,
      clip.knockback3D.horizontal,
      clip.knockback3D.vertical,
      clip.hitstopSec,
      clip.knockdown
    );
    if (landed) {
      attacker.timeline.triggerHitstop(clip.hitstopSec);
      if (attacker.faction === "heroes") {
        attacker.special = Math.min(attacker.config.maxSpecial, attacker.special + 9);
        comboCount++;
        comboDecay = 2.6;
        camRig.triggerShake(clip.knockdown ? 0.34 : 0.14, clip.knockdown ? 0.18 : 0.09);
      } else {
        camRig.triggerShake(0.22, 0.12);
      }
    }
  }

  // Hero attacks also smash Stage 1 barrels/crates
  if (attacker.faction === "heroes") {
    for (const bp of breakables) {
      if (bp.destroyed) continue;
      const d = Math.hypot(bp.x - attacker.pos.x, bp.z - attacker.pos.z);
      if (d <= clip.rangeMeters + bp.radius) {
        bp.hp -= attacker.config.baseAtk * clip.damageMult;
        if (bp.hp <= 0) {
          bp.destroyed = true;
          bp.mesh.visible = false;
          pickups.push(spawnPickupOrb(activeStageGroup, bp.x, bp.z, bp.loot));
        }
      }
    }
  }
}

function updateFighter(
  f: FighterEntity3D,
  moveInput: THREE.Vector3,
  opponents: FighterEntity3D[],
  dt: number,
  minX: number,
  maxX: number
): void {
  const { finished, inHitstop } = f.timeline.tick(dt);
  if (inHitstop) {
    f.rig.updatePose(f.state, f.timeline.normalizedTime, f.timeline.isHitboxActive, 0, f.comboStep, dt, true);
    return;
  }

  // Apply gravity & external velocity
  if (!f.grounded || f.vel.y > 0) {
    f.vel.y -= f.config.gravity * dt;
    f.pos.y += f.vel.y * dt;
  }
  f.pos.addScaledVector(f.extVel, dt);
  const drag = Math.exp(-7.5 * dt);
  f.extVel.multiplyScalar(drag);

  // Bowling throw collision (The Bouncer!)
  if (f.isThrownProjectile) {
    for (const other of enemies) {
      if (other === f || other.isKO || f.throwVictims.has(other)) continue;
      const d = Math.hypot(other.pos.x - f.pos.x, other.pos.z - f.pos.z);
      if (d < 1.15) {
        f.throwVictims.add(other);
        const dir = f.extVel.lengthSq() > 0.2 ? f.extVel.clone().normalize() : new THREE.Vector3(1, 0, 0);
        other.receiveDamage(28, dir, 7.2, 3.8, 0.06, true);
        comboCount++;
        comboDecay = 2.6;
        camRig.triggerShake(0.32, 0.16);
      }
    }
    if (f.extVel.length() < 2.2) {
      f.isThrownProjectile = false;
    }
  }

  let speedRatio = 0;

  switch (f.state) {
    case "Idle":
    case "Move":
      if (moveInput.lengthSq() > 0.01) {
        f.state = "Move";
        f.facing.lerp(moveInput, Math.min(1, dt * 16)).normalize();
        f.pos.addScaledVector(moveInput, f.config.walkSpeed * dt);
        speedRatio = 1;
      } else {
        f.state = "Idle";
      }
      if (f.faction === "heroes") {
        f.special = Math.min(f.config.maxSpecial, f.special + 3.5 * dt);
      }
      break;

    case "Jump":
      if (moveInput.lengthSq() > 0.01) {
        f.facing.lerp(moveInput, Math.min(1, dt * 12)).normalize();
        f.pos.addScaledVector(moveInput, f.config.walkSpeed * 0.92 * dt);
      }
      break;

    case "AttackCombo":
    case "AirAttack":
    case "Special": {
      const clip = f.timeline.currentClip;
      if (clip && f.timeline.isHitboxActive) {
        f.pos.addScaledVector(f.facing, clip.lungeSpeed * 0.55 * dt);
        resolveHitbox(f, opponents);
      }
      if (f.attackBuffered && f.state === "AttackCombo" && f.timeline.canCancel && f.comboStep < 3) {
        f.comboStep++;
        const nextClip = f.comboStep === 2 ? f.config.clips.combo2 : f.config.clips.combo3;
        f.startClip("AttackCombo", nextClip);
        break;
      }
      if (finished) {
        f.state = "Idle";
        f.comboStep = 0;
      }
      break;
    }

    case "Grabbing": {
      if (f.grabbedTarget) {
        f.grabbedTarget.pos.copy(f.pos).addScaledVector(f.facing, 1.05);
        f.grabbedTarget.pos.y = 0.65;
        if (f.timeline.isHitboxActive) {
          const clip = f.timeline.currentClip!;
          const t = f.grabbedTarget;
          t.state = "Thrown";
          t.isThrownProjectile = true;
          t.throwVictims.clear();
          t.throwSourceFaction = f.faction;
          t.extVel.copy(f.facing).multiplyScalar(clip.knockback3D.horizontal);
          t.vel.y = clip.knockback3D.vertical;
          t.grounded = false;
          t.receiveDamage(f.config.baseAtk * 1.4, f.facing, clip.knockback3D.horizontal, clip.knockback3D.vertical, 0.06, true);
          f.grabbedTarget = null;
          comboCount++;
          comboDecay = 2.6;
          camRig.triggerShake(0.38, 0.18);
        }
      }
      if (finished) f.state = "Idle";
      break;
    }

    case "Defense":
      if (finished) f.state = "Idle";
      break;

    case "Hitstun":
    case "Knockdown":
    case "Getup":
      f.stateTimer -= dt;
      if (f.stateTimer <= 0) {
        if (f.state === "Knockdown") {
          f.state = "Getup";
          f.stateTimer = 0.34;
        } else {
          f.state = "Idle";
        }
      }
      break;

    case "Thrown":
      if (f.grounded && f.extVel.length() < 2.2) {
        f.state = "Knockdown";
        f.stateTimer = 0.55;
      }
      break;

    case "KO":
      f.koTimer += dt;
      break;
  }

  f.syncTransform(minX, maxX, stage01.laneHalfDepth - 0.5);
  f.rig.updatePose(
    f.state,
    f.timeline.normalizedTime,
    f.timeline.isHitboxActive,
    speedRatio,
    f.comboStep,
    dt,
    false
  );
}

function updateAllyAI(dt: number): THREE.Vector3 {
  if (ally.isKO) return new THREE.Vector3();
  ally.aiCooldown -= dt;

  let nearest: FighterEntity3D | null = null;
  let bestDist = 11.5;
  for (const e of enemies) {
    if (e.isKO) continue;
    const d = Math.hypot(e.pos.x - ally.pos.x, e.pos.z - ally.pos.z);
    if (d < bestDist) {
      bestDist = d;
      nearest = e;
    }
  }

  if (nearest) {
    const toE = new THREE.Vector3(nearest.pos.x - ally.pos.x, 0, nearest.pos.z - ally.pos.z);
    const d = toE.length();
    if (d > ally.config.reach + 0.35) {
      return toE.normalize();
    }
    ally.facing.copy(toE.normalize());
    if (ally.aiCooldown <= 0) {
      if (ally.special >= 50 && Math.random() < 0.16) ally.requestSpecial();
      else ally.requestAttack();
      ally.aiCooldown = 0.45;
    }
    return new THREE.Vector3();
  }

  const toP = new THREE.Vector3(player.pos.x - ally.pos.x - 2.2, 0, player.pos.z - ally.pos.z - 1.2);
  if (toP.length() > 1.8) return toP.normalize();
  return new THREE.Vector3();
}

function updateEnemyAI(e: FighterEntity3D, dt: number): THREE.Vector3 {
  if (e.isKO || e.state === "Hitstun" || e.state === "Knockdown" || e.state === "Grabbed" || e.state === "Thrown") {
    e.rig.setTelegraph(0);
    return new THREE.Vector3();
  }

  const target =
    !ally.isKO && Math.hypot(ally.pos.x - e.pos.x, ally.pos.z - e.pos.z) + 1.5 < Math.hypot(player.pos.x - e.pos.x, player.pos.z - e.pos.z)
      ? ally
      : player;

  if (e.config.isBoss && !e.isPhase2 && e.hp / e.config.maxHp <= 0.5) {
    e.isPhase2 = true;
    e.requestSpecial();
    camRig.triggerShake(0.45, 0.25);
  }

  const toT = new THREE.Vector3(target.pos.x - e.pos.x, 0, target.pos.z - e.pos.z);
  const dist = toT.length();
  const dir = dist > 0.01 ? toT.clone().divideScalar(dist) : new THREE.Vector3(-1, 0, 0);

  if (e.aiTelegraph > 0) {
    e.aiTelegraph -= dt;
    e.facing.copy(dir);
    e.rig.setTelegraph(0.75);
    if (e.aiTelegraph <= 0) {
      e.rig.setTelegraph(0);
      if (e.config.isBoss && e.isPhase2 && Math.random() < 0.35) e.requestSpecial();
      else e.requestAttack();
      e.aiCooldown = (e.config.attackCooldown ?? 1.6) * (e.isPhase2 ? 0.75 : 1.0);
      globalAttackTokens = Math.max(0, globalAttackTokens - 1);
    }
    return new THREE.Vector3();
  }

  e.rig.setTelegraph(0);
  if (e.aiCooldown > 0) e.aiCooldown -= dt;

  if (dist <= e.config.reach + 0.25 && e.aiCooldown <= 0 && globalAttackTokens < MAX_ENEMY_TOKENS) {
    globalAttackTokens++;
    e.aiTelegraph = e.config.telegraphSec ?? 0.42;
    return new THREE.Vector3();
  }

  const orbitX = Math.cos(THREE.MathUtils.degToRad(e.aiOrbitAngle)) * (e.config.reach * 1.15);
  const orbitZ = Math.sin(THREE.MathUtils.degToRad(e.aiOrbitAngle)) * (e.config.reach * 1.05);
  const goal = new THREE.Vector3(target.pos.x + orbitX - e.pos.x, 0, target.pos.z + orbitZ - e.pos.z);
  return goal.length() > 0.45 ? goal.normalize() : new THREE.Vector3();
}

// Initialize title diorama
resetStage("grace");

let lastTime = performance.now();

function loop(now: number): void {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
  lastTime = now;

  const currentArea = stage01.areas[Math.min(areaIndex, stage01.areas.length - 1)];
  const skyColor = new THREE.Color(currentArea.skyTop);
  scene.background = (scene.background as THREE.Color).lerp(skyColor, dt * 1.8);
  (scene.fog as THREE.Fog).color.lerp(new THREE.Color(currentArea.skyBottom), dt * 1.8);

  if (screen === "title") {
    // Showcase idle turntable feel on title screen
    player.rig.updatePose("Idle", 0, false, 0, 0, dt, false);
    ally.rig.updatePose("Idle", 0, false, 0, 0, dt, false);
    for (const e of enemies) e.rig.updatePose("Idle", 0, false, 0, 0, dt, false);
    const orbitX = Math.sin(now * 0.00035) * 4;
    camRig.update([new THREE.Vector3(orbitX - 2, 0, 0), new THREE.Vector3(orbitX + 1.5, 0, 0)], dt);
    renderer.render(scene, camRig.camera);
    hud.render({
      screen,
      selectedHeroId,
      playerName: player.config.name,
      playerRole: "",
      playerHp: player.hp,
      playerMaxHp: player.config.maxHp,
      playerSp: player.special,
      playerMaxSp: player.config.maxSpecial,
      allyName: ally.config.name,
      allyHp: ally.hp,
      allyMaxHp: ally.config.maxHp,
      areaId: currentArea.id,
      areaName: currentArea.name,
      waveInfo: "Preview",
      comboCount: 0,
      showGoArrow: false,
      bossName: null,
      bossHp: 0,
      bossMaxHp: 1,
      bossPhase2: false,
      inspectorOpen,
      playerState: player.state,
      playerTripoStatus: player.rig.tripoStatus,
      activeClip: null,
      normalizedTime: 0,
      phase: "Idle",
      canCancel: false,
      inHitstop: false,
      enemiesRemaining: 0,
      throwsPerformed: 0,
    });
    return;
  }

  if (screen === "playing") {
    if (comboDecay > 0) {
      comboDecay -= dt;
      if (comboDecay <= 0) comboCount = 0;
    }

    // Trigger arena lock when entering the next area's lockTriggerX
    if (!arenaLocked && areaIndex < stage01.areas.length && !areaClearedFlags[areaIndex]) {
      if (player.pos.x >= currentArea.lockTriggerX) {
        arenaLocked = true;
        waveIndex = 0;
        triggerWave(areaIndex, waveIndex);
      }
    }

    const minX = arenaLocked ? currentArea.startX + 1 : -11.5;
    const maxX = arenaLocked ? currentArea.endX - 1 : (areaIndex < stage01.areas.length ? currentArea.endX + 12 : 101);

    const playerMove = getPlayerMoveVector();
    const allyMove = updateAllyAI(dt);
    updateFighter(player, playerMove, enemies, dt, minX, maxX);
    updateFighter(ally, allyMove, enemies, dt, minX, maxX);

    const heroesList = [player, ally];
    for (const e of enemies) {
      const eMove = updateEnemyAI(e, dt);
      updateFighter(e, eMove, heroesList, dt, minX - 1.5, maxX + 1.5);
    }

    // Clean up KO'd enemies after brief fall
    for (let i = enemies.length - 1; i >= 0; i--) {
      if (enemies[i].isKO && enemies[i].koTimer > 0.9) {
        scene.remove(enemies[i].rig.root);
        enemies.splice(i, 1);
      }
    }

    // Pickups collection
    for (const p of pickups) {
      if (p.collected) continue;
      p.mesh.rotation.y += dt * 3;
      p.mesh.position.y = 0.8 + Math.sin(now * 0.006) * 0.16;
      const d = Math.hypot(player.pos.x - p.x, player.pos.z - p.z);
      if (d < 1.2) {
        p.collected = true;
        p.mesh.visible = false;
        if (p.kind.startsWith("heal")) {
          const heal = p.kind === "heal_medium" ? 55 : 32;
          player.hp = Math.min(player.config.maxHp, player.hp + heal);
          ally.hp = Math.min(ally.config.maxHp, ally.hp + heal * 0.6);
        } else {
          player.special = Math.min(player.config.maxSpecial, player.special + 50);
        }
      }
    }

    // Check wave completion
    if (arenaLocked && enemies.length === 0) {
      waveIndex++;
      if (waveIndex < currentArea.waves.length) {
        triggerWave(areaIndex, waveIndex);
      } else {
        arenaLocked = false;
        areaClearedFlags[areaIndex] = true;
        if (areaIndex === stage01.areas.length - 1) {
          screen = "victory";
        } else {
          areaIndex++;
        }
      }
    }

    if (player.isKO && ally.isKO) {
      screen = "defeat";
    } else if (player.isKO && !ally.isKO) {
      // Auto-swap into living ally for smooth co-op feel
      swapHero(ally.config.id);
    }

    camRig.minFocusX = Math.max(-2.5, minX + 6.5);
    camRig.maxFocusX = Math.max(camRig.minFocusX, maxX - 5.5);
    camRig.update([player.pos, ally.pos], dt);
  }

  renderer.render(scene, camRig.camera);

  const boss = enemies.find((e) => e.config.isBoss) ?? null;
  const showGo = screen === "playing" && !arenaLocked && areaIndex > 0 && areaIndex < stage01.areas.length && enemies.length === 0;

  hud.render({
    screen,
    selectedHeroId,
    playerName: player.config.name,
    playerRole: player.config.defenseType === "guard_parry" ? "Guarda/Parry" : "Esquiva",
    playerHp: player.hp,
    playerMaxHp: player.config.maxHp,
    playerSp: player.special,
    playerMaxSp: player.config.maxSpecial,
    allyName: ally.config.name,
    allyHp: ally.hp,
    allyMaxHp: ally.config.maxHp,
    areaId: currentArea.id,
    areaName: currentArea.name,
    waveInfo: arenaLocked ? `Onda ${waveIndex + 1}/${currentArea.waves.length}` : "Avance",
    comboCount,
    showGoArrow: showGo,
    bossName: boss ? boss.config.name : null,
    bossHp: boss ? boss.hp : 0,
    bossMaxHp: boss ? boss.config.maxHp : 1,
    bossPhase2: boss ? boss.isPhase2 : false,
    inspectorOpen,
    playerState: player.state,
    playerTripoStatus: player.rig.tripoStatus,
    activeClip: player.timeline.currentClip,
    normalizedTime: player.timeline.normalizedTime,
    phase: player.timeline.phase,
    canCancel: player.timeline.canCancel,
    inHitstop: player.timeline.hitstopRemaining > 0,
    enemiesRemaining: enemies.length,
    throwsPerformed,
  });
}

requestAnimationFrame(loop);
