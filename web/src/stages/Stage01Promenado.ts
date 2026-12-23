import * as THREE from "three";
import { createCelMaterial, createOutlinedMesh } from "../engine/CelMaterial";
import type { Stage01Document } from "../types";

export interface BreakableProp3D {
  mesh: THREE.Group;
  x: number;
  z: number;
  radius: number;
  hp: number;
  loot: string;
  destroyed: boolean;
}

export interface PickupOrb3D {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  kind: string;
  collected: boolean;
}

/**
 * Builds the continuous 3D environment for Stage 1 — O Desastre no Promenado:
 * 1A Praça Solar -> 1B Mercado Populis -> 1C Tenda do Circo Inkyr -> 1D Cais do Teorema (+ ship).
 */
export function buildStage01Scene(
  scene: THREE.Scene,
  stage: Stage01Document
): { props: BreakableProp3D[]; groundMeshes: THREE.Mesh[] } {
  const breakables: BreakableProp3D[] = [];
  const groundMeshes: THREE.Mesh[] = [];
  const halfDepth = stage.laneHalfDepth;

  // Build each area slab & themed architecture
  for (const area of stage.areas) {
    const len = area.endX - area.startX;
    const midX = (area.startX + area.endX) * 0.5;

    // Main playable walkway
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(len, 0.8, halfDepth * 2 + 1.8),
      createCelMaterial(area.groundColor)
    );
    floor.position.set(midX, -0.4, 0);
    floor.receiveShadow = true;
    scene.add(floor);
    groundMeshes.push(floor);

    // Decorative lane curb on back edge
    const curb = createOutlinedMesh(
      new THREE.BoxGeometry(len, 0.45, 0.7),
      area.accentColor,
      1.02
    );
    curb.position.set(midX, 0.18, -halfDepth - 0.8);
    scene.add(curb);

    // Subtle cobblestone / floor markings for strong 3D depth perception
    for (let x = area.startX + 2; x < area.endX; x += 4.5) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.03, halfDepth * 2),
        createCelMaterial("#5e4a38")
      );
      strip.position.set(x, 0.015, 0);
      strip.receiveShadow = true;
      scene.add(strip);
    }

    // Back wall / horizon scenery
    if (area.id === "1D") {
      // Ocean water behind pier
      const water = new THREE.Mesh(
        new THREE.PlaneGeometry(len + 36, 42),
        createCelMaterial("#1e6f8c", { emissive: "#0d3547", emissiveIntensity: 0.35 })
      );
      water.rotation.x = -Math.PI / 2;
      water.position.set(midX + 6, -1.25, -halfDepth - 18);
      scene.add(water);
    } else {
      const backWall = createOutlinedMesh(
        new THREE.BoxGeometry(len, 3.6, 1.4),
        area.id === "1C" ? "#7a2c38" : "#d9c8ab",
        1.01
      );
      backWall.position.set(midX, 1.8, -halfDepth - 4.2);
      scene.add(backWall);
    }

    if (area.id === "1A") {
      const leftWall = createOutlinedMesh(
        new THREE.BoxGeometry(1.4, 3.8, halfDepth * 2 + 12),
        "#cbb48f",
        1.01
      );
      leftWall.position.set(area.startX - 0.7, 1.9, -2.0);
      scene.add(leftWall);

      const leftApron = new THREE.Mesh(
        new THREE.BoxGeometry(24, 0.8, halfDepth * 2 + 12),
        createCelMaterial("#c9a97d")
      );
      leftApron.position.set(area.startX - 12, -0.42, -1.5);
      scene.add(leftApron);
    }

    // Props
    for (const p of area.props) {
      if (p.kind === "barrel") {
        const g = new THREE.Group();
        const barrel = createOutlinedMesh(new THREE.CylinderGeometry(0.5, 0.56, 1.12, 10), "#7d4f28", 1.05);
        barrel.position.y = 0.56;
        const band = createOutlinedMesh(new THREE.CylinderGeometry(0.54, 0.54, 0.12, 10), "#3c3b42", 1.04);
        band.position.y = 0.8;
        g.add(barrel, band);
        g.position.set(p.x, 0, p.z);
        scene.add(g);
        breakables.push({ mesh: g, x: p.x, z: p.z, radius: 0.65, hp: 20, loot: p.loot ?? "heal_small", destroyed: false });
      } else if (p.kind === "crate") {
        const g = new THREE.Group();
        const crate = createOutlinedMesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), "#a8743c", 1.05);
        crate.position.y = 0.525;
        g.add(crate);
        g.position.set(p.x, 0, p.z);
        scene.add(g);
        breakables.push({ mesh: g, x: p.x, z: p.z, radius: 0.72, hp: 20, loot: p.loot ?? "special_orb", destroyed: false });
      } else if (p.kind === "pillar") {
        const pillar = createOutlinedMesh(new THREE.CylinderGeometry(0.55, 0.65, 5.2, 8), "#efe0c4", 1.03);
        pillar.position.set(p.x, 2.6, p.z);
        scene.add(pillar);
      } else if (p.kind === "stall") {
        const stall = new THREE.Group();
        const base = createOutlinedMesh(new THREE.BoxGeometry(4.2, 1.25, 1.6), "#8a5a36", 1.03);
        base.position.y = 0.62;
        const roof = createOutlinedMesh(new THREE.BoxGeometry(4.6, 0.4, 2.2), "#c94438", 1.03);
        roof.position.y = 3.1;
        stall.add(base, roof);
        for (const sx of [-1.85, 1.85]) {
          const post = createOutlinedMesh(new THREE.BoxGeometry(0.22, 3.0, 0.22), "#5e3c22", 1.04);
          post.position.set(sx, 1.5, 0.7);
          stall.add(post);
        }
        stall.position.set(p.x, 0, p.z);
        scene.add(stall);
      } else if (p.kind === "tent_arch") {
        const arch = new THREE.Group();
        const canopy = createOutlinedMesh(new THREE.ConeGeometry(3.4, 4.2, 8), "#b82e3a", 1.03);
        canopy.position.y = 4.6;
        const banner = createOutlinedMesh(new THREE.CylinderGeometry(3.3, 3.3, 0.6, 8), "#f4c542", 1.03);
        banner.position.y = 2.65;
        arch.add(canopy, banner);
        arch.position.set(p.x, 0, p.z);
        scene.add(arch);
      } else if (p.kind === "teorema_ship") {
        const ship = new THREE.Group();
        const hull = createOutlinedMesh(new THREE.BoxGeometry(15.5, 3.2, 5.8), "#5e3a20", 1.02);
        hull.position.y = 1.1;
        const trim = createOutlinedMesh(new THREE.BoxGeometry(15.8, 0.45, 6.0), "#f0c850", 1.02);
        trim.position.y = 2.7;
        const mast = createOutlinedMesh(new THREE.CylinderGeometry(0.28, 0.36, 12, 8), "#472c18", 1.03);
        mast.position.set(-1.5, 7.2, 0);
        const sail = createOutlinedMesh(new THREE.BoxGeometry(7.2, 5.6, 0.25), "#f5ebd6", 1.02);
        sail.position.set(-1.5, 8.2, 1.1);
        ship.add(hull, trim, mast, sail);
        ship.position.set(p.x, -0.4, p.z);
        scene.add(ship);
      }
    }
  }

  return { props: breakables, groundMeshes };
}

export function spawnPickupOrb(parent: THREE.Object3D, x: number, z: number, kind: string): PickupOrb3D {
  const isHeal = kind.startsWith("heal");
  const mesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    createCelMaterial(isHeal ? "#48e878" : "#42e8ff", {
      emissive: isHeal ? "#1f8f45" : "#1876a8",
      emissiveIntensity: 0.9,
    })
  );
  mesh.position.set(x, 0.85, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return { mesh, x, z, kind, collected: false };
}
