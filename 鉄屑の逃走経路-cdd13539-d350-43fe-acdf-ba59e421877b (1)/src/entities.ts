import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { debugLog } from './debug_logger.js';

import { ComputedWalkerStats, getPartById, LocomotionType } from './parts.js';
import { WalkerArchetype } from './types.js';
import {
  attachChassisDetailKit,
  buildPartVisual,
  createBeveledPlate,
  createMechMaterialPalette,
  getMechPbrTextures,
  PartMaterialPalette,
} from './mech_visuals.js';

export type MeleeAnimStyle = 'slash' | 'thrust' | 'smash' | 'punch' | 'throw';
export type RangedRecoilStyle = 'light' | 'medium' | 'heavy';

export interface WalkerAnimOptions {
  grounded?: boolean;
  dashing?: boolean;
  flying?: boolean;
  vy?: number;
  strafeVel?: number;
  forwardVel?: number;
  aimPitch?: number;
  yaw?: number;
  weightFactor?: number;
}

export interface PilotAnimOptions {
  grounded?: boolean;
  sprinting?: boolean;
  dashing?: boolean;
  vy?: number;
  aimPitch?: number;
  firing?: boolean;
  reloading?: boolean;
  panicking?: boolean;
  ejecting?: boolean;
  strafeVel?: number;
  forwardVel?: number;
}

export interface WalkerRig {
  root: THREE.Group;
  pelvis: THREE.Object3D | null;
  torso: THREE.Object3D | null;
  head: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  isPilot?: boolean;
  armLFore?: THREE.Object3D | null;
  armRFore?: THREE.Object3D | null;
  legLShin?: THREE.Object3D | null;
  legRShin?: THREE.Object3D | null;
  carbine?: THREE.Object3D | null;
  carbineMuzzle?: THREE.Object3D | null;
  pilotPack?: THREE.Object3D | null;
  pilotThrusterFlames?: THREE.Group;
  pilotMineTimer?: number;
  pilotSprintBlend?: number;
  pilotMineBlend?: number;
  pilotPanicBlend?: number;
  pilotReloadBlend?: number;
  pilotPanicPhase?: number;
  walkPhase: number;
  idlePhase: number;
  turnStepPhase: number;
  recoil: number;
  recoilL: number;
  smoothRecoilR: number;
  smoothRecoilL: number;
  fireStanceR: number;
  fireStanceL: number;
  smoothFireStanceR: number;
  smoothFireStanceL: number;
  shotKickR: number;
  shotKickL: number;
  barrelKickR: number;
  barrelKickL: number;
  barrelSpinVelR: number;
  barrelSpinVelL: number;
  shotKickStyleR: RangedRecoilStyle;
  shotKickStyleL: RangedRecoilStyle;
  shotCycleR: number;
  shotCycleL: number;
  bladeSwingR: number;
  bladeSwingL: number;
  meleeProgressR: number;
  meleeProgressL: number;
  meleeDurationR: number;
  meleeDurationL: number;
  meleeStyleR: MeleeAnimStyle;
  meleeStyleL: MeleeAnimStyle;
  meleeComboR: number;
  meleeComboL: number;
  meleeThrustBurst: number;
  shoulderRecoil: number;
  shoulderDeploy: number;
  backpackDeploy: number;
  landCrouch: number;
  smoothLandCrouch: number;
  flinchTimer: number;
  flinchDirX: number;
  flinchDirZ: number;
  smoothPitch: number;
  smoothBank: number;
  smoothLegL: number;
  smoothLegR: number;
  smoothTorsoYaw: number;
  smoothTorsoPitch: number;
  smoothTorsoRoll: number;
  smoothPelvisY: number;
  smoothPelvisX: number;
  smoothPelvisZ: number;
  smoothPelvisRoll: number;
  smoothPelvisPitch: number;
  smoothHeadYaw: number;
  smoothHeadPitch: number;
  smoothHeadY: number;
  smoothArmRX: number;
  smoothArmRY: number;
  smoothArmRZ: number;
  smoothArmRRotZ: number;
  smoothArmLX: number;
  smoothArmLY: number;
  smoothArmLZ: number;
  smoothArmLRotZ: number;
  smoothWalkWeight: number;
  smoothAirBlend: number;
  smoothDashBlend: number;
  smoothMoveSpeed: number;
  prevYaw: number;
  hasPrevYaw: boolean;
  pelvisBaseY: number;
  pelvisBaseZ: number;
  headBaseY: number;
  armRBaseZ: number;
  armLBaseZ: number;
  stepTriggered: boolean;
  tankTreads?: THREE.Group;
  hoverPod?: THREE.Group;
  customAttachments?: THREE.Group;
  shoulderMount?: THREE.Group;
  shoulderAimPivot?: THREE.Object3D;
  shoulderRecoilSlide?: THREE.Object3D;
  shoulderHatchTop?: THREE.Object3D;
  shoulderHatchBot?: THREE.Object3D;
  backpackMount?: THREE.Group;
  backpackAimPivot?: THREE.Object3D;
  backpackHatchTop?: THREE.Object3D;
  headAttachments?: THREE.Group;
  armRAttachments?: THREE.Group;
  armLAttachments?: THREE.Group;
  weaponRMesh?: THREE.Object3D;
  weaponLMesh?: THREE.Object3D;
  legLAttachments?: THREE.Group;
  legRAttachments?: THREE.Group;
  recoilSlideR?: THREE.Object3D;
  recoilSlideL?: THREE.Object3D;
  barrelSpinR?: THREE.Object3D;
  barrelSpinL?: THREE.Object3D;
  laserBladeR?: THREE.Group;
  laserBladeL?: THREE.Group;
  meleeSpikeR?: THREE.Object3D;
  meleeSpikeL?: THREE.Object3D;
  thrusterFlames?: THREE.Group;
  isTank?: boolean;
  tankHull?: THREE.Object3D | null;
  tankTurret?: THREE.Object3D | null;
  tankBarrel?: THREE.Object3D | null;
  tankBarrelBaseZ?: number;
  tankMG?: THREE.Object3D | null;
  tankMGBaseZ?: number;
}

export interface LoadedModels {
  playerWalker: THREE.Group;
  enemyWalker: THREE.Group;
  reconWalker: THREE.Group;
  sniperWalker: THREE.Group;
  artilleryWalker: THREE.Group;
  bruiserWalker: THREE.Group;
  heavyWalker: THREE.Group;
  tankEnemy: THREE.Group;
  pilot: THREE.Group;
  crate: THREE.Group;
  wreck: THREE.Group;
}

export interface RigTintOptions {
  armorTint?: number;
  accentTint?: number;
  visorColor?: number;
  pilotTheme?: 'ally' | 'enemy';
  pilotGender?: 'male' | 'female';
}

interface PilotFabricTextureSet {
  fabricMap: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
}

let cachedPilotFabric: PilotFabricTextureSet | null = null;

function getPilotFabricTextures(): PilotFabricTextureSet {
  if (cachedPilotFabric) return cachedPilotFabric;
  const size = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  // Base neutral light grey for albedo modulation + mid grey for bump
  ctx.fillStyle = '#d8d8d6';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Ripstop cross-hatch tactical weave
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = y % 16 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.035)';
    ctx.fillRect(0, y, size, 1);
    bctx.fillStyle = y % 16 === 0 ? '#686868' : '#969696';
    bctx.fillRect(0, y, size, 1);
  }
  for (let x = 0; x < size; x += 4) {
    ctx.fillStyle = x % 16 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.03)';
    ctx.fillRect(x, 0, 1, size);
    bctx.fillStyle = x % 16 === 0 ? '#686868' : '#929292';
    bctx.fillRect(x, 0, 1, size);
  }

  // Subtle stitched seam lines and field-wear dust grain
  ctx.strokeStyle = 'rgba(0,0,0,0.14)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.5);
  ctx.lineTo(size, size * 0.5);
  ctx.moveTo(size * 0.5, 0);
  ctx.lineTo(size * 0.5, size);
  ctx.stroke();

  bctx.strokeStyle = '#4a4a4a';
  bctx.lineWidth = 2;
  bctx.beginPath();
  bctx.moveTo(0, size * 0.5);
  bctx.lineTo(size, size * 0.5);
  bctx.stroke();

  // Subtle grime/dust speckles
  for (let i = 0; i < 650; i++) {
    const px = ((i * 73 + 17) % size);
    const py = ((i * 139 + 53) % size);
    const dark = (i % 3) === 0;
    ctx.fillStyle = dark ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(px, py, 2, 2);
  }

  const fabricMap = new THREE.CanvasTexture(albedoCanvas);
  fabricMap.wrapS = THREE.RepeatWrapping;
  fabricMap.wrapT = THREE.RepeatWrapping;
  fabricMap.colorSpace = THREE.SRGBColorSpace;
  fabricMap.needsUpdate = true;

  const fabricBump = new THREE.CanvasTexture(bumpCanvas);
  fabricBump.wrapS = THREE.RepeatWrapping;
  fabricBump.wrapT = THREE.RepeatWrapping;
  fabricBump.needsUpdate = true;

  cachedPilotFabric = { fabricMap, fabricBump };
  return cachedPilotFabric;
}

function enableShadowsAndTint(
  root: THREE.Object3D,
  metalTex: THREE.Texture | null,
  tint?: number | RigTintOptions
): void {
  const opts: RigTintOptions =
    typeof tint === 'number' ? { armorTint: tint } : tint ?? {};
  const pbr = getMechPbrTextures();
  const pilotFab = getPilotFabricTextures();

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.castShadow = true;
      m.receiveShadow = true;
      if (m.material) {
        const cloned = (m.material as THREE.MeshStandardMaterial).clone();
        if (cloned.name === 'Armor' || cloned.name === 'ArmorSecondary') {
          // 512px procedural panel-line + rivet + edge-wear PBR maps preserve tint clarity & crisp specular glints
          cloned.map = pbr.armorMap;
          cloned.bumpMap = pbr.armorBump;
          cloned.roughnessMap = pbr.armorRough;
          cloned.bumpScale = cloned.name === 'Armor' ? 0.042 : 0.032;
          cloned.metalness = cloned.name === 'Armor' ? 0.30 : 0.40;
          cloned.roughness = cloned.name === 'Armor' ? 0.68 : 0.58;
          if (opts.armorTint === undefined) {
            cloned.color.multiplyScalar(cloned.name === 'Armor' ? 0.68 : 0.54);
          }
          cloned.needsUpdate = true;
        } else if (metalTex && (cloned.name === 'RustHull' || cloned.name === 'CrateBody')) {
          cloned.map = metalTex;
          cloned.needsUpdate = true;
        } else if (cloned.name === 'Suit') {
          // Matte ripstop tactical flight-suit fabric
          cloned.map = pilotFab.fabricMap;
          cloned.bumpMap = pilotFab.fabricBump;
          cloned.bumpScale = 0.018;
          cloned.metalness = 0.04;
          cloned.roughness = 0.88;
          if (opts.pilotTheme === 'enemy') {
            cloned.color.setHex(opts.pilotGender === 'female' ? 0x333b4a : 0x3b404a);
          } else {
            cloned.color.setHex(0x5c6b50);
          }
          cloned.needsUpdate = true;
        } else if (cloned.name === 'Vest' || cloned.name === 'ArmorPlate') {
          // Scuffed composite pilot armor plates & tactical plate carrier
          cloned.map = pbr.armorMap;
          cloned.bumpMap = pbr.armorBump;
          cloned.roughnessMap = pbr.armorRough;
          cloned.bumpScale = 0.024;
          cloned.metalness = cloned.name === 'ArmorPlate' ? 0.32 : 0.18;
          cloned.roughness = cloned.name === 'ArmorPlate' ? 0.48 : 0.62;
          if (opts.pilotTheme === 'enemy') {
            if (opts.pilotGender === 'female') {
              cloned.color.setHex(cloned.name === 'ArmorPlate' ? 0x2a2f3d : 0x222633);
            } else {
              cloned.color.setHex(cloned.name === 'ArmorPlate' ? 0x2c303a : 0x242830);
            }
          } else {
            cloned.color.setHex(cloned.name === 'ArmorPlate' ? 0x9f8b64 : 0xb09a70);
          }
          cloned.needsUpdate = true;
        } else if (cloned.name === 'Helmet') {
          cloned.map = pbr.armorMap;
          cloned.bumpMap = pbr.armorBump;
          cloned.bumpScale = 0.016;
          cloned.metalness = 0.26;
          cloned.roughness = 0.36;
          if (opts.pilotTheme === 'enemy') {
            cloned.color.setHex(opts.pilotGender === 'female' ? 0x2d3342 : 0x303540);
          } else {
            cloned.color.setHex(0x677259);
          }
          cloned.needsUpdate = true;
        } else if (cloned.name === 'Webbing') {
          cloned.map = pilotFab.fabricMap;
          cloned.bumpMap = pilotFab.fabricBump;
          cloned.bumpScale = 0.022;
          cloned.metalness = 0.04;
          cloned.roughness = 0.92;
          cloned.color.setHex(opts.pilotTheme === 'enemy' ? 0x1a1c22 : 0x272a23);
          cloned.needsUpdate = true;
        } else if (cloned.name === 'Glove' || cloned.name === 'Boot') {
          cloned.bumpMap = pilotFab.fabricBump;
          cloned.bumpScale = 0.014;
          cloned.metalness = 0.08;
          cloned.roughness = 0.72;
          cloned.color.setHex(opts.pilotTheme === 'enemy' ? 0x191b20 : 0x24211e);
          cloned.needsUpdate = true;
        } else if (cloned.name === 'Carbine') {
          cloned.map = pbr.gunMap;
          cloned.bumpMap = pbr.gunBump;
          cloned.roughnessMap = pbr.gunRough;
          cloned.bumpScale = 0.02;
          cloned.metalness = 0.84;
          cloned.roughness = 0.36;
          cloned.color.setHex(0x404854);
          cloned.needsUpdate = true;
        } else if (cloned.name === 'WeaponDark') {
          cloned.metalness = 0.28;
          cloned.roughness = 0.60;
          cloned.color.setHex(0x1f2329);
          cloned.needsUpdate = true;
        } else if (cloned.name === 'Visor') {
          cloned.metalness = 0.68;
          cloned.roughness = 0.12;
          if (opts.pilotTheme === 'enemy') {
            if (opts.pilotGender === 'female') {
              cloned.color.setHex(0xff3d78);
              cloned.emissive.setHex(0xff2860);
              cloned.emissiveIntensity = 3.0;
            } else {
              cloned.color.setHex(0xff2c3c);
              cloned.emissive.setHex(0xff1e2e);
              cloned.emissiveIntensity = 3.0;
            }
          } else if (opts.pilotTheme === 'ally') {
            cloned.color.setHex(0xffb838);
            cloned.emissive.setHex(0xff9e20);
            cloned.emissiveIntensity = 2.6;
          }
          cloned.needsUpdate = true;
        } else if (cloned.name === 'Accent') {
          cloned.map = pbr.armorMap;
          cloned.bumpMap = pbr.armorBump;
          cloned.bumpScale = 0.022;
          cloned.metalness = 0.54;
          cloned.roughness = 0.36;
          if (opts.pilotTheme === 'enemy') {
            cloned.color.setHex(opts.pilotGender === 'female' ? 0xe04868 : 0xe0322c);
          } else if (opts.pilotTheme === 'ally') {
            cloned.color.setHex(0xd9963b);
          } else if (opts.accentTint === undefined) {
            cloned.color.multiplyScalar(0.78);
          }
          cloned.needsUpdate = true;
        } else if (cloned.name === 'Chrome') {
          cloned.metalness = 0.94;
          cloned.roughness = 0.18;
        } else if (cloned.name === 'WeaponMetal') {
          cloned.map = pbr.gunMap;
          cloned.bumpMap = pbr.gunBump;
          cloned.roughnessMap = pbr.gunRough;
          cloned.bumpScale = 0.026;
          cloned.metalness = 0.80;
          cloned.roughness = 0.42;
          cloned.color.setHex(0x3a414b);
          cloned.needsUpdate = true;
        } else if (cloned.name === 'Joint' || cloned.name === 'Frame' || cloned.name === 'DarkMetal') {
          cloned.map = pbr.gunMap;
          cloned.bumpMap = pbr.gunBump;
          cloned.bumpScale = 0.02;
          cloned.metalness = 0.74;
          cloned.roughness = 0.42;
          cloned.color.setHex(0x282f38);
          cloned.needsUpdate = true;
        }

        if (opts.armorTint !== undefined && !opts.pilotTheme) {
          if (cloned.name === 'Armor' || cloned.name === 'Suit') {
            cloned.color.setHex(opts.armorTint);
            const hsl = { h: 0, s: 0, l: 0 };
            cloned.color.getHSL(hsl);
            if (hsl.l < 0.22) {
              cloned.color.setHSL(hsl.h, hsl.s, 0.22 + hsl.l * 0.35);
            }
          } else if (cloned.name === 'ArmorSecondary') {
            cloned.color.setHex(opts.armorTint);
            const hsl = { h: 0, s: 0, l: 0 };
            cloned.color.getHSL(hsl);
            cloned.color.setHSL(hsl.h, Math.max(0, hsl.s - 0.06), Math.max(0.15, hsl.l - 0.09));
          } else if (cloned.name === 'Helmet') {
            cloned.color.setHex(opts.armorTint).offsetHSL(0.02, 0.1, 0.14);
          } else if (cloned.name === 'Vest') {
            cloned.color.setHex(0x282120);
          }
        }
        if (opts.accentTint !== undefined && cloned.name === 'Accent') {
          cloned.color.setHex(opts.accentTint);
        }
        if (opts.visorColor !== undefined && (cloned.name === 'Visor' || cloned.name === 'ThrusterGlow')) {
          cloned.color.setHex(opts.visorColor);
          cloned.emissive.setHex(opts.visorColor);
          cloned.emissiveIntensity = 2.8;
        } else if (opts.pilotTheme === 'enemy' && cloned.name === 'ThrusterGlow') {
          cloned.color.setHex(opts.pilotGender === 'female' ? 0xff4d7a : 0xff5a2c);
          cloned.emissive.setHex(opts.pilotGender === 'female' ? 0xff3366 : 0xff4218);
          cloned.emissiveIntensity = 2.6;
        }
        m.material = cloned;
      }
    }
  });
}

