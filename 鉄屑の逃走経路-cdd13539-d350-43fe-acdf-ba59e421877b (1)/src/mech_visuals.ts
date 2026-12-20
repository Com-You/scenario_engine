import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { PartCategory, PartDefinition, PartSlot } from './parts.js';

/**
 * Scalable 3D Visual, Surface-Detail & Mass-Production Pipeline for Modular Combat Walkers.
 *
 * Adding a new walker chassis or modular part automatically inherits:
 * 1) High-resolution procedural PBR textures (albedo, bump, roughness) for armor panels,
 *    rivets, weathered metallic edge-wear, gunmetal machining, and industrial hazard stripes.
 * 2) Reusable beveled/layered mechanical kitbashing sub-assemblies (plates, hydraulic pistons,
 *    cooling louver vents, multi-lens sensor optics, thruster bells, ammo drums).
 * 3) Articulated weapon & pod animation handles (`recoilSlide`, `barrelSpin`, `aimPivot`,
 *    `hatchTop`, `hatchBot`, `laserBlade`, `meleeSpike`) for visceral kinetic combat motion.
 * 4) Extensible registries (`registerPartVisualSpec`, `registerPartVisualBuilder`,
 *    `registerChassisDetailBlueprint`, `registerPartIcon`).
 */

export type PartVisualArchetype =
  // Hand weapons
  | 'autocannon'
  | 'smg'
  | 'shotgun'
  | 'sniper'
  | 'gatling'
  | 'rocket'
  | 'laser'
  | 'twin_laser'
  | 'railgun'
  | 'plasma'
  | 'flamer'
  | 'grenade'
  | 'pulse'
  | 'pile_cannon'
  | 'laser_blade'
  | 'crimson_blade'
  | 'heat_blade'
  | 'pilebunker'
  | 'impact_hammer'
  | 'power_knuckle'
  // Shoulders
  | 'shd_cannon'
  | 'shd_rail'
  | 'shd_beam_lance'
  | 'shd_plasma'
  | 'shd_twin_plasma'
  | 'shd_missile'
  | 'shd_flare'
  // Backpacks
  | 'pack_canister'
  | 'pack_missile'
  | 'pack_mortar'
  | 'pack_drone'
  | 'pack_repair_drone'
  | 'pack_shield_drone'
  | 'pack_thruster'
  // Heads
  | 'head_dish'
  | 'head_jammer'
  | 'head_targeter'
  | 'head_visor_wide'
  | 'head_crest_cmd'
  | 'head_siege_dome'
  // Torsos
  | 'torso_turbine'
  | 'torso_reactive'
  | 'torso_reactor'
  | 'torso_wedge'
  | 'torso_cage'
  // Arms
  | 'arm_blade_duelist'
  | 'arm_bastion'
  | 'arm_longbarrel'
  | 'arm_hydraulic'
  | 'arm_capacitor'
  // Legs
  | 'leg_reverse_joint'
  | 'leg_boost_biped'
  | 'leg_heavy'
  | 'leg_tank'
  | 'leg_fortress_tread'
  | 'leg_hover'
  | 'leg_quad'
  | 'leg_quad_thruster';

export interface PartVisualSpec {
  archetype?: PartVisualArchetype;
  /** Optional external .glb model URL mounted automatically onto the slot pivot. */
  glbUrl?: string;
  /** Optional external PNG/WebP/JPG icon URL for Hangar/Shop UI (falls back to tactical SVG). */
  iconUrl?: string;
  primaryColor?: number;
  accentColor?: number;
  glowColor?: number;
  scale?: number;
}

export interface PartMaterialPalette {
  armor: THREE.MeshStandardMaterial;
  armorSecondary: THREE.MeshStandardMaterial;
  gun: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  hazard: THREE.MeshStandardMaterial;
  opticDark: THREE.MeshStandardMaterial;
  cyan: THREE.MeshBasicMaterial;
  amber: THREE.MeshBasicMaterial;
  plasma: THREE.MeshBasicMaterial;
  magenta: THREE.MeshBasicMaterial;
  gold: THREE.MeshBasicMaterial;
  orange: THREE.MeshBasicMaterial;
  green: THREE.MeshBasicMaterial;
}

export interface BuiltPartVisual {
  group: THREE.Group;
  laserBlade?: THREE.Group;
  meleeSpike?: THREE.Object3D;
  /** Independently recoiling barrel/receiver sub-assembly (slides on local -Z when firing). */
  recoilSlide?: THREE.Object3D;
  /** Rotary barrel cluster (spins on local Z during gatling fire). */
  barrelSpin?: THREE.Object3D;
  /** Articulated elevating/aiming pivot for shoulder/backpack pods. */
  aimPivot?: THREE.Object3D;
  /** Top armored launch hatch that flips open on fire/deploy. */
  hatchTop?: THREE.Object3D;
  /** Bottom armored launch hatch that flips open on fire/deploy. */
  hatchBot?: THREE.Object3D;
}

export type PartVisualBuilderFn = (
  part: PartDefinition,
  slot: PartSlot,
  side: 1 | -1,
  mats: PartMaterialPalette,
  spec?: PartVisualSpec
) => BuiltPartVisual;

// --- Shared Procedural PBR Texture Factory (512x512 Albedo + Bump + Roughness) ---

export interface MechPbrTextureSet {
  armorMap: THREE.CanvasTexture;
  armorBump: THREE.CanvasTexture;
  armorRough: THREE.CanvasTexture;
  gunMap: THREE.CanvasTexture;
  gunBump: THREE.CanvasTexture;
  gunRough: THREE.CanvasTexture;
  hazardMap: THREE.CanvasTexture;
  hazardBump: THREE.CanvasTexture;
  hazardRough: THREE.CanvasTexture;
}

let cachedPbrSet: MechPbrTextureSet | null = null;

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates high-detail 512x512 procedural PBR maps shared across all walkers and modular parts:
 * - Armor: asymmetric military plating, recessed seams, chipped metallic edge-wear,
 *   hex rivets, vertical oil/rain weathering streaks, cooling louvers, and subtle stencils.
 * - Gunmetal: brushed machined steel, vent grooves, bolt fasteners, specular wear.
 * - Hazard: weathered black/amber diagonal caution striping with scuffed metal edges.
 */
