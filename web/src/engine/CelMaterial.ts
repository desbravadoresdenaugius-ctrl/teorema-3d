import * as THREE from "three";

let cachedGradientMap: THREE.DataTexture | null = null;
const outlineMaterialCache = new Map<string, THREE.MeshBasicMaterial>();

/**
 * 3-band quantized toon ramp texture (shadow / midtone / lit).
 * Mirrors Assets/Shaders/Teorema3DCelURP.shader for cohesive NPR rendering.
 */
export function getCelGradientMap(): THREE.DataTexture {
  if (cachedGradientMap) return cachedGradientMap;
  const data = new Uint8Array([
    98, 98, 98, 255,
    182, 182, 182, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedGradientMap = tex;
  return tex;
}

export function createCelMaterial(
  color: THREE.ColorRepresentation,
  options?: { emissive?: THREE.ColorRepresentation; emissiveIntensity?: number; map?: THREE.Texture | null }
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getCelGradientMap(),
    map: options?.map ?? null,
    emissive: options?.emissive !== undefined ? new THREE.Color(options.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: options?.emissiveIntensity ?? 0,
  });
}

export function getOutlineMaterial(colorHex = "#140d1d"): THREE.MeshBasicMaterial {
  const existing = outlineMaterialCache.get(colorHex);
  if (existing) return existing;
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(colorHex),
    side: THREE.BackSide,
  });
  outlineMaterialCache.set(colorHex, mat);
  return mat;
}

/**
 * Adds a crisp inverted-hull ink outline child mesh to any geometry.
 */
export function createOutlinedMesh(
  geometry: THREE.BufferGeometry,
  color: THREE.ColorRepresentation,
  outlineScale = 1.045,
  emissive?: THREE.ColorRepresentation,
  emissiveIntensity = 0
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    geometry,
    createCelMaterial(color, { emissive, emissiveIntensity })
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const outline = new THREE.Mesh(geometry, getOutlineMaterial("#140d1d"));
  outline.scale.setScalar(outlineScale);
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.userData.isOutline = true;
  mesh.add(outline);

  return mesh;
}

/**
 * Converts an imported Tripo GLB scene into Teorema 3D's Cel-Shaded NPR style with inverted-hull outlines.
 */
export function applyCelStyleToGLTF(root: THREE.Object3D, outlineScale = 1.028): void {
  const toAddOutline: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !obj.userData.isOutline) {
      const srcMat = obj.material as THREE.MeshStandardMaterial | undefined;
      const color = srcMat?.color ? srcMat.color.clone() : new THREE.Color(0xffffff);
      const map = srcMat?.map ?? null;
      obj.material = createCelMaterial(color, { map });
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (!(obj instanceof THREE.SkinnedMesh)) {
        toAddOutline.push(obj);
      }
    }
  });

  for (const mesh of toAddOutline) {
    const outline = new THREE.Mesh(mesh.geometry, getOutlineMaterial("#140d1d"));
    outline.scale.setScalar(outlineScale);
    outline.userData.isOutline = true;
    mesh.add(outline);
  }
}