function groundObject(obj: THREE.Object3D): void {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (Number.isFinite(box.min.y)) {
    obj.position.y -= box.min.y;
  }
}

export const WALKER_SCALE = 1.65;

export async function loadAllModels(metalTex: THREE.Texture): Promise<LoadedModels> {
  const loader = new GLTFLoader();
  const startMs = performance.now();
  const loadGlb = async (path: string) => {
    try {
      return await loader.loadAsync(path);
    } catch (err) {
      debugLog('ERROR', `3Dモデル読込失敗: ${path} (${err instanceof Error ? err.message : String(err)})`);
      throw err;
    }
  };
  const [
    pGltf,
    eGltf,
    reconGltf,
    sniperGltf,
    artilleryGltf,
    bruiserGltf,
    heavyGltf,
    tankGltf,
    pilotGltf,
    crateGltf,
    wreckGltf,
  ] = await Promise.all([
    loadGlb('assets/models/walker_player.glb'),
    loadGlb('assets/models/walker_enemy.glb'),
    loadGlb('assets/models/walker_recon.glb'),
    loadGlb('assets/models/walker_sniper.glb'),
    loadGlb('assets/models/walker_artillery.glb'),
    loadGlb('assets/models/walker_bruiser.glb'),
    loadGlb('assets/models/walker_heavy.glb'),
    loadGlb('assets/models/tank_enemy.glb'),
    loadGlb('assets/models/pilot.glb'),
    loadGlb('assets/models/crate_supply.glb'),
    loadGlb('assets/models/wreck_walker.glb'),
  ]);
  debugLog('SYSTEM', `3Dモデル11種の読込完了 (${Math.round(performance.now() - startMs)}ms)`);

  const walkerScenes = [
    pGltf.scene,
    eGltf.scene,
    reconGltf.scene,
    sniperGltf.scene,
    artilleryGltf.scene,
    bruiserGltf.scene,
    heavyGltf.scene,
    tankGltf.scene,
  ];
  for (const s of walkerScenes) {
    s.scale.setScalar(WALKER_SCALE);
    enableShadowsAndTint(s, metalTex);
    groundObject(s);
  }

  enableShadowsAndTint(pilotGltf.scene, null);
  enableShadowsAndTint(crateGltf.scene, metalTex);
  wreckGltf.scene.scale.setScalar(WALKER_SCALE);
  enableShadowsAndTint(wreckGltf.scene, metalTex);
  groundObject(pilotGltf.scene);
  groundObject(crateGltf.scene);
  groundObject(wreckGltf.scene);

  return {
    playerWalker: pGltf.scene,
    enemyWalker: eGltf.scene,
    reconWalker: reconGltf.scene,
    sniperWalker: sniperGltf.scene,
    artilleryWalker: artilleryGltf.scene,
    bruiserWalker: bruiserGltf.scene,
    heavyWalker: heavyGltf.scene,
    tankEnemy: tankGltf.scene,
    pilot: pilotGltf.scene,
    crate: crateGltf.scene,
    wreck: wreckGltf.scene,
  };
}

export function getModelForArchetype(models: LoadedModels, archetype: WalkerArchetype): THREE.Group {
  switch (archetype) {
    case 'player':
      return models.playerWalker;
    case 'recon':
      return models.reconWalker;
    case 'sniper':
      return models.sniperWalker;
    case 'artillery':
      return models.artilleryWalker;
    case 'bruiser':
      return models.bruiserWalker;
    case 'heavy':
      return models.heavyWalker;
    case 'tank':
      return models.tankEnemy;
    default:
      return models.enemyWalker;
  }
}

export function createRigFromTemplate(
  template: THREE.Group,
  metalTex: THREE.Texture | null,
  tint?: number | RigTintOptions
): WalkerRig {
  const clone = template.clone(true);
  clone.rotation.y = Math.PI;
  enableShadowsAndTint(clone, metalTex, tint);
  const root = new THREE.Group();
  root.add(clone);

  const pelvis = clone.getObjectByName('Pelvis') ?? null;
  const torso = clone.getObjectByName('Torso') ?? null;
  const head = clone.getObjectByName('Head') ?? null;
  const armL = clone.getObjectByName('ArmL') ?? null;
  const armR = clone.getObjectByName('ArmR') ?? null;
  const legL = clone.getObjectByName('LegL') ?? null;
  const legR = clone.getObjectByName('LegR') ?? null;
  const armLFore = clone.getObjectByName('ArmL_Fore') ?? null;
  const armRFore = clone.getObjectByName('ArmR_Fore') ?? null;
  const legLShin = clone.getObjectByName('LegL_Shin') ?? null;
  const legRShin = clone.getObjectByName('LegR_Shin') ?? null;
  const carbine = clone.getObjectByName('Carbine') ?? null;
  const carbineMuzzle = clone.getObjectByName('Carbine_Muzzle') ?? null;
  const pilotPack = clone.getObjectByName('Pack') ?? null;
  const tankHull = clone.getObjectByName('TankHull') ?? null;
  const tankTurret = clone.getObjectByName('TankTurret') ?? null;
  const tankBarrel = clone.getObjectByName('TankBarrel') ?? null;
  const tankMG = clone.getObjectByName('TankMG') ?? null;
  const isTank = Boolean(tankHull && tankTurret);

  const opts: RigTintOptions =
    typeof tint === 'number' ? { armorTint: tint } : tint ?? {};

  const pelvisBaseY = pelvis ? pelvis.position.y : 1.75;
  const pelvisBaseZ = pelvis ? pelvis.position.z : 0;
  const headBaseY = head ? head.position.y : 1.36;
  const armRBaseZ = armR ? armR.position.z : 0;
  const armLBaseZ = armL ? armL.position.z : 0;
  const isPilot = !isTank && Boolean(opts.pilotTheme || (pelvis && pelvisBaseY <= 1.2));

  // Dynamic glowing thruster flames aligned to dorsal thruster bells (walkers) or compact micro-pack nozzles (pilots)
  let thrusterFlames: THREE.Group | undefined;
  let pilotThrusterFlames: THREE.Group | undefined;
  if (torso && !isPilot && !isTank) {
    const flames = new THREE.Group();
    const outerColor = opts.visorColor ?? 0x4ae8ff;
    const outerMat = new THREE.MeshBasicMaterial({
      color: outerColor,
      transparent: true,
      opacity: 0.84,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xf4ffff,
      transparent: true,
      opacity: 0.96,
    });
    for (const side of [-1, 1]) {
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.68, 10), outerMat);
      outer.position.set(side * 0.42, 0.12, -1.26);
      outer.rotation.x = Math.PI + 0.45;
      flames.add(outer);

      const core = new THREE.Mesh(new THREE.ConeGeometry(0.11, 1.08, 10), coreMat);
      core.position.set(side * 0.42, 0.22, -1.08);
      core.rotation.x = Math.PI + 0.45;
      flames.add(core);
    }
    flames.visible = false;
    torso.add(flames);
    thrusterFlames = flames;
  } else if (pilotPack && isPilot) {
    const pFlames = new THREE.Group();
    const outerColor = opts.pilotTheme === 'enemy' ? 0xff6228 : 0x56e4ff;
    const outerMat = new THREE.MeshBasicMaterial({
      color: outerColor,
      transparent: true,
      opacity: 0.82,
    });
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xfff8e6,
      transparent: true,
      opacity: 0.95,
    });
    for (const side of [-1, 1]) {
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.34, 8), outerMat);
      outer.position.set(side * 0.135, -0.34, -0.14);
      outer.rotation.x = Math.PI + 0.38;
      pFlames.add(outer);

      const core = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.20, 8), coreMat);
      core.position.set(side * 0.135, -0.29, -0.11);
      core.rotation.x = Math.PI + 0.38;
      pFlames.add(core);
    }
    pFlames.visible = false;
    pilotPack.add(pFlames);
    pilotThrusterFlames = pFlames;
  }

  // Subtle silhouette & helmet tactical comms-fin variation for female enemy pilots
  if (isPilot && opts.pilotTheme === 'enemy' && opts.pilotGender === 'female') {
    clone.scale.set(0.92, 0.96, 0.92);
    if (head) {
      const finMat = new THREE.MeshStandardMaterial({
        color: 0xe04868,
        metalness: 0.45,
        roughness: 0.35,
      });
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.14, 0.18), finMat);
      fin.position.set(0, 0.22, -0.05);
      fin.rotation.x = -0.28;
      fin.castShadow = true;
      head.add(fin);
    }
  }

  // Mass-production Chassis Detailing Pass: automatically adds layered armor, pistons,
  // vents, hazard trim, thruster bells & optics to every walker rig (skips human pilot & tank rigs).
  if (pelvis && torso && !isPilot && !isTank) {
    const detailArmorColor = opts.armorTint ?? 0x626f5a;
    const detailAccentColor = opts.accentTint ?? 0xb59c5c;
    const detailVisorColor = opts.visorColor ?? 0x67f0ff;
    const detailMats = createMechMaterialPalette(detailArmorColor, detailAccentColor, detailVisorColor);
    const legSpread = legR ? Math.abs(legR.position.x) : 0.56;
    const bpId = legSpread >= 0.61 ? 'heavy' : legSpread <= 0.52 ? 'recon' : 'standard';
    attachChassisDetailKit({ pelvis, torso, head, armL, armR, legL, legR }, detailMats, bpId);
  }

  return {
    root,
    pelvis,
    torso,
    head,
    armL,
    armR,
    legL,
    legR,
    isPilot,
    isTank,
    tankHull,
    tankTurret,
    tankBarrel,
    tankBarrelBaseZ: tankBarrel ? tankBarrel.position.z : 0,
    tankMG,
    tankMGBaseZ: tankMG ? tankMG.position.z : 0,
    armLFore,
    armRFore,
    legLShin,
    legRShin,
    carbine,
    carbineMuzzle,
    pilotPack,
    pilotThrusterFlames,
    pilotMineTimer: 0,
    pilotSprintBlend: 0,
    pilotMineBlend: 0,
    pilotPanicBlend: 0,
    pilotReloadBlend: 0,
    pilotPanicPhase: Math.random() * Math.PI * 2,
    walkPhase: Math.random() * Math.PI * 2,
    idlePhase: Math.random() * Math.PI * 2,
    turnStepPhase: 0,
    recoil: 0,
    recoilL: 0,
    smoothRecoilR: 0,
    smoothRecoilL: 0,
    fireStanceR: 0,
    fireStanceL: 0,
    smoothFireStanceR: 0,
    smoothFireStanceL: 0,
    shotKickR: 0,
    shotKickL: 0,
    barrelKickR: 0,
    barrelKickL: 0,
    barrelSpinVelR: 0,
    barrelSpinVelL: 0,
    shotKickStyleR: 'medium',
    shotKickStyleL: 'medium',
    shotCycleR: 0,
    shotCycleL: 0,
    bladeSwingR: 0,
    bladeSwingL: 0,
    meleeProgressR: 0,
    meleeProgressL: 0,
    meleeDurationR: 0.42,
    meleeDurationL: 0.42,
    meleeStyleR: 'slash',
    meleeStyleL: 'slash',
    meleeComboR: 0,
    meleeComboL: 0,
    meleeThrustBurst: 0,
    shoulderRecoil: 0,
    shoulderDeploy: 0,
    backpackDeploy: 0,
    landCrouch: 0,
    smoothLandCrouch: 0,
    flinchTimer: 0,
    flinchDirX: 0,
    flinchDirZ: 0,
    smoothPitch: 0,
    smoothBank: 0,
    smoothLegL: 0,
    smoothLegR: 0,
    smoothTorsoYaw: 0,
    smoothTorsoPitch: 0,
    smoothTorsoRoll: 0,
    smoothPelvisY: pelvisBaseY,
    smoothPelvisX: 0,
    smoothPelvisZ: pelvisBaseZ,
    smoothPelvisRoll: 0,
    smoothPelvisPitch: 0,
    smoothHeadYaw: 0,
    smoothHeadPitch: 0,
    smoothHeadY: headBaseY,
    smoothArmRX: 0,
    smoothArmRY: 0,
    smoothArmRZ: armRBaseZ,
    smoothArmRRotZ: 0,
    smoothArmLX: 0,
    smoothArmLY: 0,
    smoothArmLZ: armLBaseZ,
    smoothArmLRotZ: 0,
    smoothWalkWeight: 0,
    smoothAirBlend: 0,
    smoothDashBlend: 0,
    smoothMoveSpeed: 0,
    prevYaw: 0,
    hasPrevYaw: false,
    pelvisBaseY,
    pelvisBaseZ,
    headBaseY,
    armRBaseZ,
    armLBaseZ,
    stepTriggered: false,
    thrusterFlames,
  };
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

function createCustomizationMaterials(armorTint: number): PartMaterialPalette {
  return createMechMaterialPalette(armorTint);
}

