import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { applyCelStyleToGLTF, createOutlinedMesh } from "../engine/CelMaterial";
import type { FighterState } from "../types";

export interface RigColors {
  primary: string;
  secondary: string;
  accent: string;
  skin: string;
  weapon?: string;
  hair?: string;
  trim?: string;
}

export interface RigSpec {
  id: string;
  heightMeters: number;
  radiusMeters: number;
  colors: RigColors;
  glbUrl?: string;
  weaponKind: "rapier" | "axe" | "spear" | "claw" | "dagger" | "quadruped" | "boss_halberd";
  isHeavy?: boolean;
  isBoss?: boolean;
}

const gltfLoader = new GLTFLoader();

/**
 * Dual-mode 3D Character Rig:
 * 1. Procedural articulated cel-shaded rig (instant zero-latency fallback).
 * 2. Automatic Tripo GLB loader (if /models/<id>.glb exists), applying Cel-Shading
 *    and playing embedded skeletal clips or root-level event-driven motion.
 */
export class CharacterRig3D {
  public readonly root = new THREE.Group();
  public readonly modelContainer = new THREE.Group();
  public readonly shadowDisc: THREE.Mesh;
  public readonly telegraphRing: THREE.Mesh;
  public usingTripoGlb = false;
  public tripoStatus: "procedural_fallback" | "loading_glb" | "glb_active" = "procedural_fallback";

  private torso = new THREE.Group();
  private head = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private legL = new THREE.Group();
  private legR = new THREE.Group();
  private capeOrTail = new THREE.Group();
  private weaponPivot = new THREE.Group();
  private shieldBubble: THREE.Mesh | null = null;
  private slashArc: THREE.Mesh;

  private gltfMixer: THREE.AnimationMixer | null = null;
  private gltfRoot: THREE.Object3D | null = null;
  private flashTimer = 0;
  private baseScaleY = 1;
  private runPhase = 0;

  constructor(private readonly spec: RigSpec) {
    this.root.add(this.modelContainer);

    // Contact shadow disc
    const shadowGeo = new THREE.CircleGeometry(spec.radiusMeters * 1.25, 20);
    shadowGeo.rotateX(-Math.PI / 2);
    this.shadowDisc = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({ color: 0x0b0712, transparent: true, opacity: 0.42, depthWrite: false })
    );
    this.shadowDisc.position.y = 0.03;
    this.root.add(this.shadowDisc);

