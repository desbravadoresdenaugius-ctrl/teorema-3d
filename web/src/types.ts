export type AnimationPhase = "Startup" | "Active" | "Recovery";

export type FighterState =
  | "Idle"
  | "Move"
  | "Jump"
  | "AttackCombo"
  | "AirAttack"
  | "Special"
  | "Grabbing"
  | "Grabbed"
  | "Thrown"
  | "Defense"
  | "Hitstun"
  | "Knockdown"
  | "Getup"
  | "KO";

export interface AnimationEventClip {
  clipName: string;
  durationSec: number;
  blendInSec: number;
  hitboxStart: number;
  hitboxEnd: number;
  comboCancelStart: number;
  hitstopSec: number;
  damageMult: number;
  rangeMeters: number;
  angleDeg: number;
  knockback3D: { horizontal: number; vertical: number };
  lungeSpeed: number;
  canGrab: boolean;
  knockdown: boolean;
  specialCost?: number;
}

export interface HeroPalette {
  primary: string;
  secondary: string;
  accent: string;
  skin: string;
  weapon: string;
  hair: string;
  trim: string;
}

export interface HeroRosterEntry {
  id: string;
  slot: number;
  status: string;
  name: string;
  race: string;
  dndClass: string;
  role: string;
  weightClass: string;
  weapon: string;
  defenseType: string;
  dimensions3D: { heightMeters: number; radiusMeters: number; reachMeters: number };
  movement3D?: {
    walkSpeed: number;
    sprintSpeed: number;
    jumpVelocity: number;
    gravity: number;
    turnSpeedDeg: number;
  };
  stats: { hp: number; atk: number; spd: number; mag: number; specialMax: number };
  palette?: HeroPalette;
  tripo: {
    conceptArt?: string;
    glbPath: string;
    tripoPrompt?: string;
    targetHeightMeters: number;
  };
  animations?: {
    combo1: AnimationEventClip;
    combo2: AnimationEventClip;
    combo3: AnimationEventClip;
    airAttack: AnimationEventClip;
    special: AnimationEventClip;
    defense: AnimationEventClip;
    grabThrow: AnimationEventClip;
  };
}

export interface StagePropDef {
  kind: string;
  x: number;
  z: number;
  destructible?: boolean;
  loot?: string;
}

export interface StageAreaDef {
  id: string;
  name: string;
  startX: number;
  endX: number;
  lockTriggerX: number;
  groundColor: string;
  accentColor: string;
  skyTop: string;
  skyBottom: string;
  isBossArea?: boolean;
  props: StagePropDef[];
  waves: { enemies: { archetype: string; offsetX: number; z: number }[] }[];
}

export interface EnemyArchetypeDef {
  name: string;
  hp: number;
  atk: number;
  speed: number;
  heightMeters: number;
  radiusMeters: number;
  reachMeters: number;
  attackCooldown: number;
  telegraphSec: number;
  isBoss: boolean;
  phase2HpRatio?: number;
  palette: { primary: string; secondary: string; accent: string; skin: string };
  tripo?: { glbPath: string; tripoPrompt?: string };
}

export interface Stage01Document {
  stageNumber: string;
  stageId: string;
  name: string;
  laneHalfDepth: number;
  areas: StageAreaDef[];
  enemyArchetypes: Record<string, EnemyArchetypeDef>;
}