export function applyWalkerVisualCustomization(
  rig: WalkerRig,
  stats: ComputedWalkerStats,
  tintOverride?: { armorTint?: number; accentTint?: number; visorColor?: number }
): void {
  if (rig.tankTreads) {
    rig.root.remove(rig.tankTreads);
    rig.tankTreads = undefined;
  }
  if (rig.hoverPod) {
    rig.root.remove(rig.hoverPod);
    rig.hoverPod = undefined;
  }
  if (rig.customAttachments && rig.torso) {
    rig.torso.remove(rig.customAttachments);
    rig.customAttachments = undefined;
  }
  if (rig.headAttachments && rig.head) {
    rig.head.remove(rig.headAttachments);
    rig.headAttachments = undefined;
  }
  if (rig.armRAttachments && rig.armR) {
    rig.armR.remove(rig.armRAttachments);
    rig.armRAttachments = undefined;
  }
  if (rig.armLAttachments && rig.armL) {
    rig.armL.remove(rig.armLAttachments);
    rig.armLAttachments = undefined;
  }
  if (rig.legLAttachments && rig.legL) {
    rig.legL.remove(rig.legLAttachments);
    rig.legLAttachments = undefined;
  }
  if (rig.legRAttachments && rig.legR) {
    rig.legR.remove(rig.legRAttachments);
    rig.legRAttachments = undefined;
  }
  rig.shoulderMount = undefined;
  rig.shoulderAimPivot = undefined;
  rig.shoulderRecoilSlide = undefined;
  rig.shoulderHatchTop = undefined;
  rig.shoulderHatchBot = undefined;
  rig.backpackMount = undefined;
  rig.backpackAimPivot = undefined;
  rig.backpackHatchTop = undefined;
  rig.recoilSlideR = undefined;
  rig.recoilSlideL = undefined;
  rig.barrelSpinR = undefined;
  rig.barrelSpinL = undefined;
  rig.laserBladeR = undefined;
  rig.laserBladeL = undefined;
  rig.meleeSpikeR = undefined;
  rig.meleeSpikeL = undefined;

  const armorTint = tintOverride?.armorTint ?? stats.torso.modifiers?.visualTint ?? 0x606e5a;
  const accentTint = tintOverride?.accentTint ?? 0xb59c5c;
  const visorColor = tintOverride?.visorColor ?? 0x67f0ff;

  if (tintOverride) {
    rig.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (!mat || !mat.color) return;
        if (mat.name === 'Armor') {
          mat.color.setHex(armorTint);
        } else if (mat.name === 'ArmorSecondary') {
          mat.color.setHex(armorTint).multiplyScalar(0.76);
        } else if (mat.name === 'Accent') {
          mat.color.setHex(accentTint);
        } else if (mat.name === 'Visor') {
          mat.color.setHex(visorColor);
          if (mat.emissive) mat.emissive.setHex(visorColor);
        }
      }
    });
  }

  const mats = createMechMaterialPalette(armorTint, accentTint, visorColor);

  // === TORSO, SHOULDER & BACKPACK (via extensible mech_visuals pipeline) ===
  if (rig.torso) {
    if (stats.torso.id === 'torso_heavy' || stats.torso.id === 'torso_reactive' || stats.torso.id === 'torso_reactor') {
      rig.torso.scale.set(1.14, 1.06, 1.14);
    } else if (stats.torso.id === 'torso_turbine' || stats.torso.id === 'torso_stealth' || stats.torso.id === 'torso_wedge') {
      rig.torso.scale.set(0.94, 1.04, 1.12);
    } else if (stats.torso.id === 'torso_cage') {
      rig.torso.scale.set(1.04, 1.02, 1.06);
    } else {
      rig.torso.scale.set(1, 1, 1);
    }

    const att = new THREE.Group();

    // Articulated Shoulder weapon mount (with aim pivot, recoil slide & launch hatches)
    const shdBuilt = buildPartVisual(stats.shoulder, 'shoulder', 1, mats);
    if (shdBuilt.group.children.length > 0) {
      shdBuilt.group.position.set(0.86, 1.42, 0.05);
      att.add(shdBuilt.group);
      rig.shoulderMount = shdBuilt.group;
      rig.shoulderAimPivot = shdBuilt.aimPivot;
      rig.shoulderRecoilSlide = shdBuilt.recoilSlide;
      rig.shoulderHatchTop = shdBuilt.hatchTop;
      rig.shoulderHatchBot = shdBuilt.hatchBot;
    }

    // Articulated Backpack modular silhouette (with aim pivot & launch hatches)
    const bpBuilt = buildPartVisual(stats.pack, 'pack', 1, mats);
    if (bpBuilt.group.children.length > 0) {
      bpBuilt.group.position.set(0, 1.18, -0.84);
      att.add(bpBuilt.group);
      rig.backpackMount = bpBuilt.group;
      rig.backpackAimPivot = bpBuilt.aimPivot;
      rig.backpackHatchTop = bpBuilt.hatchTop;
    }

    // Torso distinct silhouettes
    const torsoBuilt = buildPartVisual(stats.torso, 'torso', 1, mats);
    if (torsoBuilt.group.children.length > 0) {
      att.add(torsoBuilt.group);
    }

    rig.torso.add(att);
    rig.customAttachments = att;
  }

  // === HEAD FRAMES ===
  if (rig.head) {
    const headBuilt = buildPartVisual(stats.head, 'head', 1, mats);
    if (headBuilt.group.children.length > 0) {
      rig.head.add(headBuilt.group);
      rig.headAttachments = headBuilt.group;
    }
  }

  // === ARM FRAMES & HAND WEAPONS ===
  rig.weaponRMesh = undefined;
  rig.weaponLMesh = undefined;
  if (rig.armR) {
    const rGroup = buildPartVisual(stats.arms, 'arms', 1, mats).group;
    const wR = buildPartVisual(stats.weaponR, 'weaponR', 1, mats);
    if (wR.group.children.length > 0) {
      rGroup.add(wR.group);
      rig.weaponRMesh = wR.group;
    }
    if (wR.laserBlade) rig.laserBladeR = wR.laserBlade;
    if (wR.meleeSpike) rig.meleeSpikeR = wR.meleeSpike;
    if (wR.recoilSlide) rig.recoilSlideR = wR.recoilSlide;
    if (wR.barrelSpin) rig.barrelSpinR = wR.barrelSpin;
    if (rGroup.children.length > 0) {
      rig.armR.add(rGroup);
      rig.armRAttachments = rGroup;
    }
  }
  if (rig.armL) {
    const lGroup = buildPartVisual(stats.arms, 'arms', -1, mats).group;
    const wL = buildPartVisual(stats.weaponL, 'weaponL', -1, mats);
    if (wL.group.children.length > 0) {
      lGroup.add(wL.group);
      rig.weaponLMesh = wL.group;
    }
    if (wL.laserBlade) rig.laserBladeL = wL.laserBlade;
    if (wL.meleeSpike) rig.meleeSpikeL = wL.meleeSpike;
    if (wL.recoilSlide) rig.recoilSlideL = wL.recoilSlide;
    if (wL.barrelSpin) rig.barrelSpinL = wL.barrelSpin;
    if (lGroup.children.length > 0) {
      rig.armL.add(lGroup);
      rig.armLAttachments = lGroup;
    }
  }

  // === LEGS VISUAL LOCOMOTION & SILHOUETTES ===
  const isTank = stats.locomotion === 'tank';
  const isHover = stats.locomotion === 'hover';
  if (rig.legL) rig.legL.visible = !isTank;
  if (rig.legR) rig.legR.visible = !isTank;

  if (!isTank) {
    if (rig.legL) {
      const mL = buildPartVisual(stats.legs, 'legs', -1, mats).group;
      if (mL.children.length > 0) {
        rig.legL.add(mL);
        rig.legLAttachments = mL;
      }
    }
    if (rig.legR) {
      const mR = buildPartVisual(stats.legs, 'legs', 1, mats).group;
      if (mR.children.length > 0) {
        rig.legR.add(mR);
        rig.legRAttachments = mR;
      }
    }
  }

  if (isTank) {
    const isFortress = stats.legs.id === 'leg_fortress_tread';
    const treads = new THREE.Group();
    const trackW = isFortress ? 1.06 : 0.86;
    const trackL = isFortress ? 3.45 : 2.95;
    const trackOffset = isFortress ? 1.24 : 1.10;
    for (const side of [-1, 1]) {
      const track = createBeveledPlate(trackW, 0.94, trackL, mats.dark, 0.08);
      track.position.set(side * trackOffset, 0.48, 0);
      treads.add(track);
      const skirt = createBeveledPlate(trackW + 0.14, 0.46, trackL - 0.12, mats.armor, 0.05);
      skirt.position.set(side * trackOffset, 0.96, 0);
      treads.add(skirt);
      // Exposed armored road wheels along track sides
      for (const wz of [-1.05, -0.35, 0.35, 1.05]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, trackW + 0.08, 12), mats.gun);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(side * trackOffset, 0.36, wz);
        treads.add(wheel);
      }
    }
    const hull = createBeveledPlate(isFortress ? 1.82 : 1.54, 0.66, isFortress ? 2.65 : 2.25, mats.armorSecondary, 0.06);
    hull.position.set(0, 0.88, 0);
    treads.add(hull);
    if (isFortress) {
      const dozer = createBeveledPlate(3.25, 0.72, 0.28, mats.accent, 0.04);
      dozer.position.set(0, 0.48, -1.86);
      dozer.rotation.x = -0.38;
      treads.add(dozer);
      for (const side of [-1, 1]) {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.95, 10), mats.dark);
        pipe.position.set(side * 0.72, 1.35, 1.38);
        pipe.rotation.x = 0.25;
        treads.add(pipe);
      }
    }
    treads.scale.setScalar(WALKER_SCALE);
    rig.root.add(treads);
    rig.tankTreads = treads;
  } else if (isHover) {
    const hover = new THREE.Group();
    const isSeraph = stats.legs.id === 'leg_quad_thruster';
    const isQuad = stats.legs.id === 'leg_quad';
    const glowMat = new THREE.MeshBasicMaterial({
      color: isQuad ? 0xffb84d : isSeraph ? 0x38f6ff : 0x4cf0ff,
      transparent: true,
      opacity: 0.84,
    });
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.64, 0.24, 14), glowMat);
      ring.position.set(side * 0.76, 0.24, 0.16);
      hover.add(ring);
      if (isQuad || isSeraph) {
        const rearRing = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 0.24, 14), glowMat);
        rearRing.position.set(side * 0.92, 0.24, -0.82);
        hover.add(rearRing);
      }
      if (isSeraph) {
        const nacelle = createBeveledPlate(0.34, 0.36, 1.58, mats.gun, 0.04);
        nacelle.position.set(side * 1.06, 0.76, -0.26);
        const wingFin = createBeveledPlate(0.78, 0.09, 0.74, mats.armor, 0.02);
        wingFin.position.set(side * 1.48, 0.84, -0.34);
        wingFin.rotation.z = side * 0.24;
        hover.add(nacelle, wingFin);
      }
    }
    hover.scale.setScalar(WALKER_SCALE);
    rig.root.add(hover);
    rig.hoverPod = hover;
  }
}

export function attachEnemyAceVisuals(
  rig: WalkerRig,
  opts: { accentColor: number; glowColor: number; meleeBladeColor?: number; isAce: boolean }
): void {
  const accentMat = new THREE.MeshStandardMaterial({
    color: opts.accentColor,
    metalness: 0.64,
    roughness: 0.32,
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: opts.glowColor });

  // Distinctive commander beveled V-crest antenna on head for Aces & Elites
  if (rig.head) {
    const crest = new THREE.Group();
    for (const side of [-1, 1]) {
      const fin = createBeveledPlate(0.065, opts.isAce ? 0.74 : 0.46, 0.14, accentMat, 0.015);
      fin.position.set(side * 0.24, 0.56, 0.16);
      fin.rotation.z = side * -0.48;
      fin.rotation.x = -0.22;
      crest.add(fin);
    }
    if (opts.isAce) {
      const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), glowMat);
      coreGem.position.set(0, 0.48, 0.28);
      crest.add(coreGem);
    }
    rig.head.add(crest);
  }

  // Swept high-output shoulder vernier fins for Aces
  if (opts.isAce && rig.torso) {
    const fins = new THREE.Group();
    for (const side of [-1, 1]) {
      const wing = createBeveledPlate(0.12, 1.08, 0.62, accentMat, 0.022);
      wing.position.set(side * 0.94, 1.48, -0.82);
      wing.rotation.z = side * -0.42;
      wing.rotation.x = -0.32;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.88, 0.14), glowMat);
      strip.position.set(side * 0.96, 1.48, -1.08);
      strip.rotation.z = side * -0.42;
      strip.rotation.x = -0.32;
      fins.add(wing, strip);
    }
    rig.torso.add(fins);

    if (rig.thrusterFlames) {
      rig.thrusterFlames.scale.setScalar(1.38);
    }
  }

  // Optional glowing high-frequency energy blade mounted on left arm for melee Aces
  if (opts.meleeBladeColor !== undefined && rig.armL) {
    const isCrimson = opts.meleeBladeColor === 0xff2b38;
    const bladePart = getPartById(isCrimson ? 'wpn_kurogane_blade' : 'wpn_laser_blade');
    if (bladePart) {
      const mats = createCustomizationMaterials(opts.accentColor);
      mats.accent = accentMat;
      mats.cyan = glowMat;
      const built = buildPartVisual(bladePart, 'weaponL', -1, mats);
      rig.armL.add(built.group);
      rig.laserBladeL = built.laserBlade;
    }
  }
}

export function triggerWalkerLanding(rig: WalkerRig, impactSpeed: number): void {
  const impulse = Math.min(1.0, Math.max(0.28, (Math.abs(impactSpeed) - 3.5) / 14.0));
  rig.landCrouch = Math.max(rig.landCrouch, impulse);
}

export function triggerWalkerFlinch(
  rig: WalkerRig,
  intensity = 0.7,
  localDirX = 0,
  localDirZ = -1
): void {
  const clamped = Math.min(1.0, Math.max(0.25, intensity));
  rig.flinchTimer = Math.max(rig.flinchTimer, clamped);
  rig.flinchDirX = localDirX;
  rig.flinchDirZ = localDirZ;
}

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const inv = 1 - c;
  return 1 - inv * inv * inv;
}

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

interface MeleePoseResult {
  armX: number;
  armY: number;
  armZ: number;
  posZ: number;
  offArmX: number;
  offArmZ: number;
  torsoYaw: number;
  torsoPitch: number;
  torsoRoll: number;
  pelvisY: number;
  pelvisZ: number;
  legL: number;
  legR: number;
  bladeFlare: number;
  spikeExtend: number;
  thrustBurst: number;
}