    // Enemy/Boss attack telegraph ring on ground
    const teleGeo = new THREE.RingGeometry(spec.radiusMeters * 1.1, spec.radiusMeters * 2.25, 28);
    teleGeo.rotateX(-Math.PI / 2);
    this.telegraphRing = new THREE.Mesh(
      teleGeo,
      new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false })
    );
    this.telegraphRing.position.y = 0.05;
    this.root.add(this.telegraphRing);

    // Stylized comic slash arc VFX
    const arcGeo = new THREE.RingGeometry(spec.radiusMeters * 1.25, spec.radiusMeters * 3.1, 20, 1, -0.95, 1.9);
    arcGeo.rotateX(-Math.PI / 2);
    this.slashArc = new THREE.Mesh(
      arcGeo,
      new THREE.MeshBasicMaterial({
        color: spec.colors.accent,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.slashArc.position.set(0, spec.heightMeters * 0.56, 0.25);
    this.modelContainer.add(this.slashArc);

    this.buildProceduralRig();
    if (spec.glbUrl) {
      this.tryLoadTripoGlb(spec.glbUrl);
    }
  }

  private buildProceduralRig(): void {
    const h = this.spec.heightMeters;
    const c = this.spec.colors;

    if (this.spec.weaponKind === "quadruped") {
      // Watchdog / Cão de Guarda
      const body = createOutlinedMesh(new THREE.BoxGeometry(0.55, 0.42, 0.95), c.primary, 1.06);
      body.position.set(0, 0.56, 0);
      this.torso.add(body);

      const collar = createOutlinedMesh(new THREE.BoxGeometry(0.60, 0.14, 0.18), c.secondary, 1.06);
      collar.position.set(0, 0.62, 0.36);
      this.torso.add(collar);

      const head = createOutlinedMesh(new THREE.BoxGeometry(0.42, 0.34, 0.48), c.skin, 1.06);
      head.position.set(0, 0.22, 0.56);
      this.head.add(head);

      const eyeGeo = new THREE.SphereGeometry(0.045, 8, 8);
      const eyeMat = new THREE.MeshBasicMaterial({ color: c.accent });
      for (const sx of [-0.12, 0.12]) {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(sx, 0.28, 0.78);
        this.head.add(eye);
      }

      this.torso.add(this.head);

      const legGeo = new THREE.BoxGeometry(0.16, 0.44, 0.16);
      const fl = createOutlinedMesh(legGeo, c.primary, 1.06);
      fl.position.set(-0.2, -0.22, 0.32);
      this.legL.position.set(0, 0.44, 0);
      this.legL.add(fl);
      const br = createOutlinedMesh(legGeo, c.primary, 1.06);
      br.position.set(0.2, -0.22, -0.32);
      this.legL.add(br);

      const fr = createOutlinedMesh(legGeo, c.primary, 1.06);
      fr.position.set(0.2, -0.22, 0.32);
      this.legR.position.set(0, 0.44, 0);
      this.legR.add(fr);
      const bl = createOutlinedMesh(legGeo, c.primary, 1.06);
      bl.position.set(-0.2, -0.22, -0.32);
      this.legR.add(bl);

      this.modelContainer.add(this.torso, this.legL, this.legR);
      return;
    }

    // Humanoid / Hero / Boss articulated rig
    const bulk = this.spec.isBoss ? 1.38 : this.spec.isHeavy ? 1.24 : 1.0;
    const legH = h * 0.36;
    const torsoH = h * 0.34;
    const headR = h * 0.135;

    // Legs
    const legGeo = new THREE.CapsuleGeometry(0.105 * bulk * (h / 1.75), legH * 0.56, 6, 10);
    const legLMesh = createOutlinedMesh(legGeo, c.secondary, 1.06);
    legLMesh.position.y = -legH * 0.5;
    this.legL.position.set(-0.145 * bulk * (h / 1.75), legH, 0);
    this.legL.add(legLMesh);

    const legRMesh = createOutlinedMesh(legGeo, c.secondary, 1.06);
    legRMesh.position.y = -legH * 0.5;
    this.legR.position.set(0.145 * bulk * (h / 1.75), legH, 0);
    this.legR.add(legRMesh);

    // Torso
    this.torso.position.set(0, legH, 0);
    const chest = createOutlinedMesh(
      new THREE.CylinderGeometry(0.24 * bulk * (h / 1.75), 0.19 * bulk * (h / 1.75), torsoH, 10),
      c.primary,
      1.055
    );
    chest.position.y = torsoH * 0.5;
    this.torso.add(chest);

    // Belt / trim
    const belt = createOutlinedMesh(
      new THREE.CylinderGeometry(0.21 * bulk * (h / 1.75), 0.21 * bulk * (h / 1.75), torsoH * 0.18, 10),
      c.trim ?? c.accent,
      1.05
    );
    belt.position.y = torsoH * 0.12;
    this.torso.add(belt);

    // Signature shoulder pads / fur mantle for Barbarof / Boss
    if (this.spec.isHeavy || this.spec.isBoss) {
      const mantle = createOutlinedMesh(
        new THREE.SphereGeometry(0.32 * bulk * (h / 1.75), 10, 8),
        this.spec.isBoss ? c.secondary : "#5b3b24",
        1.05
      );
      mantle.scale.set(1.25, 0.55, 0.85);
      mantle.position.set(0, torsoH * 0.96, -0.02);
      this.torso.add(mantle);
    }

    // Back accessory: Lute for Grace, Cape for Boss/Soldier
    this.capeOrTail.position.set(0, torsoH * 0.88, -0.18 * bulk);
    if (this.spec.id === "grace") {
      const lute = createOutlinedMesh(new THREE.SphereGeometry(0.18, 10, 8), "#a6632b", 1.06);
      lute.scale.set(0.85, 1.15, 0.45);
      lute.position.set(0, -0.18, -0.08);
      lute.rotation.z = 0.45;
      this.capeOrTail.add(lute);
    } else if (this.spec.isBoss || this.spec.id === "escama_draconica" || this.spec.id === "escama_draconato_elite") {
      const cape = createOutlinedMesh(
        new THREE.BoxGeometry(0.46 * bulk * (h / 1.75), torsoH * 1.45, 0.06),
        c.secondary,
        1.05
      );
      cape.position.set(0, -torsoH * 0.68, -0.05);
      this.capeOrTail.add(cape);
    }
    this.torso.add(this.capeOrTail);

    // Head
    this.head.position.set(0, torsoH + headR * 0.92, 0);
    const skull = createOutlinedMesh(new THREE.SphereGeometry(headR, 12, 10), c.skin, 1.055);
    this.head.add(skull);

    // Hair / Crest / Helmet
    if (this.spec.id === "grace") {
      const hair = createOutlinedMesh(new THREE.SphereGeometry(headR * 1.08, 10, 8), c.hair ?? "#b83b28", 1.05);
      hair.position.set(0, headR * 0.2, -headR * 0.12);
      this.head.add(hair);
      const pony = createOutlinedMesh(new THREE.ConeGeometry(headR * 0.55, headR * 2.2, 8), "#42e8ff", 1.06);
      pony.position.set(0, -headR * 0.2, -headR * 1.1);
      pony.rotation.x = -1.1;
      this.head.add(pony);
    } else if (this.spec.id === "barbarof") {
      const dreads = createOutlinedMesh(new THREE.CylinderGeometry(headR * 0.96, headR * 1.15, headR * 0.72, 8), c.hair ?? "#28201d", 1.05);
      dreads.position.set(0, headR * 0.78, -headR * 0.24);
      this.head.add(dreads);
    } else if (this.spec.isBoss) {
      const helm = createOutlinedMesh(new THREE.ConeGeometry(headR * 1.05, headR * 1.2, 6), c.primary, 1.05);
      helm.position.set(0, headR * 0.9, 0);
      this.head.add(helm);
      for (const sx of [-1, 1]) {
        const horn = createOutlinedMesh(new THREE.ConeGeometry(headR * 0.25, headR * 1.1, 6), c.accent, 1.06);
        horn.position.set(sx * headR * 0.95, headR * 0.85, 0.05);
        horn.rotation.z = -sx * 0.65;
        this.head.add(horn);
      }
    } else {
      const cap = createOutlinedMesh(new THREE.SphereGeometry(headR * 1.05, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), c.secondary, 1.05);
      cap.position.y = headR * 0.1;
      this.head.add(cap);
    }

    // Eyes facing +Z
    const eyeGeo = new THREE.SphereGeometry(headR * 0.16, 8, 8);
    const eyeMat = new THREE.MeshBasicMaterial({ color: this.spec.isBoss ? "#ff3b3b" : "#111018" });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(sx * headR * 0.36, headR * 0.08, headR * 0.88);
      this.head.add(eye);
    }
    this.torso.add(this.head);

    // Arms
    const armLen = h * 0.31;
    const armGeo = new THREE.CapsuleGeometry(0.082 * bulk * (h / 1.75), armLen * 0.55, 6, 8);
    this.armL.position.set(-0.31 * bulk * (h / 1.75), torsoH * 0.86, 0);
    const armLMesh = createOutlinedMesh(armGeo, c.skin, 1.06);
    armLMesh.position.y = -armLen * 0.42;
    this.armL.add(armLMesh);

    this.armR.position.set(0.31 * bulk * (h / 1.75), torsoH * 0.86, 0);
    const armRMesh = createOutlinedMesh(armGeo, c.skin, 1.06);
    armRMesh.position.y = -armLen * 0.42;
    this.armR.add(armRMesh);

    // Weapon in right hand pivot
    this.weaponPivot.position.set(0, -armLen * 0.82, 0.08);
    this.buildWeapon(h);
    this.armR.add(this.weaponPivot);

    this.torso.add(this.armL, this.armR);

    // Guard / Parry barrier bubble for Barbarof
    if (this.spec.id === "barbarof") {
      this.shieldBubble = new THREE.Mesh(
        new THREE.SphereGeometry(h * 0.62, 16, 12),
        new THREE.MeshBasicMaterial({
          color: c.accent,
          transparent: true,
          opacity: 0,
          wireframe: true,
          depthWrite: false,
        })
      );
      this.shieldBubble.position.y = h * 0.5;
      this.modelContainer.add(this.shieldBubble);
    }

    this.modelContainer.add(this.legL, this.legR, this.torso);
  }

  private buildWeapon(h: number): void {
    const c = this.spec.colors;
    const wColor = c.weapon ?? "#dce6f2";
    switch (this.spec.weaponKind) {
      case "rapier": {
        const hilt = createOutlinedMesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 8), "#e5b84b", 1.08);
        hilt.rotation.x = Math.PI / 2;
        const blade = createOutlinedMesh(new THREE.ConeGeometry(0.032, h * 0.72, 6), wColor, 1.08, c.accent, 0.15);
        blade.rotation.x = Math.PI / 2;
        blade.position.z = h * 0.38;
        this.weaponPivot.add(hilt, blade);
        break;
      }
      case "axe": {
        const shaft = createOutlinedMesh(new THREE.CylinderGeometry(0.042, 0.042, h * 0.88, 6), "#4d3523", 1.07);
        shaft.rotation.x = Math.PI / 2;
        shaft.position.z = h * 0.28;
        const head = createOutlinedMesh(new THREE.BoxGeometry(0.12, 0.58, 0.42), wColor, 1.06, c.accent, 0.85);
        head.position.z = h * 0.62;
        this.weaponPivot.add(shaft, head);
        break;
      }
      case "boss_halberd": {
        const shaft = createOutlinedMesh(new THREE.CylinderGeometry(0.055, 0.055, h * 1.08, 6), "#2e2028", 1.06);
        shaft.rotation.x = Math.PI / 2;
        shaft.position.z = h * 0.32;
        const blade = createOutlinedMesh(new THREE.BoxGeometry(0.12, 0.72, 0.55), c.accent, 1.06, c.accent, 0.55);
        blade.position.z = h * 0.75;
        this.weaponPivot.add(shaft, blade);
        break;
      }
      default: {
        const spear = createOutlinedMesh(new THREE.CylinderGeometry(0.032, 0.032, h * 0.78, 6), "#61442c", 1.06);
        spear.rotation.x = Math.PI / 2;
        spear.position.z = h * 0.28;
        const tip = createOutlinedMesh(new THREE.ConeGeometry(0.075, 0.28, 6), wColor, 1.07);
        tip.rotation.x = Math.PI / 2;
        tip.position.z = h * 0.74;
        this.weaponPivot.add(spear, tip);
        break;
      }
    }
  }

  private tryLoadTripoGlb(url: string): void {
    this.tripoStatus = "loading_glb";
    fetch(url, { method: "HEAD" })
      .then((res) => {
        if (!res.ok) {
          this.tripoStatus = "procedural_fallback";
          return;
        }
        gltfLoader.load(
          url,
          (gltf) => {
            const scene = gltf.scene;
            const box = new THREE.Box3().setFromObject(scene);
            const size = new THREE.Vector3();
            box.getSize(size);
            const scale = this.spec.heightMeters / Math.max(0.1, size.y);
            scene.scale.setScalar(scale);
            scene.position.y = -box.min.y * scale;
            applyCelStyleToGLTF(scene);

            // Hide procedural parts while keeping VFX / shadow / telegraph active
            this.legL.visible = false;
            this.legR.visible = false;
            this.torso.visible = false;
            this.modelContainer.add(scene);
            this.gltfRoot = scene;
            if (gltf.animations && gltf.animations.length > 0) {
              this.gltfMixer = new THREE.AnimationMixer(scene);
              this.gltfMixer.clipAction(gltf.animations[0]).play();
            }
            this.usingTripoGlb = true;
            this.tripoStatus = "glb_active";
          },
          undefined,
          () => {
            this.tripoStatus = "procedural_fallback";
          }
        );
      })
      .catch(() => {
        this.tripoStatus = "procedural_fallback";
      });
  }

  public triggerHitFlash(): void {
    this.flashTimer = 0.11;
  }

  public setTelegraph(alpha: number): void {
    const mat = this.telegraphRing.material as THREE.MeshBasicMaterial;
    mat.opacity = Math.max(0, Math.min(0.85, alpha));
    const s = 0.95 + Math.sin(performance.now() * 0.025) * 0.1;
    this.telegraphRing.scale.setScalar(s);
  }

  public updatePose(
    state: FighterState,
    normalizedTime: number,
    isHitboxActive: boolean,
    moveSpeedRatio: number,
    comboStep: number,
    dt: number,
    inHitstop: boolean
  ): void {
    if (this.gltfMixer && !inHitstop) {
      this.gltfMixer.update(dt);
    }

    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
      const s = 1 + this.flashTimer * 1.1;
      this.modelContainer.scale.set(s, this.baseScaleY, s);
    } else {
      this.modelContainer.scale.set(1, this.baseScaleY, 1);
    }

    // Slash arc VFX strictly locked to normalized Active window
    const arcMat = this.slashArc.material as THREE.MeshBasicMaterial;
    if ((state === "AttackCombo" || state === "AirAttack" || state === "Special") && isHitboxActive) {
      arcMat.opacity = state === "Special" ? 0.85 : 0.65;
      this.slashArc.rotation.y = (normalizedTime - 0.35) * 4.2 + comboStep * 0.9;
      this.slashArc.scale.setScalar(state === "Special" ? 1.55 : 1.0);
    } else {
      arcMat.opacity = 0;
    }

    if (this.shieldBubble) {
      const bMat = this.shieldBubble.material as THREE.MeshBasicMaterial;
      bMat.opacity = state === "Defense" ? 0.55 : 0;
      this.shieldBubble.rotation.y += dt * 3;
    }

    // Reset default orientation
    this.modelContainer.rotation.set(0, 0, 0);
    this.modelContainer.position.set(0, 0, 0);

    if (this.usingTripoGlb && this.gltfRoot) {
      // Dynamic event-driven root animation for static/auto-rigged Tripo GLB
      if (state === "Move") {
        this.runPhase += dt * (8 + moveSpeedRatio * 5);
        this.modelContainer.position.y = Math.abs(Math.sin(this.runPhase)) * 0.11;
        this.modelContainer.rotation.x = 0.12 * moveSpeedRatio;
      } else if (state === "AttackCombo" || state === "Special") {
        this.modelContainer.rotation.x = Math.sin(normalizedTime * Math.PI) * 0.34;
        this.modelContainer.rotation.y = Math.sin(normalizedTime * Math.PI * 2) * (state === "Special" ? 2.2 : 0.55);
      } else if (state === "Knockdown" || state === "KO") {
        this.modelContainer.rotation.x = -Math.PI * 0.48;
        this.modelContainer.position.y = 0.32;
      } else if (state === "Hitstun") {
        this.modelContainer.rotation.x = -0.28;
      }
      return;
    }

    // Procedural articulated rig driven by normalized time (0..1)
    const t = performance.now() * 0.001;
    this.torso.rotation.set(0, 0, 0);
    this.armL.rotation.set(0, 0, 0.15);
    this.armR.rotation.set(0, 0, -0.15);
    this.legL.rotation.set(0, 0, 0);
    this.legR.rotation.set(0, 0, 0);
    this.capeOrTail.rotation.x = Math.sin(t * 3.0) * 0.12;

    switch (state) {
      case "Idle": {
        this.torso.position.y = this.spec.heightMeters * 0.36 + Math.sin(t * 3.2) * 0.025;
        this.armR.rotation.x = -0.25 + Math.sin(t * 2.2) * 0.06;
        break;
      }
      case "Move": {
        this.runPhase += dt * (9.5 + moveSpeedRatio * 4.5);
        const swing = Math.sin(this.runPhase);
        this.legL.rotation.x = swing * 0.72;
        this.legR.rotation.x = -swing * 0.72;
        this.armL.rotation.x = -swing * 0.62;
        this.armR.rotation.x = swing * 0.45 - 0.35;
        this.torso.rotation.x = 0.18;
        this.capeOrTail.rotation.x = 0.35 + Math.abs(swing) * 0.25;
        break;
      }
      case "Jump": {
        this.legL.rotation.x = -0.45;
        this.legR.rotation.x = 0.35;
        this.armR.rotation.x = -0.8;
        this.armL.rotation.x = -0.5;
        break;
      }
      case "AttackCombo": {
        const swingPhase = Math.sin(normalizedTime * Math.PI);
        if (comboStep === 1) {
          this.torso.rotation.y = (normalizedTime - 0.35) * 1.4;
          this.armR.rotation.x = -1.25 - swingPhase * 0.45;
        } else if (comboStep === 2) {
          this.torso.rotation.y = -(normalizedTime - 0.4) * 1.8;
          this.armR.rotation.x = -1.5;
          this.armR.rotation.z = -0.8 + normalizedTime * 1.7;
        } else {
          // Finisher pirouette / colossal slam
          this.modelContainer.rotation.y = normalizedTime * Math.PI * 2;
          this.armR.rotation.x = -2.2 + swingPhase * 1.5;
          this.torso.rotation.x = 0.28 * swingPhase;
        }
        break;
      }
      case "AirAttack": {
        this.modelContainer.rotation.x = normalizedTime * 0.55;
        this.armR.rotation.x = -1.9 + normalizedTime * 1.6;
        break;
      }
      case "Special": {
        this.modelContainer.rotation.y = normalizedTime * Math.PI * 4;
        this.armR.rotation.x = -1.55;
        this.armL.rotation.x = -1.55;
        break;
      }
      case "Defense": {
        if (this.spec.id === "grace") {
          this.modelContainer.rotation.x = normalizedTime * Math.PI * 2;
          this.modelContainer.position.y = Math.sin(normalizedTime * Math.PI) * 0.45;
        } else {
          this.armR.rotation.x = -1.25;
          this.armL.rotation.x = -1.25;
          this.torso.rotation.x = -0.15;
        }
        break;
      }
      case "Grabbing": {
        this.armL.rotation.x = -1.45;
        this.armR.rotation.x = -1.45;
        this.torso.rotation.y = Math.sin(normalizedTime * Math.PI) * 1.1;
        this.torso.rotation.x = 0.25;
        break;
      }
      case "Hitstun": {
        this.torso.rotation.x = -0.36;
        this.armL.rotation.x = -0.6;
        this.armR.rotation.x = -0.6;
        break;
      }
      case "Knockdown":
      case "Thrown":
      case "KO": {
        this.modelContainer.rotation.x = -Math.PI * 0.48;
        this.modelContainer.position.y = 0.24;
        break;
      }
      case "Getup": {
        this.modelContainer.rotation.x = -0.5;
        break;
      }
    }
  }
}