export function getMechPbrTextures(): MechPbrTextureSet {
  if (cachedPbrSet) return cachedPbrSet;

  // Deterministic pseudo-random helper so textures are 100% reproducible
  let seed = 1337;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // === 1. ARMOR PLATE PBR SET (512x512) ===
  const S = 512;
  const [aColC, aCol] = makeCanvas(S);
  const [aBmpC, aBmp] = makeCanvas(S);
  const [aRghC, aRgh] = makeCanvas(S);

  // Neutral high-value painted alloy base (~0.84 luminance so armorTint stays vibrant & legible)
  aCol.fillStyle = '#cfd4cc';
  aCol.fillRect(0, 0, S, S);
  aBmp.fillStyle = '#808080';
  aBmp.fillRect(0, 0, S, S);
  // Painted matte base roughness (~0.64)
  aRgh.fillStyle = '#a4a4a4';
  aRgh.fillRect(0, 0, S, S);

  // Brushed alloy micro-grain & subtle tonal weathering patches
  for (let i = 0; i < 650; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const w = 12 + rand() * 58;
    const h = 1 + rand() * 3.5;
    const bright = rand() > 0.5;
    aCol.fillStyle = bright ? 'rgba(255,255,255,0.045)' : 'rgba(22,26,24,0.05)';
    aCol.fillRect(x, y, w, h);
    aRgh.fillStyle = bright ? 'rgba(130,130,130,0.08)' : 'rgba(195,195,195,0.08)';
    aRgh.fillRect(x, y, w, h);
  }

  // Subtle grime & oil rain-streaks descending from panel edges
  for (let i = 0; i < 42; i++) {
    const sx = rand() * S;
    const sy = rand() * S;
    const sh = 24 + rand() * 88;
    const sw = 2 + rand() * 7;
    const grad = aCol.createLinearGradient(sx, sy, sx, sy + sh);
    grad.addColorStop(0, 'rgba(28, 25, 20, 0.18)');
    grad.addColorStop(1, 'rgba(28, 25, 20, 0)');
    aCol.fillStyle = grad;
    aCol.fillRect(sx, sy, sw, sh);
    // Oil streaks slightly glossier
    aRgh.fillStyle = 'rgba(110, 110, 110, 0.18)';
    aRgh.fillRect(sx, sy, sw, sh * 0.6);
  }

  // Asymmetric military armor panel layout
  const panels: Array<[number, number, number, number, boolean]> = [
    [0, 0, 256, 204, false],
    [256, 0, 256, 148, false],
    [256, 148, 256, 204, true], // has vents
    [0, 204, 172, 308, false],
    [172, 204, 84, 308, false],
    [256, 352, 256, 160, false],
  ];

  for (const [px, py, pw, ph, hasVents] of panels) {
    // Slight per-panel value variation (authentic modular plate swap look)
    const shade = (rand() - 0.5) * 0.08;
    aCol.fillStyle = shade > 0 ? `rgba(255,255,255,${shade.toFixed(3)})` : `rgba(20,24,22,${(-shade).toFixed(3)})`;
    aCol.fillRect(px + 3, py + 3, pw - 6, ph - 6);

    // Deep recessed panel seam
    aCol.strokeStyle = 'rgba(16, 20, 22, 0.68)';
    aCol.lineWidth = 3.2;
    aCol.strokeRect(px + 1.5, py + 1.5, pw - 3, ph - 3);

    aBmp.strokeStyle = '#181818';
    aBmp.lineWidth = 4;
    aBmp.strokeRect(px + 1.5, py + 1.5, pw - 3, ph - 3);

    // Metallic chipped-paint edge wear along bevel (brighter albedo + lower roughness!)
    aCol.strokeStyle = 'rgba(246, 250, 245, 0.42)';
    aCol.lineWidth = 1.5;
    aCol.strokeRect(px + 5, py + 5, pw - 10, ph - 10);

    aBmp.strokeStyle = '#a8a8a8';
    aBmp.lineWidth = 1.5;
    aBmp.strokeRect(px + 5, py + 5, pw - 10, ph - 10);

    aRgh.strokeStyle = '#4a4a4a'; // exposed bare metal edge = glossy glint
    aRgh.lineWidth = 2.4;
    aRgh.strokeRect(px + 5, py + 5, pw - 10, ph - 10);

    // Random chipped edge scuffs along borders
    for (let c = 0; c < 10; c++) {
      const horiz = rand() > 0.5;
      const cx = horiz ? px + 8 + rand() * (pw - 16) : rand() > 0.5 ? px + 4 : px + pw - 9;
      const cy = horiz ? (rand() > 0.5 ? py + 4 : py + ph - 8) : py + 8 + rand() * (ph - 16);
      const cw = horiz ? 5 + rand() * 14 : 3 + rand() * 4;
      const ch = horiz ? 2 + rand() * 4 : 5 + rand() * 14;
      aCol.fillStyle = 'rgba(232, 238, 242, 0.36)';
      aCol.fillRect(cx, cy, cw, ch);
      aRgh.fillStyle = '#383838';
      aRgh.fillRect(cx, cy, cw, ch);
    }

    // Corner & edge hex bolts / rivets
    const inset = 14;
    const rivets: Array<[number, number]> = [
      [px + inset, py + inset],
      [px + pw - inset, py + inset],
      [px + inset, py + ph - inset],
      [px + pw - inset, py + ph - inset],
    ];
    if (pw >= 200) {
      rivets.push([px + pw * 0.5, py + inset], [px + pw * 0.5, py + ph - inset]);
    }
    if (ph >= 200) {
      rivets.push([px + inset, py + ph * 0.5], [px + pw - inset, py + ph * 0.5]);
    }
    for (const [rx, ry] of rivets) {
      aCol.fillStyle = 'rgba(22, 26, 28, 0.56)';
      aCol.beginPath();
      aCol.arc(rx + 0.8, ry + 0.8, 3.4, 0, Math.PI * 2);
      aCol.fill();

      aCol.fillStyle = 'rgba(225, 232, 230, 0.72)';
      aCol.beginPath();
      aCol.arc(rx - 0.5, ry - 0.5, 2.3, 0, Math.PI * 2);
      aCol.fill();

      aBmp.fillStyle = '#d8d8d8';
      aBmp.beginPath();
      aBmp.arc(rx, ry, 3.2, 0, Math.PI * 2);
      aBmp.fill();

      aRgh.fillStyle = '#484848';
      aRgh.beginPath();
      aRgh.arc(rx, ry, 3.0, 0, Math.PI * 2);
      aRgh.fill();
    }

    // Recessed cooling louver vents on designated panel
    if (hasVents) {
      const vx = px + 36;
      const vw = pw - 72;
      for (let i = 0; i < 6; i++) {
        const vy = py + 38 + i * 22;
        aCol.fillStyle = 'rgba(18, 22, 24, 0.62)';
        aCol.fillRect(vx, vy, vw, 9);
        aCol.fillStyle = 'rgba(240, 245, 240, 0.28)';
        aCol.fillRect(vx, vy + 9, vw, 2);

        aBmp.fillStyle = '#181818';
        aBmp.fillRect(vx, vy, vw, 9);
        aBmp.fillStyle = '#b4b4b4';
        aBmp.fillRect(vx, vy + 9, vw, 2.5);

        aRgh.fillStyle = '#d0d0d0';
        aRgh.fillRect(vx, vy, vw, 9);
      }
    }
  }

  // Subtle industrial military stencil markings (low-contrast, original faction codes)
  aCol.save();
  aCol.fillStyle = 'rgba(245, 242, 230, 0.24)';
  aCol.font = 'bold 18px monospace';
  aCol.fillText('M-09 // SEC', 26, 46);
  aCol.fillRect(26, 54, 72, 3);
  aCol.fillStyle = 'rgba(230, 170, 68, 0.28)';
  aCol.fillRect(26, 62, 40, 5);
  // Maintenance warning triangle on lower panel
  aCol.strokeStyle = 'rgba(240, 182, 72, 0.30)';
  aCol.lineWidth = 2;
  aCol.beginPath();
  aCol.moveTo(298, 434);
  aCol.lineTo(314, 406);
  aCol.lineTo(330, 434);
  aCol.closePath();
  aCol.stroke();
  aCol.restore();

  // Diagonal surface micro-scratches
  for (let i = 0; i < 28; i++) {
    const x1 = rand() * S;
    const y1 = rand() * S;
    const ang = (rand() - 0.5) * 1.4;
    const len = 14 + rand() * 34;
    const x2 = x1 + Math.cos(ang) * len;
    const y2 = y1 + Math.sin(ang) * len;
    aCol.strokeStyle = 'rgba(242, 246, 248, 0.22)';
    aCol.lineWidth = 1.0;
    aCol.beginPath();
    aCol.moveTo(x1, y1);
    aCol.lineTo(x2, y2);
    aCol.stroke();

    aRgh.strokeStyle = '#363636';
    aRgh.lineWidth = 1.4;
    aRgh.beginPath();
    aRgh.moveTo(x1, y1);
    aRgh.lineTo(x2, y2);
    aRgh.stroke();
  }

  // === 2. MACHINED GUNMETAL / FRAME PBR SET (256x256) ===
  const G = 256;
  const [gColC, gCol] = makeCanvas(G);
  const [gBmpC, gBmp] = makeCanvas(G);
  const [gRghC, gRgh] = makeCanvas(G);

  gCol.fillStyle = '#b8c0c8';
  gCol.fillRect(0, 0, G, G);
  gBmp.fillStyle = '#808080';
  gBmp.fillRect(0, 0, G, G);
  gRgh.fillStyle = '#626262';
  gRgh.fillRect(0, 0, G, G);

  // Horizontal machined steel brush lines
  for (let y = 0; y < G; y += 2) {
    const v = 0.04 + rand() * 0.08;
    gCol.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${v.toFixed(3)})` : `rgba(10,14,18,${v.toFixed(3)})`;
    gCol.fillRect(0, y, G, 1.5);
  }
  // Machined ribbing & receiver seams
  for (let y = 32; y < G; y += 64) {
    gCol.fillStyle = 'rgba(12, 16, 20, 0.55)';
    gCol.fillRect(0, y, G, 4);
    gBmp.fillStyle = '#222222';
    gBmp.fillRect(0, y, G, 4);
    gCol.fillStyle = 'rgba(240, 248, 255, 0.30)';
    gCol.fillRect(0, y + 4, G, 1.5);
    gRgh.fillStyle = '#303030';
    gRgh.fillRect(0, y + 4, G, 3);
  }
  // Heat-vent slots
  for (let x = 22; x < G - 22; x += 26) {
    gCol.fillStyle = 'rgba(10, 12, 14, 0.72)';
    gCol.fillRect(x, 120, 12, 26);
    gBmp.fillStyle = '#181818';
    gBmp.fillRect(x, 120, 12, 26);
  }

  // === 3. INDUSTRIAL HAZARD STRIPE PBR SET (256x256) ===
  const [hColC, hCol] = makeCanvas(G);
  const [hBmpC, hBmp] = makeCanvas(G);
  const [hRghC, hRgh] = makeCanvas(G);

  hCol.fillStyle = '#1c1f1d';
  hCol.fillRect(0, 0, G, G);
  hBmp.fillStyle = '#787878';
  hBmp.fillRect(0, 0, G, G);
  hRgh.fillStyle = '#929292';
  hRgh.fillRect(0, 0, G, G);

  hCol.fillStyle = '#d89b38';
  for (let x = -G; x < G * 2; x += 44) {
    hCol.beginPath();
    hCol.moveTo(x, 0);
    hCol.lineTo(x + 22, 0);
    hCol.lineTo(x + 22 + G, G);
    hCol.lineTo(x + G, G);
    hCol.closePath();
    hCol.fill();
  }
  // Weathered scuffs over hazard stripes
  for (let i = 0; i < 120; i++) {
    const sx = rand() * G;
    const sy = rand() * G;
    const sw = 4 + rand() * 14;
    const sh = 2 + rand() * 6;
    hCol.fillStyle = rand() > 0.35 ? 'rgba(30, 32, 30, 0.35)' : 'rgba(220, 226, 224, 0.30)';
    hCol.fillRect(sx, sy, sw, sh);
    hRgh.fillStyle = '#444444';
    hRgh.fillRect(sx, sy, sw, sh);
  }
  // Border rivets on hazard plate
  hBmp.strokeStyle = '#282828';
  hBmp.lineWidth = 4;
  hBmp.strokeRect(2, 2, G - 4, G - 4);

  cachedPbrSet = {
    armorMap: finalizeTexture(aColC, 1.5, 1.5, true),
    armorBump: finalizeTexture(aBmpC, 1.5, 1.5, false),
    armorRough: finalizeTexture(aRghC, 1.5, 1.5, false),
    gunMap: finalizeTexture(gColC, 2, 2, true),
    gunBump: finalizeTexture(gBmpC, 2, 2, false),
    gunRough: finalizeTexture(gRghC, 2, 2, false),
    hazardMap: finalizeTexture(hColC, 2, 1, true),
    hazardBump: finalizeTexture(hBmpC, 2, 1, false),
    hazardRough: finalizeTexture(hRghC, 2, 1, false),
  };

  return cachedPbrSet;
}

/**
 * Backward-compatible accessor for armor detail textures.
 */
export function getArmorDetailTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const pbr = getMechPbrTextures();
  return {
    map: pbr.armorMap,
    bumpMap: pbr.armorBump,
    roughnessMap: pbr.armorRough,
  };
}

/**
 * Unified PBR material palette factory for all walker chassis details and modular parts.
 */
export function createMechMaterialPalette(
  armorTint: number,
  accentTint = 0xb59c5c,
  visorTint = 0x67f0ff
): PartMaterialPalette {
  const pbr = getMechPbrTextures();
  const baseCol = new THREE.Color(armorTint);
  const secCol = baseCol.clone().offsetHSL(0, -0.05, -0.09);

  return {
    armor: new THREE.MeshStandardMaterial({
      color: baseCol,
      map: pbr.armorMap,
      bumpMap: pbr.armorBump,
      bumpScale: 0.036,
      roughnessMap: pbr.armorRough,
      roughness: 0.68,
      metalness: 0.30,
    }),
    armorSecondary: new THREE.MeshStandardMaterial({
      color: secCol,
      map: pbr.armorMap,
      bumpMap: pbr.armorBump,
      bumpScale: 0.028,
      roughnessMap: pbr.armorRough,
      roughness: 0.60,
      metalness: 0.38,
    }),
    gun: new THREE.MeshStandardMaterial({
      color: 0x3b424c,
      map: pbr.gunMap,
      bumpMap: pbr.gunBump,
      bumpScale: 0.024,
      roughnessMap: pbr.gunRough,
      roughness: 0.42,
      metalness: 0.80,
    }),
    dark: new THREE.MeshStandardMaterial({
      color: 0x262c34,
      map: pbr.gunMap,
      bumpMap: pbr.gunBump,
      bumpScale: 0.02,
      roughness: 0.44,
      metalness: 0.72,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xd6e0ea,
      roughness: 0.18,
      metalness: 0.94,
    }),
    accent: new THREE.MeshStandardMaterial({
      color: accentTint,
      map: pbr.armorMap,
      bumpMap: pbr.armorBump,
      bumpScale: 0.02,
      roughness: 0.42,
      metalness: 0.56,
    }),
    hazard: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.hazardMap,
      bumpMap: pbr.hazardBump,
      bumpScale: 0.02,
      roughnessMap: pbr.hazardRough,
      roughness: 0.64,
      metalness: 0.34,
    }),
    opticDark: new THREE.MeshStandardMaterial({
      color: 0x0b1014,
      roughness: 0.14,
      metalness: 0.85,
    }),
    cyan: new THREE.MeshBasicMaterial({ color: visorTint }),
    amber: new THREE.MeshBasicMaterial({ color: 0xff8a3d }),
    plasma: new THREE.MeshBasicMaterial({ color: 0xd966ff }),
    magenta: new THREE.MeshBasicMaterial({ color: 0xff52d9 }),
    gold: new THREE.MeshBasicMaterial({ color: 0xffe066 }),
    orange: new THREE.MeshBasicMaterial({ color: 0xff6b35 }),
    green: new THREE.MeshBasicMaterial({ color: 0x6dff8c }),
  };
}

/**
 * Generates a lightweight PBR studio/sky environment map via PMREMGenerator
 * so metallic walker frames, chrome pistons, and beveled armor catch crisp
 * specular highlights and never collapse into pure black on shaded sides.
 */
export function createWalkerEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new RoomEnvironment();
  const rt = pmrem.fromScene(envScene, 0.04);
  envScene.dispose();
  pmrem.dispose();
  return rt.texture;
}

// --- Shared Geometry Cache & Reusable Beveled Mechanical Builders ---

const BEVELED_GEO_CACHE = new Map<string, THREE.BufferGeometry>();

function getCachedBeveledGeo(w: number, h: number, d: number, bevel: number): THREE.BufferGeometry {
  const key = `${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}_${bevel.toFixed(3)}`;
  let geo = BEVELED_GEO_CACHE.get(key);
  if (!geo) {
    const b = Math.min(bevel, Math.min(w, h, d) * 0.25);
    const hw = Math.max(0.01, w * 0.5 - b);
    const hh = Math.max(0.01, h * 0.5 - b);
    const shape = new THREE.Shape();
    const c = Math.min(hw, hh) * 0.28;
    shape.moveTo(-hw + c, -hh);
    shape.lineTo(hw - c, -hh);
    shape.lineTo(hw, -hh + c);
    shape.lineTo(hw, hh - c);
    shape.lineTo(hw - c, hh);
    shape.lineTo(-hw + c, hh);
    shape.lineTo(-hw, hh - c);
    shape.lineTo(-hw, -hh + c);
    shape.closePath();

    geo = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.01, d - b * 2),
      bevelEnabled: true,
      bevelThickness: b,
      bevelSize: b,
      bevelSegments: 1,
    });
    geo.center();
    BEVELED_GEO_CACHE.set(key, geo);
  }
  return geo;
}

export function createBeveledPlate(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  bevel = 0.028,
  castShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(getCachedBeveledGeo(w, h, d, bevel), mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

export function createLayeredArmorPlate(
  w: number,
  h: number,
  d: number,
  primaryMat: THREE.Material,
  trimMat: THREE.Material,
  hazardMat?: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const base = createBeveledPlate(w, h, d, primaryMat, Math.min(0.035, Math.min(w, h) * 0.14), false);
  g.add(base);
  const sub = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, h * 0.62, d * 0.45), trimMat);
  sub.position.z = d * 0.42;
  sub.receiveShadow = true;
  g.add(sub);
  if (hazardMat) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, Math.max(0.055, h * 0.14), d * 0.28), hazardMat);
    strip.position.set(0, -h * 0.32, d * 0.48);
    g.add(strip);
  }
  return g;
}

export function createHydraulicPiston(
  length: number,
  rRod: number,
  rSleeve: number,
  chromeMat: THREE.Material,
  darkMat: THREE.Material,
  accentMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(rRod, rRod, length, 6), chromeMat);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(rSleeve, rSleeve, length * 0.54, 6), darkMat);
  sleeve.position.y = length * 0.21;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(rSleeve * 1.2, rSleeve * 1.2, 0.055, 6), accentMat);
  collar.position.y = -length * 0.06;
  g.add(rod, sleeve, collar);
  return g;
}

export function createCoolingVent(
  w: number,
  h: number,
  d: number,
  frameMat: THREE.Material,
  slatMat: THREE.Material,
  glowMat?: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMat);
  g.add(frame);
  for (let i = -1; i <= 1; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, 0.032, d * 0.62), slatMat);
    slat.position.set(0, i * (h * 0.26), d * 0.30);
    slat.rotation.x = 0.42;
    g.add(slat);
  }
  if (glowMat) {
    const core = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, h * 0.56, d * 0.15), glowMat);
    core.position.z = d * 0.18;
    g.add(core);
  }
  return g;
}

export function createSensorOptic(
  radius: number,
  bezelMat: THREE.Material,
  opticDarkMat: THREE.Material,
  glowMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.24, radius * 1.32, radius * 0.9, 8), bezelMat);
  bezel.rotation.x = Math.PI / 2;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.96, radius * 0.96, radius * 0.5, 8), opticDarkMat);
  glass.rotation.x = Math.PI / 2;
  glass.position.z = radius * 0.25;
  const lens = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.58, 6, 6), glowMat);
  lens.scale.set(1, 1, 0.55);
  lens.position.z = radius * 0.42;
  g.add(bezel, glass, lens);
  return g;
}

export function createThrusterBell(
  rTop: number,
  rBot: number,
  length: number,
  frameMat: THREE.Material,
  accentMat: THREE.Material,
  glowMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, length, 8), frameMat);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(rTop * 1.26, rTop * 1.26, length * 0.24, 8), accentMat);
  collar.position.y = length * 0.36;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(rBot * 0.74, Math.max(0.02, rBot * 0.14), 5, 8), glowMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -length * 0.42;
  g.add(outer, collar, ring);
  return g;
}

export function createAmmoBox(
  w: number,
  h: number,
  d: number,
  bodyMat: THREE.Material,
  trimMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const box = createBeveledPlate(w, h, d, bodyMat, 0.022, false);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h * 0.24, d * 0.42), trimMat);
  g.add(box, strap);
  return g;
}

// --- Data-Driven Universal Chassis Detail Blueprints (Mass-Production Pipeline) ---

export interface ChassisDetailBlueprint {
  id: string;
  chestScale: number;
  pauldronScale: number;
  addHazardTrim: boolean;
  addWaistPistons: boolean;
  addLegPistons: boolean;
  addDorsalVents: boolean;
  addHeadOptics: boolean;
}

const CHASSIS_DETAIL_BLUEPRINTS = new Map<string, ChassisDetailBlueprint>([
  [
    'standard',
    {
      id: 'standard',
      chestScale: 1.0,
      pauldronScale: 1.0,
      addHazardTrim: true,
      addWaistPistons: true,
      addLegPistons: true,
      addDorsalVents: true,
      addHeadOptics: true,
    },
  ],
  [
    'heavy',
    {
      id: 'heavy',
      chestScale: 1.18,
      pauldronScale: 1.24,
      addHazardTrim: true,
      addWaistPistons: true,
      addLegPistons: true,
      addDorsalVents: true,
      addHeadOptics: true,
    },
  ],
  [
    'recon',
    {
      id: 'recon',
      chestScale: 0.88,
      pauldronScale: 0.86,
      addHazardTrim: false,
      addWaistPistons: true,
      addLegPistons: true,
      addDorsalVents: true,
      addHeadOptics: true,
    },
  ],
]);

export function registerChassisDetailBlueprint(bp: ChassisDetailBlueprint): void {
  CHASSIS_DETAIL_BLUEPRINTS.set(bp.id, bp);
}

export interface ChassisDetailNodes {
  pelvis: THREE.Object3D | null;
  torso: THREE.Object3D | null;
  head: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
}

/**
 * Automatically upgrades any walker rig (player, wingman, or enemy) with layered armor plates,
 * hydraulic pistons, cooling vents, sensor optics, hazard trim, and vernier thruster bells.
 * Small sub-parts skip shadow casting (main hull already casts full shadow) for 60 FPS performance.
 */
export function attachChassisDetailKit(
  nodes: ChassisDetailNodes,
  mats: PartMaterialPalette,
  blueprintId = 'standard'
): void {
  const bp = CHASSIS_DETAIL_BLUEPRINTS.get(blueprintId) ?? CHASSIS_DETAIL_BLUEPRINTS.get('standard')!;

  if (nodes.torso) {
    const torsoKit = new THREE.Group();
    torsoKit.name = 'ChassisDetail_Torso';

    // Layered chest glacis armor plate with hazard accent bar
    const chestPlate = createLayeredArmorPlate(
      0.92 * bp.chestScale,
      0.54 * bp.chestScale,
      0.16,
      mats.armor,
      mats.armorSecondary,
      bp.addHazardTrim ? mats.hazard : undefined
    );
    chestPlate.position.set(0, 0.78, 0.68);
    chestPlate.rotation.x = -0.14;
    torsoKit.add(chestPlate);

    for (const side of [-1, 1]) {
      // Side pectoral cooling louver vents
      const vent = createCoolingVent(0.24, 0.34, 0.12, mats.dark, mats.gun, mats.amber);
      vent.position.set(side * 0.56 * bp.chestScale, 0.76, 0.52);
      vent.rotation.y = side * 0.42;
      torsoKit.add(vent);

      // Dorsal vernier thruster bells on back of torso
      if (bp.addDorsalVents) {
        const bell = createThrusterBell(0.14, 0.22, 0.38, mats.gun, mats.accent, mats.cyan);
        bell.position.set(side * 0.42, 0.56, -0.82);
        bell.rotation.x = 0.45;
        torsoKit.add(bell);
      }

      // Exposed waist hydraulic damper pistons
      if (bp.addWaistPistons) {
        const waistPiston = createHydraulicPiston(0.46, 0.032, 0.058, mats.chrome, mats.dark, mats.accent);
        waistPiston.position.set(side * 0.38, 0.22, 0.36);
        waistPiston.rotation.z = side * -0.18;
        torsoKit.add(waistPiston);
      }
    }

    nodes.torso.add(torsoKit);
  }

  if (nodes.head && bp.addHeadOptics) {
    const headKit = new THREE.Group();
    headKit.name = 'ChassisDetail_Head';

    const optic = createSensorOptic(0.11, mats.gun, mats.opticDark, mats.cyan);
    optic.position.set(0.16, 0.26, 0.34);
    const antWhip = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.56, 6), mats.chrome);
    antWhip.position.set(-0.35, 0.62, -0.10);
    antWhip.rotation.x = -0.24;
    headKit.add(optic, antWhip);
    nodes.head.add(headKit);
  }

  const attachArmKit = (arm: THREE.Object3D, side: 1 | -1) => {
    const armKit = new THREE.Group();
    armKit.name = side > 0 ? 'ChassisDetail_ArmR' : 'ChassisDetail_ArmL';

    const pauldron = createLayeredArmorPlate(
      0.48 * bp.pauldronScale,
      0.38 * bp.pauldronScale,
      0.56 * bp.pauldronScale,
      mats.armor,
      mats.armorSecondary,
      bp.addHazardTrim ? mats.hazard : undefined
    );
    pauldron.position.set(side * 0.16, 0.12, 0.0);
    pauldron.rotation.y = side * (Math.PI / 2);
    pauldron.rotation.x = -0.18;
    armKit.add(pauldron);

    const elbowPiston = createHydraulicPiston(0.46, 0.028, 0.05, mats.chrome, mats.dark, mats.accent);
    elbowPiston.position.set(side * 0.20, -0.34, -0.12);
    elbowPiston.rotation.x = 0.22;
    armKit.add(elbowPiston);

    arm.add(armKit);
  };

  if (nodes.armR) attachArmKit(nodes.armR, 1);
  if (nodes.armL) attachArmKit(nodes.armL, -1);

  const attachLegKit = (leg: THREE.Object3D, side: 1 | -1) => {
    const legKit = new THREE.Group();
    legKit.name = side > 0 ? 'ChassisDetail_LegR' : 'ChassisDetail_LegL';

    const knee = createLayeredArmorPlate(0.36, 0.34, 0.18, mats.armor, mats.accent);
    knee.position.set(side * 0.02, -0.68, 0.28);
    knee.rotation.x = -0.16;
    legKit.add(knee);

    if (bp.addLegPistons) {
      const calfPiston = createHydraulicPiston(0.68, 0.032, 0.058, mats.chrome, mats.dark, mats.accent);
      calfPiston.position.set(side * 0.16, -1.06, -0.18);
      calfPiston.rotation.x = 0.18;
      legKit.add(calfPiston);
    }

    leg.add(legKit);
  };

  if (nodes.legR) attachLegKit(nodes.legR, 1);
  if (nodes.legL) attachLegKit(nodes.legL, -1);
}

// --- Extensible Part Visual & Icon Registries ---

const PART_VISUAL_SPECS = new Map<string, PartVisualSpec>();
const PART_VISUAL_BUILDERS = new Map<string, PartVisualBuilderFn>();
const PART_ICON_URLS = new Map<string, string>();
const GLB_CACHE = new Map<string, Promise<THREE.Group | null>>();
const gltfLoader = new GLTFLoader();

export function registerPartVisualSpec(partId: string, spec: PartVisualSpec): void {
  PART_VISUAL_SPECS.set(partId, spec);
  if (spec.iconUrl) {
    PART_ICON_URLS.set(partId, spec.iconUrl);
  }
}

export function registerPartVisualBuilder(key: string, builder: PartVisualBuilderFn): void {
  PART_VISUAL_BUILDERS.set(key, builder);
}

export function registerPartIcon(partId: string, iconUrl: string): void {
  PART_ICON_URLS.set(partId, iconUrl);
}

export function getPartVisualSpec(part: PartDefinition): PartVisualSpec | undefined {
  return PART_VISUAL_SPECS.get(part.id) ?? part.visual;
}

function loadCachedGlb(url: string): Promise<THREE.Group | null> {
  let promise = GLB_CACHE.get(url);
  if (!promise) {
    promise = gltfLoader
      .loadAsync(url)
      .then((gltf) => {
        gltf.scene.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        return gltf.scene;
      })
      .catch(() => null);
    GLB_CACHE.set(url, promise);
  }
  return promise;
}

// --- Built-In Articulated Beveled Mechanical Builders for All Part Archetypes ---

function buildHandWeaponByArchetype(
  archetype: string,
  side: 1 | -1,
  mats: PartMaterialPalette
): BuiltPartVisual {
  const g = new THREE.Group();
  let laserBlade: THREE.Group | undefined;
  let meleeSpike: THREE.Object3D | undefined;
  let recoilSlide: THREE.Object3D | undefined;
  let barrelSpin: THREE.Object3D | undefined;

  if (archetype === 'autocannon') {
    const receiver = createBeveledPlate(0.32, 0.34, 0.92, mats.gun, 0.03);
    receiver.position.set(side * 0.14, -0.74, 0.56);
    const mag = createAmmoBox(0.24, 0.32, 0.38, mats.armorSecondary, mats.hazard);
    mag.position.set(side * 0.30, -0.82, 0.52);
    const optic = createSensorOptic(0.06, mats.dark, mats.opticDark, mats.amber);
    optic.position.set(side * 0.14, -0.54, 0.62);

    const slide = new THREE.Group();
    const shroud = createBeveledPlate(0.24, 0.22, 0.72, mats.dark, 0.02);
    shroud.position.set(side * 0.14, -0.72, 1.18);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.072, 1.18, 10), mats.chrome);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(side * 0.14, -0.72, 1.62);
    const brake = createBeveledPlate(0.18, 0.18, 0.24, mats.accent, 0.02);
    brake.position.set(side * 0.14, -0.72, 2.22);
    slide.add(shroud, barrel, brake);

    g.add(receiver, mag, optic, slide);
    recoilSlide = slide;
  } else if (archetype === 'smg') {
    const receiver = createBeveledPlate(0.28, 0.30, 0.68, mats.gun, 0.025);
    receiver.position.set(side * 0.14, -0.74, 0.48);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.24, 10), mats.accent);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(side * 0.14, -0.92, 0.56);

    const slide = new THREE.Group();
    for (const ox of [-0.06, 0.06]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.64, 8), mats.chrome);
      b.rotation.x = Math.PI / 2;
      b.position.set(side * 0.14 + ox, -0.72, 1.02);
      slide.add(b);
    }
    const compensator = createBeveledPlate(0.22, 0.14, 0.16, mats.dark, 0.015);
    compensator.position.set(side * 0.14, -0.72, 1.32);
    slide.add(compensator);

    g.add(receiver, drum, slide);
    recoilSlide = slide;
  } else if (archetype === 'shotgun') {
    const receiver = createBeveledPlate(0.38, 0.38, 0.88, mats.gun, 0.035);
    receiver.position.set(side * 0.14, -0.74, 0.56);
    const hazardBand = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.12, 0.28), mats.hazard);
    hazardBand.position.set(side * 0.14, -0.74, 0.82);

    const slide = new THREE.Group();
    const twinTop = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.92, 10), mats.dark);
    twinTop.rotation.x = Math.PI / 2;
    twinTop.position.set(side * 0.14, -0.66, 1.32);
    const twinBot = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.84, 10), mats.chrome);
    twinBot.rotation.x = Math.PI / 2;
    twinBot.position.set(side * 0.14, -0.82, 1.24);
    const choke = createBeveledPlate(0.30, 0.30, 0.20, mats.accent, 0.025);
    choke.position.set(side * 0.14, -0.74, 1.78);
    slide.add(twinTop, twinBot, choke);

    g.add(receiver, hazardBand, slide);
    recoilSlide = slide;
  } else if (archetype === 'sniper' || archetype === 'pile_cannon') {
    const isPile = archetype === 'pile_cannon';
    const breech = createBeveledPlate(0.34, 0.38, 1.04, mats.gun, 0.035);
    breech.position.set(side * 0.12, -0.74, 0.52);
    const scope = createSensorOptic(0.085, mats.dark, mats.opticDark, isPile ? mats.amber : mats.cyan);
    scope.position.set(side * 0.12, -0.48, 0.72);
    const piston = createHydraulicPiston(0.76, 0.032, 0.058, mats.chrome, mats.dark, mats.accent);
    piston.rotation.x = Math.PI / 2;
    piston.position.set(side * 0.28, -0.74, 0.72);

    const slide = new THREE.Group();
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(isPile ? 0.085 : 0.055, isPile ? 0.105 : 0.075, isPile ? 1.56 : 1.98, 10),
      isPile ? mats.dark : mats.chrome
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(side * 0.12, -0.74, isPile ? 1.66 : 1.88);
    const brake = createBeveledPlate(isPile ? 0.28 : 0.20, isPile ? 0.26 : 0.18, 0.34, mats.accent, 0.022);
    brake.position.set(side * 0.12, -0.74, isPile ? 2.48 : 2.84);
    slide.add(barrel, brake);

    g.add(breech, scope, piston, slide);
    recoilSlide = slide;
  } else if (archetype === 'laser' || archetype === 'pulse') {
    const isPulse = archetype === 'pulse';
    const body = createBeveledPlate(0.32, 0.36, 0.94, mats.gun, 0.03);
    body.position.set(side * 0.12, -0.74, 0.56);
    const emitterGlow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.64), isPulse ? mats.cyan : mats.green);
    emitterGlow.position.set(side * 0.12, -0.62, 0.82);

    const slide = new THREE.Group();
    const shroud = createBeveledPlate(0.24, 0.26, 0.88, mats.dark, 0.02);
    shroud.position.set(side * 0.12, -0.74, 1.32);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 0.16, 10), isPulse ? mats.cyan : mats.green);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(side * 0.12, -0.74, 1.80);
    slide.add(shroud, lens);

    g.add(body, emitterGlow, slide);
    recoilSlide = slide;
  } else if (archetype === 'flamer') {
    const body = createBeveledPlate(0.36, 0.36, 0.86, mats.gun, 0.03);
    body.position.set(side * 0.14, -0.74, 0.54);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.72, 10), mats.hazard);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(side * 0.14, -0.98, 0.78);

    const slide = new THREE.Group();
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.78, 10), mats.dark);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(side * 0.14, -0.72, 1.28);
    const pilotFlame = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), mats.orange);
    pilotFlame.position.set(side * 0.14, -0.82, 1.66);
    slide.add(nozzle, pilotFlame);

    g.add(body, tank, slide);
    recoilSlide = slide;
  } else if (archetype === 'laser_blade' || archetype === 'crimson_blade') {
    const isCrimson = archetype === 'crimson_blade';
    const housing = createBeveledPlate(0.36, 0.34, 0.92, mats.gun, 0.035);
    housing.position.set(side * 0.24, -0.72, 0.44);
    const guard = createBeveledPlate(0.46, 0.28, 0.24, mats.accent, 0.03);
    guard.position.set(side * 0.24, -0.72, 0.88);
    const ventL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.09, 0.54), isCrimson ? mats.orange : mats.cyan);
    ventL.position.set(side * 0.24, -0.57, 0.5);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.24, 10), mats.dark);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(side * 0.24, -0.72, 1.0);
    g.add(housing, guard, ventL, nozzle);

    const blade = new THREE.Group();
    blade.position.set(side * 0.24, -0.72, 1.08);
    blade.rotation.y = side * 0.14;
    blade.rotation.x = -0.14;

    const coreMat = new THREE.MeshBasicMaterial({ color: isCrimson ? 0xffe8e8 : 0xe8ffff });
    const sheathMat = new THREE.MeshBasicMaterial({
      color: isCrimson ? 0xff2b38 : 0x38f6ff,
      transparent: true,
      opacity: 0.84,
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: isCrimson ? 0xc81020 : 0x18a8ff,
      transparent: true,
      opacity: 0.42,
    });

    const core = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.14, 2.7), coreMat);
    core.position.set(0, 0, 1.35);
    const tipCore = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.48, 4), coreMat);
    tipCore.rotation.x = Math.PI / 2;
    tipCore.position.set(0, 0, 2.94);

    const sheath = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.3, 2.84), sheathMat);
    sheath.position.set(0, 0, 1.42);
    const tipSheath = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 4), sheathMat);
    tipSheath.rotation.x = Math.PI / 2;
    tipSheath.position.set(0, 0, 3.14);

    const halo = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.48, 2.96), haloMat);
    halo.position.set(0, 0, 1.48);

    blade.add(core, tipCore, sheath, tipSheath, halo);
    g.add(blade);
    laserBlade = blade;
  } else if (archetype === 'twin_laser') {
    const body = createBeveledPlate(0.38, 0.44, 1.06, mats.gun, 0.035);
    body.position.set(side * 0.1, -0.74, 0.55);
    const slide = new THREE.Group();
    for (const oy of [-0.62, -0.84]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.18, 10), mats.dark);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(side * 0.1, oy, 1.18);
      const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.16, 10), mats.chrome);
      muzzle.rotation.x = Math.PI / 2;
      muzzle.position.set(side * 0.1, oy, 1.78);
      slide.add(barrel, muzzle);
    }
    const coil = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.74), mats.cyan);
    coil.position.set(side * 0.1, -0.73, 0.98);
    g.add(body, coil, slide);
    recoilSlide = slide;
  } else if (archetype === 'railgun') {
    const breech = createBeveledPlate(0.40, 0.42, 0.96, mats.gun, 0.04);
    breech.position.set(side * 0.1, -0.74, 0.48);
    const slide = new THREE.Group();
    const railTop = createBeveledPlate(0.15, 0.10, 1.98, mats.dark, 0.015);
    railTop.position.set(side * 0.1, -0.62, 1.48);
    const railBot = createBeveledPlate(0.15, 0.10, 1.98, mats.dark, 0.015);
    railBot.position.set(side * 0.1, -0.86, 1.48);
    const coreGlow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 1.78), mats.cyan);
    coreGlow.position.set(side * 0.1, -0.74, 1.45);
    slide.add(railTop, railBot, coreGlow);
    for (const rz of [1.05, 1.55, 2.05]) {
      const ring = createBeveledPlate(0.30, 0.36, 0.09, mats.accent, 0.015);
      ring.position.set(side * 0.1, -0.74, rz);
      slide.add(ring);
    }
    g.add(breech, slide);
    recoilSlide = slide;
  } else if (archetype === 'heat_blade') {
    const hilt = createBeveledPlate(0.30, 0.28, 0.74, mats.gun, 0.03);
    hilt.position.set(side * 0.1, -0.76, 0.45);
    const metalBlade = createBeveledPlate(0.09, 0.28, 1.88, mats.dark, 0.018);
    metalBlade.position.set(side * 0.1, -0.76, 1.62);
    const hotEdge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.075, 1.90), mats.orange);
    hotEdge.position.set(side * 0.1, -0.90, 1.64);
    g.add(hilt, metalBlade, hotEdge);
  } else if (archetype === 'pilebunker') {
    const body = createBeveledPlate(0.44, 0.44, 1.02, mats.accent, 0.04);
    body.position.set(side * 0.12, -0.76, 0.54);
    const hazard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.32), mats.hazard);
    hazard.position.set(side * 0.12, -0.58, 0.72);
    const piston = createHydraulicPiston(0.68, 0.035, 0.06, mats.chrome, mats.dark, mats.accent);
    piston.rotation.x = Math.PI / 2;
    piston.position.set(side * 0.32, -0.66, 0.56);
    const spikeGroup = new THREE.Group();
    spikeGroup.position.set(side * 0.12, -0.76, 1.52);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.65, 6), mats.gold);
    spike.rotation.x = Math.PI / 2;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.26, 8), mats.dark);
    collar.rotation.x = Math.PI / 2;
    collar.position.z = -0.68;
    spikeGroup.add(spike, collar);
    g.add(body, hazard, piston, spikeGroup);
    meleeSpike = spikeGroup;
  } else if (archetype === 'impact_hammer') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 1.38, 10), mats.chrome);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(side * 0.1, -0.76, 0.92);
    const head = createBeveledPlate(0.58, 0.58, 0.64, mats.accent, 0.05);
    head.position.set(side * 0.1, -0.76, 1.66);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.16, 0.32), mats.hazard);
    stripe.position.set(side * 0.1, -0.76, 1.62);
    const face = createBeveledPlate(0.62, 0.62, 0.13, mats.amber, 0.02);
    face.position.set(side * 0.1, -0.76, 1.98);
    g.add(shaft, head, stripe, face);
  } else if (archetype === 'power_knuckle') {
    const cuff = createBeveledPlate(0.48, 0.46, 0.74, mats.accent, 0.04);
    cuff.position.set(side * 0.1, -0.76, 0.46);
    const ram = createBeveledPlate(0.54, 0.50, 0.36, mats.dark, 0.04);
    ram.position.set(side * 0.1, -0.76, 0.96);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.18, 0.12), mats.amber);
    bumper.position.set(side * 0.1, -0.76, 1.15);
    g.add(cuff, ram, bumper);
  } else if (archetype === 'gatling') {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.42, 12), mats.accent);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(side * 0.14, -0.88, 0.62);
    const shroud = createBeveledPlate(0.36, 0.36, 0.72, mats.gun, 0.035);
    shroud.position.set(side * 0.12, -0.72, 0.68);

    const slide = new THREE.Group();
    const spinGroup = new THREE.Group();
    spinGroup.position.set(side * 0.12, -0.72, 1.48);
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI) / 3;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.28, 8), mats.chrome);
      b.rotation.x = Math.PI / 2;
      b.position.set(Math.cos(ang) * 0.095, Math.sin(ang) * 0.095, 0);
      spinGroup.add(b);
    }
    const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 10), mats.dark);
    clamp.rotation.x = Math.PI / 2;
    clamp.position.z = 0.40;
    spinGroup.add(clamp);
    slide.add(spinGroup);

    g.add(drum, shroud, slide);
    recoilSlide = slide;
    barrelSpin = spinGroup;
  } else if (archetype === 'rocket' || archetype === 'grenade') {
    const pod = createBeveledPlate(0.46, 0.44, 1.12, mats.gun, 0.04);
    pod.position.set(side * 0.14, -0.72, 0.72);
    const hazard = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.28), mats.hazard);
    hazard.position.set(side * 0.14, -0.54, 0.86);

    const slide = new THREE.Group();
    const collar = createBeveledPlate(0.50, 0.48, 0.18, mats.accent, 0.03);
    collar.position.set(side * 0.14, -0.72, 1.24);
    slide.add(collar);
    for (const ox of [-0.11, 0.11]) {
      for (const oy of [-0.10, 0.10]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.10, 8), mats.orange);
        cap.rotation.x = Math.PI / 2;
        cap.position.set(side * 0.14 + ox, -0.72 + oy, 1.33);
        slide.add(cap);
      }
    }
    g.add(pod, hazard, slide);
    recoilSlide = slide;
  } else if (archetype === 'plasma') {
    const body = createBeveledPlate(0.40, 0.42, 1.15, mats.gun, 0.04);
    body.position.set(side * 0.12, -0.74, 0.68);
    const slide = new THREE.Group();
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.56, 10), mats.plasma);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(side * 0.12, -0.74, 1.38);
    const cage = createBeveledPlate(0.34, 0.10, 0.72, mats.accent, 0.015);
    cage.position.set(side * 0.12, -0.54, 1.26);
    slide.add(coil, cage);
    g.add(body, slide);
    recoilSlide = slide;
  }

  return { group: g, laserBlade, meleeSpike, recoilSlide, barrelSpin };
}

function buildShoulderByArchetype(archetype: string, mats: PartMaterialPalette): BuiltPartVisual {
  const g = new THREE.Group();
  let recoilSlide: THREE.Object3D | undefined;
  let hatchTop: THREE.Object3D | undefined;
  let hatchBot: THREE.Object3D | undefined;

  // Base hydraulic mounting gimbal bracket
  const gimbal = createBeveledPlate(0.34, 0.24, 0.42, mats.dark, 0.025);
  gimbal.position.set(0, -0.14, -0.02);
  const strut = createHydraulicPiston(0.32, 0.025, 0.046, mats.chrome, mats.dark, mats.accent);
  strut.position.set(0.16, -0.04, -0.10);
  g.add(gimbal, strut);

  const aimPivot = new THREE.Group();
  g.add(aimPivot);

  if (archetype === 'shd_rail' || archetype === 'shd_beam_lance') {
    const isBeam = archetype === 'shd_beam_lance';
    const breech = createBeveledPlate(isBeam ? 0.40 : 0.34, isBeam ? 0.34 : 0.30, 0.78, mats.armorSecondary, 0.03);
    breech.position.set(0, 0, -0.06);
    aimPivot.add(breech);

    const slide = new THREE.Group();
    const rail = createBeveledPlate(isBeam ? 0.34 : 0.26, isBeam ? 0.30 : 0.24, isBeam ? 2.55 : 2.15, mats.gun, 0.03);
    rail.position.set(0, 0, 0.62);
    const coil = new THREE.Mesh(
      new THREE.BoxGeometry(isBeam ? 0.38 : 0.30, 0.08, isBeam ? 1.95 : 1.6),
      isBeam ? mats.gold : mats.cyan
    );
    coil.position.set(0, 0.06, 0.68);
    slide.add(rail, coil);
    for (const rz of [0.3, 0.92, 1.52]) {
      const collar = createBeveledPlate(isBeam ? 0.42 : 0.34, isBeam ? 0.38 : 0.30, 0.11, mats.accent, 0.02);
      collar.position.set(0, 0, rz);
      slide.add(collar);
    }
    aimPivot.add(slide);
    recoilSlide = slide;
  } else if (archetype === 'shd_plasma') {
    const fin = createBeveledPlate(0.12, 0.44, 0.95, mats.accent, 0.02);
    fin.position.set(0.02, 0.18, 0.24);
    aimPivot.add(fin);

    const slide = new THREE.Group();
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.45, 12), mats.gun);
    housing.rotation.x = Math.PI / 2;
    housing.position.set(0.02, 0.02, 0.36);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 12), mats.plasma);
    orb.position.set(0.02, 0.02, 1.08);
    slide.add(housing, orb);
    aimPivot.add(slide);
    recoilSlide = slide;
  } else if (archetype === 'shd_twin_plasma') {
    const mount = createBeveledPlate(0.76, 0.18, 0.58, mats.accent, 0.03);
    mount.position.set(0.02, -0.08, 0.1);
    aimPivot.add(mount);

    const slide = new THREE.Group();
    for (const ox of [-0.22, 0.22]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 1.38, 10), mats.gun);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0.02 + ox, 0.08, 0.37);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), mats.magenta);
      orb.position.set(0.02 + ox, 0.08, 1.07);
      slide.add(barrel, orb);
    }
    aimPivot.add(slide);
    recoilSlide = slide;
  } else if (archetype === 'shd_missile') {
    const pod = createBeveledPlate(0.66, 0.54, 0.80, mats.armorSecondary, 0.045);
    pod.position.set(0.02, 0.06, -0.1);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.11, 0.78), mats.hazard);
    trim.position.set(0.02, 0.33, -0.1);
    aimPivot.add(pod, trim);

    for (const ox of [-0.16, 0.16]) {
      for (const oy of [-0.11, 0.11]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.12, 8), mats.amber);
        cap.rotation.x = Math.PI / 2;
        cap.position.set(0.02 + ox, 0.06 + oy, 0.30);
        aimPivot.add(cap);
      }
    }

    // Articulated armored front pod hatches that flip open on launch!
    const topPivot = new THREE.Group();
    topPivot.position.set(0.02, 0.31, 0.32);
    const topDoor = createBeveledPlate(0.62, 0.25, 0.06, mats.armor, 0.015);
    topDoor.position.set(0, -0.12, 0.02);
    topPivot.add(topDoor);
    aimPivot.add(topPivot);
    hatchTop = topPivot;

    const botPivot = new THREE.Group();
    botPivot.position.set(0.02, -0.19, 0.32);
    const botDoor = createBeveledPlate(0.62, 0.25, 0.06, mats.armor, 0.015);
    botDoor.position.set(0, 0.12, 0.02);
    botPivot.add(botDoor);
    aimPivot.add(botPivot);
    hatchBot = botPivot;
  } else if (archetype === 'shd_flare') {
    const pod = createBeveledPlate(0.48, 0.38, 0.56, mats.accent, 0.04);
    pod.position.set(0, 0.02, -0.04);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.12, 10), mats.cyan);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.02, 0.25);
    const topPivot = new THREE.Group();
    topPivot.position.set(0, 0.20, 0.22);
    const lid = createBeveledPlate(0.44, 0.08, 0.44, mats.armor, 0.015);
    lid.position.set(0, 0.02, -0.22);
    topPivot.add(lid);
    aimPivot.add(pod, lens, topPivot);
    hatchTop = topPivot;
  } else if (archetype === 'shd_cannon') {
    const breech = createBeveledPlate(0.34, 0.30, 0.60, mats.armorSecondary, 0.035);
    breech.position.set(-0.02, -0.02, 0.0);
    const hazard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.26), mats.hazard);
    hazard.position.set(-0.02, 0.14, 0.02);
    aimPivot.add(breech, hazard);

    const slide = new THREE.Group();
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.104, 1.62, 10), mats.gun);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(-0.02, -0.02, 0.52);
    const brake = createBeveledPlate(0.24, 0.22, 0.26, mats.accent, 0.02);
    brake.position.set(-0.02, -0.02, 1.28);
    slide.add(barrel, brake);
    aimPivot.add(slide);
    recoilSlide = slide;
  }

  return { group: g, aimPivot, recoilSlide, hatchTop, hatchBot };
}

function buildBackpackByArchetype(archetype: string, mats: PartMaterialPalette): BuiltPartVisual {
  const g = new THREE.Group();
  const aimPivot = new THREE.Group();
  g.add(aimPivot);
  let hatchTop: THREE.Object3D | undefined;

  if (archetype === 'pack_missile' || archetype === 'pack_mortar') {
    const big = archetype === 'pack_mortar';
    const hatchGroup = new THREE.Group();
    hatchGroup.position.set(0, big ? 0.46 : 0.36, -0.18);
    for (const side of [-1, 1]) {
      const rack = createBeveledPlate(big ? 0.60 : 0.50, big ? 0.86 : 0.68, 0.58, mats.armorSecondary, 0.045);
      rack.position.set(side * (big ? 0.72 : 0.64), 0.04, 0);
      rack.rotation.x = -0.22;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(big ? 0.62 : 0.52, 0.10, 0.56), mats.hazard);
      stripe.position.set(side * (big ? 0.72 : 0.64), -0.14, 0.04);
      stripe.rotation.x = -0.22;
      aimPivot.add(rack, stripe);

      const cap = createBeveledPlate(big ? 0.62 : 0.52, 0.11, 0.58, mats.accent, 0.02);
      cap.position.set(side * (big ? 0.72 : 0.64), 0.04, 0.10);
      hatchGroup.add(cap);
    }
    aimPivot.add(hatchGroup);
    hatchTop = hatchGroup;
  } else if (archetype === 'pack_drone' || archetype === 'pack_repair_drone') {
    const bay = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.34, 12), mats.gun);
    bay.position.set(0, 0.1, -0.02);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.045, 8, 16),
      archetype === 'pack_repair_drone' ? mats.green : mats.cyan
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.28, -0.02);
    const hatchGroup = new THREE.Group();
    hatchGroup.position.set(0, 0.28, -0.32);
    const lid = createBeveledPlate(0.68, 0.08, 0.62, mats.armor, 0.02);
    lid.position.set(0, 0.04, 0.30);
    hatchGroup.add(lid);
    aimPivot.add(bay, ring, hatchGroup);
    hatchTop = hatchGroup;
  } else if (archetype === 'pack_shield_drone') {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 0.34, 6), mats.gun);
    core.rotation.x = Math.PI / 2;
    core.position.set(0, 0, -0.12);
    const emitter = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.055, 6, 6), mats.cyan);
    emitter.position.set(0, 0, -0.31);
    aimPivot.add(core, emitter);
    for (const side of [-1, 1]) {
      const vane = createBeveledPlate(0.74, 0.26, 0.14, mats.armor, 0.025);
      vane.position.set(side * 0.76, 0.14, -0.12);
      vane.rotation.z = side * 0.32;
      vane.rotation.y = side * -0.24;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.16), mats.cyan);
      trim.position.set(side * 0.76, 0.14, -0.12);
      trim.rotation.z = side * 0.32;
      trim.rotation.y = side * -0.24;
      aimPivot.add(vane, trim);
    }
  } else if (archetype === 'pack_thruster') {
    for (const side of [-1, 1]) {
      const housing = createBeveledPlate(0.36, 0.64, 0.46, mats.armorSecondary, 0.04);
      housing.position.set(side * 0.66, 0.06, -0.06);
      const bell = createThrusterBell(0.18, 0.30, 0.52, mats.dark, mats.accent, mats.cyan);
      bell.rotation.x = 0.36;
      bell.position.set(side * 0.66, -0.38, -0.24);
      const wing = createBeveledPlate(0.76, 0.09, 0.40, mats.accent, 0.015);
      wing.position.set(side * 1.04, -0.06, -0.01);
      wing.rotation.z = side * -0.25;
      aimPivot.add(housing, bell, wing);
    }
  } else {
    for (const side of [-1, 1]) {
      const canister = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.58, 10), mats.accent);
      canister.position.set(side * 0.56, 0.08, -0.04);
      canister.rotation.x = -0.35;
      canister.rotation.z = side * -0.18;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 10), mats.dark);
      cap.position.set(side * 0.58, 0.32, 0.06);
      cap.rotation.x = -0.35;
      cap.rotation.z = side * -0.18;
      aimPivot.add(canister, cap);
    }
  }
  return { group: g, aimPivot, hatchTop };
}

function buildHeadByArchetype(archetype: string, mats: PartMaterialPalette): BuiltPartVisual {
  const g = new THREE.Group();
  if (archetype === 'head_dish' || archetype === 'head_jammer') {
    const isJam = archetype === 'head_jammer';
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(isJam ? 0.52 : 0.34, 0.1, 0.16, 12), mats.accent);
    dish.position.set(isJam ? 0 : -0.44, isJam ? 0.58 : 0.38, 0.04);
    dish.rotation.z = isJam ? 0 : 0.45;
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), mats.cyan);
    hub.position.set(isJam ? 0 : -0.48, isJam ? 0.66 : 0.44, 0.04);
    g.add(dish, hub);
  } else if (archetype === 'head_targeter') {
    const hood = createBeveledPlate(0.68, 0.20, 0.34, mats.armorSecondary, 0.025);
    hood.position.set(0, 0.30, 0.28);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.26), mats.cyan);
    visor.position.set(0, 0.24, 0.38);
    g.add(hood, visor);
  } else if (archetype === 'head_visor_wide') {
    const brow = createBeveledPlate(0.88, 0.15, 0.54, mats.armor, 0.03);
    brow.position.set(0, 0.38, 0.18);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.15, 0.32), mats.cyan);
    visor.position.set(0, 0.24, 0.34);
    g.add(brow, visor);
    for (const side of [-1, 1]) {
      const ant = createBeveledPlate(0.055, 0.56, 0.08, mats.accent, 0.01);
      ant.position.set(side * 0.38, 0.54, -0.14);
      ant.rotation.x = -0.55;
      ant.rotation.z = side * -0.18;
      g.add(ant);
    }
  } else if (archetype === 'head_crest_cmd') {
    const crown = createBeveledPlate(0.58, 0.24, 0.66, mats.armor, 0.04);
    crown.position.set(0, 0.44, 0.04);
    const fin = createBeveledPlate(0.10, 0.40, 0.68, mats.accent, 0.02);
    fin.position.set(0, 0.58, -0.02);
    g.add(crown, fin);
    for (const side of [-1, 1]) {
      const blade = createBeveledPlate(0.065, 0.58, 0.12, mats.gold, 0.012);
      blade.position.set(side * 0.28, 0.62, 0.22);
      blade.rotation.z = side * -0.58;
      blade.rotation.x = -0.22;
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.14), mats.cyan);
      eye.position.set(side * 0.16, 0.24, 0.40);
      g.add(blade, eye);
    }
  } else if (archetype === 'head_siege_dome') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 12), mats.armor);
    dome.scale.set(1.18, 0.88, 1.15);
    dome.position.set(0, 0.26, 0.04);
    const chin = createBeveledPlate(0.76, 0.22, 0.44, mats.dark, 0.03);
    chin.position.set(0, 0.06, 0.26);
    g.add(dome, chin);
    for (const ox of [-0.22, 0, 0.22]) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.12), mats.amber);
      slit.position.set(ox, 0.24, 0.49);
      g.add(slit);
    }
  }
  return { group: g };
}

function buildTorsoByArchetype(archetype: string, mats: PartMaterialPalette): BuiltPartVisual {
  const g = new THREE.Group();
  if (archetype === 'torso_turbine') {
    for (const side of [-1, 1]) {
      const fin = createBeveledPlate(0.11, 0.82, 0.60, mats.accent, 0.02);
      fin.position.set(side * 0.74, 1.12, -0.72);
      fin.rotation.y = side * -0.35;
      fin.rotation.x = -0.28;
      g.add(fin);
    }
  } else if (archetype === 'torso_reactive') {
    for (const ox of [-0.42, 0, 0.42]) {
      const era = createBeveledPlate(0.35, 0.28, 0.14, mats.accent, 0.025);
      era.position.set(ox, 0.74, 0.86);
      g.add(era);
    }
  } else if (archetype === 'torso_reactor') {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.24, 14), mats.gun);
    housing.rotation.x = Math.PI / 2;
    housing.position.set(0, 0.74, 0.84);
    const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.27, 14), mats.cyan);
    coreGlow.rotation.x = Math.PI / 2;
    coreGlow.position.set(0, 0.74, 0.85);
    const collar = createBeveledPlate(1.20, 0.24, 0.94, mats.armor, 0.04);
    collar.position.set(0, 1.24, 0.15);
    g.add(housing, coreGlow, collar);
    for (const side of [-1, 1]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.05, 10), mats.dark);
      stack.position.set(side * 0.62, 1.48, -0.58);
      stack.rotation.x = -0.18;
      g.add(stack);
    }
  } else if (archetype === 'torso_wedge') {
    const prow = new THREE.Mesh(new THREE.ConeGeometry(0.76, 1.18, 4), mats.armor);
    prow.rotation.x = Math.PI / 2;
    prow.rotation.y = Math.PI / 4;
    prow.scale.set(1.25, 1.0, 0.65);
    prow.position.set(0, 0.78, 0.88);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.12), mats.cyan);
    slit.position.set(0, 0.86, 1.18);
    g.add(prow, slit);
    for (const side of [-1, 1]) {
      const shroud = createBeveledPlate(0.24, 0.26, 1.18, mats.dark, 0.03);
      shroud.position.set(side * 0.66, 1.16, 0.05);
      shroud.rotation.x = 0.22;
      shroud.rotation.y = side * 0.15;
      g.add(shroud);
    }
  } else if (archetype === 'torso_cage') {
    for (const oy of [0.54, 0.76, 0.98]) {
      const fin = createBeveledPlate(1.14, 0.075, 0.22, mats.accent, 0.015);
      fin.position.set(0, oy, 0.84);
      g.add(fin);
    }
    const glowBar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.42, 0.12), mats.amber);
    glowBar.position.set(0, 0.76, 0.78);
    g.add(glowBar);
    for (const side of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.15, 8), mats.chrome);
      bar.position.set(side * 0.64, 0.85, 0.78);
      bar.rotation.z = side * 0.12;
      g.add(bar);
    }
  }
  return { group: g };
}

function buildArmByArchetype(archetype: string, side: 1 | -1, mats: PartMaterialPalette): BuiltPartVisual {
  const g = new THREE.Group();
  if (archetype === 'arm_blade_duelist') {
    const pauldron = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.74, 4), mats.armor);
    pauldron.position.set(side * 0.26, 0.16, 0.02);
    pauldron.rotation.z = side * -0.72;
    const conduit = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 0.74), mats.cyan);
    conduit.position.set(side * 0.24, -0.58, 0.26);
    g.add(pauldron, conduit);
  } else if (archetype === 'arm_bastion') {
    const shShield = createBeveledPlate(0.20, 0.94, 0.84, mats.armor, 0.04);
    shShield.position.set(side * 0.46, 0.04, 0.08);
    shShield.rotation.z = side * -0.14;
    const shTrim = createBeveledPlate(0.24, 0.14, 0.88, mats.hazard, 0.025);
    shTrim.position.set(side * 0.46, 0.42, 0.08);
    const buckler = createBeveledPlate(0.18, 0.50, 0.80, mats.dark, 0.035);
    buckler.position.set(side * 0.36, -0.72, 0.34);
    g.add(shShield, shTrim, buckler);
  } else if (archetype === 'arm_longbarrel') {
    const damper = createHydraulicPiston(0.84, 0.04, 0.075, mats.chrome, mats.dark, mats.accent);
    damper.position.set(side * 0.26, -0.26, -0.14);
    const rail = createBeveledPlate(0.16, 0.14, 1.12, mats.gun, 0.02);
    rail.position.set(side * 0.22, -0.54, 0.44);
    g.add(damper, rail);
  } else if (archetype === 'arm_hydraulic') {
    const piston = createHydraulicPiston(0.80, 0.045, 0.085, mats.chrome, mats.dark, mats.accent);
    piston.position.set(side * 0.28, -0.34, 0.06);
    g.add(piston);
  } else if (archetype === 'arm_capacitor') {
    const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.56, 10), mats.cyan);
    coil.position.set(side * 0.28, -0.32, 0.02);
    g.add(coil);
  }
  return { group: g };
}

function buildLegByArchetype(archetype: string, side: 1 | -1, mats: PartMaterialPalette): BuiltPartVisual {
  const g = new THREE.Group();
  if (archetype === 'leg_reverse_joint') {
    const kneeSpur = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 4), mats.armor);
    kneeSpur.rotation.x = Math.PI * 0.32;
    kneeSpur.position.set(side * 0.04, -0.68, 0.36);
    const rearStrut = createBeveledPlate(0.26, 0.88, 0.22, mats.dark, 0.03);
    rearStrut.rotation.x = 0.42;
    rearStrut.position.set(side * 0.04, -1.16, -0.34);
    const bell = createThrusterBell(0.11, 0.18, 0.38, mats.gun, mats.accent, mats.cyan);
    bell.rotation.x = 0.48;
    bell.position.set(side * 0.04, -1.38, -0.58);
    g.add(kneeSpur, rearStrut, bell);
  } else if (archetype === 'leg_boost_biped') {
    const bell = createThrusterBell(0.15, 0.22, 0.64, mats.gun, mats.accent, mats.amber);
    bell.rotation.x = 0.35;
    bell.position.set(side * 0.14, -1.08, -0.38);
    g.add(bell);
  } else if (archetype === 'leg_heavy') {
    const shinPlate = createBeveledPlate(0.58, 0.94, 0.26, mats.armor, 0.045);
    shinPlate.position.set(side * 0.02, -1.12, 0.36);
    const trim = createBeveledPlate(0.46, 0.14, 0.28, mats.hazard, 0.02);
    trim.position.set(side * 0.02, -0.78, 0.38);
    g.add(shinPlate, trim);
  }
  return { group: g };
}

function inferArchetype(part: PartDefinition): PartVisualArchetype | undefined {
  const spec = getPartVisualSpec(part);
  if (spec?.archetype) return spec.archetype;

  const id = part.id;
  // Hand weapons (all hand weapons now resolve to articulated 3D assemblies!)
  if (id === 'wpn_laser_blade') return 'laser_blade';
  if (id === 'wpn_kurogane_blade') return 'crimson_blade';
  if (id === 'wpn_twin_laser') return 'twin_laser';
  if (id === 'wpn_heavy_railgun') return 'railgun';
  if (id === 'wpn_heat_blade') return 'heat_blade';
  if (id === 'wpn_pilebunker') return 'pilebunker';
  if (id === 'wpn_impact_hammer') return 'impact_hammer';
  if (id === 'wpn_power_knuckle') return 'power_knuckle';
  if (id === 'wpn_heavy_mg' || part.weaponSpec?.visualKind === 'gatling') return 'gatling';
  if (id === 'wpn_rocket' || part.weaponSpec?.visualKind === 'rocket' || part.weaponSpec?.visualKind === 'missile') return 'rocket';
  if (id === 'wpn_grenade' || part.weaponSpec?.visualKind === 'grenade') return 'grenade';
  if (id === 'wpn_plasma' || part.weaponSpec?.visualKind === 'plasma') return 'plasma';
  if (id === 'wpn_shotgun' || part.weaponSpec?.visualKind === 'shotgun') return 'shotgun';
  if (id === 'wpn_sniper' || part.weaponSpec?.visualKind === 'sniper') return 'sniper';
  if (id === 'wpn_pile_cannon' || part.weaponSpec?.visualKind === 'heavy_slug') return 'pile_cannon';
  if (id === 'wpn_flamer' || part.weaponSpec?.visualKind === 'flame') return 'flamer';
  if (id === 'wpn_pulse_rifle' || part.weaponSpec?.visualKind === 'pulse') return 'pulse';
  if (id === 'wpn_laser' || part.weaponSpec?.visualKind === 'laser') return 'laser';
  if (id === 'wpn_smg' || part.weaponSpec?.visualKind === 'smg') return 'smg';
  if (part.category === 'hand_weapon') return 'autocannon';

  // Shoulders
  if (id === 'shd_rail') return 'shd_rail';
  if (id === 'shd_beam_lance') return 'shd_beam_lance';
  if (id === 'shd_plasma_cannon') return 'shd_plasma';
  if (id === 'shd_twin_plasma') return 'shd_twin_plasma';
  if (id === 'shd_missile' || id === 'shd_cluster' || id === 'shd_carpet_bomber') return 'shd_missile';
  if (id === 'shd_flare') return 'shd_flare';
  if (id === 'shd_cannon' || part.category === 'shoulder') return 'shd_cannon';

  // Backpacks
  if (id === 'pack_missile') return 'pack_missile';
  if (id === 'pack_mortar_barrage' || id === 'pack_scatter_pod') return 'pack_mortar';
  if (id === 'pack_drone') return 'pack_drone';
  if (id === 'pack_repair_drone') return 'pack_repair_drone';
  if (id === 'pack_shield_drone') return 'pack_shield_drone';
  if (id === 'pack_thruster') return 'pack_thruster';
  if (part.category === 'pack') return 'pack_canister';

  // Heads
  if (id === 'head_recon') return 'head_dish';
  if (id === 'head_jammer') return 'head_jammer';
  if (id === 'head_targeter') return 'head_targeter';
  if (id === 'head_visor_wide') return 'head_visor_wide';
  if (id === 'head_crest_cmd') return 'head_crest_cmd';
  if (id === 'head_siege_dome') return 'head_siege_dome';

  // Torsos
  if (id === 'torso_turbine' || id === 'torso_stealth') return 'torso_turbine';
  if (id === 'torso_reactive') return 'torso_reactive';
  if (id === 'torso_reactor') return 'torso_reactor';
  if (id === 'torso_wedge') return 'torso_wedge';
  if (id === 'torso_cage') return 'torso_cage';

  // Arms
  if (id === 'arm_blade_duelist') return 'arm_blade_duelist';
  if (id === 'arm_bastion') return 'arm_bastion';
  if (id === 'arm_longbarrel') return 'arm_longbarrel';
  if (id === 'arm_hydraulic') return 'arm_hydraulic';
  if (id === 'arm_capacitor') return 'arm_capacitor';

  // Legs
  if (id === 'leg_reverse_joint') return 'leg_reverse_joint';
  if (id === 'leg_boost_biped') return 'leg_boost_biped';
  if (id === 'leg_heavy') return 'leg_heavy';
  return undefined;
}

/**
 * Main data-driven entry point for constructing any modular part's 3D visual attachment.
 * Supports:
 * 1) External .glb part models (`part.visual.glbUrl`)
 * 2) Custom registered part-ID builders (`registerPartVisualBuilder(id, fn)`)
 * 3) Built-in articulated beveled mechanical archetype builders
 */
export function buildPartVisual(
  part: PartDefinition,
  slot: PartSlot,
  side: 1 | -1,
  mats: PartMaterialPalette
): BuiltPartVisual {
  const spec = getPartVisualSpec(part);

  // 1) Custom builder registered for this exact part ID
  const customById = PART_VISUAL_BUILDERS.get(part.id);
  if (customById) {
    return customById(part, slot, side, mats, spec);
  }

  // 2) External GLB attachment (loads asynchronously into the returned group)
  if (spec?.glbUrl) {
    const group = new THREE.Group();
    if (spec.scale) group.scale.setScalar(spec.scale);
    void loadCachedGlb(spec.glbUrl).then((scene) => {
      if (!scene) return;
      const clone = scene.clone(true);
      if (side < 0 && (slot === 'weaponL' || slot === 'arms' || slot === 'legs')) {
        clone.scale.x *= -1;
      }
      group.add(clone);
    });
    return { group };
  }

  // 3) Archetype builder (either registered custom archetype or built-in beveled builder)
  const archetype = inferArchetype(part);
  if (!archetype) {
    return { group: new THREE.Group() };
  }

  const customByArch = PART_VISUAL_BUILDERS.get(archetype);
  if (customByArch) {
    return customByArch(part, slot, side, mats, spec);
  }

  let res: BuiltPartVisual;
  if (slot === 'weaponR' || slot === 'weaponL') {
    res = buildHandWeaponByArchetype(archetype, side, mats);
  } else if (slot === 'shoulder') {
    res = buildShoulderByArchetype(archetype, mats);
  } else if (slot === 'pack') {
    res = buildBackpackByArchetype(archetype, mats);
  } else if (slot === 'head') {
    res = buildHeadByArchetype(archetype, mats);
  } else if (slot === 'torso') {
    res = buildTorsoByArchetype(archetype, mats);
  } else if (slot === 'arms') {
    res = buildArmByArchetype(archetype, side, mats);
  } else {
    res = buildLegByArchetype(archetype, side, mats);
  }

  if (spec?.scale) {
    res.group.scale.setScalar(spec.scale);
  }
  return res;
}

// --- Extensible Part Icon / Thumbnail Pipeline (External Image + Tactical SVG Fallback) ---

function getCategoryAccent(cat: PartCategory, part: PartDefinition): string {
  if (part.weaponSpec?.isMelee) return '#ff637d';
  if (part.weaponSpec?.damageType === 'laser') return '#58ebff';
  if (part.weaponSpec?.damageType === 'explosive') return '#ff9848';
  switch (cat) {
    case 'hand_weapon':
      return '#f0b252';
    case 'shoulder':
      return '#ff9848';
    case 'pack':
      return '#58ebff';
    case 'head':
      return '#9be885';
    case 'torso':
      return '#a8d68c';
    case 'arms':
      return '#e6c567';
    case 'legs':
      return '#7fd8ff';
    default:
      return '#b4a88e';
  }
}

export function getPartBlueprintSvg(part: PartDefinition): string {
  const accent = getCategoryAccent(part.category, part);
  let glyph = '';

  if (part.category === 'hand_weapon') {
    if (part.weaponSpec?.isMelee) {
      if (part.id.includes('pile')) {
        glyph = `<rect x="6" y="18" width="16" height="12" fill="rgba(255,255,255,0.12)" stroke="${accent}" stroke-width="1.6"/>
                 <polygon points="22,20 44,24 22,28" fill="${accent}"/>`;
      } else if (part.id.includes('hammer') || part.id.includes('knuckle')) {
        glyph = `<line x1="8" y1="36" x2="28" y2="16" stroke="${accent}" stroke-width="3"/>
                 <rect x="24" y="8" width="16" height="14" rx="2" fill="rgba(255,255,255,0.16)" stroke="${accent}" stroke-width="1.8"/>`;
      } else {
        glyph = `<rect x="7" y="31" width="10" height="8" rx="1" fill="rgba(255,255,255,0.16)" stroke="${accent}" stroke-width="1.5"/>
                 <polygon points="15,32 42,8 39,17 19,36" fill="${accent}" opacity="0.9"/>`;
      }
    } else if (part.weaponSpec?.visualKind === 'missile') {
      glyph = `<rect x="6" y="13" width="26" height="22" rx="2" fill="rgba(255,255,255,0.12)" stroke="${accent}" stroke-width="1.7"/>
               <polygon points="32,17 43,17 38,20 32,20" fill="${accent}"/>
               <polygon points="32,28 43,28 38,31 32,31" fill="${accent}"/>
               <circle cx="15" cy="19" r="2.2" fill="${accent}"/><circle cx="15" cy="29" r="2.2" fill="${accent}"/>
               <circle cx="24" cy="19" r="2.2" fill="${accent}"/><circle cx="24" cy="29" r="2.2" fill="${accent}"/>`;
    } else if (part.weaponSpec?.visualKind === 'rocket' || part.weaponSpec?.visualKind === 'grenade') {
      glyph = `<rect x="7" y="15" width="28" height="16" rx="2" fill="rgba(255,255,255,0.12)" stroke="${accent}" stroke-width="1.7"/>
               <circle cx="38" cy="19" r="2.5" fill="${accent}"/><circle cx="38" cy="27" r="2.5" fill="${accent}"/>
               <line x1="13" y1="23" x2="29" y2="23" stroke="${accent}" stroke-width="1.4"/>`;
    } else if (part.weaponSpec?.visualKind === 'shotgun' || (part.weaponSpec?.pellets ?? 1) >= 5) {
      glyph = `<path d="M5 19 H26 V28 H16 L12 36 H7 L10 28 H5 Z" fill="rgba(255,255,255,0.12)" stroke="${accent}" stroke-width="1.6"/>
               <line x1="26" y1="21" x2="36" y2="15" stroke="${accent}" stroke-width="1.7"/>
               <line x1="26" y1="23.5" x2="42" y2="23.5" stroke="${accent}" stroke-width="2"/>
               <line x1="26" y1="26" x2="36" y2="32" stroke="${accent}" stroke-width="1.7"/>
               <circle cx="40" cy="15" r="1.8" fill="${accent}"/><circle cx="43" cy="23.5" r="1.8" fill="${accent}"/><circle cx="40" cy="32" r="1.8" fill="${accent}"/>`;
    } else if (part.weaponSpec?.damageType === 'laser') {
      glyph = `<rect x="6" y="17" width="20" height="13" fill="rgba(255,255,255,0.12)" stroke="${accent}" stroke-width="1.6"/>
               <line x1="26" y1="21" x2="43" y2="21" stroke="${accent}" stroke-width="2.2"/>
               <line x1="26" y1="26" x2="40" y2="26" stroke="${accent}" stroke-width="1.6"/>
               <circle cx="16" cy="23.5" r="3" fill="${accent}"/>`;
    } else {
      glyph = `<path d="M6 20 H28 L32 23 H43 V26 H30 L26 29 H18 L15 36 H10 L12 28 H6 Z" fill="rgba(255,255,255,0.12)" stroke="${accent}" stroke-width="1.6"/>
               <line x1="28" y1="22" x2="43" y2="22" stroke="${accent}" stroke-width="1.8"/>`;
    }
  } else if (part.category === 'shoulder') {
    glyph = `<path d="M8 34 L12 16 H30 L34 22 H42 V28 H32 L28 34 Z" fill="rgba(255,255,255,0.12)" stroke="${accent}" stroke-width="1.6"/>
             <circle cx="18" cy="24" r="2.4" fill="${accent}"/><circle cx="25" cy="24" r="2.4" fill="${accent}"/>`;
  } else if (part.category === 'pack') {
    glyph = `<rect x="13" y="10" width="22" height="22" rx="2" fill="rgba(255,255,255,0.12)" stroke="${accent}" stroke-width="1.6"/>
             <polygon points="15,32 12,41 21,41 19,32" fill="${accent}" opacity="0.85"/>
             <polygon points="29,32 27,41 36,41 33,32" fill="${accent}" opacity="0.85"/>`;
  } else if (part.category === 'head') {
    glyph = `<polygon points="15,13 33,13 38,24 34,36 14,36 10,24" fill="rgba(255,255,255,0.12)" stroke="${accent}" stroke-width="1.7"/>
             <rect x="14" y="21" width="20" height="5" fill="${accent}"/>
             <line x1="24" y1="13" x2="24" y2="6" stroke="${accent}" stroke-width="1.8"/>`;
  } else if (part.category === 'torso') {
    glyph = `<polygon points="10,12 38,12 34,26 30,37 18,37 14,26" fill="rgba(255,255,255,0.12)" stroke="${accent}" stroke-width="1.7"/>
             <rect x="19" y="18" width="10" height="6" fill="${accent}" opacity="0.85"/>`;
  } else if (part.category === 'arms') {
    glyph = `<polygon points="10,11 26,11 28,22 22,22 22,31 36,31 36,38 14,38 14,22 10,22" fill="rgba(255,255,255,0.12)" stroke="${accent}" stroke-width="1.6"/>
             <circle cx="19" cy="24" r="2.5" fill="${accent}"/>`;
  } else if (part.category === 'legs') {
    if (part.modifiers?.locomotion === 'tank') {
      glyph = `<rect x="7" y="20" width="34" height="14" rx="6" fill="rgba(255,255,255,0.12)" stroke="${accent}" stroke-width="1.7"/>
               <circle cx="15" cy="27" r="3" fill="${accent}"/><circle cx="24" cy="27" r="3" fill="${accent}"/><circle cx="33" cy="27" r="3" fill="${accent}"/>`;
    } else if (part.modifiers?.locomotion === 'hover') {
      glyph = `<path d="M12 16 H36 L40 28 H8 Z" fill="rgba(255,255,255,0.12)" stroke="${accent}" stroke-width="1.6"/>
               <line x1="12" y1="34" x2="36" y2="34" stroke="${accent}" stroke-width="2" stroke-dasharray="4 3"/>`;
    } else {
      glyph = `<path d="M15 9 H24 L27 23 L23 36 H34 V40 H15 L18 24 Z" fill="rgba(255,255,255,0.12)" stroke="${accent}" stroke-width="1.6"/>
               <circle cx="22" cy="23" r="2.5" fill="${accent}"/>`;
    }
  } else {
    glyph = `<circle cx="24" cy="24" r="10" fill="rgba(255,255,255,0.1)" stroke="${accent}" stroke-width="1.8" stroke-dasharray="4 2"/>
             <circle cx="24" cy="24" r="4" fill="${accent}"/>`;
  }

  return `<svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" class="part-icon-svg" aria-hidden="true">
    <rect width="48" height="48" fill="rgba(8,14,10,0.88)"/>
    <path d="M2 10 V2 H10 M38 2 H46 V10 M2 38 V46 H10 M38 46 H46 V38" fill="none" stroke="${accent}" stroke-width="1.5" opacity="0.72"/>
    <g opacity="0.16" stroke="${accent}" stroke-width="0.6">
      <line x1="0" y1="24" x2="48" y2="24"/><line x1="24" y1="0" x2="24" y2="48"/>
    </g>
    ${glyph}
  </svg>`;
}

export function renderPartIconHtml(part: PartDefinition): string {
  const iconUrl = PART_ICON_URLS.get(part.id) ?? part.visual?.iconUrl;
  const fallbackSvg = getPartBlueprintSvg(part);
  if (iconUrl) {
    return `<div class="part-icon-box" title="${part.name}">
      <img class="part-icon-img" src="${iconUrl}" alt="${part.name}" loading="lazy" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='block';" />
      <div class="part-icon-fallback" style="display:none;">${fallbackSvg}</div>
    </div>`;
  }
  return `<div class="part-icon-box" title="${part.name}">${fallbackSvg}</div>`;
}

// --- Custom 3D Visual Builders for Expanded Shotguns, Hand Missiles & Scatter Weapons ---

// 1. Assault Shotgun (drum magazine + ventilated heat shroud)
registerPartVisualBuilder('wpn_assault_shotgun', (_p, _s, side, mats): BuiltPartVisual => {
  const g = new THREE.Group();
  const receiver = createBeveledPlate(0.36, 0.34, 0.94, mats.gun, 0.03);
  receiver.position.set(side * 0.14, -0.74, 0.56);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.26, 12), mats.accent);
  drum.rotation.z = Math.PI / 2;
  drum.position.set(side * 0.14, -0.96, 0.68);
  const hazard = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.10, 0.24), mats.hazard);
  hazard.position.set(side * 0.14, -0.60, 0.78);

  const slide = new THREE.Group();
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.09, 1.05, 10), mats.dark);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(side * 0.14, -0.70, 1.38);
  const shroud = createBeveledPlate(0.24, 0.22, 0.78, mats.armorSecondary, 0.02);
  shroud.position.set(side * 0.14, -0.74, 1.28);
  const muzzle = createBeveledPlate(0.26, 0.24, 0.16, mats.chrome, 0.018);
  muzzle.position.set(side * 0.14, -0.70, 1.92);
  slide.add(barrel, shroud, muzzle);

  g.add(receiver, drum, hazard, slide);
  return { group: g, recoilSlide: slide };
});

// 2. Heavy Scatter Cannon (oversized side-by-side twin heavy bore + hydraulic recoil damper)
registerPartVisualBuilder('wpn_heavy_scatter', (_p, _s, side, mats): BuiltPartVisual => {
  const g = new THREE.Group();
  const receiver = createLayeredArmorPlate(0.50, 0.44, 0.98, mats.armor, mats.gun, mats.hazard);
  receiver.position.set(side * 0.14, -0.74, 0.54);
  const piston = createHydraulicPiston(0.72, 0.036, 0.064, mats.chrome, mats.dark, mats.accent);
  piston.rotation.x = Math.PI / 2;
  piston.position.set(side * 0.14, -0.98, 0.88);

  const slide = new THREE.Group();
  for (const ox of [-0.11, 0.11]) {
    const bore = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.12, 1.12, 10), mats.dark);
    bore.rotation.x = Math.PI / 2;
    bore.position.set(side * 0.14 + ox, -0.70, 1.38);
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.11, 0.14, 10), mats.accent);
    lip.rotation.x = Math.PI / 2;
    lip.position.set(side * 0.14 + ox, -0.70, 1.96);
    slide.add(bore, lip);
  }
  const bridge = createBeveledPlate(0.46, 0.16, 0.24, mats.gun, 0.02);
  bridge.position.set(side * 0.14, -0.70, 1.72);
  slide.add(bridge);

  g.add(receiver, piston, slide);
  return { group: g, recoilSlide: slide };
});

// 3. Laser Shotgun (wide fan-shaped prism emitter array with glowing cyan lenses)
registerPartVisualBuilder('wpn_laser_shotgun', (_p, _s, side, mats): BuiltPartVisual => {
  const g = new THREE.Group();
  const body = createBeveledPlate(0.46, 0.36, 0.94, mats.armor, 0.03);
  body.position.set(side * 0.14, -0.74, 0.52);
  const vent = createCoolingVent(0.36, 0.16, 0.24, mats.dark, mats.chrome, mats.cyan);
  vent.rotation.x = -Math.PI / 2;
  vent.position.set(side * 0.14, -0.54, 0.56);

  const slide = new THREE.Group();
  const cowl = createBeveledPlate(0.58, 0.30, 0.56, mats.gun, 0.028);
  cowl.position.set(side * 0.14, -0.74, 1.24);
  slide.add(cowl);
  for (const ox of [-0.20, -0.10, 0, 0.10, 0.20]) {
    const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.048, 0.32, 6), mats.dark);
    emitter.rotation.x = Math.PI / 2;
    emitter.position.set(side * 0.14 + ox, -0.74, 1.56);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), mats.cyan);
    lens.position.set(side * 0.14 + ox, -0.74, 1.72);
    slide.add(emitter, lens);
  }
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.06, 0.42), mats.cyan);
  topBar.position.set(side * 0.14, -0.58, 1.28);
  slide.add(topBar);

  g.add(body, vent, slide);
  return { group: g, recoilSlide: slide };
});

// 4. Hand Missile Launcher (2-tube rectangular seeker pod with sensor optic)
registerPartVisualBuilder('wpn_hand_missile', (_p, _s, side, mats): BuiltPartVisual => {
  const g = new THREE.Group();
  const pod = createBeveledPlate(0.46, 0.44, 1.26, mats.armorSecondary, 0.035);
  pod.position.set(side * 0.14, -0.72, 0.72);
  const optic = createSensorOptic(0.08, mats.dark, mats.opticDark, mats.amber);
  optic.position.set(side * 0.14, -0.46, 1.02);
  const hazard = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.11, 0.32), mats.hazard);
  hazard.position.set(side * 0.14, -0.92, 0.88);

  const slide = new THREE.Group();
  const frame = createBeveledPlate(0.50, 0.48, 0.18, mats.gun, 0.025);
  frame.position.set(side * 0.14, -0.72, 1.38);
  slide.add(frame);
  for (const ox of [-0.11, 0.11]) {
    const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.24, 8), mats.orange);
    warhead.rotation.x = Math.PI / 2;
    warhead.position.set(side * 0.14 + ox, -0.72, 1.54);
    slide.add(warhead);
  }

  g.add(pod, optic, hazard, slide);
  return { group: g, recoilSlide: slide };
});

// 5. Heavy Hand Missile Launcher (massive single-tube heavy javelin launcher)
registerPartVisualBuilder('wpn_heavy_hand_missile', (_p, _s, side, mats): BuiltPartVisual => {
  const g = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 1.72, 12), mats.armor);
  tube.rotation.x = Math.PI / 2;
  tube.position.set(side * 0.14, -0.70, 0.84);
  const shroud = createLayeredArmorPlate(0.50, 0.46, 0.82, mats.armorSecondary, mats.dark, mats.hazard);
  shroud.position.set(side * 0.14, -0.70, 0.64);
  const optic = createSensorOptic(0.095, mats.gun, mats.opticDark, mats.orange);
  optic.position.set(side * 0.32, -0.52, 1.12);

  const slide = new THREE.Group();
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.23, 0.24, 12), mats.gun);
  bell.rotation.x = Math.PI / 2;
  bell.position.set(side * 0.14, -0.70, 1.72);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 10), mats.orange);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(side * 0.14, -0.70, 1.92);
  slide.add(bell, nose);

  g.add(tube, shroud, optic, slide);
  return { group: g, recoilSlide: slide };
});

// 6. Micro Hand Missile Pod (compact 4-tube lightweight box pod)
registerPartVisualBuilder('wpn_micro_hand_missile', (_p, _s, side, mats): BuiltPartVisual => {
  const g = new THREE.Group();
  const box = createBeveledPlate(0.46, 0.44, 0.94, mats.armor, 0.032);
  box.position.set(side * 0.14, -0.74, 0.64);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.10, 0.28), mats.hazard);
  trim.position.set(side * 0.14, -0.54, 0.78);

  const slide = new THREE.Group();
  for (const ox of [-0.11, 0.11]) {
    for (const oy of [-0.10, 0.10]) {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.18, 6), mats.amber);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(side * 0.14 + ox, -0.74 + oy, 1.18);
      slide.add(tip);
    }
  }

  g.add(box, trim, slide);
  return { group: g, recoilSlide: slide };
});

// 7. Cluster Bomblet Spreader (rotary cylinder grenade/bomblet launcher)
registerPartVisualBuilder('wpn_cluster_bomblet', (_p, _s, side, mats): BuiltPartVisual => {
  const g = new THREE.Group();
  const frame = createBeveledPlate(0.42, 0.36, 0.96, mats.gun, 0.03);
  frame.position.set(side * 0.14, -0.72, 0.56);
  const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.44, 10), mats.armorSecondary);
  cylinder.rotation.x = Math.PI / 2;
  cylinder.position.set(side * 0.14, -0.74, 0.78);
  const hazard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 0.24), mats.hazard);
  hazard.position.set(side * 0.14, -0.52, 0.78);

  const slide = new THREE.Group();
  const wideBore = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.72, 10), mats.dark);
  wideBore.rotation.x = Math.PI / 2;
  wideBore.position.set(side * 0.14, -0.74, 1.34);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.028, 6, 12), mats.orange);
  ring.position.set(side * 0.14, -0.74, 1.68);
  slide.add(wideBore, ring);

  g.add(frame, cylinder, hazard, slide);
  return { group: g, recoilSlide: slide, barrelSpin: cylinder };
});

// 8. Flechette Spreader (wide flat fan-muzzle rapid needle cannon)
registerPartVisualBuilder('wpn_flechette_spreader', (_p, _s, side, mats): BuiltPartVisual => {
  const g = new THREE.Group();
  const body = createBeveledPlate(0.40, 0.32, 0.96, mats.gun, 0.028);
  body.position.set(side * 0.14, -0.74, 0.54);
  const mag = createAmmoBox(0.22, 0.34, 0.34, mats.armorSecondary, mats.accent);
  mag.position.set(side * 0.14, -0.98, 0.62);

  const slide = new THREE.Group();
  const duckbill = createBeveledPlate(0.56, 0.18, 0.76, mats.dark, 0.02);
  duckbill.position.set(side * 0.14, -0.72, 1.32);
  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.06, 0.12), mats.cyan);
  slit.position.set(side * 0.14, -0.72, 1.70);
  slide.add(duckbill, slit);

  g.add(body, mag, slide);
  return { group: g, recoilSlide: slide };
});

// 9. Shoulder Carpet Bomber (wide 9-cell saturation bomblet pod with flip hatch)
registerPartVisualBuilder('shd_carpet_bomber', (_p, _s, _side, mats): BuiltPartVisual => {
  const g = new THREE.Group();
  const gimbal = createBeveledPlate(0.38, 0.24, 0.46, mats.dark, 0.025);
  gimbal.position.set(0, -0.14, -0.02);
  const aim = new THREE.Group();
  aim.position.set(0, 0.10, 0.02);
  const pod = createLayeredArmorPlate(0.86, 0.54, 0.78, mats.armorSecondary, mats.gun, mats.hazard);
  aim.add(pod);
  for (let r = -1; r <= 1; r++) {
    for (let c = -1; c <= 1; c++) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.12, 8), mats.orange);
      cap.rotation.x = Math.PI / 2;
      cap.position.set(c * 0.24, r * 0.14, 0.40);
      aim.add(cap);
    }
  }
  const topPivot = new THREE.Group();
  topPivot.position.set(0, 0.28, 0.40);
  const door = createBeveledPlate(0.82, 0.24, 0.06, mats.armor, 0.015);
  door.position.set(0, -0.12, 0.02);
  topPivot.add(door);
  aim.add(topPivot);
  g.add(gimbal, aim);
  return { group: g, aimPivot: aim, hatchTop: topPivot };
});

// 10. Backpack Scatter Pod (twin wide multi-cell angled saturation racks)
registerPartVisualBuilder('pack_scatter_pod', (_p, _s, _side, mats): BuiltPartVisual => {
  const g = new THREE.Group();
  const aim = new THREE.Group();
  const hatchGroup = new THREE.Group();
  hatchGroup.position.set(0, 0.50, -0.18);
  for (const s of [-1, 1]) {
    const rack = createLayeredArmorPlate(0.72, 0.92, 0.62, mats.armor, mats.gun, mats.hazard);
    rack.position.set(s * 0.78, 0.06, 0);
    rack.rotation.x = -0.24;
    rack.rotation.z = s * -0.10;
    aim.add(rack);
    for (const ox of [-0.18, 0, 0.18]) {
      for (const oy of [-0.22, 0.16]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.10, 6), mats.orange);
        cap.position.set(s * 0.78 + ox, 0.54 + oy * 0.1, -0.06);
        aim.add(cap);
      }
    }
    const lid = createBeveledPlate(0.74, 0.11, 0.64, mats.accent, 0.02);
    lid.position.set(s * 0.78, 0.04, 0.10);
    hatchGroup.add(lid);
  }
  aim.add(hatchGroup);
  g.add(aim);
  return { group: g, aimPivot: aim, hatchTop: hatchGroup };
});