function evaluateMeleePose(
  progress: number,
  style: MeleeAnimStyle,
  combo: number,
  side: 1 | -1
): MeleePoseResult {
  const empty: MeleePoseResult = {
    armX: 0,
    armY: 0,
    armZ: 0,
    posZ: 0,
    offArmX: 0,
    offArmZ: 0,
    torsoYaw: 0,
    torsoPitch: 0,
    torsoRoll: 0,
    pelvisY: 0,
    pelvisZ: 0,
    legL: 0,
    legR: 0,
    bladeFlare: 0,
    spikeExtend: 0,
    thrustBurst: 0,
  };
  if (progress <= 0 || progress >= 1) return empty;

  const p = progress;
  if (style === 'thrust') {
    // Pile Bunker: 0..0.28 deep chamber coil -> 0.28..0.54 explosive thruster-driven piston thrust -> 0.54..1.0 tremor & retraction
    if (p < 0.28) {
      const k = smoothstep01(p / 0.28);
      return {
        armX: lerpNum(0, -0.26, k),
        armY: lerpNum(0, 0.44 * side, k),
        armZ: lerpNum(0, 0.34 * side, k),
        posZ: lerpNum(0, -0.78, k),
        offArmX: lerpNum(0, -0.52, k),
        offArmZ: lerpNum(0, -0.26 * side, k),
        torsoYaw: lerpNum(0, 0.72 * side, k),
        torsoPitch: lerpNum(0, -0.24, k),
        torsoRoll: lerpNum(0, -0.18 * side, k),
        pelvisY: lerpNum(0, -0.28, k),
        pelvisZ: lerpNum(0, -0.24, k),
        legL: lerpNum(0, -0.32 * side, k),
        legR: lerpNum(0, 0.32 * side, k),
        bladeFlare: k * 0.25,
        spikeExtend: lerpNum(0, -0.28, k),
        thrustBurst: k * 0.45,
      };
    }
    if (p < 0.54) {
      const k = easeOutCubic((p - 0.28) / 0.26);
      const impactShake = p > 0.42 ? Math.sin((p - 0.42) * 150) * 0.11 : 0;
      return {
        armX: lerpNum(-0.26, -0.82, k) + impactShake,
        armY: lerpNum(0.44 * side, -0.24 * side, k),
        armZ: lerpNum(0.34 * side, -0.10 * side, k),
        posZ: lerpNum(-0.78, 1.18, k),
        offArmX: lerpNum(-0.52, 0.48, k),
        offArmZ: lerpNum(-0.26 * side, -0.38 * side, k),
        torsoYaw: lerpNum(0.72 * side, -0.76 * side, k),
        torsoPitch: lerpNum(-0.24, 0.44, k),
        torsoRoll: lerpNum(-0.18 * side, 0.26 * side, k),
        pelvisY: lerpNum(-0.28, -0.12, k),
        pelvisZ: lerpNum(-0.24, 0.44, k),
        legL: lerpNum(-0.32 * side, 0.46 * side, k),
        legR: lerpNum(0.32 * side, -0.46 * side, k),
        bladeFlare: lerpNum(0.25, 1.0, k),
        spikeExtend: lerpNum(-0.28, 1.25, k),
        thrustBurst: 1.0,
      };
    }
    const k = smoothstep01((p - 0.54) / 0.46);
    const tremor = (1 - k) * Math.sin(p * 120) * 0.08;
    return {
      armX: lerpNum(-0.82, 0, k) + tremor,
      armY: lerpNum(-0.24 * side, 0, k),
      armZ: lerpNum(-0.10 * side, 0, k),
      posZ: lerpNum(1.18, 0, k),
      offArmX: lerpNum(0.48, 0, k),
      offArmZ: lerpNum(-0.38 * side, 0, k),
      torsoYaw: lerpNum(-0.76 * side, 0, k),
      torsoPitch: lerpNum(0.44, 0, k),
      torsoRoll: lerpNum(0.26 * side, 0, k),
      pelvisY: lerpNum(-0.12, 0, k),
      pelvisZ: lerpNum(0.44, 0, k),
      legL: lerpNum(0.46 * side, 0, k),
      legR: lerpNum(-0.46 * side, 0, k),
      bladeFlare: lerpNum(1.0, 0, k),
      spikeExtend: lerpNum(1.25, 0, smoothstep01((p - 0.54) / 0.34)),
      thrustBurst: Math.max(0, 1 - k * 2.5),
    };
  }

  if (style === 'smash') {
    // Impact Hammer: 0..0.34 heavy overhead raise -> 0.34..0.58 crushing downward slam -> 0.58..1.0 shudder & lift
    if (p < 0.34) {
      const k = smoothstep01(p / 0.34);
      return {
        armX: lerpNum(0, -2.05, k),
        armY: lerpNum(0, 0.42 * side, k),
        armZ: lerpNum(0, 0.38 * side, k),
        posZ: lerpNum(0, -0.34, k),
        offArmX: lerpNum(0, -0.62, k),
        offArmZ: lerpNum(0, -0.30 * side, k),
        torsoYaw: lerpNum(0, 0.58 * side, k),
        torsoPitch: lerpNum(0, -0.36, k),
        torsoRoll: lerpNum(0, -0.22 * side, k),
        pelvisY: lerpNum(0, 0.14, k),
        pelvisZ: lerpNum(0, -0.22, k),
        legL: lerpNum(0, -0.28, k),
        legR: lerpNum(0, 0.24, k),
        bladeFlare: k * 0.35,
        spikeExtend: 0,
        thrustBurst: k * 0.6,
      };
    }
    if (p < 0.58) {
      const k = easeOutCubic((p - 0.34) / 0.24);
      return {
        armX: lerpNum(-2.05, 0.68, k),
        armY: lerpNum(0.42 * side, -0.44 * side, k),
        armZ: lerpNum(0.38 * side, -0.18 * side, k),
        posZ: lerpNum(-0.34, 0.68, k),
        offArmX: lerpNum(-0.62, 0.52, k),
        offArmZ: lerpNum(-0.30 * side, -0.42 * side, k),
        torsoYaw: lerpNum(0.58 * side, -0.54 * side, k),
        torsoPitch: lerpNum(-0.36, 0.56, k),
        torsoRoll: lerpNum(-0.22 * side, 0.28 * side, k),
        pelvisY: lerpNum(0.14, -0.44, k),
        pelvisZ: lerpNum(-0.22, 0.42, k),
        legL: lerpNum(-0.28, 0.44, k),
        legR: lerpNum(0.24, -0.42, k),
        bladeFlare: lerpNum(0.35, 1.0, k),
        spikeExtend: 0,
        thrustBurst: 1.0,
      };
    }
    const k = smoothstep01((p - 0.58) / 0.42);
    const shudder = (1 - k) * Math.sin(p * 105) * 0.09;
    return {
      armX: lerpNum(0.68, 0, k) + shudder,
      armY: lerpNum(-0.44 * side, 0, k),
      armZ: lerpNum(-0.18 * side, 0, k),
      posZ: lerpNum(0.68, 0, k),
      offArmX: lerpNum(0.52, 0, k),
      offArmZ: lerpNum(-0.42 * side, 0, k),
      torsoYaw: lerpNum(-0.54 * side, 0, k),
      torsoPitch: lerpNum(0.56, 0, k),
      torsoRoll: lerpNum(0.28 * side, 0, k),
      pelvisY: lerpNum(-0.44, 0, k),
      pelvisZ: lerpNum(0.42, 0, k),
      legL: lerpNum(0.44, 0, k),
      legR: lerpNum(-0.42, 0, k),
      bladeFlare: lerpNum(1.0, 0, k),
      spikeExtend: 0,
      thrustBurst: Math.max(0, 1 - k * 2.6),
    };
  }

  if (style === 'throw') {
    // Dedicated Weapon Throw: dramatic overhand/sidearm cock-back -> explosive whip release -> follow-through
    if (p < 0.24) {
      const k = smoothstep01(p / 0.24);
      return {
        armX: lerpNum(0, -2.05, k),
        armY: lerpNum(0, 0.85 * side, k),
        armZ: lerpNum(0, 0.72 * side, k),
        posZ: lerpNum(0, -0.62, k),
        offArmX: lerpNum(0, -0.58, k),
        offArmZ: lerpNum(0, -0.34 * side, k),
        torsoYaw: lerpNum(0, 0.96 * side, k),
        torsoPitch: lerpNum(0, -0.34, k),
        torsoRoll: lerpNum(0, -0.26 * side, k),
        pelvisY: lerpNum(0, -0.22, k),
        pelvisZ: lerpNum(0, -0.26, k),
        legL: lerpNum(0, -0.36 * side, k),
        legR: lerpNum(0, 0.36 * side, k),
        bladeFlare: 0,
        spikeExtend: 0,
        thrustBurst: k * 0.45,
      };
    }
    if (p < 0.46) {
      const k = easeOutCubic((p - 0.24) / 0.22);
      return {
        armX: lerpNum(-2.05, -0.22, k),
        armY: lerpNum(0.85 * side, -0.92 * side, k),
        armZ: lerpNum(0.72 * side, -0.26 * side, k),
        posZ: lerpNum(-0.62, 1.08, k),
        offArmX: lerpNum(-0.58, 0.62, k),
        offArmZ: lerpNum(-0.34 * side, -0.46 * side, k),
        torsoYaw: lerpNum(0.96 * side, -0.88 * side, k),
        torsoPitch: lerpNum(-0.34, 0.46, k),
        torsoRoll: lerpNum(-0.26 * side, 0.32 * side, k),
        pelvisY: lerpNum(-0.22, -0.14, k),
        pelvisZ: lerpNum(-0.26, 0.46, k),
        legL: lerpNum(-0.36 * side, 0.48 * side, k),
        legR: lerpNum(0.36 * side, -0.48 * side, k),
        bladeFlare: 0,
        spikeExtend: 0,
        thrustBurst: 1.0,
      };
    }
    const k = smoothstep01((p - 0.46) / 0.54);
    const settle = (1 - k) * Math.sin(p * 88) * 0.04;
    return {
      armX: lerpNum(-0.22, 0, k) + settle,
      armY: lerpNum(-0.92 * side, 0, k),
      armZ: lerpNum(-0.26 * side, 0, k),
      posZ: lerpNum(1.08, 0, k),
      offArmX: lerpNum(0.62, 0, k),
      offArmZ: lerpNum(-0.46 * side, 0, k),
      torsoYaw: lerpNum(-0.88 * side, 0, k),
      torsoPitch: lerpNum(0.46, 0, k),
      torsoRoll: lerpNum(0.32 * side, 0, k),
      pelvisY: lerpNum(-0.14, 0, k),
      pelvisZ: lerpNum(0.46, 0, k),
      legL: lerpNum(0.48 * side, 0, k),
      legR: lerpNum(-0.48 * side, 0, k),
      bladeFlare: 0,
      spikeExtend: 0,
      thrustBurst: Math.max(0, 1 - k * 2.8),
    };
  }

  if (style === 'punch') {
    // Brawler Punch / Power Knuckle: snappy 2-step combo — tight straight cross (0) / heavy sweeping hook (1)
    // Crisp coil wind-up (0..0.18) -> explosive snap extension (0.18..0.38) -> impact recoil hold (0.38..0.50) -> guard recovery (0.50..1.0)
    const isHook = combo % 2 === 1;
    const wArmX = isHook ? -0.82 : -0.32;
    const wArmY = (isHook ? 1.32 : 0.48) * side;
    const wArmZ = (isHook ? 0.68 : 0.30) * side;
    const wPosZ = isHook ? -0.44 : -0.74;
    const wTorsoYaw = (isHook ? 0.92 : 0.68) * side;

    const sArmX = isHook ? -0.96 : -0.92;
    const sArmY = (isHook ? -1.36 : -0.36) * side;
    const sArmZ = (isHook ? -0.34 : 0.06) * side;
    const sPosZ = isHook ? 0.78 : 1.24;
    const sTorsoYaw = (isHook ? -0.98 : -0.82) * side;

    if (p < 0.18) {
      const k = smoothstep01(p / 0.18);
      return {
        armX: lerpNum(0, wArmX, k),
        armY: lerpNum(0, wArmY, k),
        armZ: lerpNum(0, wArmZ, k),
        posZ: lerpNum(0, wPosZ, k),
        offArmX: lerpNum(0, -0.54, k),
        offArmZ: lerpNum(0, -0.28 * side, k),
        torsoYaw: lerpNum(0, wTorsoYaw, k),
        torsoPitch: lerpNum(0, -0.18, k),
        torsoRoll: lerpNum(0, -0.22 * side, k),
        pelvisY: lerpNum(0, -0.26, k),
        pelvisZ: lerpNum(0, -0.24, k),
        legL: lerpNum(0, -0.32 * side, k),
        legR: lerpNum(0, 0.32 * side, k),
        bladeFlare: k * 0.35,
        spikeExtend: 0,
        thrustBurst: k * 0.6,
      };
    }
    if (p < 0.38) {
      const k = easeOutCubic((p - 0.18) / 0.20);
      return {
        armX: lerpNum(wArmX, sArmX, k),
        armY: lerpNum(wArmY, sArmY, k),
        armZ: lerpNum(wArmZ, sArmZ, k),
        posZ: lerpNum(wPosZ, sPosZ, k),
        offArmX: lerpNum(-0.54, 0.56, k),
        offArmZ: lerpNum(-0.28 * side, -0.44 * side, k),
        torsoYaw: lerpNum(wTorsoYaw, sTorsoYaw, k),
        torsoPitch: lerpNum(-0.18, 0.42, k),
        torsoRoll: lerpNum(-0.22 * side, 0.30 * side, k),
        pelvisY: lerpNum(-0.26, -0.12, k),
        pelvisZ: lerpNum(-0.24, 0.48, k),
        legL: lerpNum(-0.32 * side, 0.48 * side, k),
        legR: lerpNum(0.32 * side, -0.48 * side, k),
        bladeFlare: lerpNum(0.35, 1.0, k),
        spikeExtend: 0,
        thrustBurst: 1.0,
      };
    }
    if (p < 0.50) {
      // Brief crunchy impact hold + hydraulic vibration at full extension
      const vib = Math.sin((p - 0.38) * 180) * 0.055;
      return {
        armX: sArmX + vib,
        armY: sArmY,
        armZ: sArmZ,
        posZ: sPosZ - Math.abs(vib) * 1.4,
        offArmX: 0.56,
        offArmZ: -0.44 * side,
        torsoYaw: sTorsoYaw,
        torsoPitch: 0.42 + vib * 0.6,
        torsoRoll: 0.30 * side,
        pelvisY: -0.12,
        pelvisZ: 0.48,
        legL: 0.48 * side,
        legR: -0.48 * side,
        bladeFlare: 0.92,
        spikeExtend: 0,
        thrustBurst: 0.85,
      };
    }
    const k = smoothstep01((p - 0.50) / 0.50);
    return {
      armX: lerpNum(sArmX, 0, k),
      armY: lerpNum(sArmY, 0, k),
      armZ: lerpNum(sArmZ, 0, k),
      posZ: lerpNum(sPosZ, 0, k),
      offArmX: lerpNum(0.56, 0, k),
      offArmZ: lerpNum(-0.44 * side, 0, k),
      torsoYaw: lerpNum(sTorsoYaw, 0, k),
      torsoPitch: lerpNum(0.42, 0, k),
      torsoRoll: lerpNum(0.30 * side, 0, k),
      pelvisY: lerpNum(-0.12, 0, k),
      pelvisZ: lerpNum(0.48, 0, k),
      legL: lerpNum(0.48 * side, 0, k),
      legR: lerpNum(-0.48 * side, 0, k),
      bladeFlare: lerpNum(0.92, 0, k),
      spikeExtend: 0,
      thrustBurst: Math.max(0, 1 - k * 2.5),
    };
  }

  // Default: 'slash' (Energy Blade / Heat Blade / Kurogane Blade)
  // Alternating 2-step combo: Forehand diagonal cleave (0) -> Backhand rising sweep (1)
  const isBackhand = combo % 2 === 1;
  const wArmX = isBackhand ? -0.56 : -1.42;
  const wArmY = (isBackhand ? -1.12 : 1.38) * side;
  const wArmZ = (isBackhand ? -0.38 : 0.62) * side;
  const wPosZ = isBackhand ? -0.28 : -0.44;
  const wTorsoYaw = (isBackhand ? -0.68 : 0.78) * side;

  const sArmX = isBackhand ? -1.22 : -0.18;
  const sArmY = (isBackhand ? 1.46 : -1.44) * side;
  const sArmZ = (isBackhand ? 0.62 : -0.44) * side;
  const sPosZ = 0.78;
  const sTorsoYaw = (isBackhand ? 0.80 : -0.86) * side;

  if (p < 0.24) {
    const k = smoothstep01(p / 0.24);
    return {
      armX: lerpNum(0, wArmX, k),
      armY: lerpNum(0, wArmY, k),
      armZ: lerpNum(0, wArmZ, k),
      posZ: lerpNum(0, wPosZ, k),
      offArmX: lerpNum(0, -0.46, k),
      offArmZ: lerpNum(0, -0.32 * side, k),
      torsoYaw: lerpNum(0, wTorsoYaw, k),
      torsoPitch: lerpNum(0, -0.22, k),
      torsoRoll: lerpNum(0, (isBackhand ? 0.20 : -0.24) * side, k),
      pelvisY: lerpNum(0, -0.26, k),
      pelvisZ: lerpNum(0, -0.24, k),
      legL: lerpNum(0, -0.30 * side, k),
      legR: lerpNum(0, 0.30 * side, k),
      bladeFlare: lerpNum(0, 0.42, k),
      spikeExtend: 0,
      thrustBurst: k * 0.55,
    };
  }
  if (p < 0.54) {
    const k = easeOutCubic((p - 0.24) / 0.30);
    return {
      armX: lerpNum(wArmX, sArmX, k),
      armY: lerpNum(wArmY, sArmY, k),
      armZ: lerpNum(wArmZ, sArmZ, k),
      posZ: lerpNum(wPosZ, sPosZ, k),
      offArmX: lerpNum(-0.46, 0.50, k),
      offArmZ: lerpNum(-0.32 * side, -0.46 * side, k),
      torsoYaw: lerpNum(wTorsoYaw, sTorsoYaw, k),
      torsoPitch: lerpNum(-0.22, 0.42, k),
      torsoRoll: lerpNum((isBackhand ? 0.20 : -0.24) * side, (isBackhand ? -0.26 : 0.28) * side, k),
      pelvisY: lerpNum(-0.26, -0.14, k),
      pelvisZ: lerpNum(-0.24, 0.46, k),
      legL: lerpNum(-0.30 * side, 0.46 * side, k),
      legR: lerpNum(0.30 * side, -0.46 * side, k),
      bladeFlare: lerpNum(0.42, 1.0, Math.sin(k * Math.PI * 0.75)),
      spikeExtend: 0,
      thrustBurst: 1.0,
    };
  }
  const k = smoothstep01((p - 0.54) / 0.46);
  const followShake = (1 - k) * Math.sin(p * 115) * 0.06;
  return {
    armX: lerpNum(sArmX, 0, k) + followShake,
    armY: lerpNum(sArmY, 0, k),
    armZ: lerpNum(sArmZ, 0, k),
    posZ: lerpNum(sPosZ, 0, k),
    offArmX: lerpNum(0.50, 0, k),
    offArmZ: lerpNum(-0.46 * side, 0, k),
    torsoYaw: lerpNum(sTorsoYaw, 0, k),
    torsoPitch: lerpNum(0.42, 0, k),
    torsoRoll: lerpNum((isBackhand ? -0.26 : 0.28) * side, 0, k),
    pelvisY: lerpNum(-0.14, 0, k),
    pelvisZ: lerpNum(0.46, 0, k),
    legL: lerpNum(0.46 * side, 0, k),
    legR: lerpNum(-0.46 * side, 0, k),
    bladeFlare: lerpNum(0.9, 0, k),
    spikeExtend: 0,
    thrustBurst: Math.max(0, 1 - k * 2.5),
  };
}

export function triggerWalkerMeleeSwing(
  rig: WalkerRig,
  isLeft: boolean,
  style: MeleeAnimStyle = 'slash'
): void {
  const duration =
    style === 'smash'
      ? 0.64
      : style === 'thrust'
      ? 0.56
      : style === 'throw'
      ? 0.48
      : style === 'punch'
      ? 0.38
      : 0.46;
  rig.meleeThrustBurst = 1.0;
  if (isLeft) {
    rig.bladeSwingL = 1.0;
    rig.meleeProgressL = 0.001;
    rig.meleeDurationL = duration;
    rig.meleeStyleL = style;
    rig.meleeComboL = (rig.meleeComboL + 1) % 2;
  } else {
    rig.bladeSwingR = 1.0;
    rig.meleeProgressR = 0.001;
    rig.meleeDurationR = duration;
    rig.meleeStyleR = style;
    rig.meleeComboR = (rig.meleeComboR + 1) % 2;
  }
}

export function triggerWalkerRangedFire(
  rig: WalkerRig,
  isLeft: boolean,
  recoilPower = 1.0,
  style: RangedRecoilStyle = 'medium'
): void {
  const clamped = Math.min(2.6, Math.max(0.4, recoilPower));
  if (isLeft) {
    rig.recoilL = Math.max(rig.recoilL * 0.4, clamped);
    rig.fireStanceL = 1.0;
    rig.shotKickL = 1.0;
    rig.barrelKickL = 1.0;
    rig.barrelSpinVelL = Math.min(34, rig.barrelSpinVelL + 18);
    rig.shotKickStyleL = style;
    rig.shotCycleL = (rig.shotCycleL + 1) % 8;
  } else {
    rig.recoil = Math.max(rig.recoil * 0.4, clamped);
    rig.fireStanceR = 1.0;
    rig.shotKickR = 1.0;
    rig.barrelKickR = 1.0;
    rig.barrelSpinVelR = Math.min(34, rig.barrelSpinVelR + 18);
    rig.shotKickStyleR = style;
    rig.shotCycleR = (rig.shotCycleR + 1) % 8;
  }
}

export function triggerWalkerShoulderFire(rig: WalkerRig, intensity = 1.0): void {
  const clamped = Math.min(2.2, Math.max(0.5, intensity));
  rig.shoulderRecoil = Math.max(rig.shoulderRecoil * 0.3, clamped);
  rig.shoulderDeploy = 1.0;
}

export function triggerWalkerBackpackAction(rig: WalkerRig, intensity = 1.0): void {
  const clamped = Math.min(2.2, Math.max(0.6, intensity));
  rig.backpackDeploy = Math.max(rig.backpackDeploy * 0.3, clamped);
}

/**
 * Immediate-onset recoil punch curve with subtle hydraulic spring recovery.
 * Unlike `sin(k * PI)`, this peaks immediately at k=1.0 so rapid-fire weapons
 * visibly kick backward on every single shot instead of resetting to zero!
 */
function evalRecoilPunch(k: number): number {
  if (k <= 0.001) return 0;
  const punch = Math.pow(k, 0.52);
  const overshoot = Math.sin((1 - k) * Math.PI * 1.6) * 0.16 * (1 - k) * k;
  return punch - overshoot;
}

export function animateWalkerRig(
  rig: WalkerRig,
  dt: number,
  moveSpeed: number,
  torsoYawOffset: number,
  damagedLegs: boolean,
  onFootstep?: () => void,
  locomotion: LocomotionType = 'biped',
  boosting = false,
  opts: WalkerAnimOptions = {}
): void {
  const safeDt = Math.min(0.05, Math.max(0.0001, dt));
  const grounded = opts.grounded ?? true;
  const dashing = opts.dashing ?? (boosting && grounded);
  const flying = opts.flying ?? (boosting && !grounded);
  const vy = opts.vy ?? 0;
  const strafeVel = opts.strafeVel ?? 0;
  const forwardVel = opts.forwardVel ?? moveSpeed;
  const aimPitch = Math.max(-0.42, Math.min(0.42, opts.aimPitch ?? 0));
  const weight = opts.weightFactor ?? 1.0;

  // Dedicated tracked Tank animation: grounded hull rumble, independent turret rotation,
  // main cannon elevation & recoil slide, and pintle suppressive MG vibration.
  if (rig.isTank) {
    rig.smoothMoveSpeed = damp(rig.smoothMoveSpeed, moveSpeed, 8.0, safeDt);
    rig.idlePhase += safeDt * 6.5;
    rig.walkPhase += safeDt * (1.8 + rig.smoothMoveSpeed * 0.9);
    rig.flinchTimer = Math.max(0, rig.flinchTimer - safeDt * 3.4);
    rig.recoil = Math.max(0, rig.recoil * Math.exp(-6.5 * safeDt) - safeDt * 0.35);
    rig.recoilL = Math.max(0, rig.recoilL * Math.exp(-9.5 * safeDt) - safeDt * 0.45);
    rig.barrelKickR = Math.max(0, rig.barrelKickR - safeDt * 3.8);
    rig.barrelKickL = Math.max(0, rig.barrelKickL - safeDt * 12.0);
    rig.shotKickR = Math.max(0, rig.shotKickR - safeDt * 4.0);
    rig.shotKickL = Math.max(0, rig.shotKickL - safeDt * 12.0);

    const cannonPunch = evalRecoilPunch(rig.barrelKickR);
    const mgPunch = evalRecoilPunch(rig.barrelKickL);
    const flinchEnv = rig.flinchTimer * rig.flinchTimer;
    const flinchWave = flinchEnv > 0.001 ? Math.sin(rig.flinchTimer * Math.PI * 2.4) * flinchEnv : 0;

    if (rig.tankTurret) {
      rig.smoothTorsoYaw = dampAngle(rig.smoothTorsoYaw, torsoYawOffset, 6.5, safeDt);
      rig.tankTurret.rotation.y = rig.smoothTorsoYaw;
    }

    const clampedPitch = Math.max(-0.44, Math.min(0.14, -aimPitch));
    if (rig.tankBarrel) {
      rig.smoothHeadPitch = damp(rig.smoothHeadPitch, clampedPitch, 8.5, safeDt);
      rig.tankBarrel.rotation.x = rig.smoothHeadPitch - cannonPunch * 0.045;
      rig.tankBarrel.position.z = (rig.tankBarrelBaseZ ?? 0) - cannonPunch * 0.42;
    }
    if (rig.tankMG) {
      rig.tankMG.rotation.x = clampedPitch + (mgPunch > 0.05 ? (Math.sin(rig.idlePhase * 12) * 0.035 * mgPunch) : 0);
      rig.tankMG.position.z = (rig.tankMGBaseZ ?? 0) - mgPunch * 0.14;
    }

    if (rig.tankHull) {
      const moveRatio = Math.min(1, rig.smoothMoveSpeed / 6.0);
      const treadJitter = Math.sin(rig.walkPhase * 4.5) * 0.012 * moveRatio + Math.sin(rig.idlePhase * 3.2) * 0.003;
      const cannonRock = cannonPunch * 0.055;
      const turretCos = Math.cos(rig.smoothTorsoYaw);
      const turretSin = Math.sin(rig.smoothTorsoYaw);
      rig.tankHull.rotation.x = treadJitter - cannonRock * turretCos + flinchWave * 0.08 * (rig.flinchDirZ || -1);
      rig.tankHull.rotation.z =
        Math.cos(rig.walkPhase * 2.2) * 0.010 * moveRatio +
        cannonRock * turretSin +
        flinchWave * 0.07 * (rig.flinchDirX || 0.5);
    }
    return;
  }

  // Frame-rate independent smooth speed and state transition weights (zero snappy pops!)
  rig.smoothMoveSpeed = damp(rig.smoothMoveSpeed, moveSpeed, 10.0, safeDt);
  const movingFactor = Math.min(1, rig.smoothMoveSpeed / 5.2);
  rig.smoothWalkWeight = damp(
    rig.smoothWalkWeight,
    grounded && !dashing && rig.smoothMoveSpeed > 0.35 ? movingFactor : 0,
    9.5,
    safeDt
  );
  rig.smoothAirBlend = damp(rig.smoothAirBlend, grounded ? 0 : 1, 10.5, safeDt);
  rig.smoothDashBlend = damp(rig.smoothDashBlend, dashing && grounded ? 1 : 0, 11.0, safeDt);

  // Track yaw rate for banking into turns and stationary pivot-stepping
  let yawRate = 0;
  if (opts.yaw !== undefined) {
    if (rig.hasPrevYaw) {
      let dyaw = opts.yaw - rig.prevYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      yawRate = Math.max(-6, Math.min(6, dyaw / safeDt));
    }
    rig.prevYaw = opts.yaw;
    rig.hasPrevYaw = true;
  }

  // Smooth hydraulic decay for landing crouch, hit flinch, ranged stances, shoulder/backpack, and multi-phase melee
  rig.landCrouch = Math.max(0, rig.landCrouch - safeDt * (2.5 / Math.max(0.75, weight)));
  rig.smoothLandCrouch = damp(rig.smoothLandCrouch, rig.landCrouch, 16.0, safeDt);
  rig.flinchTimer = Math.max(0, rig.flinchTimer - safeDt * 3.1);
  rig.idlePhase += safeDt * (2.0 / Math.max(0.8, weight * 0.9));

  // Advance multi-phase melee progress
  if (rig.meleeProgressR > 0) {
    rig.meleeProgressR += safeDt / Math.max(0.18, rig.meleeDurationR);
    if (rig.meleeProgressR >= 1) rig.meleeProgressR = 0;
  }
  if (rig.meleeProgressL > 0) {
    rig.meleeProgressL += safeDt / Math.max(0.18, rig.meleeDurationL);
    if (rig.meleeProgressL >= 1) rig.meleeProgressL = 0;
  }
  rig.bladeSwingR = rig.meleeProgressR > 0 ? 1 - rig.meleeProgressR : Math.max(0, rig.bladeSwingR - safeDt * 2.8);
  rig.bladeSwingL = rig.meleeProgressL > 0 ? 1 - rig.meleeProgressL : Math.max(0, rig.bladeSwingL - safeDt * 2.8);

  const meleeR = evaluateMeleePose(rig.meleeProgressR, rig.meleeStyleR, rig.meleeComboR, 1);
  const meleeL = evaluateMeleePose(rig.meleeProgressL, rig.meleeStyleL, rig.meleeComboL, -1);
  const activeMeleeThrust = Math.max(meleeR.thrustBurst, meleeL.thrustBurst);
  rig.meleeThrustBurst = Math.max(activeMeleeThrust, Math.max(0, rig.meleeThrustBurst - safeDt * 3.6));

  // Ranged firing stance & per-shot crisp kick impulse decay
  rig.fireStanceR = Math.max(0, rig.fireStanceR - safeDt * 1.15);
  rig.fireStanceL = Math.max(0, rig.fireStanceL - safeDt * 1.15);
  rig.smoothFireStanceR = damp(rig.smoothFireStanceR, rig.fireStanceR > 0.01 ? 1 : 0, rig.fireStanceR > 0.01 ? 24.0 : 5.5, safeDt);
  rig.smoothFireStanceL = damp(rig.smoothFireStanceL, rig.fireStanceL > 0.01 ? 1 : 0, rig.fireStanceL > 0.01 ? 24.0 : 5.5, safeDt);

  const kickDecayR = rig.shotKickStyleR === 'light' ? 11.5 : rig.shotKickStyleR === 'heavy' ? 3.8 : 7.0;
  const kickDecayL = rig.shotKickStyleL === 'light' ? 11.5 : rig.shotKickStyleL === 'heavy' ? 3.8 : 7.0;
  rig.shotKickR = Math.max(0, rig.shotKickR - safeDt * kickDecayR);
  rig.shotKickL = Math.max(0, rig.shotKickL - safeDt * kickDecayL);
  rig.barrelKickR = Math.max(0, rig.barrelKickR - safeDt * (rig.shotKickStyleR === 'heavy' ? 4.4 : 9.5));
  rig.barrelKickL = Math.max(0, rig.barrelKickL - safeDt * (rig.shotKickStyleL === 'heavy' ? 4.4 : 9.5));
  rig.barrelSpinVelR = Math.max(0, rig.barrelSpinVelR * Math.exp(-3.2 * safeDt) - safeDt * 2.5);
  rig.barrelSpinVelL = Math.max(0, rig.barrelSpinVelL * Math.exp(-3.2 * safeDt) - safeDt * 2.5);

  // Independent weapon barrel slide kickback & gatling rotary spin!
  if (rig.recoilSlideR) {
    const slideDistR = rig.shotKickStyleR === 'heavy' ? 0.56 : rig.shotKickStyleR === 'light' ? 0.24 : 0.38;
    rig.recoilSlideR.position.z = -evalRecoilPunch(rig.barrelKickR) * slideDistR;
  }
  if (rig.recoilSlideL) {
    const slideDistL = rig.shotKickStyleL === 'heavy' ? 0.56 : rig.shotKickStyleL === 'light' ? 0.24 : 0.38;
    rig.recoilSlideL.position.z = -evalRecoilPunch(rig.barrelKickL) * slideDistL;
  }
  if (rig.barrelSpinR && rig.barrelSpinVelR > 0.05) {
    rig.barrelSpinR.rotation.z += safeDt * rig.barrelSpinVelR;
  }
  if (rig.barrelSpinL && rig.barrelSpinVelL > 0.05) {
    rig.barrelSpinL.rotation.z += safeDt * rig.barrelSpinVelL;
  }

  rig.shoulderRecoil = Math.max(0, rig.shoulderRecoil * Math.exp(-5.4 * safeDt) - safeDt * 0.42);
  rig.shoulderDeploy = Math.max(0, rig.shoulderDeploy - safeDt * 0.85);
  rig.backpackDeploy = Math.max(0, rig.backpackDeploy - safeDt * 0.85);

  // Thruster flame visual sizing (flares during dash, flight, OR explosive melee lunges!)
  if (rig.thrusterFlames) {
    const meleeBoost = rig.meleeThrustBurst > 0.12;
    const showFlames = boosting || dashing || flying || meleeBoost;
    rig.thrusterFlames.visible = showFlames;
    if (showFlames) {
      const flicker = 0.9 + Math.sin(rig.idlePhase * 18) * 0.16 + Math.random() * 0.2;
      const lenScale =
        flying && dashing
          ? 1.7
          : meleeBoost
          ? 1.15 + rig.meleeThrustBurst * 0.65
          : flying
          ? 1.45
          : dashing
          ? 1.38
          : 1.05;
      const widthScale = flying && dashing ? 1.3 : meleeBoost ? 1.24 : flying ? 1.18 : dashing ? 1.12 : 1.0;
      rig.thrusterFlames.scale.set(widthScale, flicker * lenScale, widthScale);
    }
  }

  // Animate glowing Laser Blade meshes (idle plasma pulse + dramatic extension/flare synced to melee strike!)
  const updateLaserBladeVisual = (blade: THREE.Group | undefined, flare: number) => {
    if (!blade) return;
    const pulse = 0.96 + Math.sin(rig.idlePhase * 14) * 0.05;
    const lenScale = (0.78 + flare * 0.96) * pulse;
    const thickScale = 0.88 + flare * 0.92;
    blade.scale.set(thickScale, thickScale, lenScale);
  };
  updateLaserBladeVisual(rig.laserBladeR, meleeR.bladeFlare);
  updateLaserBladeVisual(rig.laserBladeL, meleeL.bladeFlare);

  // Animate Pile Bunker pneumatic spike piston extension during thrust
  if (rig.meleeSpikeR) {
    rig.meleeSpikeR.position.z = 1.52 + meleeR.spikeExtend * 1.12;
  }
  if (rig.meleeSpikeL) {
    rig.meleeSpikeL.position.z = 1.52 + meleeL.spikeExtend * 1.12;
  }

  // Animate Articulated Shoulder Weapon Mount (pod hatch open + elevation tilt + heavy barrel kickback!)
  if (rig.shoulderMount) {
    const deployEase = smoothstep01(Math.min(1, rig.shoulderDeploy * 1.8));
    const shdPunch = evalRecoilPunch(Math.min(1, rig.shoulderRecoil));
    const shdKick = rig.shoulderRecoil;
    rig.shoulderMount.position.z = 0.05 + deployEase * 0.22 - shdPunch * 0.36;
    rig.shoulderMount.position.y = 1.42 + deployEase * 0.16 + shdPunch * 0.08;
    if (rig.shoulderAimPivot) {
      rig.shoulderAimPivot.rotation.x = -aimPitch * 0.55 * deployEase - deployEase * 0.16 - shdKick * 0.32;
    } else {
      rig.shoulderMount.rotation.x = -aimPitch * 0.45 * deployEase - deployEase * 0.12 - shdKick * 0.28;
    }
    if (rig.shoulderRecoilSlide) {
      rig.shoulderRecoilSlide.position.z = -shdPunch * 0.62;
    }
    if (rig.shoulderHatchTop) {
      rig.shoulderHatchTop.rotation.x = -deployEase * 1.28;
    }
    if (rig.shoulderHatchBot) {
      rig.shoulderHatchBot.rotation.x = deployEase * 1.28;
    }
  }

  // Animate Articulated Backpack Mount (hatch pop-open + launcher elevation + impulse kick!)
  if (rig.backpackMount) {
    const bpOpen = smoothstep01(Math.min(1, rig.backpackDeploy * 1.6));
    const bpWave = Math.sin(smoothstep01(Math.min(1, rig.backpackDeploy)) * Math.PI);
    rig.backpackMount.position.y = 1.18 + bpWave * 0.18;
    rig.backpackMount.position.z = -0.84 - bpWave * 0.14;
    if (rig.backpackAimPivot) {
      rig.backpackAimPivot.rotation.x = -bpWave * 0.42;
    } else {
      rig.backpackMount.rotation.x = -bpWave * 0.36;
    }
    if (rig.backpackHatchTop) {
      rig.backpackHatchTop.rotation.x = -bpOpen * 1.32;
    }
    const bpScale = 1 + bpWave * 0.08;
    rig.backpackMount.scale.set(bpScale, bpScale, bpScale);
  }

  // Compute banking (roll into strafes & turns) and dynamic body pitch (dash lean / flight tilt)
  const bankGain = !grounded ? 0.026 : dashing ? 0.022 : 0.011;
  const targetBank = Math.max(
    -0.34,
    Math.min(0.34, strafeVel * bankGain + yawRate * (dashing || !grounded ? 0.052 : 0.022))
  );
  rig.smoothBank = damp(rig.smoothBank, targetBank, 9.5, safeDt);

  let targetPitch = 0;
  if (dashing && grounded) {
    const dirSign = forwardVel < -1.5 ? -0.62 : 1.0;
    targetPitch = 0.32 * dirSign;
  } else if (!grounded) {
    const horizLean = Math.max(-0.22, Math.min(0.28, forwardVel * 0.02));
    const climbBias = flying ? -0.07 : vy < -4 ? 0.09 : 0;
    targetPitch = horizLean + climbBias;
  } else {
    targetPitch = Math.max(-0.06, Math.min(0.11, forwardVel * 0.012));
  }
  rig.smoothPitch = damp(rig.smoothPitch, targetPitch, 9.0, safeDt);

  // Landing crouch shock absorption wave
  const crouchAmt = rig.smoothLandCrouch * rig.smoothLandCrouch;
  const crouchDrop = crouchAmt * (0.42 * Math.min(1.25, weight));
  const crouchNod = crouchAmt * 0.21;

  // Smooth hit stagger / flinch oscillation
  const flinchEnv = rig.flinchTimer * rig.flinchTimer;
  const flinchWave = flinchEnv > 0.001 ? Math.sin(rig.flinchTimer * Math.PI * 2.2) * flinchEnv : 0;
  const flinchPitch = flinchWave * 0.20 * (rig.flinchDirZ || -1);
  const flinchRoll = flinchWave * 0.16 * (rig.flinchDirX || 0.4);

  // Subtle hydraulic idle breathing when stationary
  const idleFactor = (1 - rig.smoothAirBlend) * (1 - rig.smoothDashBlend) * Math.max(0, 1 - rig.smoothWalkWeight * 1.2);
  const idleBreath = Math.sin(rig.idlePhase) * 0.028 * idleFactor;
  const idlePitch = Math.sin(rig.idlePhase * 0.5) * 0.016 * idleFactor;

  let targetLegL = 0;
  let targetLegR = 0;
  let pelvisY = rig.pelvisBaseY;
  let pelvisX = 0;
  let pelvisRoll = 0;
  let torsoCounterYaw = 0;
  let walkArmSwing = 0;

  if (locomotion === 'tank') {
    rig.walkPhase += safeDt * (2.5 + rig.smoothMoveSpeed * 0.6);
    pelvisY = 1.32 - crouchDrop * 0.4 + Math.sin(rig.walkPhase * 4) * 0.014 * movingFactor + idleBreath * 0.4;
    pelvisRoll = (damagedLegs ? 0.06 : 0) + rig.smoothBank * 0.35;
  } else if (locomotion === 'hover') {
    rig.walkPhase += safeDt * (dashing || flying ? 7.0 : 4.6);
    const hoverBob = Math.sin(rig.walkPhase) * (dashing ? 0.07 : 0.12);
    targetLegL = (dashing || !grounded ? 0.40 : 0.22 * movingFactor) + Math.sin(rig.walkPhase) * 0.04;
    targetLegR = (dashing || !grounded ? 0.26 : 0.16 * movingFactor) - Math.sin(rig.walkPhase) * 0.04;
    pelvisY = 2.02 + hoverBob - crouchDrop * 0.6;
    pelvisRoll = (damagedLegs ? 0.08 : Math.sin(rig.walkPhase * 0.7) * 0.035) + rig.smoothBank;
  } else {
    // Biped mechanical walker: continuously blended walk/idle/pivot/dash/air poses!
    const isTurningInPlace = grounded && !dashing && rig.smoothMoveSpeed < 0.75 && Math.abs(yawRate) > 0.38;

    // 1. Grounded walk cycle (scaled smoothly by smoothWalkWeight)
    const strideFreq = (damagedLegs ? 4.1 : 6.0) / Math.sqrt(Math.max(0.75, weight));
    const prevSin = Math.sin(rig.walkPhase);
    if (rig.smoothWalkWeight > 0.05) {
      rig.walkPhase += safeDt * strideFreq * Math.min(1.55, Math.max(0.45, rig.smoothMoveSpeed / 6.2));
      const currSin = Math.sin(rig.walkPhase);
      if (grounded && !dashing && ((prevSin < 0 && currSin >= 0) || (prevSin > 0 && currSin <= 0))) {
        if (onFootstep) onFootstep();
      }
    }
    const s = Math.sin(rig.walkPhase);
    const s2 = Math.sin(rig.walkPhase * 2);
    const strideAmp = (damagedLegs ? 0.38 : 0.54) * rig.smoothWalkWeight;
    let groundLegL = (s + 0.14 * s2) * strideAmp + crouchAmt * 0.22 * (1 - rig.smoothWalkWeight);
    let groundLegR = (-s - 0.14 * s2) * strideAmp - crouchAmt * 0.18 * (1 - rig.smoothWalkWeight);
    const stepLift = Math.abs(Math.cos(rig.walkPhase)) * 0.16 * rig.smoothWalkWeight * Math.min(1.25, weight);
    let groundPelvisY = rig.pelvisBaseY - 0.08 * rig.smoothWalkWeight + stepLift + idleBreath - crouchDrop;
    let groundPelvisX = s * 0.055 * rig.smoothWalkWeight;
    let groundPelvisRoll =
      (damagedLegs ? 0.09 + s * 0.06 * rig.smoothWalkWeight : s * 0.048 * rig.smoothWalkWeight) +
      rig.smoothBank * 0.75 +
      Math.sin(rig.idlePhase * 0.5) * 0.012 * idleFactor;
    let groundCounterYaw = -s * 0.075 * rig.smoothWalkWeight;
    walkArmSwing = s * 0.11 * rig.smoothWalkWeight;

    // Blend in stationary pivot-stepping smoothly when rotating in place
    if (isTurningInPlace) {
      const prevTurn = Math.sin(rig.turnStepPhase);
      rig.turnStepPhase += safeDt * Math.min(10.0, 4.2 + Math.abs(yawRate) * 2.1);
      const currTurn = Math.sin(rig.turnStepPhase);
      if ((prevTurn < 0 && currTurn >= 0) || (prevTurn > 0 && currTurn <= 0)) {
        if (onFootstep) onFootstep();
      }
      const turnSwing = Math.sin(rig.turnStepPhase) * 0.22;
      groundLegL += turnSwing;
      groundLegR -= turnSwing;
      groundPelvisY += Math.abs(Math.cos(rig.turnStepPhase)) * 0.05 - 0.03;
      groundPelvisRoll += Math.sin(rig.turnStepPhase) * 0.04;
    }

    // 2. Dash skate pose
    const glideHum = Math.sin(rig.idlePhase * 4.0) * 0.035;
    const dashLegL = 0.40 + glideHum;
    const dashLegR = -0.22 - glideHum;
    const dashPelvisY = rig.pelvisBaseY - 0.17 - crouchDrop * 0.5 + glideHum * 0.4;
    const dashPelvisRoll = rig.smoothBank * 1.05;
    const dashCounterYaw = -0.08;

    // 3. Airborne pose
    const airJitter = flying ? Math.sin(rig.idlePhase * 4.5) * 0.045 : 0;
    const airLegL = flying || vy > 1.5 ? 0.44 + airJitter : vy < -3.0 ? -0.16 : 0.28 + airJitter;
    const airLegR = flying || vy > 1.5 ? 0.28 - airJitter : vy < -3.0 ? 0.12 : 0.18 - airJitter;
    const airPelvisY = rig.pelvisBaseY + 0.10 + (flying ? Math.sin(rig.idlePhase * 5.2) * 0.04 : 0);
    const airPelvisRoll = rig.smoothBank;

    // Continuous smooth blend: Ground -> Dash -> Air
    const db = rig.smoothDashBlend;
    const ab = rig.smoothAirBlend;
    const gPlusDashLegL = groundLegL + (dashLegL - groundLegL) * db;
    const gPlusDashLegR = groundLegR + (dashLegR - groundLegR) * db;
    const gPlusDashPelvisY = groundPelvisY + (dashPelvisY - groundPelvisY) * db;
    const gPlusDashPelvisRoll = groundPelvisRoll + (dashPelvisRoll - groundPelvisRoll) * db;
    const gPlusDashCounterYaw = groundCounterYaw + (dashCounterYaw - groundCounterYaw) * db;

    targetLegL = gPlusDashLegL + (airLegL - gPlusDashLegL) * ab;
    targetLegR = gPlusDashLegR + (airLegR - gPlusDashLegR) * ab;
    pelvisY = gPlusDashPelvisY + (airPelvisY - gPlusDashPelvisY) * ab;
    pelvisX = groundPelvisX * (1 - db) * (1 - ab);
    pelvisRoll = gPlusDashPelvisRoll + (airPelvisRoll - gPlusDashPelvisRoll) * ab;
    torsoCounterYaw = gPlusDashCounterYaw * (1 - ab);
  }

  // Smooth exponential weapon recoil decay + immediate-onset punch wave (clearly visible in 3rd-person!)
  rig.recoil = Math.max(0, rig.recoil * Math.exp(-7.5 * safeDt) - safeDt * 0.36);
  rig.recoilL = Math.max(0, rig.recoilL * Math.exp(-7.5 * safeDt) - safeDt * 0.36);
  rig.smoothRecoilR = damp(rig.smoothRecoilR, rig.recoil, 32.0, safeDt);
  rig.smoothRecoilL = damp(rig.smoothRecoilL, rig.recoilL, 32.0, safeDt);

  const kickPunchR = evalRecoilPunch(rig.shotKickR);
  const kickPunchL = evalRecoilPunch(rig.shotKickL);
  const styleMultR = rig.shotKickStyleR === 'heavy' ? 1.65 : rig.shotKickStyleR === 'light' ? 0.65 : 1.08;
  const styleMultL = rig.shotKickStyleL === 'heavy' ? 1.65 : rig.shotKickStyleL === 'light' ? 0.65 : 1.08;
  const activeKickR = kickPunchR * Math.max(0.65, rig.smoothRecoilR * 0.72) * styleMultR;
  const activeKickL = kickPunchL * Math.max(0.65, rig.smoothRecoilL * 0.72) * styleMultL;

  const heavyKickTorsoR = rig.shotKickStyleR === 'heavy' ? activeKickR * 0.24 : activeKickR * 0.11;
  const heavyKickTorsoL = rig.shotKickStyleL === 'heavy' ? activeKickL * 0.24 : activeKickL * 0.11;
  const totalRecoilTorsoPitch =
    heavyKickTorsoR + heavyKickTorsoL + rig.shoulderRecoil * 0.24 + Math.max(rig.smoothRecoilR, rig.smoothRecoilL) * 0.06;
  const totalRecoilTorsoYaw =
    (activeKickR * (rig.shotKickStyleR === 'heavy' ? 0.24 : 0.12) -
      activeKickL * (rig.shotKickStyleL === 'heavy' ? 0.24 : 0.12)) +
    rig.shoulderRecoil * 0.20;
  const totalRecoilTorsoRoll =
    (activeKickR * (rig.shotKickStyleR === 'heavy' ? -0.10 : -0.045) +
      activeKickL * (rig.shotKickStyleL === 'heavy' ? 0.10 : 0.045)) -
    rig.shoulderRecoil * 0.09;
  const recoilPelvisDrop =
    (rig.shotKickStyleR === 'heavy' ? activeKickR * 0.16 : activeKickR * 0.04) +
    (rig.shotKickStyleL === 'heavy' ? activeKickL * 0.16 : activeKickL * 0.04) +
    rig.shoulderRecoil * 0.11;
  const recoilPelvisPushZ =
    -(rig.shotKickStyleR === 'heavy' ? activeKickR * 0.14 : activeKickR * 0.03) -
    (rig.shotKickStyleL === 'heavy' ? activeKickL * 0.14 : activeKickL * 0.03) -
    rig.shoulderRecoil * 0.10;

  // Firing stance upper-body brace (decisively turns firing shoulder forward & leans into the shot!)
  const stanceDiff = rig.smoothFireStanceR - rig.smoothFireStanceL;
  const stanceBoth = Math.max(rig.smoothFireStanceR, rig.smoothFireStanceL);
  const stanceTorsoYaw = -stanceDiff * 0.24;
  const stanceTorsoPitch = stanceBoth * 0.11 + rig.backpackDeploy * 0.14;

  // Frame-rate independent exponential damping for legs & pelvis (includes melee lunge step!)
  const meleeActive = rig.meleeProgressR > 0 || rig.meleeProgressL > 0;
  rig.smoothLegL = damp(rig.smoothLegL, targetLegL + meleeR.legL + meleeL.legL, meleeActive ? 20.0 : 12.5, safeDt);
  rig.smoothLegR = damp(rig.smoothLegR, targetLegR + meleeR.legR + meleeL.legR, meleeActive ? 20.0 : 12.5, safeDt);
  if (rig.legL) {
    rig.legL.rotation.x = rig.smoothLegL;
    rig.legL.rotation.z = damp(rig.legL.rotation.z, crouchAmt * 0.09, 12.0, safeDt);
  }
  if (rig.legR) {
    rig.legR.rotation.x = rig.smoothLegR;
    rig.legR.rotation.z = damp(rig.legR.rotation.z, -crouchAmt * 0.09, 12.0, safeDt);
  }

  const meleePelvisDrop = meleeR.pelvisY + meleeL.pelvisY;
  const meleePelvisPushZ = meleeR.pelvisZ + meleeL.pelvisZ;
  rig.smoothPelvisY = damp(rig.smoothPelvisY, pelvisY + meleePelvisDrop - recoilPelvisDrop, meleeActive ? 22.0 : 16.0, safeDt);
  rig.smoothPelvisX = damp(rig.smoothPelvisX, pelvisX, 12.0, safeDt);
  rig.smoothPelvisZ = damp(rig.smoothPelvisZ, rig.pelvisBaseZ + meleePelvisPushZ + recoilPelvisPushZ, meleeActive ? 22.0 : 16.0, safeDt);
  rig.smoothPelvisRoll = damp(rig.smoothPelvisRoll, pelvisRoll + flinchRoll * 0.45, 11.5, safeDt);
  rig.smoothPelvisPitch = damp(
    rig.smoothPelvisPitch,
    rig.smoothPitch * 0.35 + crouchNod * 0.35 + flinchPitch * 0.3 + (meleeR.torsoPitch + meleeL.torsoPitch) * 0.30,
    meleeActive ? 20.0 : 12.5,
    safeDt
  );
  if (rig.pelvis) {
    rig.pelvis.position.y = rig.smoothPelvisY;
    rig.pelvis.position.x = rig.smoothPelvisX;
    rig.pelvis.position.z = rig.smoothPelvisZ;
    rig.pelvis.rotation.z = rig.smoothPelvisRoll;
    rig.pelvis.rotation.x = rig.smoothPelvisPitch;
  }

  // Independent upper-torso yaw, pitch & roll tracking with snappy attack response
  const meleeTorsoYaw = meleeR.torsoYaw + meleeL.torsoYaw;
  const meleeTorsoPitch = meleeR.torsoPitch + meleeL.torsoPitch;
  const meleeTorsoRoll = meleeR.torsoRoll + meleeL.torsoRoll;
  const recoilActive = rig.shotKickR > 0.05 || rig.shotKickL > 0.05 || rig.shoulderRecoil > 0.05;

  if (rig.torso) {
    const targetTorsoYaw =
      torsoYawOffset + torsoCounterYaw + stanceTorsoYaw + totalRecoilTorsoYaw + meleeTorsoYaw;
    rig.smoothTorsoYaw = dampAngle(
      rig.smoothTorsoYaw,
      targetTorsoYaw,
      meleeActive ? 30.0 : recoilActive ? 26.0 : 15.0,
      safeDt
    );
    rig.torso.rotation.y = rig.smoothTorsoYaw;

    const targetTorsoPitch =
      rig.smoothPitch * 0.72 +
      crouchNod * 0.75 +
      idlePitch -
      aimPitch * 0.62 +
      stanceTorsoPitch -
      totalRecoilTorsoPitch +
      meleeTorsoPitch +
      flinchPitch;
    rig.smoothTorsoPitch = damp(
      rig.smoothTorsoPitch,
      targetTorsoPitch,
      meleeActive ? 30.0 : recoilActive ? 28.0 : 15.5,
      safeDt
    );
    rig.torso.rotation.x = rig.smoothTorsoPitch;

    const targetTorsoRoll =
      -pelvisRoll * 0.25 + rig.smoothBank * 0.45 + totalRecoilTorsoRoll + meleeTorsoRoll + flinchRoll;
    rig.smoothTorsoRoll = damp(
      rig.smoothTorsoRoll,
      targetTorsoRoll,
      meleeActive ? 24.0 : recoilActive ? 22.0 : 12.5,
      safeDt
    );
    rig.torso.rotation.z = rig.smoothTorsoRoll;
  }

  // Sensor head leads torso yaw slightly and tracks aim pitch + subtle idle scan (smoothly damped)
  if (rig.head) {
    let headLead = torsoYawOffset - rig.smoothTorsoYaw;
    while (headLead > Math.PI) headLead -= Math.PI * 2;
    while (headLead < -Math.PI) headLead += Math.PI * 2;
    const idleScan = Math.sin(rig.idlePhase * 0.45) * 0.07 * idleFactor;
    const targetHeadYaw = Math.max(-0.42, Math.min(0.42, headLead * 0.55 + idleScan));
    const targetHeadPitch = Math.max(-0.35, Math.min(0.35, -aimPitch * 0.45 - crouchNod * 0.35 + totalRecoilTorsoPitch * 0.35));
    rig.smoothHeadYaw = damp(rig.smoothHeadYaw, targetHeadYaw, 12.0, safeDt);
    rig.smoothHeadPitch = damp(rig.smoothHeadPitch, targetHeadPitch, 12.0, safeDt);
    rig.smoothHeadY = damp(rig.smoothHeadY, rig.headBaseY + idleBreath * 0.35, 10.0, safeDt);
    rig.head.rotation.y = rig.smoothHeadYaw;
    rig.head.rotation.x = rig.smoothHeadPitch;
    rig.head.position.y = rig.smoothHeadY;
  }

  // Weapon-arm aiming stance + snappy per-shot kickback + dramatic 3-phase melee motions!
  const armAimPitch = -aimPitch * 0.52;
  const dashArmBrace = rig.smoothDashBlend * 0.14 + rig.smoothAirBlend * (flying ? 0.08 : 0.04);

  const stanceRaiseR = rig.smoothFireStanceR * (rig.meleeProgressR > 0 ? 0 : 1);
  const stanceRaiseL = rig.smoothFireStanceL * (rig.meleeProgressL > 0 ? 0 : 1);
  const fireJitterR = rig.shotKickStyleR === 'light' && rig.shotKickR > 0 ? ((rig.shotCycleR % 2) * 2 - 1) * 0.055 * rig.shotKickR : 0;
  const fireJitterL = rig.shotKickStyleL === 'light' && rig.shotKickL > 0 ? ((rig.shotCycleL % 2) * 2 - 1) * 0.055 * rig.shotKickL : 0;

  const rangedArmRX = -stanceRaiseR * 0.66 - activeKickR * 0.44 - rig.smoothRecoilR * 0.16;
  const rangedArmRY = -stanceRaiseR * 0.18 + fireJitterR + activeKickR * 0.09;
  const rangedArmRZ = stanceRaiseR * 0.32 - activeKickR * 0.54 - rig.smoothRecoilR * 0.12;
  const rangedArmRRotZ = stanceRaiseR * 0.11 + activeKickR * 0.16;

  const rangedArmLX = -stanceRaiseL * 0.66 - activeKickL * 0.44 - rig.smoothRecoilL * 0.16;
  const rangedArmLY = stanceRaiseL * 0.18 + fireJitterL - activeKickL * 0.09;
  const rangedArmLZ = stanceRaiseL * 0.32 - activeKickL * 0.54 - rig.smoothRecoilL * 0.12;
  const rangedArmLRotZ = -stanceRaiseL * 0.11 - activeKickL * 0.16;

  const walkSwingR = walkArmSwing * 0.6 * (1 - stanceRaiseR * 0.85) * (rig.meleeProgressR > 0 ? 0 : 1);
  const walkSwingL = -walkArmSwing * 0.85 * (1 - stanceRaiseL * 0.85) * (rig.meleeProgressL > 0 ? 0 : 1);

  const targetArmRX =
    armAimPitch + dashArmBrace + walkSwingR + rangedArmRX + meleeR.armX + meleeL.offArmX;
  const targetArmRY = rangedArmRY + meleeR.armY;
  const targetArmRZ = rig.armRBaseZ + rangedArmRZ + meleeR.posZ;
  const targetArmRRotZ = rangedArmRRotZ + meleeR.armZ + meleeL.offArmZ;

  const targetArmLX =
    armAimPitch + dashArmBrace + walkSwingL + rangedArmLX + meleeL.armX + meleeR.offArmX;
  const targetArmLY = rangedArmLY + meleeL.armY;
  const targetArmLZ = rig.armLBaseZ + rangedArmLZ + meleeL.posZ;
  const targetArmLRotZ = rangedArmLRotZ + meleeL.armZ + meleeR.offArmZ;

  const armRateR = rig.meleeProgressR > 0 ? 40.0 : rig.shotKickR > 0 ? 44.0 : 18.0;
  const armRateL = rig.meleeProgressL > 0 ? 40.0 : rig.shotKickL > 0 ? 44.0 : 18.0;

  rig.smoothArmRX = damp(rig.smoothArmRX, targetArmRX, armRateR, safeDt);
  rig.smoothArmRY = damp(rig.smoothArmRY, targetArmRY, armRateR, safeDt);
  rig.smoothArmRZ = damp(rig.smoothArmRZ, targetArmRZ, armRateR, safeDt);
  rig.smoothArmRRotZ = damp(rig.smoothArmRRotZ, targetArmRRotZ, armRateR, safeDt);

  rig.smoothArmLX = damp(rig.smoothArmLX, targetArmLX, armRateL, safeDt);
  rig.smoothArmLY = damp(rig.smoothArmLY, targetArmLY, armRateL, safeDt);
  rig.smoothArmLZ = damp(rig.smoothArmLZ, targetArmLZ, armRateL, safeDt);
  rig.smoothArmLRotZ = damp(rig.smoothArmLRotZ, targetArmLRotZ, armRateL, safeDt);

  if (rig.armR) {
    rig.armR.rotation.x = rig.smoothArmRX;
    rig.armR.rotation.y = rig.smoothArmRY;
    rig.armR.rotation.z = rig.smoothArmRRotZ;
    rig.armR.position.z = rig.smoothArmRZ;
  }
  if (rig.armL) {
    rig.armL.rotation.x = rig.smoothArmLX;
    rig.armL.rotation.y = rig.smoothArmLY;
    rig.armL.rotation.z = rig.smoothArmLRotZ;
    rig.armL.position.z = rig.smoothArmLZ;
  }
}

export function triggerPilotMineAnim(rig: WalkerRig): void {
  rig.pilotMineTimer = 0.68;
}

export function getPilotMuzzleWorldPosition(
  rig: WalkerRig,
  out: THREE.Vector3 = new THREE.Vector3()
): THREE.Vector3 {
  if (rig.carbineMuzzle) {
    rig.root.updateMatrixWorld(true);
    return rig.carbineMuzzle.getWorldPosition(out);
  }
  rig.root.getWorldPosition(out);
  out.y += 1.28;
  return out;
}

export function animatePilotRig(
  rig: WalkerRig,
  dt: number,
  moveSpeed: number,
  onFootstep?: () => void,
  opts: PilotAnimOptions = {}
): void {
  const safeDt = Math.min(0.05, Math.max(0.0001, dt));
  const grounded = opts.grounded ?? true;
  const sprinting = opts.sprinting ?? moveSpeed > 8.6;
  const dashing = opts.dashing ?? false;
  const panicking = opts.panicking ?? false;
  const ejecting = opts.ejecting ?? false;
  const reloading = opts.reloading ?? false;
  const vy = opts.vy ?? 0;
  const aimPitch = Math.max(-0.52, Math.min(0.52, opts.aimPitch ?? 0));

  // Decay mine-planting timer, hit flinch & weapon recoil
  rig.pilotMineTimer = Math.max(0, (rig.pilotMineTimer ?? 0) - safeDt);
  rig.flinchTimer = Math.max(0, rig.flinchTimer - safeDt * 3.4);
  const mineActive = rig.pilotMineTimer > 0.01 && grounded && !panicking;

  rig.smoothMoveSpeed = damp(rig.smoothMoveSpeed, moveSpeed, 12.0, safeDt);
  rig.idlePhase += safeDt * 2.4;
  rig.pilotPanicPhase = (rig.pilotPanicPhase ?? 0) + safeDt * (panicking ? 13.5 : 3.0);

  // Smooth state blend weights
  const walkTarget = grounded && !mineActive && rig.smoothMoveSpeed > 0.35 ? Math.min(1, rig.smoothMoveSpeed / 5.5) : 0;
  rig.smoothWalkWeight = damp(rig.smoothWalkWeight, walkTarget, 11.0, safeDt);
  rig.smoothAirBlend = damp(rig.smoothAirBlend, grounded && !ejecting ? 0 : 1, 13.0, safeDt);
  rig.pilotSprintBlend = damp(rig.pilotSprintBlend ?? 0, grounded && (sprinting || dashing) && rig.smoothMoveSpeed > 1.0 ? 1 : 0, 10.0, safeDt);
  rig.pilotMineBlend = damp(rig.pilotMineBlend ?? 0, mineActive ? 1 : 0, 15.0, safeDt);
  rig.pilotPanicBlend = damp(rig.pilotPanicBlend ?? 0, panicking ? 1 : 0, 12.0, safeDt);
  rig.pilotReloadBlend = damp(rig.pilotReloadBlend ?? 0, reloading && !panicking && !mineActive ? 1 : 0, 11.0, safeDt);

  // Advance gait cycle & trigger footsteps
  if (rig.smoothWalkWeight > 0.06) {
    const prevSin = Math.sin(rig.walkPhase);
    const cadence = panicking ? 15.5 : sprinting || dashing ? 13.2 : 9.4;
    rig.walkPhase += safeDt * cadence * Math.min(1.35, Math.max(0.55, rig.smoothMoveSpeed / 6.8));
    const currSin = Math.sin(rig.walkPhase);
    if (grounded && ((prevSin < 0 && currSin >= 0) || (prevSin > 0 && currSin <= 0))) {
      if (onFootstep) onFootstep();
    }
  }

  // Recoil kick decay
  rig.recoil = Math.max(0, rig.recoil * Math.exp(-11.5 * safeDt) - safeDt * 0.55);
  rig.smoothRecoilR = damp(rig.smoothRecoilR, rig.recoil, 36.0, safeDt);
  const kick = evalRecoilPunch(Math.min(1, rig.smoothRecoilR));

  // Visceral on-foot hit flinch wave (sharp snap-back + stagger recovery)
  const pilotFlinchEnv = rig.flinchTimer * rig.flinchTimer;
  const pilotFlinchWave = pilotFlinchEnv > 0.001 ? Math.sin(rig.flinchTimer * Math.PI * 2.4) * pilotFlinchEnv : 0;
  const pilotFlinchPitch = pilotFlinchWave * 0.34 * (rig.flinchDirZ || -1);
  const pilotFlinchRoll = pilotFlinchWave * 0.28 * (rig.flinchDirX || 0.5);

  const wb = rig.smoothWalkWeight;
  const ab = rig.smoothAirBlend;
  const sb = rig.pilotSprintBlend ?? 0;
  const mb = rig.pilotMineBlend ?? 0;
  const pb = rig.pilotPanicBlend ?? 0;
  const rb = rig.pilotReloadBlend ?? 0;

  const s = Math.sin(rig.walkPhase);
  const c = Math.cos(rig.walkPhase);
  const idleFactor = (1 - ab) * (1 - mb) * Math.max(0, 1 - wb * 1.15);
  const breath = Math.sin(rig.idlePhase) * 0.016 * idleFactor;

  // --- 1. LEGS & KNEES (Articulated Hip + Knee flexion) ---
  const strideAmp = (panicking ? 0.92 : sprinting || dashing ? 0.84 : 0.62) * wb;
  const groundHipL = s * strideAmp;
  const groundHipR = -s * strideAmp;
  // Knees bend backward (+rotation.x) during swing-through recovery and soften on stance
  const groundKneeL = (0.14 + Math.max(0, -c) * (0.68 + sb * 0.28 + pb * 0.22) + Math.max(0, s) * 0.16) * wb + 0.08 * (1 - wb);
  const groundKneeR = (0.14 + Math.max(0, c) * (0.68 + sb * 0.28 + pb * 0.22) + Math.max(0, -s) * 0.16) * wb + 0.08 * (1 - wb);

  // Airborne / Jump / Eject pose: asymmetric tucked knees
  const airHipL = ejecting ? -0.68 + Math.sin(rig.idlePhase * 6) * 0.12 : vy > 1.0 ? -0.62 : -0.26;
  const airHipR = ejecting ? -0.32 - Math.sin(rig.idlePhase * 6) * 0.12 : vy > 1.0 ? -0.24 : -0.44;
  const airKneeL = ejecting ? 1.08 : vy > 1.0 ? 1.05 : 0.56;
  const airKneeR = ejecting ? 0.78 : vy > 1.0 ? 0.58 : 0.86;

  // Mine-planting deep tactical crouch (one knee forward, deep knee bend)
  const mineHipL = -1.02;
  const mineHipR = -0.64;
  const mineKneeL = 1.48;
  const mineKneeR = 1.24;

  const tHipL = lerpNum(lerpNum(groundHipL, airHipL, ab), mineHipL, mb);
  const tHipR = lerpNum(lerpNum(groundHipR, airHipR, ab), mineHipR, mb);
  const tKneeL = lerpNum(lerpNum(groundKneeL, airKneeL, ab), mineKneeL, mb);
  const tKneeR = lerpNum(lerpNum(groundKneeR, airKneeR, ab), mineKneeR, mb);

  rig.smoothLegL = damp(rig.smoothLegL, tHipL, 16.0, safeDt);
  rig.smoothLegR = damp(rig.smoothLegR, tHipR, 16.0, safeDt);
  if (rig.legL) rig.legL.rotation.x = rig.smoothLegL;
  if (rig.legR) rig.legR.rotation.x = rig.smoothLegR;
  if (rig.legLShin) rig.legLShin.rotation.x = damp(rig.legLShin.rotation.x, tKneeL, 16.0, safeDt);
  if (rig.legRShin) rig.legRShin.rotation.x = damp(rig.legRShin.rotation.x, tKneeR, 16.0, safeDt);

  // --- 2. PELVIS (Vertical stride bounce, hip roll, mine-plant crouch drop, hit flinch dip) ---
  const strideBob = Math.abs(c) * (0.048 + sb * 0.025 + pb * 0.02) * wb;
  const targetPelvisY = rig.pelvisBaseY - 0.03 * wb + strideBob + breath - mb * 0.34 - (dashing ? 0.07 : 0) - pilotFlinchEnv * 0.14;
  const targetPelvisRoll = s * (0.045 + pb * 0.04) * wb + pilotFlinchRoll * 0.45;
  const targetPelvisPitch = (0.04 + sb * 0.14 + pb * 0.18) * wb + mb * 0.24 + ab * (ejecting ? 0.22 : 0.08) + pilotFlinchPitch * 0.35;

  rig.smoothPelvisY = damp(rig.smoothPelvisY, targetPelvisY, 16.0, safeDt);
  rig.smoothPelvisRoll = damp(rig.smoothPelvisRoll, targetPelvisRoll, 14.0, safeDt);
  rig.smoothPelvisPitch = damp(rig.smoothPelvisPitch, targetPelvisPitch, 14.0, safeDt);
  if (rig.pelvis) {
    rig.pelvis.position.y = rig.smoothPelvisY;
    rig.pelvis.rotation.z = rig.smoothPelvisRoll;
    rig.pelvis.rotation.x = rig.smoothPelvisPitch;
  }

  // --- 3. TORSO (Tactical bladed aim stance, sprint lean, recoil absorb, mine crouch, panic hunch, hit flinch) ---
  const aimTorsoYaw = -0.18 * (1 - pb) * (1 - mb); // Slight tactical combat blading so carbine aligns cleanly
  const counterTwist = -s * (0.08 + sb * 0.08 + pb * 0.14) * wb;
  const targetTorsoYaw = aimTorsoYaw + counterTwist + mb * 0.18 + pilotFlinchRoll * 0.55;
  const targetTorsoPitch =
    (0.06 + sb * 0.20 + pb * 0.26) * wb +
    mb * 0.44 -
    aimPitch * 0.32 * (1 - pb) * (1 - mb) -
    kick * 0.09 +
    pilotFlinchPitch +
    Math.sin(rig.idlePhase) * 0.015 * idleFactor;
  const targetTorsoRoll = -targetPelvisRoll * 0.55 + Math.sin((rig.pilotPanicPhase ?? 0) * 1.1) * 0.08 * pb + pilotFlinchRoll;

  rig.smoothTorsoYaw = damp(rig.smoothTorsoYaw, targetTorsoYaw, 15.0, safeDt);
  rig.smoothTorsoPitch = damp(rig.smoothTorsoPitch, targetTorsoPitch, 15.0, safeDt);
  rig.smoothTorsoRoll = damp(rig.smoothTorsoRoll, targetTorsoRoll, 14.0, safeDt);
  if (rig.torso) {
    rig.torso.rotation.y = rig.smoothTorsoYaw;
    rig.torso.rotation.x = rig.smoothTorsoPitch;
    rig.torso.rotation.z = rig.smoothTorsoRoll;
  }

  // --- 4. HEAD (Counter-rotates to look forward, idle scan, panic glances back over shoulder, hit whiplash!) ---
  if (rig.head) {
    const idleScan = Math.sin(rig.idlePhase * 0.65) * 0.09 * idleFactor;
    const panicGlance = Math.sin((rig.pilotPanicPhase ?? 0) * 0.55) * 0.62 * pb;
    const targetHeadYaw = -rig.smoothTorsoYaw * 0.85 + idleScan + panicGlance - pilotFlinchRoll * 0.45;
    const targetHeadPitch = -aimPitch * 0.45 * (1 - pb) - rig.smoothTorsoPitch * 0.45 + mb * 0.28 + pb * 0.15 + pilotFlinchPitch * 0.65;
    rig.smoothHeadYaw = damp(rig.smoothHeadYaw, targetHeadYaw, 14.0, safeDt);
    rig.smoothHeadPitch = damp(rig.smoothHeadPitch, targetHeadPitch, 14.0, safeDt);
    rig.head.rotation.y = rig.smoothHeadYaw;
    rig.head.rotation.x = rig.smoothHeadPitch;
  }

  // --- 5. ARMS, FOREARMS & CARBINE (Two-Handed Ready Aim, Sprint Low-Ready, Recoil, Reload, Mine Plant, Panic Flail) ---
  // Base two-handed ready-aim stance:
  // Right shoulder forward (-0.60), right elbow bent (-0.82), carbine pitched (+1.42) -> leveled at shoulder!
  let tArmRX = -0.60 - aimPitch * 0.45 - kick * 0.14;
  let tArmRY = -0.14;
  let tArmRZ = 0.08;
  let tForeRX = -0.82 - kick * 0.18;
  let tForeRY = 0.10;

  // Left arm reaches across chest to cradle carbine forend/handguard
  let tArmLX = -0.84 - aimPitch * 0.42 - kick * 0.09;
  let tArmLY = 0.52;
  let tArmLZ = 0.16;
  let tForeLX = -0.76 - kick * 0.10;
  let tForeLY = 0.34;

  // Carbine pitch compensation + recoil muzzle climb
  let tCarbineX = 1.40 - aimPitch * 0.15 - kick * 0.16;
  let tCarbineY = -0.10;
  let tCarbineZ = 0.02;
  let tCarbinePosZ = 0.03 - kick * 0.055;

  // Blend in Sprint Low-Ready (rifle held tight across torso, pumping lightly with stride)
  if (sb > 0.01) {
    const pump = s * 0.14;
    tArmRX = lerpNum(tArmRX, -0.34 + pump, sb);
    tArmRY = lerpNum(tArmRY, -0.46, sb);
    tArmRZ = lerpNum(tArmRZ, 0.22, sb);
    tForeRX = lerpNum(tForeRX, -0.92, sb);
    tArmLX = lerpNum(tArmLX, -0.58 - pump * 0.7, sb);
    tArmLY = lerpNum(tArmLY, 0.58, sb);
    tForeLX = lerpNum(tForeLX, -0.88, sb);
    tCarbineX = lerpNum(tCarbineX, 1.12, sb);
    tCarbineY = lerpNum(tCarbineY, -0.42, sb);
  }

  // Blend in Reload motion (left hand reaches to belt pouch & mag well)
  if (rb > 0.01) {
    const reloadCycle = Math.sin(rig.idlePhase * 4.5);
    tArmLX = lerpNum(tArmLX, -0.35 + reloadCycle * 0.28, rb);
    tArmLY = lerpNum(tArmLY, 0.24, rb);
    tForeLX = lerpNum(tForeLX, -1.05 - reloadCycle * 0.35, rb);
    tCarbineZ = lerpNum(tCarbineZ, 0.38, rb);
    tArmRX = lerpNum(tArmRX, -0.52, rb);
  }

  // Blend in Mine-Planting reach (left arm reaches down to ground while right arm steadies carbine)
  if (mb > 0.01) {
    const reachWave = Math.sin((1 - (rig.pilotMineTimer ?? 0) / 0.68) * Math.PI);
    tArmLX = lerpNum(tArmLX, -1.05 - reachWave * 0.22, mb);
    tArmLY = lerpNum(tArmLY, 0.12, mb);
    tArmLZ = lerpNum(tArmLZ, -0.06, mb);
    tForeLX = lerpNum(tForeLX, -0.18, mb);
    tForeLY = lerpNum(tForeLY, 0.0, mb);

    tArmRX = lerpNum(tArmRX, -0.22, mb);
    tArmRY = lerpNum(tArmRY, 0.14, mb);
    tForeRX = lerpNum(tForeRX, -0.55, mb);
    tCarbineX = lerpNum(tCarbineX, 0.85, mb);
  }

  // Blend in Enemy Panic / Fleeing (frantic arm pump + left arm raised flailing near helmet!)
  if (pb > 0.01) {
    const flail = Math.sin((rig.pilotPanicPhase ?? 0) * 1.45);
    tArmLX = lerpNum(tArmLX, -2.05 + flail * 0.42, pb);
    tArmLY = lerpNum(tArmLY, 0.15 + flail * 0.22, pb);
    tArmLZ = lerpNum(tArmLZ, -0.42, pb);
    tForeLX = lerpNum(tForeLX, -0.92 + flail * 0.25, pb);

    tArmRX = lerpNum(tArmRX, -0.38 - flail * 0.38, pb);
    tArmRY = lerpNum(tArmRY, -0.18, pb);
    tArmRZ = lerpNum(tArmRZ, 0.26, pb);
    tForeRX = lerpNum(tForeRX, -0.78, pb);
    tCarbineX = lerpNum(tCarbineX, 0.95, pb);
    tCarbineY = lerpNum(tCarbineY, -0.25, pb);
  }

  const armRate = kick > 0.08 ? 36.0 : 16.0;
  if (rig.armR) {
    rig.armR.rotation.x = damp(rig.armR.rotation.x, tArmRX, armRate, safeDt);
    rig.armR.rotation.y = damp(rig.armR.rotation.y, tArmRY, armRate, safeDt);
    rig.armR.rotation.z = damp(rig.armR.rotation.z, tArmRZ, armRate, safeDt);
  }
  if (rig.armRFore) {
    rig.armRFore.rotation.x = damp(rig.armRFore.rotation.x, tForeRX, armRate, safeDt);
    rig.armRFore.rotation.y = damp(rig.armRFore.rotation.y, tForeRY, armRate, safeDt);
  }
  if (rig.armL) {
    rig.armL.rotation.x = damp(rig.armL.rotation.x, tArmLX, armRate, safeDt);
    rig.armL.rotation.y = damp(rig.armL.rotation.y, tArmLY, armRate, safeDt);
    rig.armL.rotation.z = damp(rig.armL.rotation.z, tArmLZ, armRate, safeDt);
  }
  if (rig.armLFore) {
    rig.armLFore.rotation.x = damp(rig.armLFore.rotation.x, tForeLX, armRate, safeDt);
    rig.armLFore.rotation.y = damp(rig.armLFore.rotation.y, tForeLY, armRate, safeDt);
  }
  if (rig.carbine) {
    rig.carbine.rotation.x = damp(rig.carbine.rotation.x, tCarbineX, armRate, safeDt);
    rig.carbine.rotation.y = damp(rig.carbine.rotation.y, tCarbineY, armRate, safeDt);
    rig.carbine.rotation.z = damp(rig.carbine.rotation.z, tCarbineZ, armRate, safeDt);
    rig.carbine.position.z = damp(rig.carbine.position.z, tCarbinePosZ, 38.0, safeDt);
  }

  // --- 6. COMPACT EMERGENCY THRUSTER PACK FLAMES (on dash, jump ascent, or cockpit ejection!) ---
  if (rig.pilotThrusterFlames) {
    const showPackFlames = dashing || ejecting || (!grounded && vy > 1.5);
    rig.pilotThrusterFlames.visible = showPackFlames;
    if (showPackFlames) {
      const flicker = 0.88 + Math.sin(rig.idlePhase * 22) * 0.16 + Math.random() * 0.22;
      const len = ejecting ? 1.45 : dashing ? 1.25 : 0.95;
      rig.pilotThrusterFlames.scale.set(1.0, flicker * len, 1.0);
    }
  }
}

/**
 * Hides a walker's equipped hand weapon mesh (so the arm appears bare-handed)
 * and returns a world-scaled cloned mesh suitable for spinning weapon-throw projectiles.
 */
export function detachWalkerHandWeapon(rig: WalkerRig, isLeft: boolean): THREE.Object3D | null {
  const srcMesh = isLeft ? rig.weaponLMesh : rig.weaponRMesh;
  if (!srcMesh || !srcMesh.visible) return null;
  srcMesh.visible = false;
  const wrapper = new THREE.Group();
  const clone = srcMesh.clone(true);
  clone.visible = true;
  clone.position.set(0, 0, 0);
  clone.rotation.set(0, 0, 0);
  // Match approximate world-space scale of the walker's held weapon
  const worldScale = Math.max(0.7, rig.root.scale.x || WALKER_SCALE);
  clone.scale.setScalar(worldScale * 0.95);
  wrapper.add(clone);
  return wrapper;
}

/**
 * Restores visibility of both hand weapon meshes (e.g. on mission reset or unit respawn).
 */
export function restoreWalkerHandWeapons(rig: WalkerRig): void {
  if (rig.weaponRMesh) rig.weaponRMesh.visible = true;
  if (rig.weaponLMesh) rig.weaponLMesh.visible = true;
}

