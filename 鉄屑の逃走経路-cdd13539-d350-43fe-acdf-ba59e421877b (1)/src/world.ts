import * as THREE from 'three';
import { debugLog } from './debug_logger.js';
import { BattleModeId, ExtractionRouteId, getMapScenario, LootKind, MapId } from './types.js';

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface ExtractionZone {
  id: ExtractionRouteId;
  name: string;
  shortTag: string;
  x: number;
  z: number;
  radius: number;
  duration: number;
  color: number;
  tollRate: number;         // e.g. 0.30 for Paid Gate
  bonusCredits: number;     // e.g. 300+ for Hot Extraction
  toxic: boolean;           // true for Toxic/Gas Route
  attractsEnemies: boolean; // true for Hot Extraction
  beaconMesh?: THREE.Mesh;
  ringMesh?: THREE.Mesh;
  light?: THREE.PointLight;
}

export interface LootNode {
  id: string;
  kind: LootKind;
  label: string;
  x: number;
  y?: number;
  z: number;
  value: number;
  collected: boolean;
  spotType?: 'depot' | 'convoy' | 'armory' | 'catwalk' | 'node' | 'drop';
  savedParts?: string[];
  savedIntel?: number;
  mesh?: THREE.Object3D;
  beacon?: THREE.Mesh;
}

export interface WorldData {
  mapId: MapId;
  mode: BattleModeId;
  worldGroup: THREE.Group;
  colliders: AABB[];
  extractions: ExtractionZone[];
  lootNodes: LootNode[];
  wreckPositions: Array<{ x: number; z: number; rotY: number }>;
  spareWalkerPos: { x: number; z: number };
  rearBasePos?: { x: number; z: number };
  mapLimit: number;
  rustedMetalTex: THREE.Texture;
}

interface SharedWorldTextures {
  groundColor: THREE.Texture;
  groundNormal: THREE.Texture;
  groundRough: THREE.Texture;
  concreteColor: THREE.Texture;
  concreteNormal: THREE.Texture;
  concreteRough: THREE.Texture;
  rustedMetalTex: THREE.Texture;
}

type BoxAdder = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  collide?: boolean
) => THREE.Mesh;

let cachedTextures: SharedWorldTextures | null = null;

export const WORLD_EXPANSION = 2.0;

function loadTiledTex(
  loader: THREE.TextureLoader,
  path: string,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.Texture {
  const tex = loader.load(
    path,
    undefined,
    undefined,
    () => {
      debugLog('WARN', `テクスチャ読込失敗（単色フォールバック）: ${path}`);
    }
  );
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  return tex;
}

function getWorldTextures(): SharedWorldTextures {
  if (cachedTextures) return cachedTextures;
  const loader = new THREE.TextureLoader();
  cachedTextures = {
    groundColor: loadTiledTex(loader, 'assets/textures/ground_industrial.png', 72, 72, true),
    groundNormal: loadTiledTex(loader, 'assets/textures/ground_industrial_normal.png', 72, 72, false),
    groundRough: loadTiledTex(loader, 'assets/textures/ground_industrial_roughness.png', 72, 72, false),
    concreteColor: loadTiledTex(loader, 'assets/textures/concrete_bunker.png', 3.5, 2.2, true),
    concreteNormal: loadTiledTex(loader, 'assets/textures/concrete_bunker_normal.png', 3.5, 2.2, false),
    concreteRough: loadTiledTex(loader, 'assets/textures/concrete_bunker_roughness.png', 3.5, 2.2, false),
    rustedMetalTex: loadTiledTex(loader, 'assets/textures/rusted_metal.png', 2.5, 2.5, true),
  };
  return cachedTextures;
}

function addExtractionMarkers(_group: THREE.Group, extractions: ExtractionZone[]): void {
  // Extraction gates are no longer rendered in Mecha Action War Chronicle mode.
  for (const ez of extractions) {
    ez.x *= WORLD_EXPANSION;
    ez.z *= WORLD_EXPANSION;
    ez.radius *= 1.25;
  }
}

/**
 * Replaces plain square box walls with staggered architectural perimeter wings,
 * stepped buttresses, and corner bastions so the battlefield feels like part of a larger world.
 */
function addArchitecturalPerimeter(
  addSolidBox: BoxAdder,
  matPrimary: THREE.Material,
  matAccent: THREE.Material,
  baseHeight: number,
  style: 'industrial' | 'urban' | 'canyon' | 'cavern'
): void {
  const edge = 186;
  // Outer retaining boundary (scaled 2x by addSolidBox -> +/-372m)
  addSolidBox(0, 0, -edge, 386, baseHeight, 8, matPrimary, true);
  addSolidBox(0, 0, edge, 386, baseHeight, 8, matPrimary, true);
  addSolidBox(-edge, 0, 0, 8, baseHeight, 376, matPrimary, true);
  addSolidBox(edge, 0, 0, 8, baseHeight, 376, matPrimary, true);

  const hBoost = style === 'urban' ? 14 : style === 'cavern' ? 10 : style === 'canyon' ? 8 : 6;

  // Chamfered corner bastions / cliff shoulders
  const corners: Array<[number, number]> = [
    [-168, -168],
    [168, -168],
    [-168, 168],
    [168, 168],
  ];
  for (const [cx, cz] of corners) {
    addSolidBox(cx, 0, cz, 34, baseHeight + hBoost, 34, matAccent, true);
    addSolidBox(cx * 0.92, 0, cz * 0.92, 22, baseHeight + hBoost + 6, 22, matPrimary, false);
  }

  // Asymmetric buttresses & stepped wings along West & East edges
  const sideOffsets = [-115, -45, 25, 98];
  for (let i = 0; i < sideOffsets.length; i++) {
    const z = sideOffsets[i];
    const wDepth = 16 + ((i * 7) % 12);
    const eDepth = 14 + (((i + 2) * 9) % 14);
    const wH = baseHeight + 3 + ((i * 5) % (hBoost + 4));
    const eH = baseHeight + 4 + (((i + 1) * 6) % (hBoost + 4));
    addSolidBox(-176 + wDepth * 0.35, 0, z, wDepth, wH, 30 + (i % 2) * 14, i % 2 === 0 ? matPrimary : matAccent, true);
    addSolidBox(176 - eDepth * 0.35, 0, z - 12, eDepth, eH, 28 + ((i + 1) % 2) * 16, i % 2 === 1 ? matPrimary : matAccent, true);
  }

  // Stepped North & South backdrop structures
  for (const x of [-108, -42, 42, 108]) {
    addSolidBox(x, 0, -176, 28, baseHeight + 6 + (Math.abs(x) % 7), 16, matAccent, true);
    addSolidBox(x * 0.95, 0, 176, 26, baseHeight + 4 + (Math.abs(x) % 5), 14, matPrimary, true);
  }
}

/**
 * Builds an industrial-military rear deployment base / transport depot (後方拠点)
 * with an open-front mech hangar bay where the player's standby sub-walker is stored.
 */
function buildRearDeploymentBase(data: WorldData, bx: number, bz: number): void {
  const wg = data.worldGroup;
  const group = new THREE.Group();
  group.position.set(bx, 0, bz);

  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x353b37,
    roughness: 0.82,
    metalness: 0.45,
    map: data.rustedMetalTex,
  });
  const armorWallMat = new THREE.MeshStandardMaterial({
    color: 0x464e48,
    roughness: 0.72,
    metalness: 0.58,
    map: data.rustedMetalTex,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x2c302e,
    roughness: 0.65,
    metalness: 0.72,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xd49635,
    roughness: 0.6,
    metalness: 0.35,
  });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x8ef08a });
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x9be885,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.55,
  });

  // Reinforced concrete/steel transport pad (18m wide x 16m deep, low drive-on apron)
  const pad = new THREE.Mesh(new THREE.BoxGeometry(18, 0.24, 16), deckMat);
  pad.position.set(0, 0.12, 0);
  pad.receiveShadow = true;
  group.add(pad);

  // Hazard curb strips along front apron & left/right bay edges
  const curbFrontL = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 0.45), hazardMat);
  curbFrontL.position.set(-6.4, 0.28, -7.6);
  const curbFrontR = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 0.45), hazardMat);
  curbFrontR.position.set(6.4, 0.28, -7.6);
  group.add(curbFrontL, curbFrontR);

  // Glowing boarding bay ring under the parked sub-walker
  const bayRing = new THREE.Mesh(new THREE.RingGeometry(3.4, 3.9, 28), ringMat);
  bayRing.rotation.x = -Math.PI / 2;
  bayRing.position.set(0, 0.26, 0);
  group.add(bayRing);

  // Left & Right armored depot blast walls (open front & rear drive-through gantry so 3rd-person camera is never occluded)
  const wallH = 9.2;
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, wallH, 13.6), armorWallMat);
  leftWall.position.set(-8.2, wallH * 0.5, 0.6);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, wallH, 13.6), armorWallMat);
  rightWall.position.set(8.2, wallH * 0.5, 0.6);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  const rearBeamTop = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.9, 0.9), steelMat);
  rearBeamTop.position.set(0, wallH - 0.1, 6.8);
  const rearCurb = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.45, 0.8), hazardMat);
  rearCurb.position.set(0, 0.34, 6.8);
  group.add(leftWall, rightWall, rearBeamTop, rearCurb);

  // Overhead gantry canopy & steel roof beams
  const roofPlate = new THREE.Mesh(new THREE.BoxGeometry(18.2, 0.75, 14.4), steelMat);
  roofPlate.position.set(0, wallH + 0.35, 0.6);
  roofPlate.castShadow = true;
  roofPlate.receiveShadow = true;
  const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.9, 0.9), hazardMat);
  frontHeader.position.set(0, wallH - 0.1, -6.2);
  group.add(roofPlate, frontHeader);

  // Antenna / Beacon mast on rear roof so the rear base is visible from across the battlefield
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 7.5, 8), steelMat);
  mast.position.set(6.4, wallH + 4.1, 5.4);
  const beaconOrb = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 10), beaconMat);
  beaconOrb.position.set(6.4, wallH + 8.0, 5.4);
  const beaconBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.55, 18, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x9be885,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beaconBeam.position.set(6.4, wallH + 12.0, 5.4);
  group.add(mast, beaconOrb, beaconBeam);

  // Supply crates tucked inside side corners (purely decorative)
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x5c6449, roughness: 0.85, metalness: 0.2 });
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.4, 2.2), crateMat);
  c1.position.set(-5.8, 0.94, 4.2);
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 1.8), crateMat);
  c2.position.set(5.8, 0.84, 4.4);
  group.add(c1, c2);

  // Warm bay work-light illuminating the parked sub-walker
  const bayLight = new THREE.PointLight(0xbef5a8, 1.6, 26, 1.6);
  bayLight.position.set(0, 7.2, -0.5);
  group.add(bayLight);

  wg.add(group);

  // Colliders for the 2 side blast walls ONLY (front & rear stay open for clean entry & camera sightline)
  data.colliders.push(
    { minX: bx - 9.0, maxX: bx - 7.3, minZ: bz - 6.3, maxZ: bz + 7.6, height: wallH + 0.8 },
    { minX: bx + 7.3, maxX: bx + 9.0, minZ: bz - 6.3, maxZ: bz + 7.6, height: wallH + 0.8 }
  );
}

/**
 * Ensures every loot node is scaled to the expanded 720m world and never clips inside solid colliders.
 * Also places the Rear Deployment Base (後方拠点) behind the player spawn and stores the sub-walker there.
 */
function finalizeExpandedLootAndProps(data: WorldData): WorldData {
  const S = WORLD_EXPANSION;
  // Scale wreck positions & their colliders were already pushed inside each map builder;
  // we scale wrecks & place the rear deployment base safely outside colliders.
  for (const w of data.wreckPositions) {
    w.x *= S;
    w.z *= S;
    data.colliders.push({ minX: w.x - 2.6, maxX: w.x + 2.6, minZ: w.z - 2.6, maxZ: w.z + 2.6, height: 3.4 });
  }

  if (data.mode === 'arena' || data.mode === 'esports' || data.mode === 'esports_world') {
    // 100-Pilot Named Duel Arena & E-Sports Tournament: pure enclosed 1v1 colosseum with ZERO rear base, loot, or extraction zones.
    data.lootNodes = [];
    data.extractions = [];
    data.rearBasePos = undefined;
    return data;
  }

  // Place Rear Deployment Base (後方拠点) in the back area behind player deployment in every mission
  const scenario = getMapScenario(data.mapId);
  const rearCenterX = (scenario.playerSpawn[0] + scenario.wingmanSpawn[0]) * 0.5;
  const rearTargetZ = Math.min(
    data.mapLimit - 24,
    Math.max(scenario.playerSpawn[1], scenario.wingmanSpawn[1]) + 26
  );
  const safeRear = resolveCircleAABB(
    rearCenterX,
    rearTargetZ,
    10.0,
    data.colliders,
    data.mapLimit - 16
  );
  data.spareWalkerPos.x = safeRear.x;
  data.spareWalkerPos.z = safeRear.z;
  data.rearBasePos = { x: safeRear.x, z: safeRear.z };
  buildRearDeploymentBase(data, safeRear.x, safeRear.z);

  if (data.mode === 'frontline') {
    // Frontline Operations Mode never spawns Story Mode loot/intel/salvage items or extraction pads.
    data.lootNodes = [];
    data.extractions = [];
    return data;
  }

  if (data.mode === 'survival') {
    // Continuous Breakthrough Survival Mode never spawns Story Mode intel/armory/salvage items or extraction pads.
    // Only Survival-exclusive generic tactical resupply/repair pods (surv_*) are allowed.
    data.extractions = [];
    data.lootNodes = data.lootNodes.filter(
      (n) => n.id.startsWith('surv_') && (n.kind === 'supply' || n.kind === 'fuel_pod')
    );
  }

  const padMat = new THREE.MeshStandardMaterial({
    color: 0x363b38,
    roughness: 0.78,
    metalness: 0.55,
  });

  for (const node of data.lootNodes) {
    node.x *= S;
    node.z *= S;
    const ny = node.y ?? 0;
    if (ny <= 0.1) {
      const safe = resolveCircleAABB(node.x, node.z, 2.8, data.colliders, data.mapLimit - 10);
      node.x = safe.x;
      node.z = safe.z;
      node.y = 0;
    }
    // Add a subtle industrial supply pad underneath high-value caches so loot spots feel grounded & intentional
    if (node.kind === 'armory' || node.kind === 'intel' || node.kind === 'fuel_pod' || node.spotType === 'depot') {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.18, 8), padMat);
      pad.position.set(node.x, (node.y ?? 0) + 0.09, node.z);
      pad.receiveShadow = true;
      data.worldGroup.add(pad);
    }
  }
  return data;
}

export function buildIndustrialWorld(scene: THREE.Scene): WorldData {
  return buildMapWorld(scene, 'rustbelt', 'story');
}

export function buildMapWorld(
  scene: THREE.Scene,
  mapId: MapId,
  mode: BattleModeId = 'story'
): WorldData {
  const tex = getWorldTextures();
  const worldGroup = new THREE.Group();
  worldGroup.name = `world_${mode}_${mapId}`;
  scene.add(worldGroup);

  const colliders: AABB[] = [];
  const isDuelArena = mode === 'arena' || mode === 'esports' || mode === 'esports_world';
  const mapLimit = isDuelArena ? 86 : 178 * WORLD_EXPANSION; // Dedicated 172m x 172m enclosed colosseum for Arena & E-Sports

  const addSolidBox: BoxAdder = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true
  ) => {
    const sx = w >= 26 || y > 7 ? WORLD_EXPANSION : 1.5;
    const sz = d >= 26 || y > 7 ? WORLD_EXPANSION : 1.5;
    const wx = x * WORLD_EXPANSION;
    const wz = z * WORLD_EXPANSION;
    const ww = w * sx;
    const dd = d * sz;

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(ww, h, dd), mat);
    mesh.position.set(wx, y + h / 2, wz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    worldGroup.add(mesh);
    if (collide) {
      colliders.push({
        minX: wx - ww / 2,
        maxX: wx + ww / 2,
        minZ: wz - dd / 2,
        maxZ: wz + dd / 2,
        height: y + h,
      });
    }
    return mesh;
  };

  let data: WorldData;
  if (isDuelArena) {
    data = buildArenaMap(worldGroup, mapId, tex, colliders, mapLimit);
    data.mode = mode;
  } else if (mode === 'frontline') {
    data = buildFrontlineMap(worldGroup, mapId, tex, colliders, mapLimit, addSolidBox);
  } else if (mode === 'survival') {
    data = buildSurvivalMap(worldGroup, mapId, tex, colliders, mapLimit, addSolidBox);
  } else if (mapId === 'highway') {
    data = buildHighwayMap(worldGroup, tex, colliders, mapLimit, addSolidBox);
  } else if (mapId === 'outpost') {
    data = buildOutpostMap(worldGroup, tex, colliders, mapLimit, addSolidBox);
  } else if (mapId === 'frostbase') {
    data = buildFrostbaseMap(worldGroup, tex, colliders, mapLimit, addSolidBox);
  } else if (mapId === 'reactor') {
    data = buildReactorMap(worldGroup, tex, colliders, mapLimit, addSolidBox);
  } else if (mapId === 'scrapyard') {
    data = buildScrapyardMap(worldGroup, tex, colliders, mapLimit, addSolidBox);
  } else {
    data = buildRustbeltMap(worldGroup, tex, colliders, mapLimit, addSolidBox);
  }
  data.mode = mode;
  return finalizeExpandedLootAndProps(data);
}

// =========================================================================
// 100-PILOT NAMED DUEL ARENA COLOSSEUM (100人ネームド対戦専用・閉鎖決闘闘技場)
// Enclosed industrial combat colosseum built strictly for 1v1 mecha duels:
// armored perimeter blast walls, symmetrical cover pillars, elevated side
// firing decks, center octagon duel ring, and overhead stadium spotlights.
// ZERO Story/Survival/Frontline loot, extractions, or rear bases.
// =========================================================================
function buildArenaMap(
  worldGroup: THREE.Group,
  mapId: MapId,
  tex: SharedWorldTextures,
  colliders: AABB[],
  mapLimit: number
): WorldData {
  const arenaThemes: Record<
    MapId,
    {
      floorTint: number;
      ringTint: number;
      wallTint: number;
      steelTint: number;
      accentTint: number;
      glowHex: number;
      spotHex: number;
    }
  > = {
    rustbelt:  { floorTint: 0x4a453f, ringTint: 0x35312c, wallTint: 0x5c5349, steelTint: 0x3b3530, accentTint: 0xb8662e, glowHex: 0xff9a3c, spotHex: 0xffd296 },
    highway:   { floorTint: 0x3d454f, ringTint: 0x2a313a, wallTint: 0x4f5a66, steelTint: 0x2f3842, accentTint: 0xc29842, glowHex: 0x5ce1ff, spotHex: 0xcceeff },
    outpost:   { floorTint: 0x6b5644, ringTint: 0x4d3c2e, wallTint: 0x7a624c, steelTint: 0x4a3b2e, accentTint: 0xb34f36, glowHex: 0xffb84d, spotHex: 0xffe0aa },
    frostbase: { floorTint: 0x586b78, ringTint: 0x3e4e59, wallTint: 0x6b808f, steelTint: 0x3b4b57, accentTint: 0xc46b39, glowHex: 0x72f2ff, spotHex: 0xd8f6ff },
    reactor:   { floorTint: 0x343c44, ringTint: 0x22282e, wallTint: 0x444e58, steelTint: 0x29313a, accentTint: 0xd98a2b, glowHex: 0x4ef0e0, spotHex: 0xbef8ff },
    scrapyard: { floorTint: 0x484f4a, ringTint: 0x313833, wallTint: 0x57615a, steelTint: 0x363d39, accentTint: 0xa6523a, glowHex: 0xf0b252, spotHex: 0xffe4b8 },
  };
  const th = arenaThemes[mapId] ?? arenaThemes.rustbelt;

  // Direct world-space box helper (exact 1:1 meters for crisp symmetrical arena geometry)
  const addArenaBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    worldGroup.add(mesh);
    if (collide) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        height: y + h,
      });
    }
    return mesh;
  };

  const matFloor = new THREE.MeshStandardMaterial({
    map: tex.concreteColor,
    normalMap: tex.concreteNormal,
    roughnessMap: tex.concreteRough,
    color: new THREE.Color(th.floorTint),
    roughness: 0.86,
    metalness: 0.16,
  });
  const matRing = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(th.ringTint),
    roughness: 0.68,
    metalness: 0.52,
  });
  const matWall = new THREE.MeshStandardMaterial({
    map: tex.concreteColor,
    normalMap: tex.concreteNormal,
    roughnessMap: tex.concreteRough,
    color: new THREE.Color(th.wallTint),
    roughness: 0.82,
    metalness: 0.22,
  });
  const matSteel = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(th.steelTint),
    roughness: 0.56,
    metalness: 0.72,
  });
  const matAccent = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(th.accentTint),
    roughness: 0.62,
    metalness: 0.45,
  });
  const matGlow = new THREE.MeshBasicMaterial({ color: th.glowHex });
  const matSpotBulb = new THREE.MeshBasicMaterial({ color: th.spotHex });

  // 1) Arena Floor (200m x 200m industrial armored concrete deck)
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(210, 210), matFloor);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  worldGroup.add(floorMesh);

  // Center octagonal duel ring + radiating industrial combat lanes
  const centerPad = new THREE.Mesh(new THREE.CylinderGeometry(24, 25.5, 0.22, 8), matRing);
  centerPad.position.set(0, 0.11, 0);
  centerPad.receiveShadow = true;
  worldGroup.add(centerPad);

  const glowRing = new THREE.Mesh(new THREE.RingGeometry(24.8, 26.0, 8), matGlow);
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.rotation.z = Math.PI / 8;
  glowRing.position.set(0, 0.08, 0);
  worldGroup.add(glowRing);

  const innerRing = new THREE.Mesh(new THREE.RingGeometry(9.2, 10.0, 32), matGlow);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.set(0, 0.24, 0);
  worldGroup.add(innerRing);

  // North-South & East-West center sightline lanes
  const nsLane = new THREE.Mesh(new THREE.PlaneGeometry(14, 168), matRing);
  nsLane.rotation.x = -Math.PI / 2;
  nsLane.position.set(0, 0.04, 0);
  nsLane.receiveShadow = true;
  worldGroup.add(nsLane);

  const ewLane = new THREE.Mesh(new THREE.PlaneGeometry(168, 12), matRing);
  ewLane.rotation.x = -Math.PI / 2;
  ewLane.position.set(0, 0.04, 0);
  ewLane.receiveShadow = true;
  worldGroup.add(ewLane);

  // Spawn pad markers at South (0, +52) and North (0, -52)
  for (const sz of [52, -52]) {
    const spawnPad = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 7.2, 0.16, 8), matSteel);
    spawnPad.position.set(0, 0.08, sz);
    spawnPad.receiveShadow = true;
    worldGroup.add(spawnPad);
    const spawnTrim = new THREE.Mesh(new THREE.RingGeometry(6.8, 7.5, 8), matGlow);
    spawnTrim.rotation.x = -Math.PI / 2;
    spawnTrim.position.set(0, 0.17, sz);
    worldGroup.add(spawnTrim);
  }

  // 2) Enclosed Armored Colosseum Perimeter Walls (90m half-extent, 24m tall) + Rib Buttresses + Gallery Windows
  const half = 90;
  const wallH = 24;
  const wallT = 6;
  addArenaBox(0, 0, -half - wallT / 2, half * 2 + wallT * 2, wallH, wallT, matWall, true);
  addArenaBox(0, 0, half + wallT / 2, half * 2 + wallT * 2, wallH, wallT, matWall, true);
  addArenaBox(-half - wallT / 2, 0, 0, wallT, wallH, half * 2, matWall, true);
  addArenaBox(half + wallT / 2, 0, 0, wallT, wallH, half * 2, matWall, true);

  // Lower hazard accent bumper & upper spectator/control gallery ledge around all 4 walls
  addArenaBox(0, 0, -half + 0.6, half * 2, 2.4, 1.2, matAccent, false);
  addArenaBox(0, 0, half - 0.6, half * 2, 2.4, 1.2, matAccent, false);
  addArenaBox(-half + 0.6, 0, 0, 1.2, 2.4, half * 2, matAccent, false);
  addArenaBox(half - 0.6, 0, 0, 1.2, 2.4, half * 2, matAccent, false);

  addArenaBox(0, 16.5, -half + 1.4, half * 2, 1.2, 2.8, matSteel, false);
  addArenaBox(0, 16.5, half - 1.4, half * 2, 1.2, 2.8, matSteel, false);
  addArenaBox(-half + 1.4, 16.5, 0, 2.8, 1.2, half * 2, matSteel, false);
  addArenaBox(half - 1.4, 16.5, 0, 2.8, 1.2, half * 2, matSteel, false);

  // Structural rib buttresses & glowing control booth strips along perimeter
  for (let i = -72; i <= 72; i += 24) {
    addArenaBox(i, 0, -half + 1.2, 3.2, wallH + 2, 2.8, matSteel, false);
    addArenaBox(i, 0, half - 1.2, 3.2, wallH + 2, 2.8, matSteel, false);
    addArenaBox(-half + 1.2, 0, i, 2.8, wallH + 2, 3.2, matSteel, false);
    addArenaBox(half - 1.2, 0, i, 2.8, wallH + 2, 3.2, matSteel, false);
  }
  for (const gx of [-42, 0, 42]) {
    addArenaBox(gx, 18.4, -half + 0.3, 16, 1.4, 0.4, matGlow, false);
    addArenaBox(gx, 18.4, half - 0.3, 16, 1.4, 0.4, matGlow, false);
    addArenaBox(-half + 0.3, 18.4, gx, 0.4, 1.4, 16, matGlow, false);
    addArenaBox(half - 0.3, 18.4, gx, 0.4, 1.4, 16, matGlow, false);
  }

  // 3) Symmetrical Tactical Cover Pillars (4 towering armored monoliths around the center duel ring)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = sx * 28;
      const pz = sz * 24;
      addArenaBox(px, 0, pz, 8.2, 12.5, 8.2, matWall, true);
      addArenaBox(px, 12.5, pz, 9.0, 1.2, 9.0, matSteel, false);
      addArenaBox(px, 2.2, pz, 8.5, 0.9, 8.5, matAccent, false);
      addArenaBox(px, 10.6, pz, 8.6, 0.45, 8.6, matGlow, false);
    }
  }

  // 4) Symmetrical Mid-Height Blast Barricades (peek-and-shoot cover without blocking aerial combat)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addArenaBox(sx * 18, 0, sz * 44, 11.0, 4.8, 3.2, matSteel, true);
      addArenaBox(sx * 18, 4.8, sz * 44, 11.4, 0.55, 3.5, matAccent, false);
    }
    // Outer flank blast walls
    addArenaBox(sx * 46, 0, 0, 4.2, 6.2, 16.0, matWall, true);
    addArenaBox(sx * 46, 6.2, 0, 4.6, 0.6, 16.4, matAccent, false);
  }

  // 5) Symmetrical Elevated East & West Firing Decks (high ground for jump-jets, snipers, and vertical duels)
  for (const sx of [-1, 1]) {
    const dx = sx * 68;
    // Main elevated platform (18m wide x 44m long x 7.5m high)
    addArenaBox(dx, 0, 0, 18, 7.5, 44, matWall, true);
    addArenaBox(dx, 7.5, 0, 18.6, 0.5, 44.6, matSteel, false);
    // Low chest-high parapet cover along inner edge
    addArenaBox(dx - sx * 8.2, 7.8, 0, 1.4, 2.2, 22, matAccent, true);
    // Stepped ramp tiers on North and South ends so walkers can climb or boost up easily
    for (const sz of [-1, 1]) {
      addArenaBox(dx, 0, sz * 26, 14, 5.0, 8, matSteel, true);
      addArenaBox(dx, 0, sz * 34, 14, 2.5, 8, matSteel, true);
    }
  }

  // 6) Four Corner Stadium Floodlight Towers + Overhead Duel Spotlights
  const towerCoords: Array<[number, number]> = [
    [-76, -76],
    [76, -76],
    [-76, 76],
    [76, 76],
  ];
  for (const [tx, tz] of towerCoords) {
    addArenaBox(tx, 0, tz, 4.2, 28, 4.2, matSteel, true);
    addArenaBox(tx, 27.5, tz, 8.5, 3.0, 8.5, matSteel, false);
    addArenaBox(tx, 26.8, tz, 7.2, 1.2, 7.2, matSpotBulb, false);
    const flood = new THREE.PointLight(th.spotHex, 140, 165, 1.25);
    flood.position.set(tx * 0.85, 25, tz * 0.85);
    worldGroup.add(flood);
  }

  // Central dramatic arena spotlight illuminating the duel ring and opponent intro
  const centerSpot = new THREE.PointLight(th.spotHex, 160, 130, 1.15);
  centerSpot.position.set(0, 34, 0);
  worldGroup.add(centerSpot);

  const oppSpot = new THREE.PointLight(th.spotHex, 110, 80, 1.2);
  oppSpot.position.set(0, 22, -52);
  worldGroup.add(oppSpot);

  return {
    mapId,
    mode: 'arena',
    worldGroup,
    colliders,
    lootNodes: [],
    extractions: [],
    spareWalkerPos: { x: 0, z: 76 },
    rustedMetalTex: tex.rustedMetalTex,
    mapLimit,
    wreckPositions: [],
  };
}

// =========================================================================
// CONTINUOUS BREAKTHROUGH SURVIVAL MODE STAGES (連続突破サバイバル専用ステージ)
// Dedicated open-flank breakthrough combat arenas with biome-specific cover,
// boss ambush clearance, ZERO Story Mode intel/crates/extractions, and only
// generic Survival tactical resupply/repair pods.
// =========================================================================
function buildSurvivalMap(
  worldGroup: THREE.Group,
  mapId: MapId,
  tex: SharedWorldTextures,
  colliders: AABB[],
  mapLimit: number,
  addSolidBox: BoxAdder
): WorldData {
  const S = WORLD_EXPANSION;

  const themes: Record<
    MapId,
    {
      groundTint: number;
      arenaTint: number;
      bunkerTint: number;
      steelTint: number;
      accentTint: number;
      perimeterStyle: 'industrial' | 'urban' | 'canyon' | 'cavern';
      perimeterHeight: number;
      glowHex: number;
    }
  > = {
    rustbelt: {
      groundTint: 0x9e9180,
      arenaTint: 0x453f38,
      bunkerTint: 0x8f8577,
      steelTint: 0x5c5146,
      accentTint: 0x995338,
      perimeterStyle: 'industrial',
      perimeterHeight: 11,
      glowHex: 0xff8a30,
    },
    highway: {
      groundTint: 0x6e7882,
      arenaTint: 0x30373f,
      bunkerTint: 0x818c98,
      steelTint: 0x465361,
      accentTint: 0xb58f45,
      perimeterStyle: 'urban',
      perimeterHeight: 13,
      glowHex: 0x62d9eb,
    },
    outpost: {
      groundTint: 0xbc8c63,
      arenaTint: 0x74543c,
      bunkerTint: 0xad845f,
      steelTint: 0x65503e,
      accentTint: 0xa14d36,
      perimeterStyle: 'canyon',
      perimeterHeight: 12,
      glowHex: 0xffb648,
    },
    frostbase: {
      groundTint: 0xcfe0eb,
      arenaTint: 0x566876,
      bunkerTint: 0x96abb9,
      steelTint: 0x485968,
      accentTint: 0xc46b39,
      perimeterStyle: 'industrial',
      perimeterHeight: 11,
      glowHex: 0x72f2ff,
    },
    reactor: {
      groundTint: 0x525a62,
      arenaTint: 0x262c33,
      bunkerTint: 0x636d78,
      steelTint: 0x37414b,
      accentTint: 0xc9802c,
      perimeterStyle: 'cavern',
      perimeterHeight: 14,
      glowHex: 0x5ce1e6,
    },
    scrapyard: {
      groundTint: 0x78807a,
      arenaTint: 0x343b38,
      bunkerTint: 0x747d76,
      steelTint: 0x47504c,
      accentTint: 0x944d3b,
      perimeterStyle: 'industrial',
      perimeterHeight: 11,
      glowHex: 0xf0b252,
    },
  };

  const th = themes[mapId];

  const matGround = new THREE.MeshStandardMaterial({
    map: tex.groundColor,
    normalMap: tex.groundNormal,
    roughnessMap: tex.groundRough,
    color: new THREE.Color(th.groundTint),
    roughness: 0.92,
    metalness: 0.08,
  });
  const matBunker = new THREE.MeshStandardMaterial({
    map: tex.concreteColor,
    normalMap: tex.concreteNormal,
    roughnessMap: tex.concreteRough,
    color: new THREE.Color(th.bunkerTint),
    roughness: 0.85,
    metalness: 0.14,
  });
  const matSteel = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(th.steelTint),
    roughness: 0.65,
    metalness: 0.68,
  });
  const matAccent = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(th.accentTint),
    roughness: 0.7,
    metalness: 0.5,
  });

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420 * S, 420 * S), matGround);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  worldGroup.add(ground);

  // Breakthrough Arena markings: octagonal combat ring + north-south thrust lane
  const arenaMat = new THREE.MeshStandardMaterial({ color: th.arenaTint, roughness: 0.93, metalness: 0.08 });
  const centerPad = new THREE.Mesh(new THREE.CylinderGeometry(78 * S, 80 * S, 0.08, 8), arenaMat);
  centerPad.position.set(0, 0.02, -10 * S);
  centerPad.receiveShadow = true;
  worldGroup.add(centerPad);

  const thrustLane = new THREE.Mesh(new THREE.PlaneGeometry(26 * S, 330 * S), arenaMat);
  thrustLane.rotation.x = -Math.PI / 2;
  thrustLane.position.set(0, 0.03, 0);
  thrustLane.receiveShadow = true;
  worldGroup.add(thrustLane);

  const crossLane = new THREE.Mesh(new THREE.PlaneGeometry(240 * S, 18 * S), arenaMat);
  crossLane.rotation.x = -Math.PI / 2;
  crossLane.position.set(0, 0.03, -10 * S);
  crossLane.receiveShadow = true;
  worldGroup.add(crossLane);

  addArchitecturalPerimeter(addSolidBox, matBunker, matSteel, th.perimeterHeight, th.perimeterStyle);

  // Radial tactical cover ring (8 symmetrical bastion covers for mobile mech kiting & boss duels)
  const ringRadius = 62;
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const rx = Math.cos(angle) * ringRadius;
    const rz = -10 + Math.sin(angle) * ringRadius;
    const isCard = i % 2 === 0;
    addSolidBox(rx, 0, rz, isCard ? 13 : 10, isCard ? 4.2 : 6.2, isCard ? 5.2 : 10, isCard ? matBunker : matSteel, true);
  }

  // Forward staging barricades near south spawn & north boss ambush zone
  addSolidBox(-26, 0, 74, 14, 3.6, 4.4, matBunker, true);
  addSolidBox(26, 0, 74, 14, 3.6, 4.4, matBunker, true);
  addSolidBox(-42, 0, -98, 16, 4.6, 5.4, matAccent, true);
  addSolidBox(42, 0, -98, 16, 4.6, 5.4, matAccent, true);

  // Biome-specific centerpiece landmark (keeps center sightlines clear enough for fast mech evasion)
  if (mapId === 'highway') {
    addSolidBox(-24, 0, -10, 9, 13, 14, matBunker, true);
    addSolidBox(24, 0, -10, 9, 13, 14, matBunker, true);
    addSolidBox(0, 13.0, -10, 56, 2.2, 9, matSteel, false);
  } else if (mapId === 'outpost') {
    addSolidBox(-34, 0, -10, 14, 8.5, 14, matBunker, true);
    addSolidBox(34, 0, -10, 14, 8.5, 14, matBunker, true);
    addSolidBox(0, 0, -44, 16, 4.0, 4.8, matAccent, true);
  } else if (mapId === 'frostbase') {
    for (const [fx, fz] of [
      [-32, -10],
      [32, -10],
      [0, -56],
    ]) {
      const wfx = fx * S;
      const wfz = fz * S;
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.8, 16, 14), matSteel);
      tank.position.set(wfx, 8, wfz);
      tank.castShadow = true;
      tank.receiveShadow = true;
      worldGroup.add(tank);
      colliders.push({ minX: wfx - 7.6, maxX: wfx + 7.6, minZ: wfz - 7.6, maxZ: wfz + 7.6, height: 16 });
    }
  } else if (mapId === 'reactor') {
    for (const [px, pz] of [
      [-28, -10],
      [28, -10],
    ]) {
      const wpx = px * S;
      const wpz = pz * S;
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.8, 24, 12), matSteel);
      coil.position.set(wpx, 12, wpz);
      coil.castShadow = true;
      coil.receiveShadow = true;
      worldGroup.add(coil);
      colliders.push({ minX: wpx - 6.6, maxX: wpx + 6.6, minZ: wpz - 6.6, maxZ: wpz + 6.6, height: 24 });

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(6.2, 0.38, 6, 18),
        new THREE.MeshBasicMaterial({ color: th.glowHex })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.set(wpx, 15, wpz);
      worldGroup.add(halo);
    }
  } else if (mapId === 'scrapyard') {
    addSolidBox(-28, 0, -10, 14, 6.8, 7.5, matAccent, true);
    addSolidBox(28, 0, -10, 14, 6.8, 7.5, matSteel, true);
    addSolidBox(-18, 0, -68, 3.0, 20, 3.0, matAccent, true);
    addSolidBox(18, 0, -68, 3.0, 20, 3.0, matAccent, true);
    addSolidBox(0, 19, -68, 40, 2.2, 3.6, matAccent, false);
  } else {
    // Rustbelt smelting arena: twin outer furnace stacks + slag deflection walls
    for (const fx of [-38, 38]) {
      const wfx = fx * S;
      const wfz = -10 * S;
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 7.4, 24, 14), matSteel);
      stack.position.set(wfx, 12, wfz);
      stack.castShadow = true;
      stack.receiveShadow = true;
      worldGroup.add(stack);
      colliders.push({ minX: wfx - 7.2, maxX: wfx + 7.2, minZ: wfz - 7.2, maxZ: wfz + 7.2, height: 24 });
    }
    addSolidBox(0, 0, -48, 16, 4.0, 4.8, matAccent, true);
  }

  // Outer flank cover blocks
  addSolidBox(-104, 0, 24, 18, 8.5, 16, matSteel, true);
  addSolidBox(104, 0, 24, 18, 8.5, 16, matSteel, true);
  addSolidBox(-104, 0, -56, 18, 9.5, 16, matBunker, true);
  addSolidBox(104, 0, -56, 18, 9.5, 16, matBunker, true);

  // Survival-exclusive generic tactical resupply & repair pods ONLY (ZERO Story intel/crates/CR)
  const lootNodes: LootNode[] = [
    {
      id: 'surv_supply_west',
      kind: 'supply',
      spotType: 'depot',
      label: '戦場補給ポッド（弾薬・装備補充）',
      x: -44,
      y: 0,
      z: 36,
      value: 0,
      collected: false,
    },
    {
      id: 'surv_repair_east',
      kind: 'fuel_pod',
      spotType: 'depot',
      label: '緊急整備ポッド（装甲修復・燃料補給）',
      x: 44,
      y: 0,
      z: 36,
      value: 0,
      collected: false,
    },
  ];

  const wreckPositions = [
    { x: -16, z: 42, rotY: 0.45 },
    { x: 22, z: -36, rotY: -1.2 },
    { x: -66, z: -22, rotY: 1.75 },
    { x: 66, z: 18, rotY: -0.65 },
  ];

  return {
    mapId,
    mode: 'survival',
    worldGroup,
    colliders,
    extractions: [],
    lootNodes,
    wreckPositions,
    spareWalkerPos: { x: 0, z: 120 },
    mapLimit,
    rustedMetalTex: tex.rustedMetalTex,
  };
}

// =========================================================================
// FRONTLINE OPERATIONS MODE STAGES (前線作戦モード専用ステージ)
// Dedicated combined-arms armored battlefields with wide maneuver lanes,
// tactical bunkers, and ZERO Story Mode items or extraction terminals.
// =========================================================================
function buildFrontlineMap(
  worldGroup: THREE.Group,
  mapId: MapId,
  tex: SharedWorldTextures,
  colliders: AABB[],
  mapLimit: number,
  addSolidBox: BoxAdder
): WorldData {
  const S = WORLD_EXPANSION;

  const themes: Record<
    MapId,
    {
      groundTint: number;
      roadTint: number;
      bunkerTint: number;
      steelTint: number;
      accentTint: number;
      perimeterStyle: 'industrial' | 'urban' | 'canyon' | 'cavern';
      perimeterHeight: number;
      glowHex: number;
    }
  > = {
    rustbelt: {
      groundTint: 0xa69b8a,
      roadTint: 0x3b3832,
      bunkerTint: 0x9b9284,
      steelTint: 0x62574c,
      accentTint: 0x8f563d,
      perimeterStyle: 'industrial',
      perimeterHeight: 11,
      glowHex: 0xff8a30,
    },
    highway: {
      groundTint: 0x76808a,
      roadTint: 0x2d333a,
      bunkerTint: 0x87919c,
      steelTint: 0x4b5866,
      accentTint: 0xb08a42,
      perimeterStyle: 'urban',
      perimeterHeight: 13,
      glowHex: 0x62d9eb,
    },
    outpost: {
      groundTint: 0xc2936b,
      roadTint: 0x7a593f,
      bunkerTint: 0xb38a66,
      steelTint: 0x6b5643,
      accentTint: 0x9c4e38,
      perimeterStyle: 'canyon',
      perimeterHeight: 12,
      glowHex: 0xffb648,
    },
    frostbase: {
      groundTint: 0xd4e2ec,
      roadTint: 0x5c6d7a,
      bunkerTint: 0x9eb2c2,
      steelTint: 0x4d5e6d,
      accentTint: 0xc26c3b,
      perimeterStyle: 'industrial',
      perimeterHeight: 11,
      glowHex: 0x72f2ff,
    },
    reactor: {
      groundTint: 0x585f66,
      roadTint: 0x2a2f35,
      bunkerTint: 0x69737d,
      steelTint: 0x3b444e,
      accentTint: 0xc47d2c,
      perimeterStyle: 'cavern',
      perimeterHeight: 14,
      glowHex: 0x5ce1e6,
    },
    scrapyard: {
      groundTint: 0x7e857f,
      roadTint: 0x383e3b,
      bunkerTint: 0x7a827c,
      steelTint: 0x4b5450,
      accentTint: 0x8e4c3a,
      perimeterStyle: 'industrial',
      perimeterHeight: 11,
      glowHex: 0xf0b252,
    },
  };

  const th = themes[mapId];

  const matGround = new THREE.MeshStandardMaterial({
    map: tex.groundColor,
    normalMap: tex.groundNormal,
    roughnessMap: tex.groundRough,
    color: new THREE.Color(th.groundTint),
    roughness: 0.92,
    metalness: 0.08,
  });
  const matBunker = new THREE.MeshStandardMaterial({
    map: tex.concreteColor,
    normalMap: tex.concreteNormal,
    roughnessMap: tex.concreteRough,
    color: new THREE.Color(th.bunkerTint),
    roughness: 0.86,
    metalness: 0.14,
  });
  const matSteel = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(th.steelTint),
    roughness: 0.66,
    metalness: 0.68,
  });
  const matAccent = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(th.accentTint),
    roughness: 0.72,
    metalness: 0.48,
  });

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420 * S, 420 * S), matGround);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  worldGroup.add(ground);

  // Three wide armored assault corridors (West, Center, East) + two lateral cross-front avenues
  const roadMat = new THREE.MeshStandardMaterial({ color: th.roadTint, roughness: 0.94, metalness: 0.06 });
  const addAvenue = (x: number, z: number, w: number, l: number) => {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(w * S, l * S), roadMat);
    r.rotation.x = -Math.PI / 2;
    r.position.set(x * S, 0.03, z * S);
    r.receiveShadow = true;
    worldGroup.add(r);
  };
  addAvenue(0, 0, 22, 330);
  addAvenue(-68, -10, 14, 290);
  addAvenue(68, -10, 14, 290);
  addAvenue(0, 48, 220, 14);
  addAvenue(0, -48, 220, 14);

  addArchitecturalPerimeter(addSolidBox, matBunker, matSteel, th.perimeterHeight, th.perimeterStyle);

  // Forward NDC South Staging Bunkers (low hull-down cover flanking the central armored avenue)
  addSolidBox(-28, 0, 82, 14, 3.4, 4.2, matBunker, true);
  addSolidBox(28, 0, 82, 14, 3.4, 4.2, matBunker, true);
  addSolidBox(-92, 0, 68, 18, 6.0, 14, matSteel, true);
  addSolidBox(92, 0, 68, 18, 6.0, 14, matSteel, true);

  // Mid-field Contested Frontline Redoubts (open firing lanes between cover blocks)
  addSolidBox(-42, 0, 16, 16, 4.4, 6.5, matBunker, true);
  addSolidBox(42, 0, 16, 16, 4.4, 6.5, matBunker, true);
  addSolidBox(-106, 0, 4, 20, 8.5, 22, matBunker, true);
  addSolidBox(106, 0, 4, 20, 8.5, 22, matBunker, true);

  // Sector-distinctive centerpiece & flank landmarks for Frontline Operations Mode
  if (mapId === 'highway') {
    // Broken twin overpass piers & elevated flanking ramps
    addSolidBox(-32, 0, -28, 16, 7.5, 22, matBunker, true);
    addSolidBox(32, 0, -28, 16, 7.5, 22, matBunker, true);
    addSolidBox(0, 12.0, -28, 56, 2.0, 10, matSteel, false);
    addSolidBox(-82, 0, -64, 18, 12, 18, matBunker, true);
    addSolidBox(82, 0, -64, 18, 12, 18, matBunker, true);
  } else if (mapId === 'outpost') {
    // Desert twin bastion forts & radar trench walls
    addSolidBox(-46, 0, -34, 20, 9.0, 16, matBunker, true);
    addSolidBox(46, 0, -34, 20, 9.0, 16, matBunker, true);
    addSolidBox(0, 0, -86, 24, 5.2, 6.0, matAccent, true);
    addSolidBox(-96, 0, -82, 16, 11, 16, matSteel, true);
    addSolidBox(96, 0, -82, 16, 11, 16, matSteel, true);
  } else if (mapId === 'frostbase') {
    // Arctic cylindrical fuel silos flanking the armored snow plain
    for (const [fx, fz] of [
      [-48, -26],
      [48, -26],
      [-92, -68],
      [92, -68],
    ]) {
      const wfx = fx * S;
      const wfz = fz * S;
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.2, 18, 14), matSteel);
      silo.position.set(wfx, 9, wfz);
      silo.castShadow = true;
      silo.receiveShadow = true;
      worldGroup.add(silo);
      colliders.push({ minX: wfx - 9.0, maxX: wfx + 9.0, minZ: wfz - 9.0, maxZ: wfz + 9.0, height: 18 });
    }
    addSolidBox(0, 0, -76, 18, 4.2, 5.0, matAccent, true);
  } else if (mapId === 'reactor') {
    // Subterranean reactor cooling pylons & energy conduits
    for (const [px, pz] of [
      [-42, -24],
      [42, -24],
      [-42, -88],
      [42, -88],
    ]) {
      const wpx = px * S;
      const wpz = pz * S;
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 7.6, 26, 12), matSteel);
      pylon.position.set(wpx, 13, wpz);
      pylon.castShadow = true;
      pylon.receiveShadow = true;
      worldGroup.add(pylon);
      colliders.push({ minX: wpx - 7.2, maxX: wpx + 7.2, minZ: wpz - 7.2, maxZ: wpz + 7.2, height: 26 });

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(6.8, 0.42, 6, 18),
        new THREE.MeshBasicMaterial({ color: th.glowHex })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(wpx, 18, wpz);
      worldGroup.add(ring);
    }
  } else if (mapId === 'scrapyard') {
    // Coastal landing-dock container fortresses & gantry cranes
    addSolidBox(-44, 0, -28, 16, 6.4, 8.0, matAccent, true);
    addSolidBox(44, 0, -28, 16, 6.4, 8.0, matSteel, true);
    addSolidBox(-86, 0, -68, 18, 9.6, 10.0, matAccent, true);
    addSolidBox(86, 0, -68, 18, 9.6, 10.0, matSteel, true);
    addSolidBox(-24, 0, -108, 3.2, 22, 3.2, matAccent, true);
    addSolidBox(24, 0, -108, 3.2, 22, 3.2, matAccent, true);
    addSolidBox(0, 21, -108, 52, 2.4, 4.0, matAccent, false);
  } else {
    // Rustbelt industrial front: twin armored blast-furnace flanks & forward slag walls
    for (const fx of [-52, 52]) {
      const wfx = fx * S;
      const wfz = -30 * S;
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 8.2, 28, 14), matSteel);
      stack.position.set(wfx, 14, wfz);
      stack.castShadow = true;
      stack.receiveShadow = true;
      worldGroup.add(stack);
      colliders.push({ minX: wfx - 8.0, maxX: wfx + 8.0, minZ: wfz - 8.0, maxZ: wfz + 8.0, height: 28 });
    }
    addSolidBox(-26, 0, -66, 14, 4.2, 5.2, matAccent, true);
    addSolidBox(26, 0, -66, 14, 4.2, 5.2, matAccent, true);
  }

  // North CRC Frontline Defense Line (low tank barricades & flank watchtowers)
  addSolidBox(-34, 0, -112, 16, 3.8, 4.8, matBunker, true);
  addSolidBox(34, 0, -112, 16, 3.8, 4.8, matBunker, true);
  addSolidBox(-114, 0, -108, 18, 10, 18, matSteel, true);
  addSolidBox(114, 0, -108, 18, 10, 18, matSteel, true);

  // Armored battlefield wrecks (atmospheric cover only, no Story loot)
  const wreckPositions = [
    { x: -18, z: 36, rotY: 0.6 },
    { x: 24, z: -12, rotY: -1.1 },
    { x: -58, z: -54, rotY: 1.9 },
    { x: 60, z: 42, rotY: -0.5 },
    { x: 14, z: -86, rotY: 1.4 },
  ];

  return {
    mapId,
    mode: 'frontline',
    worldGroup,
    colliders,
    extractions: [],
    lootNodes: [],
    wreckPositions,
    spareWalkerPos: { x: 0, z: 120 },
    mapLimit,
    rustedMetalTex: tex.rustedMetalTex,
  };
}

export interface CapturePointOutpostResult {
  group: THREE.Group;
  statusMaterials: THREE.MeshBasicMaterial[];
  radarDishes: THREE.Object3D[];
  addedColliders: AABB[];
}

/**
 * Builds a fortified military/industrial outpost complex around a Frontline capture point:
 * command bunker, radar/comms tower, fuel silos, concrete barricades, supply crates, and defensive walls.
 * Keeps the central capture courtyard clear for walkers & tanks while providing tactical perimeter cover.
 */
export function buildCapturePointOutpost(
  world: WorldData,
  cx: number,
  cz: number,
  baseY: number,
  variantIndex: number,
  mapId: MapId
): CapturePointOutpostResult {
  const tex = getWorldTextures();
  const group = new THREE.Group();
  group.name = `frontline_outpost_${variantIndex}`;
  group.position.set(cx, baseY, cz);

  const tints: Record<MapId, { bunker: number; steel: number; accent: number; crate: number }> = {
    rustbelt: { bunker: 0x9b9284, steel: 0x5c534a, accent: 0x8f563d, crate: 0x6f6752 },
    highway: { bunker: 0x87919c, steel: 0x4b5866, accent: 0xb08a42, crate: 0x5c6670 },
    outpost: { bunker: 0xb38a66, steel: 0x6b5643, accent: 0x9c4e38, crate: 0x8c7355 },
    frostbase: { bunker: 0x9eb2c2, steel: 0x4d5e6d, accent: 0xc26c3b, crate: 0x647885 },
    reactor: { bunker: 0x69737d, steel: 0x3b444e, accent: 0xc47d2c, crate: 0x4d5963 },
    scrapyard: { bunker: 0x7a827c, steel: 0x4b5450, accent: 0x8e4c3a, crate: 0x5e665c },
  };
  const pal = tints[mapId] ?? tints.rustbelt;

  const matConcrete = new THREE.MeshStandardMaterial({
    map: tex.concreteColor,
    normalMap: tex.concreteNormal,
    roughnessMap: tex.concreteRough,
    color: new THREE.Color(pal.bunker),
    roughness: 0.86,
    metalness: 0.14,
  });
  const matSteel = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(pal.steel),
    roughness: 0.62,
    metalness: 0.7,
  });
  const matDarkSteel = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: 0x2a3034,
    roughness: 0.68,
    metalness: 0.74,
  });
  const matAccent = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(pal.accent),
    roughness: 0.7,
    metalness: 0.45,
  });
  const matCrate = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(pal.crate),
    roughness: 0.78,
    metalness: 0.32,
  });
  const matHazard = new THREE.MeshStandardMaterial({
    color: 0xd49635,
    roughness: 0.58,
    metalness: 0.35,
  });
  const matPad = new THREE.MeshStandardMaterial({
    map: tex.concreteColor,
    color: 0x3e4442,
    roughness: 0.9,
    metalness: 0.18,
  });

  const statusMaterials: THREE.MeshBasicMaterial[] = [];
  const radarDishes: THREE.Object3D[] = [];
  const addedColliders: AABB[] = [];

  const makeStatusMat = (hex = 0xff5a42): THREE.MeshBasicMaterial => {
    const m = new THREE.MeshBasicMaterial({ color: hex });
    statusMaterials.push(m);
    return m;
  };

  const addLocalBox = (
    lx: number,
    ly: number,
    lz: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    collide = true
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(lx, ly + h * 0.5, lz);
    mesh.castShadow = h > 0.5;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (collide) {
      const box: AABB = {
        minX: cx + lx - w * 0.5,
        maxX: cx + lx + w * 0.5,
        minZ: cz + lz - d * 0.5,
        maxZ: cz + lz + d * 0.5,
        height: baseY + ly + h,
      };
      world.colliders.push(box);
      addedColliders.push(box);
    }
    return mesh;
  };

  const addFuelSilo = (lx: number, lz: number, radius = 3.1, height = 11.2): void => {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.04, height, 14), matSteel);
    body.position.set(lx, height * 0.5, lz);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const dome = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.72, radius, 1.1, 14), matAccent);
    dome.position.set(lx, height + 0.55, lz);
    dome.castShadow = true;
    group.add(dome);

    for (const bandY of [height * 0.28, height * 0.72]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.16, radius + 0.16, 0.45, 14), matHazard);
      band.position.set(lx, bandY, lz);
      group.add(band);
    }

    const box: AABB = {
      minX: cx + lx - radius,
      maxX: cx + lx + radius,
      minZ: cz + lz - radius,
      maxZ: cz + lz + radius,
      height: baseY + height + 1.1,
    };
    world.colliders.push(box);
    addedColliders.push(box);
  };

  const addCommandBunker = (lx: number, lz: number, w: number, h: number, d: number, faceSouth = true): void => {
    // Reinforced sloped-feel tiered concrete bunker
    addLocalBox(lx, 0, lz, w, h, d, matConcrete, true);
    // Heavy steel roof slab overhang
    addLocalBox(lx, h, lz, w + 0.8, 0.65, d + 0.8, matDarkSteel, false);
    // Armored roof vent & communication box
    addLocalBox(lx - w * 0.22, h + 0.65, lz - d * 0.15, w * 0.28, 1.0, d * 0.35, matSteel, false);
    // Recessed firing slit & glowing faction status strip
    const slitZ = lz + (faceSouth ? d * 0.5 + 0.08 : -d * 0.5 - 0.08);
    const slitFrame = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.95, 0.28), matDarkSteel);
    slitFrame.position.set(lx, h * 0.64, slitZ);
    group.add(slitFrame);

    const statusStrip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.54, 0.28, 0.32), makeStatusMat());
    statusStrip.position.set(lx, h * 0.64, slitZ);
    group.add(statusStrip);

    // Hazard stripe trim at base
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.35, d + 0.14), matHazard);
    trim.position.set(lx, 0.35, lz);
    group.add(trim);
  };

  const addRadarTower = (lx: number, lz: number, height = 14.5): void => {
    // Armored concrete base plinth
    addLocalBox(lx, 0, lz, 5.4, 3.6, 5.4, matConcrete, true);
    // Steel equipment cabin
    addLocalBox(lx, 3.6, lz, 4.2, 2.8, 4.2, matSteel, false);
    // Status collar
    const collar = new THREE.Mesh(new THREE.BoxGeometry(4.45, 0.35, 4.45), makeStatusMat());
    collar.position.set(lx, 6.2, lz);
    group.add(collar);

    // Four corner lattice struts rising to radar platform
    const mastH = height - 6.4;
    for (const sx of [-1.25, 1.25]) {
      for (const sz of [-1.25, 1.25]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.32, mastH, 0.32), matDarkSteel);
        strut.position.set(lx + sx, 6.4 + mastH * 0.5, lz + sz);
        strut.castShadow = true;
        group.add(strut);
      }
    }
    // Mid-mast cross-brace ring
    const midDeck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 3.2), matSteel);
    midDeck.position.set(lx, 6.4 + mastH * 0.5, lz);
    group.add(midDeck);

    // Top radar platform
    const topDeck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.45, 3.8), matDarkSteel);
    topDeck.position.set(lx, height, lz);
    topDeck.castShadow = true;
    group.add(topDeck);

    // Rotating radar dish assembly
    const radarPivot = new THREE.Group();
    radarPivot.position.set(lx, height + 1.5, lz);
    const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.38, 2.4, 8), matSteel);
    mastPole.position.y = -0.3;
    radarPivot.add(mastPole);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 0.7, 0.75, 12), matAccent);
    dish.rotation.x = Math.PI * 0.38;
    dish.position.set(0, 0.55, 0.55);
    radarPivot.add(dish);
    const emitterTip = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 8), makeStatusMat());
    emitterTip.position.set(0, 1.35, 1.65);
    radarPivot.add(emitterTip);
    group.add(radarPivot);
    radarDishes.push(radarPivot);
  };

  const addBarricade = (lx: number, lz: number, w: number, d: number, h = 2.6): void => {
    addLocalBox(lx, 0, lz, w, h, d, matConcrete, true);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.22, d * 0.8), matHazard);
    cap.position.set(lx, h + 0.11, lz);
    group.add(cap);
  };

  const addSupplyCluster = (lx: number, lz: number): void => {
    // Stacked military cargo container + ammo crates
    addLocalBox(lx, 0, lz, 4.4, 2.5, 2.4, matCrate, true);
    addLocalBox(lx - 0.7, 2.5, lz, 2.2, 1.4, 1.8, matAccent, false);
    addLocalBox(lx + 1.2, 2.5, lz + 0.1, 1.4, 1.1, 1.4, matSteel, false);
  };

  const addPerimeterPylon = (lx: number, lz: number): void => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 7.2, 8), matDarkSteel);
    pole.position.set(lx, 3.6, lz);
    pole.castShadow = true;
    group.add(pole);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.45, 0.95), makeStatusMat());
    lamp.position.set(lx, 7.35, lz);
    group.add(lamp);
  };

  // Base paved tactical compound pad (walkable, no collider)
  const padMesh = new THREE.Mesh(new THREE.CylinderGeometry(19.6, 20.4, 0.24, 16), matPad);
  padMesh.position.set(0, 0.1, 0);
  padMesh.receiveShadow = true;
  group.add(padMesh);

  // Subtle corner floodlight pylons framing the capture perimeter
  addPerimeterPylon(-16.5, 14.5);
  addPerimeterPylon(16.5, 14.5);
  addPerimeterPylon(-16.5, -14.5);
  addPerimeterPylon(16.5, -14.5);

  const archetype = variantIndex % 3;
  if (archetype === 0) {
    // Outpost Type A: Supply & Fuel Depot (Command Bunker + Twin Fuel Silos + Comms Relay + Barricades)
    addCommandBunker(-15.5, -13.5, 10.5, 5.2, 7.2, true);
    addFuelSilo(15.5, -13.0, 3.2, 11.8);
    addFuelSilo(16.5, -4.5, 3.0, 9.6);
    // Overhead steel fuel transfer pipe connecting the twin silos (above mech height)
    addLocalBox(16.0, 7.6, -8.8, 1.1, 0.9, 8.6, matDarkSteel, false);
    // North control relay mast
    addRadarTower(0, -17.5, 13.0);
    // Flanking concrete barricades & supply crates (leaving wide 12m+ south/east/west entry lanes)
    addBarricade(-12.5, 15.5, 8.2, 2.2, 2.7);
    addBarricade(12.5, 15.5, 8.2, 2.2, 2.7);
    addBarricade(-18.0, 2.0, 2.2, 8.4, 3.1);
    addSupplyCluster(15.8, 7.8);
    addSupplyCluster(-16.2, -3.5);
  } else if (archetype === 1) {
    // Outpost Type B: Radar & Comms Command Tower (Tall Radar Bastion + Power Plant + L-Walls)
    addRadarTower(14.5, -14.5, 16.5);
    addCommandBunker(-14.5, -14.0, 11.2, 5.8, 7.6, true);
    // Auxiliary generator stacks behind bunker
    addFuelSilo(-17.2, -4.5, 2.6, 8.8);
    // Defensive blast walls forming tactical firing positions
    addBarricade(-12.0, 15.8, 8.8, 2.3, 2.9);
    addBarricade(12.0, 15.8, 8.8, 2.3, 2.9);
    addBarricade(18.2, -1.5, 2.3, 9.6, 3.4);
    addSupplyCluster(15.5, 9.5);
    addSupplyCluster(-16.5, 6.2);
  } else {
    // Outpost Type C: Fortified HQ Bastion (Heavy Twin-Wing Bunker + Dual Silos + Central Radar)
    addCommandBunker(0, -17.5, 17.5, 6.4, 8.2, true);
    addRadarTower(-16.5, -13.5, 15.8);
    addFuelSilo(16.8, -12.5, 3.4, 12.6);
    addBarricade(-13.0, 15.5, 8.6, 2.4, 3.0);
    addBarricade(13.0, 15.5, 8.6, 2.4, 3.0);
    addBarricade(-18.2, 1.5, 2.4, 9.2, 3.4);
    addBarricade(18.2, 1.5, 2.4, 9.2, 3.4);
    addSupplyCluster(-15.0, 9.2);
    addSupplyCluster(15.0, 9.2);
  }

  return { group, statusMaterials, radarDishes, addedColliders };
}

// =========================================================================
// MAP 1: SECTOR-09 RUSTBELT REFINERY & MULTI-LEVEL SMELTING COMPLEX
// =========================================================================
function buildRustbeltMap(
  worldGroup: THREE.Group,
  tex: SharedWorldTextures,
  colliders: AABB[],
  mapLimit: number,
  addSolidBox: BoxAdder
): WorldData {
  const matGround = new THREE.MeshStandardMaterial({
    map: tex.groundColor,
    normalMap: tex.groundNormal,
    roughnessMap: tex.groundRough,
    roughness: 0.92,
    metalness: 0.08,
  });
  const matConcrete = new THREE.MeshStandardMaterial({
    map: tex.concreteColor,
    normalMap: tex.concreteNormal,
    roughnessMap: tex.concreteRough,
    roughness: 0.88,
    metalness: 0.12,
  });
  const matRust = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0x8e7c6a),
    roughness: 0.72,
    metalness: 0.58,
  });
  const matDarkSteel = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0x4a5054),
    roughness: 0.62,
    metalness: 0.72,
  });
  const matContainerRed = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0x86473a),
    roughness: 0.76,
    metalness: 0.45,
  });
  const matContainerOlive = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0x5b674c),
    roughness: 0.76,
    metalness: 0.45,
  });
  const matContainerOchre = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0x947942),
    roughness: 0.76,
    metalness: 0.45,
  });

  const S = WORLD_EXPANSION;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420 * S, 420 * S), matGround);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  worldGroup.add(ground);

  // Industrial haul roads & rail-yard spurs
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x35332e, roughness: 0.95, metalness: 0.05 });
  const addRoad = (x: number, z: number, w: number, l: number, rotY = 0) => {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.5, l * S), roadMat);
    r.rotation.x = -Math.PI / 2;
    r.rotation.z = rotY;
    r.position.set(x * S, 0.03, z * S);
    r.receiveShadow = true;
    worldGroup.add(r);
  };
  addRoad(0, 0, 14, 330, 0);
  addRoad(-68, -64, 11, 160, Math.PI * 0.24);
  addRoad(68, -56, 11, 155, -Math.PI * 0.25);
  addRoad(0, 44, 190, 10, 0);

  // Stepped Industrial Perimeter (non-boxy factory walls & corner ore silos)
  addArchitecturalPerimeter(addSolidBox, matConcrete, matRust, 12, 'industrial');

  // --- LANDMARK 1: CENTRAL 3-TIER SMELTING VIADUCT & TWIN BLAST FURNACES (z = -6..18) ---
  // Walkable mid-level loading decks flanking the central arterial road
  addSolidBox(-34, 0, 6, 26, 7.5, 22, matConcrete, true);
  addSolidBox(34, 0, 6, 26, 7.5, 22, matConcrete, true);
  // Stepped access terraces up to the viaduct
  addSolidBox(-34, 0, 24, 18, 3.8, 12, matDarkSteel, true);
  addSolidBox(34, 0, 24, 18, 3.8, 12, matDarkSteel, true);
  // Overhead steel smelting bridge spanning the road (visual + upper flight deck)
  addSolidBox(0, 12.0, 6, 52, 2.2, 14, matDarkSteel, false);
  // Twin towering blast furnaces with glowing exhaust vents
  for (const fx of [-22, 22]) {
    const wfx = fx * S;
    const wfz = -14 * S;
    const furnace = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.8, 32, 14), matRust);
    furnace.position.set(wfx, 16, wfz);
    furnace.castShadow = true;
    furnace.receiveShadow = true;
    worldGroup.add(furnace);
    colliders.push({ minX: wfx - 8.4, maxX: wfx + 8.4, minZ: wfz - 8.4, maxZ: wfz + 8.4, height: 32 });

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(7.5, 0.45, 6, 18),
      new THREE.MeshBasicMaterial({ color: 0xff8a30 })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.set(wfx, 25, wfz);
    worldGroup.add(glowRing);
  }

  // --- LANDMARK 2: WEST REFINERY FOUNDRY COMPLEX (stepped roofs + slag trenches) ---
  addSolidBox(-92, 0, 56, 36, 13, 28, matRust, true);
  addSolidBox(-92, 13, 56, 20, 7, 16, matDarkSteel, true); // 2nd tier roof
  addSolidBox(-104, 0, -14, 30, 11, 44, matConcrete, true);
  addSolidBox(-72, 0, -48, 22, 7.5, 24, matDarkSteel, true);
  // Overhead pipe bridge linking West Foundry to Central Viaduct
  addSolidBox(-66, 10.5, 6, 40, 2.0, 6, matRust, false);
  for (const [sx, sz] of [[-112, 64], [-112, 46], [-112, -26], [-84, -64]]) {
    const wsx = sx * S;
    const wsz = sz * S;
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 4.0, 38, 14), matDarkSteel);
    stack.position.set(wsx, 19, wsz);
    stack.castShadow = true;
    worldGroup.add(stack);
    colliders.push({ minX: wsx - 3.8, maxX: wsx + 3.8, minZ: wsz - 3.8, maxZ: wsz + 3.8, height: 38 });
  }

  // --- LANDMARK 3: EAST PIPELINE CORRIDOR & TRANSFER TOWERS ---
  addSolidBox(94, 0, 60, 28, 10, 24, matConcrete, true);
  addSolidBox(108, 0, -8, 24, 12, 36, matRust, true);
  addSolidBox(74, 0, -56, 20, 7.0, 20, matConcrete, true);
  // Long elevated industrial pipelines running North-South along the East flank
  for (const px of [78, 84]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 118 * S, 14), matRust);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(px * S, 11.5, 4 * S);
    pipe.castShadow = true;
    worldGroup.add(pipe);
  }
  // Support pylons for pipeline
  for (const pz of [-42, 4, 48]) {
    addSolidBox(81, 0, pz, 9, 10.5, 2.6, matDarkSteel, true);
  }

  // --- LANDMARK 4: SOUTH APPROACH CHECKPOINT & SLAG COVER ---
  addSolidBox(-18, 0, 104, 12, 3.6, 3.2, matConcrete);
  addSolidBox(18, 0, 96, 12, 3.6, 3.2, matConcrete);
  addSolidBox(-52, 0, 92, 16, 5.2, 6.5, matContainerRed);
  addSolidBox(52, 0, 92, 16, 5.2, 6.5, matContainerOlive);
  addSolidBox(-14, 0, 56, 9, 3.4, 2.6, matConcrete);
  addSolidBox(16, 0, 52, 9, 3.4, 2.6, matConcrete);

  // --- LANDMARK 5: NORTH RAIL-FREIGHT CONTAINER YARD ---
  const containers: Array<[number, number, number, number, number, THREE.Material]> = [
    [-38, -88, 14, 4.8, 5.2, matContainerRed],
    [-38, -108, 14, 9.4, 5.2, matContainerOchre],
    [38, -88, 14, 4.8, 5.2, matContainerOlive],
    [40, -110, 14, 9.4, 5.2, matContainerRed],
    [-16, -74, 11, 4.6, 4.8, matContainerOchre],
    [20, -72, 11, 4.6, 4.8, matContainerOlive],
    [-68, -102, 12, 4.8, 5.0, matContainerRed],
    [68, -96, 12, 4.8, 5.0, matContainerOchre],
  ];
  for (const [cx, cz, cw, ch, cd, cmat] of containers) {
    addSolidBox(cx, 0, cz, cw, ch, cd, cmat);
  }

  // Extraction Landmarks (North Gantry Crane, West Freight Gate, East Culvert)
  addSolidBox(-20, 0, -148, 3.0, 24, 3.0, matContainerOchre);
  addSolidBox(20, 0, -148, 3.0, 24, 3.0, matContainerOchre);
  addSolidBox(0, 22.8, -148, 46, 2.6, 4.2, matContainerOchre, false);

  addSolidBox(-148, 0, -124, 4.0, 14, 7, matConcrete);
  addSolidBox(-124, 0, -124, 4.0, 14, 7, matConcrete);
  addSolidBox(-136, 13, -124, 28, 3.0, 7, matDarkSteel, false);

  addSolidBox(126, 0, -108, 3.6, 11, 18, matConcrete);
  addSolidBox(150, 0, -108, 3.6, 11, 18, matConcrete);
  addSolidBox(138, 10.6, -108, 26, 2.4, 18, matConcrete, false);

  const extractions: ExtractionZone[] = [
    { id: 'gate', name: '正規撤収ゲート', shortTag: '正', x: -136, z: -124, radius: 11.5, duration: 4.0, color: 0xf0b252, tollRate: 0.3, bonusCredits: 0, toxic: false, attractsEnemies: false },
    { id: 'drain', name: '地下排水路', shortTag: '排', x: 138, z: -108, radius: 10.5, duration: 5.5, color: 0x6ce87a, tollRate: 0, bonusCredits: 0, toxic: true, attractsEnemies: false },
    { id: 'cargo', name: '貨物搬出ヤード', shortTag: '貨', x: 0, z: -148, radius: 13.0, duration: 8.0, color: 0x62d9eb, tollRate: 0, bonusCredits: 300, toxic: false, attractsEnemies: true },
  ];
  addExtractionMarkers(worldGroup, extractions);

  const lootNodes: LootNode[] = [
    { id: 'loot_1', kind: 'scrap', spotType: 'convoy', label: '軍用スクラップ資材', x: -28, z: 112, value: 280, collected: false },
    { id: 'loot_2', kind: 'supply', spotType: 'depot', label: '野戦補給箱（弾薬・燃料・修理）', x: 28, z: 108, value: 140, collected: false },
    { id: 'loot_3', kind: 'intel', spotType: 'node', label: '作戦情報データ端末 #01', x: -64, z: 36, value: 480, collected: false },
    { id: 'loot_4', kind: 'armory', spotType: 'armory', label: '精錬所・仮設武器庫コンテナ', x: 6, z: 16, value: 420, collected: false },
    { id: 'loot_5', kind: 'fuel_pod', spotType: 'depot', label: '高圧燃料・緊急修復ポッド', x: -56, z: -26, value: 180, collected: false },
    { id: 'loot_6', kind: 'intel', spotType: 'node', label: '作戦情報データ端末 #02', x: 66, z: -24, value: 500, collected: false },
    { id: 'loot_7', kind: 'armory', spotType: 'armory', label: '西工場・希少合金パーツ庫', x: -96, z: -86, value: 460, collected: false },
    { id: 'loot_8', kind: 'scrap', spotType: 'depot', label: '密輸物資クレート', x: 96, z: -72, value: 380, collected: false },
    { id: 'loot_9', kind: 'supply', spotType: 'depot', label: '北ヤード野戦補給箱', x: 0, z: -96, value: 150, collected: false },
    { id: 'loot_10', kind: 'intel', spotType: 'node', label: '作戦情報データ端末 #03', x: -18, z: -128, value: 540, collected: false },
    { id: 'loot_11', kind: 'scrap', spotType: 'convoy', label: '高価な光学センサー部品', x: 46, z: 42, value: 320, collected: false },
    { id: 'loot_12', kind: 'scrap', spotType: 'node', label: '製錬炉制御モジュール', x: -34, z: -48, value: 360, collected: false },
    { id: 'loot_13', kind: 'armory', spotType: 'catwalk', label: '中央高架デッキ・試作兵器箱', x: -34, y: 7.5, z: 6, value: 520, collected: false },
    { id: 'loot_14', kind: 'fuel_pod', spotType: 'catwalk', label: '東高架デッキ・整備補給ポッド', x: 34, y: 7.5, z: 6, value: 240, collected: false },
    { id: 'loot_15', kind: 'scrap', spotType: 'convoy', label: '大破輸送車列の積荷', x: -64, z: 122, value: 340, collected: false },
    { id: 'loot_16', kind: 'fuel_pod', spotType: 'depot', label: '東パイプライン燃料補給所', x: 126, z: 24, value: 200, collected: false },
    { id: 'loot_17', kind: 'scrap', spotType: 'depot', label: '西搬入ヤードのレアメタル束', x: -128, z: 18, value: 390, collected: false },
    { id: 'loot_18', kind: 'supply', spotType: 'depot', label: '北東側・前線弾薬クレート', x: 64, z: -124, value: 180, collected: false },
  ];

  const wreckPositions = [
    { x: -24, z: 68, rotY: 0.7 },
    { x: 38, z: -16, rotY: -1.2 },
    { x: -46, z: -72, rotY: 2.1 },
    { x: 64, z: 66, rotY: -0.4 },
    { x: 18, z: -122, rotY: 1.5 },
    { x: -86, z: 12, rotY: 0.9 },
  ];

  return {
    mapId: 'rustbelt',
    worldGroup,
    colliders,
    extractions,
    lootNodes,
    wreckPositions,
    spareWalkerPos: { x: 60, z: 22 },
    mode: 'story',
    mapLimit,
    rustedMetalTex: tex.rustedMetalTex,
  };
}

// =========================================================================
// MAP 2: SECTOR-14 SKYWAY CANYON (MULTI-LEVEL INTERCHANGE & SKYSCRAPER RUINS)
// =========================================================================
function buildHighwayMap(
  worldGroup: THREE.Group,
  tex: SharedWorldTextures,
  colliders: AABB[],
  mapLimit: number,
  addSolidBox: BoxAdder
): WorldData {
  const matAsphalt = new THREE.MeshStandardMaterial({
    map: tex.groundColor,
    normalMap: tex.groundNormal,
    roughnessMap: tex.groundRough,
    color: new THREE.Color(0x6d7580),
    roughness: 0.94,
    metalness: 0.06,
  });
  const matTower = new THREE.MeshStandardMaterial({
    map: tex.concreteColor,
    normalMap: tex.concreteNormal,
    roughnessMap: tex.concreteRough,
    color: new THREE.Color(0x7c8691),
    roughness: 0.85,
    metalness: 0.16,
  });
  const matDeck = new THREE.MeshStandardMaterial({
    map: tex.concreteColor,
    color: new THREE.Color(0x58616b),
    roughness: 0.9,
    metalness: 0.15,
  });
  const matGirder = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0x42505e),
    roughness: 0.65,
    metalness: 0.72,
  });
  const matHazard = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0xa8843f),
    roughness: 0.7,
    metalness: 0.45,
  });

  const S = WORLD_EXPANSION;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420 * S, 420 * S), matAsphalt);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  worldGroup.add(ground);

  // Grand boulevard & cross-city arterial avenues
  const laneMat = new THREE.MeshStandardMaterial({ color: 0x2c3238, roughness: 0.95 });
  const centerAve = new THREE.Mesh(new THREE.PlaneGeometry(28 * 1.6, 340 * S), laneMat);
  centerAve.rotation.x = -Math.PI / 2;
  centerAve.position.set(0, 0.03, 0);
  centerAve.receiveShadow = true;
  worldGroup.add(centerAve);

  const crossAve = new THREE.Mesh(new THREE.PlaneGeometry(310 * S, 22 * 1.6), laneMat);
  crossAve.rotation.x = -Math.PI / 2;
  crossAve.position.set(0, 0.03, -8 * S);
  crossAve.receiveShadow = true;
  worldGroup.add(crossAve);

  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xb5a565 });
  for (let z = -140; z <= 140; z += 18) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 12.0), stripeMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(0, 0.05, z * S);
    worldGroup.add(stripe);
  }

  // Stepped Urban Skyline Perimeter (surrounding ruined high-rises)
  addArchitecturalPerimeter(addSolidBox, matTower, matGirder, 14, 'urban');

  // --- LANDMARK 1: MULTI-TIER BROKEN HIGHWAY INTERCHANGE (walkable/flyable decks!) ---
  // South elevated deck (y=8.0m) + stepped collapsed ramp (y=4.0m)
  addSolidBox(0, 0, 88, 20, 4.0, 16, matDeck, true);
  addSolidBox(0, 0, 62, 22, 8.0, 32, matDeck, true);
  // Central Grand Interchange Hub (y=11.5m) with branching East/West flyover decks (y=9.0m)!
  addSolidBox(0, 0, -6, 28, 11.5, 36, matDeck, true);
  addSolidBox(-42, 0, -6, 36, 9.0, 16, matDeck, true);
  addSolidBox(42, 0, -6, 36, 9.0, 16, matDeck, true);
  // North Express Deck (y=8.5m)
  addSolidBox(6, 0, -76, 20, 8.5, 34, matDeck, true);

  // Overhead steel highway sign gantries
  for (const gz of [32, -44, -108]) {
    addSolidBox(-18, 0, gz, 2.2, 18, 2.2, matGirder);
    addSolidBox(18, 0, gz, 2.2, 18, 2.2, matGirder);
    addSolidBox(0, 16.5, gz, 38, 2.6, 1.8, matHazard, false);
  }

  // --- LANDMARK 2: WEST & EAST STEPPED SKYSCRAPER RUINS (multi-height terraces for vertical combat) ---
  const towers: Array<[number, number, number, number, number, THREE.Material]> = [
    // West skyline canyon
    [-72, 92, 28, 16, 24, matTower],
    [-72, 92, 16, 26, 14, matGirder], // upper setback tier
    [-78, 36, 26, 22, 26, matTower],
    [-124, 54, 26, 30, 32, matGirder],
    [-124, -12, 24, 24, 34, matTower],
    [-76, -58, 28, 15, 24, matTower],
    [-118, -68, 24, 22, 26, matGirder],
    // East skyline canyon
    [72, 90, 28, 15, 24, matTower],
    [72, 90, 16, 24, 14, matGirder],
    [78, 34, 26, 24, 26, matTower],
    [124, 48, 26, 28, 32, matGirder],
    [124, -18, 24, 22, 34, matTower],
    [78, -62, 28, 16, 24, matTower],
    [120, -72, 24, 24, 26, matGirder],
  ];
  for (const [tx, tz, tw, th, td, tmat] of towers) {
    addSolidBox(tx, 0, tz, tw, th, td, tmat, true);
  }

  // Street-level convoy barriers, ruined transit buses & barricades
  addSolidBox(-32, 0, 114, 10, 3.4, 3.8, matHazard);
  addSolidBox(32, 0, 110, 10, 3.4, 3.8, matGirder);
  addSolidBox(-36, 0, 52, 5.2, 3.8, 13, matGirder);
  addSolidBox(36, 0, 56, 5.2, 3.8, 13, matHazard);
  addSolidBox(-36, 0, -48, 5.2, 3.8, 13, matHazard);
  addSolidBox(36, 0, -46, 5.2, 3.8, 13, matGirder);
  addSolidBox(-38, 0, -104, 13, 4.2, 5.0, matGirder);
  addSolidBox(42, 0, -104, 13, 4.2, 5.0, matHazard);

  // Extraction Landmarks
  addSolidBox(-150, 0, -112, 4.0, 14, 10, matTower);
  addSolidBox(-126, 0, -112, 4.0, 14, 10, matTower);
  addSolidBox(-138, 13, -112, 28, 3.0, 10, matGirder, false);

  addSolidBox(122, 0, -126, 3.8, 11, 18, matTower);
  addSolidBox(146, 0, -126, 3.8, 11, 18, matTower);
  addSolidBox(134, 10.6, -126, 26, 2.6, 18, matGirder, false);

  const extractions: ExtractionZone[] = [
    { id: 'gate', name: '西側トンネル検問所', shortTag: '検', x: -138, z: -112, radius: 11.5, duration: 4.0, color: 0xf0b252, tollRate: 0.3, bonusCredits: 0, toxic: false, attractsEnemies: false },
    { id: 'drain', name: '地下鉄換気竪坑', shortTag: '坑', x: 134, z: -126, radius: 10.5, duration: 5.5, color: 0x6ce87a, tollRate: 0, bonusCredits: 0, toxic: true, attractsEnemies: false },
    { id: 'cargo', name: '高架ヘリポート広場', shortTag: 'ヘ', x: 12, z: -148, radius: 13.0, duration: 8.0, color: 0x62d9eb, tollRate: 0, bonusCredits: 350, toxic: false, attractsEnemies: true },
  ];
  addExtractionMarkers(worldGroup, extractions);

  const lootNodes: LootNode[] = [
    { id: 'loot_1', kind: 'scrap', spotType: 'convoy', label: '輸送車列の装甲残骸', x: -32, z: 102, value: 300, collected: false },
    { id: 'loot_2', kind: 'supply', spotType: 'depot', label: '都市防衛補給箱', x: 32, z: 98, value: 150, collected: false },
    { id: 'loot_3', kind: 'intel', spotType: 'node', label: '暗号通信ブラックボックス #01', x: -46, z: 22, value: 490, collected: false },
    { id: 'loot_4', kind: 'armory', spotType: 'armory', label: '高架下・緊急武器庫コンテナ', x: 46, z: 24, value: 440, collected: false },
    { id: 'loot_5', kind: 'fuel_pod', spotType: 'depot', label: '西街区・燃料修復ポッド', x: -98, z: -8, value: 200, collected: false },
    { id: 'loot_6', kind: 'intel', spotType: 'node', label: '暗号通信ブラックボックス #02', x: 98, z: -10, value: 520, collected: false },
    { id: 'loot_7', kind: 'armory', spotType: 'armory', label: '軍用動力ユニット武器庫', x: -56, z: -98, value: 480, collected: false },
    { id: 'loot_8', kind: 'scrap', spotType: 'convoy', label: '特注武装クレート', x: 62, z: -96, value: 410, collected: false },
    { id: 'loot_9', kind: 'supply', spotType: 'depot', label: '北幹線野戦補給箱', x: -8, z: -118, value: 160, collected: false },
    { id: 'loot_10', kind: 'intel', spotType: 'node', label: '暗号通信ブラックボックス #03', x: 26, z: -126, value: 560, collected: false },
    { id: 'loot_11', kind: 'scrap', spotType: 'depot', label: '狙撃用光学ユニット', x: -96, z: 68, value: 340, collected: false },
    { id: 'loot_12', kind: 'scrap', spotType: 'depot', label: '旧首都防衛データコア', x: 96, z: 64, value: 360, collected: false },
    { id: 'loot_13', kind: 'armory', spotType: 'catwalk', label: '中央高架ハブ・特選武装庫', x: 0, y: 11.5, z: -6, value: 580, collected: false },
    { id: 'loot_14', kind: 'fuel_pod', spotType: 'catwalk', label: '南高架デッキ・推進燃料ポッド', x: 0, y: 8.0, z: 62, value: 240, collected: false },
    { id: 'loot_15', kind: 'scrap', spotType: 'catwalk', label: '北高架デッキ・回収パーツ箱', x: 6, y: 8.5, z: -76, value: 420, collected: false },
    { id: 'loot_16', kind: 'fuel_pod', spotType: 'depot', label: '東バイパス燃料整備ユニット', x: 132, z: 16, value: 210, collected: false },
    { id: 'loot_17', kind: 'scrap', spotType: 'convoy', label: '大破装甲車の残置資材', x: -128, z: 112, value: 350, collected: false },
    { id: 'loot_18', kind: 'supply', spotType: 'depot', label: '検問前・防衛弾薬クレート', x: -96, z: -122, value: 180, collected: false },
  ];

  const wreckPositions = [
    { x: -24, z: 66, rotY: 0.4 },
    { x: 28, z: -32, rotY: -0.9 },
    { x: -52, z: -72, rotY: 1.8 },
    { x: 52, z: 72, rotY: -1.4 },
    { x: -24, z: -120, rotY: 0.9 },
    { x: 88, z: -40, rotY: 1.2 },
  ];

  return {
    mapId: 'highway',
    worldGroup,
    colliders,
    extractions,
    lootNodes,
    wreckPositions,
    spareWalkerPos: { x: -46, z: -48 },
    mode: 'story',
    mapLimit,
    rustedMetalTex: tex.rustedMetalTex,
  };
}

// =========================================================================
// MAP 3: SECTOR-21 RED-DUST RADAR CITADEL (CONCENTRIC FORTRESS & CANYON MESAS)
// =========================================================================
function buildOutpostMap(
  worldGroup: THREE.Group,
  tex: SharedWorldTextures,
  colliders: AABB[],
  mapLimit: number,
  addSolidBox: BoxAdder
): WorldData {
  const matSand = new THREE.MeshStandardMaterial({
    map: tex.groundColor,
    normalMap: tex.groundNormal,
    roughnessMap: tex.groundRough,
    color: new THREE.Color(0xc48758),
    roughness: 0.95,
    metalness: 0.04,
  });
  const matSandstone = new THREE.MeshStandardMaterial({
    map: tex.concreteColor,
    normalMap: tex.concreteNormal,
    roughnessMap: tex.concreteRough,
    color: new THREE.Color(0xb3764b),
    roughness: 0.92,
    metalness: 0.06,
  });
  const matFortWall = new THREE.MeshStandardMaterial({
    map: tex.concreteColor,
    color: new THREE.Color(0x6e6051),
    roughness: 0.84,
    metalness: 0.2,
  });
  const matRadarSteel = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0x524c47),
    roughness: 0.6,
    metalness: 0.72,
  });
  const matAccent = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0x9c5534),
    roughness: 0.7,
    metalness: 0.45,
  });

  const S = WORLD_EXPANSION;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420 * S, 420 * S), matSand);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  worldGroup.add(ground);

  // Canyon Rim Perimeter (stepped sandstone cliffs & corner mesas)
  addArchitecturalPerimeter(addSolidBox, matSandstone, matFortWall, 15, 'canyon');

  // --- LANDMARK 1: CENTRAL FORTIFIED RADAR SPIRE & ELEVATED COMMAND DECK (0, -10) ---
  addSolidBox(0, 0, -10, 22, 13, 22, matFortWall, true);
  addSolidBox(0, 13, -10, 14, 4, 14, matAccent, true);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.6, 24, 12), matRadarSteel);
  mast.position.set(0, 28, -10 * S);
  mast.castShadow = true;
  worldGroup.add(mast);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(12.5, 2.6, 3.0, 18), matRadarSteel);
  dish.position.set(0, 40, -10 * S);
  dish.rotation.x = 0.42;
  dish.castShadow = true;
  worldGroup.add(dish);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 10), new THREE.MeshBasicMaterial({ color: 0xff5a28 }));
  beacon.position.set(0, 43.5, -10 * S + 2.2);
  worldGroup.add(beacon);

  // --- LANDMARK 2: CONCENTRIC CURTAIN WALLS & WALKABLE BATTLEMENTS (y=9m) ---
  // Inner fortress ring with 4 wide breach gates (N/S/E/W)
  addSolidBox(-34, 0, 36, 34, 9.0, 5.5, matFortWall);
  addSolidBox(34, 0, 36, 34, 9.0, 5.5, matFortWall);
  addSolidBox(-34, 0, -56, 34, 9.0, 5.5, matFortWall);
  addSolidBox(34, 0, -56, 34, 9.0, 5.5, matFortWall);
  addSolidBox(-54, 0, 14, 5.5, 9.0, 32, matFortWall);
  addSolidBox(-54, 0, -34, 5.5, 9.0, 32, matFortWall);
  addSolidBox(54, 0, 14, 5.5, 9.0, 32, matFortWall);
  addSolidBox(54, 0, -34, 5.5, 9.0, 32, matFortWall);

  // 4 Corner Bastion Artillery Towers (15m tall — dramatic aerial vantage points!)
  for (const [bx, bz] of [[-54, 36], [54, 36], [-54, -56], [54, -56]]) {
    addSolidBox(bx, 0, bz, 12, 15, 12, matAccent, true);
  }

  // --- LANDMARK 3: OUTER DESERT SANDSTONE MESAS & FORWARD TRENCH BUNKERS ---
  addSolidBox(-114, 0, 78, 36, 13, 28, matSandstone);
  addSolidBox(-114, 13, 78, 20, 7, 16, matSandstone);
  addSolidBox(114, 0, 72, 34, 14, 30, matSandstone);
  addSolidBox(-118, 0, -18, 28, 17, 40, matSandstone);
  addSolidBox(118, 0, -14, 28, 16, 40, matSandstone);
  addSolidBox(-92, 0, -96, 22, 9.0, 18, matSandstone);
  addSolidBox(92, 0, -96, 22, 9.0, 18, matSandstone);

  // Forward desert approach bunkers & anti-mech tank traps
  addSolidBox(-26, 0, 102, 14, 4.0, 4.2, matFortWall);
  addSolidBox(26, 0, 98, 14, 4.0, 4.2, matFortWall);
  addSolidBox(0, 0, 72, 16, 3.8, 3.6, matAccent);
  addSolidBox(-82, 0, 32, 12, 5.5, 12, matFortWall);
  addSolidBox(82, 0, 32, 12, 5.5, 12, matFortWall);

  // Extraction Landmarks
  addSolidBox(-154, 0, -96, 4.0, 14, 8, matFortWall);
  addSolidBox(-130, 0, -96, 4.0, 14, 8, matFortWall);
  addSolidBox(-142, 13, -96, 28, 2.8, 8, matRadarSteel, false);

  addSolidBox(124, 0, -118, 3.8, 11, 18, matFortWall);
  addSolidBox(148, 0, -118, 3.8, 11, 18, matFortWall);
  addSolidBox(136, 10.6, -118, 26, 2.5, 18, matRadarSteel, false);

  const extractions: ExtractionZone[] = [
    { id: 'gate', name: '西側補給ゲート', shortTag: '補', x: -142, z: -96, radius: 11.5, duration: 4.0, color: 0xf0b252, tollRate: 0.3, bonusCredits: 0, toxic: false, attractsEnemies: false },
    { id: 'drain', name: '地下冷却坑道', shortTag: '冷', x: 136, z: -118, radius: 10.5, duration: 5.5, color: 0x6ce87a, tollRate: 0, bonusCredits: 0, toxic: true, attractsEnemies: false },
    { id: 'cargo', name: '北側輸送発着パッド', shortTag: '発', x: 0, z: -148, radius: 13.5, duration: 8.0, color: 0x62d9eb, tollRate: 0, bonusCredits: 400, toxic: false, attractsEnemies: true },
  ];
  addExtractionMarkers(worldGroup, extractions);

  const lootNodes: LootNode[] = [
    { id: 'loot_1', kind: 'scrap', spotType: 'convoy', label: '砂塵埋没スクラップ', x: -42, z: 112, value: 320, collected: false },
    { id: 'loot_2', kind: 'supply', spotType: 'depot', label: '前線補給コンテナ', x: 42, z: 108, value: 160, collected: false },
    { id: 'loot_3', kind: 'intel', spotType: 'node', label: 'レーダー暗号コア #01', x: -28, z: 6, value: 540, collected: false },
    { id: 'loot_4', kind: 'armory', spotType: 'armory', label: '要塞兵器庫パーツコンテナ', x: 28, z: -30, value: 480, collected: false },
    { id: 'loot_5', kind: 'fuel_pod', spotType: 'depot', label: '西外縁・砂漠燃料ポッド', x: -84, z: -6, value: 210, collected: false },
    { id: 'loot_6', kind: 'intel', spotType: 'node', label: 'レーダー暗号コア #02', x: 28, z: 8, value: 560, collected: false },
    { id: 'loot_7', kind: 'armory', spotType: 'armory', label: '試作動力炉・武器庫', x: -78, z: -72, value: 500, collected: false },
    { id: 'loot_8', kind: 'scrap', spotType: 'depot', label: '要塞極秘装備箱', x: 78, z: -72, value: 450, collected: false },
    { id: 'loot_9', kind: 'supply', spotType: 'depot', label: '北発着場・野戦補給箱', x: 0, z: -102, value: 180, collected: false },
    { id: 'loot_10', kind: 'intel', spotType: 'node', label: 'レーダー暗号コア #03', x: 0, z: -38, value: 620, collected: false },
    { id: 'loot_11', kind: 'scrap', spotType: 'convoy', label: '高出力センサー部品', x: 84, z: 54, value: 360, collected: false },
    { id: 'loot_12', kind: 'scrap', spotType: 'convoy', label: '対空砲制御チップ', x: -84, z: 54, value: 370, collected: false },
    { id: 'loot_13', kind: 'armory', spotType: 'catwalk', label: '南西堡塁塔・重火器庫', x: -54, y: 15.0, z: 36, value: 560, collected: false },
    { id: 'loot_14', kind: 'fuel_pod', spotType: 'catwalk', label: '北東堡塁塔・整備ポッド', x: 54, y: 15.0, z: -56, value: 260, collected: false },
    { id: 'loot_15', kind: 'scrap', spotType: 'catwalk', label: '城壁胸壁・弾薬パーツ箱', x: -34, y: 9.0, z: -56, value: 410, collected: false },
    { id: 'loot_16', kind: 'fuel_pod', spotType: 'depot', label: '東外郭・燃料補給所', x: 132, z: 24, value: 220, collected: false },
    { id: 'loot_17', kind: 'scrap', spotType: 'convoy', label: '遭難輸送隊の残置資材', x: 0, z: 124, value: 340, collected: false },
    { id: 'loot_18', kind: 'supply', spotType: 'depot', label: '北西塹壕・応急補給箱', x: -118, z: -124, value: 190, collected: false },
  ];

  const wreckPositions = [
    { x: -42, z: 72, rotY: 0.6 },
    { x: 46, z: 66, rotY: -1.1 },
    { x: -32, z: -92, rotY: 2.0 },
    { x: 36, z: -94, rotY: -0.5 },
    { x: 84, z: -32, rotY: 1.4 },
    { x: -84, z: -34, rotY: -0.8 },
  ];

  return {
    mapId: 'outpost',
    worldGroup,
    colliders,
    extractions,
    lootNodes,
    wreckPositions,
    spareWalkerPos: { x: 86, z: -2 },
    mode: 'story',
    mapLimit,
    rustedMetalTex: tex.rustedMetalTex,
  };
}

// =========================================================================
// MAP 4: SECTOR-27 FROSTBASE DEPOT (CRYO SILOS, CATWALK BRIDGES & BLAST TRENCHES)
// =========================================================================
function buildFrostbaseMap(
  worldGroup: THREE.Group,
  tex: SharedWorldTextures,
  colliders: AABB[],
  mapLimit: number,
  addSolidBox: BoxAdder
): WorldData {
  const matSnow = new THREE.MeshStandardMaterial({
    map: tex.groundColor,
    normalMap: tex.groundNormal,
    roughnessMap: tex.groundRough,
    color: new THREE.Color(0xd2e0ec),
    roughness: 0.88,
    metalness: 0.05,
  });
  const matIce = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x8db5cc),
    roughness: 0.28,
    metalness: 0.22,
  });
  const matFrostConcrete = new THREE.MeshStandardMaterial({
    map: tex.concreteColor,
    normalMap: tex.concreteNormal,
    roughnessMap: tex.concreteRough,
    color: new THREE.Color(0x9fb0bd),
    roughness: 0.86,
    metalness: 0.12,
  });
  const matTankWhite = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0xc5d2db),
    roughness: 0.56,
    metalness: 0.45,
  });
  const matTankStripe = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0xc25432),
    roughness: 0.62,
    metalness: 0.42,
  });
  const matDarkIceSteel = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0x43515e),
    roughness: 0.58,
    metalness: 0.72,
  });

  const S = WORLD_EXPANSION;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420 * S, 420 * S), matSnow);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  worldGroup.add(ground);

  // Frozen ice runway & tactical supply strips
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(20 * 1.6, 330 * S), matIce);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(0, 0.03, 0);
  runway.receiveShadow = true;
  worldGroup.add(runway);

  const crossIce = new THREE.Mesh(new THREE.PlaneGeometry(290 * S, 16 * 1.6), matIce);
  crossIce.rotation.x = -Math.PI / 2;
  crossIce.position.set(0, 0.03, 10 * S);
  crossIce.receiveShadow = true;
  worldGroup.add(crossIce);

  // Glacier & Cryo-Depot Perimeter
  addArchitecturalPerimeter(addSolidBox, matFrostConcrete, matDarkIceSteel, 14, 'canyon');

  // --- LANDMARK 1: CENTRAL CRYO-PUMPING FORTRESS (walkable 2-tier roof y=9.5m / 13.5m) ---
  addSolidBox(0, 0, -14, 32, 9.5, 22, matFrostConcrete, true);
  addSolidBox(0, 9.5, -14, 18, 4.0, 12, matDarkIceSteel, true);
  const commTower = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.4, 24, 10), matDarkIceSteel);
  commTower.position.set(0, 25, -14 * S);
  commTower.castShadow = true;
  worldGroup.add(commTower);

  // --- LANDMARK 2: MASSIVE CYLINDRICAL CRYO-FUEL SILO CLUSTERS + LINKED CATWALKS ---
  const tankCoords: Array<[number, number, number]> = [
    [-68, 42, 13], [-96, 42, 13], [-68, -22, 14], [-96, -22, 14],
    [68, 42, 13], [96, 42, 13], [68, -22, 14], [96, -22, 14],
    [-64, -84, 11], [64, -84, 11],
  ];
  for (const [tx, tz, th] of tankCoords) {
    const wtx = tx * S;
    const wtz = tz * S;
    const tr = 12.2;
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(tr, tr + 0.4, th, 16), matTankWhite);
    tank.position.set(wtx, th / 2, wtz);
    tank.castShadow = true;
    tank.receiveShadow = true;
    worldGroup.add(tank);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(tr + 0.25, tr + 0.25, 2.4, 16), matTankStripe);
    band.position.set(wtx, th * 0.65, wtz);
    worldGroup.add(band);
    colliders.push({ minX: wtx - tr, maxX: wtx + tr, minZ: wtz - tr, maxZ: wtz + tr, height: th });
  }
  // Elevated transfer catwalks connecting silo clusters to central depot
  addSolidBox(-42, 9.0, -14, 36, 1.6, 7.5, matDarkIceSteel, false);
  addSolidBox(42, 9.0, -14, 36, 1.6, 7.5, matDarkIceSteel, false);
  addSolidBox(-82, 11.5, 10, 10, 1.6, 46, matDarkIceSteel, false);
  addSolidBox(82, 11.5, 10, 10, 1.6, 46, matDarkIceSteel, false);

  // --- LANDMARK 3: FROZEN BLAST-TRENCH CORRIDORS (flanking concrete berms) ---
  addSolidBox(-28, 0, 88, 7.5, 5.0, 44, matFrostConcrete);
  addSolidBox(28, 0, 88, 7.5, 5.0, 44, matFrostConcrete);
  addSolidBox(-34, 0, -68, 7.5, 5.2, 36, matFrostConcrete);
  addSolidBox(34, 0, -68, 7.5, 5.2, 36, matFrostConcrete);
  addSolidBox(-118, 0, 82, 28, 12, 22, matDarkIceSteel);
  addSolidBox(118, 0, 80, 28, 12, 22, matDarkIceSteel);

  // Warm amber depot floodlight beacons cutting through the snow fog
  const amberBulbMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  for (const [lx, lz] of [[-16, -2], [16, -2], [-16, -26], [16, -26], [-34, 88], [34, 88], [-38, -82], [38, -82]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.55, 16, 8), matDarkIceSteel);
    pole.position.set(lx * S, 8.0, lz * S);
    worldGroup.add(pole);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 8), amberBulbMat);
    bulb.position.set(lx * S, 16.4, lz * S);
    worldGroup.add(bulb);
  }

  // Extraction Landmarks
  addSolidBox(-148, 0, -118, 4.0, 14, 7, matFrostConcrete);
  addSolidBox(-124, 0, -118, 4.0, 14, 7, matFrostConcrete);
  addSolidBox(-136, 13, -118, 28, 2.8, 7, matTankStripe, false);

  addSolidBox(122, 0, -104, 3.8, 11, 18, matFrostConcrete);
  addSolidBox(146, 0, -104, 3.8, 11, 18, matFrostConcrete);
  addSolidBox(134, 10.6, -104, 26, 2.4, 18, matDarkIceSteel, false);

  addSolidBox(-18, 0, -150, 2.8, 22, 2.8, matTankStripe);
  addSolidBox(18, 0, -150, 2.8, 22, 2.8, matTankStripe);
  addSolidBox(0, 21, -150, 42, 2.6, 3.8, matTankStripe, false);

  const extractions: ExtractionZone[] = [
    { id: 'gate', name: '西側除雪検問ゲート', shortTag: '除', x: -136, z: -118, radius: 11.5, duration: 4.0, color: 0xf0b252, tollRate: 0.3, bonusCredits: 0, toxic: false, attractsEnemies: false },
    { id: 'drain', name: '地下融雪配管坑', shortTag: '融', x: 134, z: -104, radius: 10.5, duration: 5.5, color: 0x6ce87a, tollRate: 0, bonusCredits: 0, toxic: true, attractsEnemies: false },
    { id: 'cargo', name: '北側砕氷輸送ドック', shortTag: '砕', x: 0, z: -150, radius: 13.0, duration: 8.0, color: 0x62d9eb, tollRate: 0, bonusCredits: 380, toxic: false, attractsEnemies: true },
  ];
  addExtractionMarkers(worldGroup, extractions);

  const lootNodes: LootNode[] = [
    { id: 'loot_1', kind: 'scrap', spotType: 'convoy', label: '耐寒装甲スクラップ', x: -42, z: 108, value: 310, collected: false },
    { id: 'loot_2', kind: 'supply', spotType: 'depot', label: '極寒野戦補給箱（弾薬・燃料・修理）', x: 42, z: 104, value: 150, collected: false },
    { id: 'loot_3', kind: 'intel', spotType: 'node', label: '越冬備蓄データ端末 #01', x: -52, z: 12, value: 500, collected: false },
    { id: 'loot_4', kind: 'fuel_pod', spotType: 'depot', label: '高圧重油・緊急燃料ポッド', x: 32, z: 32, value: 220, collected: false },
    { id: 'loot_5', kind: 'supply', spotType: 'depot', label: '西サイロ群・野戦補給箱', x: -112, z: -4, value: 160, collected: false },
    { id: 'loot_6', kind: 'intel', spotType: 'node', label: '越冬備蓄データ端末 #02', x: 54, z: -10, value: 530, collected: false },
    { id: 'loot_7', kind: 'armory', spotType: 'armory', label: '低温超電導コア武器庫', x: -84, z: -98, value: 490, collected: false },
    { id: 'loot_8', kind: 'armory', spotType: 'armory', label: '砕氷用装甲パーツ武器庫', x: 84, z: -98, value: 470, collected: false },
    { id: 'loot_9', kind: 'supply', spotType: 'depot', label: '北ドック前・補給箱', x: 0, z: -112, value: 160, collected: false },
    { id: 'loot_10', kind: 'intel', spotType: 'node', label: '越冬備蓄データ端末 #03', x: -18, z: -128, value: 580, collected: false },
    { id: 'loot_11', kind: 'scrap', spotType: 'convoy', label: '熱源探知センサー部品', x: 48, z: 54, value: 340, collected: false },
    { id: 'loot_12', kind: 'scrap', spotType: 'node', label: '凍結防壁制御盤', x: -48, z: -46, value: 360, collected: false },
    { id: 'loot_13', kind: 'armory', spotType: 'catwalk', label: '中央ポンプ棟屋上・特選装備庫', x: 0, y: 13.5, z: -14, value: 570, collected: false },
    { id: 'loot_14', kind: 'fuel_pod', spotType: 'catwalk', label: '西燃料サイロ屋上・推進ポッド', x: -68, y: 13.0, z: 42, value: 250, collected: false },
    { id: 'loot_15', kind: 'scrap', spotType: 'catwalk', label: '東燃料サイロ屋上・希少資材', x: 68, y: 14.0, z: -22, value: 430, collected: false },
    { id: 'loot_16', kind: 'fuel_pod', spotType: 'depot', label: '東外縁・燃料整備ステーション', x: 132, z: 22, value: 210, collected: false },
    { id: 'loot_17', kind: 'scrap', spotType: 'convoy', label: '雪原遭難コンボイの積荷', x: -118, z: 122, value: 350, collected: false },
    { id: 'loot_18', kind: 'supply', spotType: 'depot', label: '融雪坑前・野戦補給箱', x: 108, z: -124, value: 180, collected: false },
  ];

  const wreckPositions = [
    { x: -20, z: 46, rotY: 0.5 },
    { x: 26, z: -46, rotY: -1.3 },
    { x: -54, z: -64, rotY: 1.9 },
    { x: 56, z: 76, rotY: -0.6 },
    { x: 20, z: -124, rotY: 1.1 },
    { x: -108, z: 22, rotY: 0.8 },
  ];

  return {
    mapId: 'frostbase',
    worldGroup,
    colliders,
    extractions,
    lootNodes,
    wreckPositions,
    spareWalkerPos: { x: -58, z: 18 },
    mode: 'story',
    mapLimit,
    rustedMetalTex: tex.rustedMetalTex,
  };
}

// =========================================================================
// MAP 5: SECTOR-33 SUBTERRANEAN REACTOR RUINS (MULTI-GALLERY POWER CAVERN)
// =========================================================================
function buildReactorMap(
  worldGroup: THREE.Group,
  tex: SharedWorldTextures,
  colliders: AABB[],
  mapLimit: number,
  addSolidBox: BoxAdder
): WorldData {
  const matFloor = new THREE.MeshStandardMaterial({
    map: tex.groundColor,
    normalMap: tex.groundNormal,
    roughnessMap: tex.groundRough,
    color: new THREE.Color(0x525e67),
    roughness: 0.85,
    metalness: 0.22,
  });
  const matBulkhead = new THREE.MeshStandardMaterial({
    map: tex.concreteColor,
    normalMap: tex.concreteNormal,
    roughnessMap: tex.concreteRough,
    color: new THREE.Color(0x525d68),
    roughness: 0.82,
    metalness: 0.28,
  });
  const matCatwalk = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0x5a6b78),
    roughness: 0.58,
    metalness: 0.68,
  });
  const matHazard = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0xb88d3a),
    roughness: 0.65,
    metalness: 0.45,
  });
  const matReactorGlow = new THREE.MeshBasicMaterial({ color: 0x4af4ff });
  const matCoolantGlow = new THREE.MeshBasicMaterial({ color: 0x38e2a8 });

  const S = WORLD_EXPANSION;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420 * S, 420 * S), matFloor);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  worldGroup.add(ground);

  // Recessed glowing coolant channels radiating across the cavern floor
  const spineChannel = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 330 * S), matReactorGlow);
  spineChannel.rotation.x = -Math.PI / 2;
  spineChannel.position.set(0, 0.04, 0);
  worldGroup.add(spineChannel);

  const crossChannel = new THREE.Mesh(new THREE.PlaneGeometry(280 * S, 4.5), matCoolantGlow);
  crossChannel.rotation.x = -Math.PI / 2;
  crossChannel.position.set(0, 0.04, -10 * S);
  worldGroup.add(crossChannel);

  // Tiered Cavern Perimeter (28m tall stepped concrete ribs)
  addArchitecturalPerimeter(addSolidBox, matBulkhead, matCatwalk, 28, 'cavern');

  // Overhead Subterranean Ceiling Trusses (high up at y = 42m — zero camera clipping!)
  for (let z = -140; z <= 140; z += 40) {
    addSolidBox(0, 42, z, 360, 2.8, 5.2, matCatwalk, false);
  }
  for (const x of [-96, 0, 96]) {
    addSolidBox(x, 44.5, 0, 5.5, 2.4, 360, matBulkhead, false);
  }

  // --- LANDMARK 1: CENTRAL FUSION REACTOR CORE & 3-LEVEL GALLERY at (0, -10) ---
  const coreZ = -10 * S;
  const coreMesh = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 15.5, 36, 18), matCatwalk);
  coreMesh.position.set(0, 18, coreZ);
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  worldGroup.add(coreMesh);
  colliders.push({ minX: -15.0, maxX: 15.0, minZ: coreZ - 15.0, maxZ: coreZ + 15.0, height: 36 });

  for (const ry of [5.0, 12.0, 19.0, 26.0, 32.0]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(15.8, 0.7, 8, 28), matReactorGlow);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, ry, coreZ);
    worldGroup.add(ring);
  }
  const coreLight = new THREE.PointLight(0x52f4ff, 220, 160, 1.2);
  coreLight.position.set(0, 18, coreZ);
  worldGroup.add(coreLight);

  // 6 Surrounding Glowing Coolant Columns
  for (const [px, pz] of [[-32, 18], [32, 18], [-32, -38], [32, -38], [-82, -10], [82, -10]]) {
    const wpx = px * S;
    const wpz = pz * S;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.4, 36, 12), matBulkhead);
    pillar.position.set(wpx, 18, wpz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    worldGroup.add(pillar);
    colliders.push({ minX: wpx - 5.1, maxX: wpx + 5.1, minZ: wpz - 5.1, maxZ: wpz + 5.1, height: 36 });

    const glowCol = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 1.9, 12), matCoolantGlow);
    glowCol.position.set(wpx, 8.0, wpz);
    worldGroup.add(glowCol);

    const glowTop = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 1.9, 12), matReactorGlow);
    glowTop.position.set(wpx, 18.0, wpz);
    worldGroup.add(glowTop);

    const pLight = new THREE.PointLight(0x42e8b0, 92, 90, 1.3);
    pLight.position.set(wpx, 13, wpz);
    worldGroup.add(pLight);
  }

  // --- LANDMARK 2: MASSIVE BLAST BULKHEAD CHAMBERS (North & South Chokepoints) ---
  addSolidBox(-58, 0, 62, 62, 15, 6.0, matBulkhead);
  addSolidBox(58, 0, 62, 62, 15, 6.0, matBulkhead);
  addSolidBox(0, 14.0, 62, 56, 3.2, 6.0, matHazard, false);

  addSolidBox(-58, 0, -78, 62, 15, 6.0, matBulkhead);
  addSolidBox(58, 0, -78, 62, 15, 6.0, matBulkhead);
  addSolidBox(0, 14.0, -78, 56, 3.2, 6.0, matHazard, false);

  // --- LANDMARK 3: TWO-TIER ELEVATED STEEL CATWALK GALLERIES (walkable/flyable!) ---
  // Lower catwalks (y=8.0m) + Upper outer control decks (y=13.5m)
  addSolidBox(-66, 0, -8, 16, 8.0, 66, matCatwalk, true);
  addSolidBox(66, 0, -8, 16, 8.0, 66, matCatwalk, true);
  addSolidBox(-118, 0, 32, 24, 13.5, 30, matBulkhead, true);
  addSolidBox(-118, 0, -48, 24, 13.5, 30, matBulkhead, true);
  addSolidBox(118, 0, 32, 24, 13.5, 30, matBulkhead, true);
  addSolidBox(118, 0, -48, 24, 13.5, 30, matBulkhead, true);
  // Overhead maintenance bridges linking catwalks to outer transformer blocks
  addSolidBox(-94, 11.5, 32, 34, 1.8, 8, matCatwalk, false);
  addSolidBox(94, 11.5, 32, 34, 1.8, 8, matCatwalk, false);
  addSolidBox(-94, 11.5, -48, 34, 1.8, 8, matCatwalk, false);
  addSolidBox(94, 11.5, -48, 34, 1.8, 8, matCatwalk, false);

  // Tactical Low Blast Barriers
  addSolidBox(-18, 0, 102, 12, 3.6, 3.0, matHazard);
  addSolidBox(18, 0, 98, 12, 3.6, 3.0, matHazard);
  addSolidBox(-42, 0, -10, 5.2, 4.0, 16, matCatwalk);
  addSolidBox(42, 0, -10, 5.2, 4.0, 16, matCatwalk);
  addSolidBox(-20, 0, -106, 12, 3.6, 3.0, matHazard);
  addSolidBox(20, 0, -106, 12, 3.6, 3.0, matHazard);

  // Warm industrial work-lights across approach, flanks, and rear chambers for crisp readability
  for (const [lx, lz] of [[0, 124], [0, 74], [-92, 40], [92, 40], [-92, -36], [92, -36], [0, -110]]) {
    const wl = new THREE.PointLight(0xffca84, 110, 110, 1.25);
    wl.position.set(lx * S, 16.5, lz * S);
    worldGroup.add(wl);
  }

  // Extraction Landmarks
  addSolidBox(-148, 0, -122, 4.0, 15, 10, matBulkhead);
  addSolidBox(-124, 0, -122, 4.0, 15, 10, matBulkhead);
  addSolidBox(-136, 14, -122, 28, 3.0, 10, matHazard, false);

  addSolidBox(126, 0, -110, 3.8, 11, 18, matBulkhead);
  addSolidBox(150, 0, -110, 3.8, 11, 18, matBulkhead);
  addSolidBox(138, 10.6, -110, 26, 2.6, 18, matCatwalk, false);

  const extractions: ExtractionZone[] = [
    { id: 'gate', name: '西側搬入用大型エレベーター', shortTag: '昇', x: -136, z: -122, radius: 11.5, duration: 4.0, color: 0xf0b252, tollRate: 0.3, bonusCredits: 0, toxic: false, attractsEnemies: false },
    { id: 'drain', name: '東側放射性冷却排水管', shortTag: '冷', x: 138, z: -110, radius: 10.5, duration: 5.5, color: 0x6ce87a, tollRate: 0, bonusCredits: 0, toxic: true, attractsEnemies: false },
    { id: 'cargo', name: '北側緊急排気シャフト', shortTag: '排', x: 0, z: -148, radius: 13.0, duration: 8.0, color: 0x62d9eb, tollRate: 0, bonusCredits: 450, toxic: false, attractsEnemies: true },
  ];
  addExtractionMarkers(worldGroup, extractions);

  const lootNodes: LootNode[] = [
    { id: 'loot_1', kind: 'scrap', spotType: 'convoy', label: '遮蔽鉛装甲プレート', x: -38, z: 112, value: 340, collected: false },
    { id: 'loot_2', kind: 'supply', spotType: 'depot', label: '地下区画補給箱（弾薬・燃料・修理）', x: 38, z: 108, value: 160, collected: false },
    { id: 'loot_3', kind: 'intel', spotType: 'node', label: '炉心制御記録端末 #01', x: -46, z: 36, value: 560, collected: false },
    { id: 'loot_4', kind: 'armory', spotType: 'armory', label: '冷却ポンプ区画・保安武器庫', x: 46, z: 36, value: 500, collected: false },
    { id: 'loot_5', kind: 'fuel_pod', spotType: 'depot', label: '西側冷却区画・高圧燃料ポッド', x: -96, z: -10, value: 220, collected: false },
    { id: 'loot_6', kind: 'intel', spotType: 'node', label: '炉心制御記録端末 #02', x: 96, z: -10, value: 580, collected: false },
    { id: 'loot_7', kind: 'armory', spotType: 'armory', label: '高出力エネルギーコンデンサ庫', x: -64, z: -102, value: 520, collected: false },
    { id: 'loot_8', kind: 'scrap', spotType: 'depot', label: '試作冷却制御コア', x: 64, z: -102, value: 460, collected: false },
    { id: 'loot_9', kind: 'supply', spotType: 'depot', label: '北シャフト前・補給箱', x: 0, z: -118, value: 180, collected: false },
    { id: 'loot_10', kind: 'intel', spotType: 'node', label: '炉心制御記録端末 #03', x: -22, z: -130, value: 640, collected: false },
    { id: 'loot_11', kind: 'scrap', spotType: 'node', label: '精密放射線センサー群', x: 26, z: -48, value: 390, collected: false },
    { id: 'loot_12', kind: 'scrap', spotType: 'node', label: '重隔壁油圧シリンダー', x: -26, z: -48, value: 370, collected: false },
    { id: 'loot_13', kind: 'armory', spotType: 'catwalk', label: '西キャットウォーク・試作兵器箱', x: -66, y: 8.0, z: -8, value: 600, collected: false },
    { id: 'loot_14', kind: 'fuel_pod', spotType: 'catwalk', label: '東キャットウォーク・推進燃料ポッド', x: 66, y: 8.0, z: -8, value: 260, collected: false },
    { id: 'loot_15', kind: 'scrap', spotType: 'catwalk', label: '北西上層制御デッキ・希少コア', x: -118, y: 13.5, z: -48, value: 490, collected: false },
    { id: 'loot_16', kind: 'fuel_pod', spotType: 'depot', label: '南東隔壁・緊急整備ポッド', x: 112, z: 92, value: 220, collected: false },
    { id: 'loot_17', kind: 'scrap', spotType: 'convoy', label: '放置運搬台車の重金属資材', x: -104, z: 98, value: 360, collected: false },
    { id: 'loot_18', kind: 'supply', spotType: 'depot', label: '東排水管前・野戦補給箱', x: 108, z: -124, value: 190, collected: false },
  ];

  const wreckPositions = [
    { x: -24, z: 42, rotY: 0.8 },
    { x: 24, z: 40, rotY: -0.7 },
    { x: -48, z: -56, rotY: 2.2 },
    { x: 48, z: -56, rotY: -1.5 },
    { x: 14, z: -126, rotY: 0.4 },
    { x: -94, z: 54, rotY: 1.1 },
  ];

  return {
    mapId: 'reactor',
    worldGroup,
    colliders,
    extractions,
    lootNodes,
    wreckPositions,
    spareWalkerPos: { x: 84, z: 24 },
    mode: 'story',
    mapLimit,
    rustedMetalTex: tex.rustedMetalTex,
  };
}

// =========================================================================
// MAP 6: SECTOR-40 COASTAL SCRAPYARD (3 BEACHED SHIP HULKS, PIERS & CONTAINER LABYRINTH)
// =========================================================================
function buildScrapyardMap(
  worldGroup: THREE.Group,
  tex: SharedWorldTextures,
  colliders: AABB[],
  mapLimit: number,
  addSolidBox: BoxAdder
): WorldData {
  const matMudflat = new THREE.MeshStandardMaterial({
    map: tex.groundColor,
    normalMap: tex.groundNormal,
    roughnessMap: tex.groundRough,
    color: new THREE.Color(0x787b71),
    roughness: 0.84,
    metalness: 0.1,
  });
  const matWater = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x3b636e),
    roughness: 0.14,
    metalness: 0.35,
    transparent: true,
    opacity: 0.78,
  });
  const matSeawall = new THREE.MeshStandardMaterial({
    map: tex.concreteColor,
    normalMap: tex.concreteNormal,
    roughnessMap: tex.concreteRough,
    color: new THREE.Color(0x808787),
    roughness: 0.9,
    metalness: 0.08,
  });
  const matHullRust = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0x824835),
    roughness: 0.74,
    metalness: 0.56,
  });
  const matHullDark = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0x474e52),
    roughness: 0.64,
    metalness: 0.68,
  });
  const matCraneOchre = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0xb07c36),
    roughness: 0.68,
    metalness: 0.5,
  });
  const matContBlue = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0x3d5d73),
    roughness: 0.72,
    metalness: 0.45,
  });
  const matContRed = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0x8a4538),
    roughness: 0.74,
    metalness: 0.44,
  });
  const matContOlive = new THREE.MeshStandardMaterial({
    map: tex.rustedMetalTex,
    color: new THREE.Color(0x57674d),
    roughness: 0.74,
    metalness: 0.44,
  });

  const S = WORLD_EXPANSION;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420 * S, 420 * S), matMudflat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  worldGroup.add(ground);

  // Shallow Coastal Tidal Basins & Channels (walkable reflective water)
  const eastPool = new THREE.Mesh(new THREE.PlaneGeometry(130 * S, 190 * S), matWater);
  eastPool.rotation.x = -Math.PI / 2;
  eastPool.position.set(100 * S, 0.06, -12 * S);
  eastPool.receiveShadow = true;
  worldGroup.add(eastPool);

  const swPool = new THREE.Mesh(new THREE.PlaneGeometry(110 * S, 110 * S), matWater);
  swPool.rotation.x = -Math.PI / 2;
  swPool.position.set(-108 * S, 0.06, 102 * S);
  swPool.receiveShadow = true;
  worldGroup.add(swPool);

  // Concrete Drydock Slipway Spine & Finger Piers
  const slipway = new THREE.Mesh(new THREE.PlaneGeometry(20 * 1.6, 330 * S), matSeawall);
  slipway.rotation.x = -Math.PI / 2;
  slipway.position.set(6 * S, 0.03, 0);
  slipway.receiveShadow = true;
  worldGroup.add(slipway);

  // Stepped Seawall Breakwaters & Harbor Perimeter
  addArchitecturalPerimeter(addSolidBox, matSeawall, matHullDark, 12, 'industrial');

  // --- LANDMARK 1: 3 MASSIVE BEACHED FREIGHTER HULKS (walkable multi-tier decks!) ---
  // Ship Hulk #1 (Central-West Bow Section)
  addSolidBox(-26, 0, 12, 18, 9.5, 48, matHullRust, true);
  addSolidBox(-26, 9.5, -2, 13, 7.0, 14, matHullDark, true);
  const funnel1 = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.8, 12, 12), matCraneOchre);
  funnel1.position.set(-26 * S, 17, 16 * S);
  funnel1.rotation.z = 0.16;
  funnel1.castShadow = true;
  worldGroup.add(funnel1);

  // Ship Hulk #2 (East-North Stern Section)
  addSolidBox(48, 0, -42, 18, 8.8, 44, matHullDark, true);
  addSolidBox(48, 8.8, -54, 13, 6.2, 12, matHullRust, true);
  const funnel2 = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.6, 11, 12), matHullRust);
  funnel2.position.set(48 * S, 15, -32 * S);
  funnel2.rotation.z = -0.18;
  funnel2.castShadow = true;
  worldGroup.add(funnel2);

  // Ship Hulk #3 (Far East Tidal Wreck — sniper / ambush vantage!)
  addSolidBox(112, 0, 34, 16, 8.0, 42, matHullRust, true);
  addSolidBox(112, 8.0, 22, 11, 5.5, 11, matHullDark, true);

  // Towering Shipyard Gantry Cranes spanning the slipway
  for (const cz of [54, -148]) {
    const span = cz > 0 ? 78 : 44;
    const legX = span * 0.45;
    addSolidBox(-legX, 0, cz, 3.0, 25, 3.0, matCraneOchre);
    addSolidBox(legX, 0, cz, 3.0, 25, 3.0, matCraneOchre);
    addSolidBox(0, 23.8, cz, span, 2.8, 4.2, matCraneOchre, false);
  }

  // --- LANDMARK 2: WEST SHIPPING CONTAINER LABYRINTH & EAST MOORING YARD ---
  const containerMaze: Array<[number, number, number, number, number, THREE.Material]> = [
    [-86, 40, 14, 4.8, 5.2, matContRed],
    [-112, 40, 14, 9.6, 5.2, matContBlue],
    [-96, 16, 5.2, 4.8, 16, matCraneOchre],
    [-124, 10, 5.2, 9.6, 16, matContOlive],
    [-76, -8, 5.2, 4.8, 15, matContBlue],
    [-108, -22, 16, 9.6, 5.2, matContRed],
    [-86, -44, 14, 4.8, 5.2, matContOlive],
    [-120, -56, 14, 9.6, 5.2, matCraneOchre],
    [-76, -68, 13, 4.8, 5.2, matContBlue],
    // North-East Container Pier
    [88, -42, 14, 4.8, 5.2, matContRed],
    [114, -42, 14, 9.6, 5.2, matContBlue],
    [98, -68, 16, 4.8, 5.2, matCraneOchre],
    [120, -82, 13, 4.8, 5.2, matContOlive],
    // South-East Mooring Containers
    [72, 74, 14, 4.8, 5.2, matContBlue],
    [96, 68, 14, 9.6, 5.2, matContRed],
  ];
  for (const [cx, cz, cw, ch, cd, cmat] of containerMaze) {
    addSolidBox(cx, 0, cz, cw, ch, cd, cmat);
  }

  // South Breakwater Approach Cover Blocks
  addSolidBox(-28, 0, 100, 13, 3.6, 3.8, matSeawall);
  addSolidBox(28, 0, 96, 13, 3.6, 3.8, matSeawall);
  addSolidBox(4, 0, 68, 12, 3.4, 3.2, matHullRust);

  // Extraction Landmarks
  addSolidBox(-150, 0, -116, 4.0, 13, 8, matSeawall);
  addSolidBox(-126, 0, -116, 4.0, 13, 8, matSeawall);
  addSolidBox(-138, 12, -116, 28, 2.8, 8, matHullDark, false);

  addSolidBox(124, 0, -114, 3.8, 11, 18, matSeawall);
  addSolidBox(148, 0, -114, 3.8, 11, 18, matSeawall);
  addSolidBox(136, 10.6, -114, 26, 2.4, 18, matHullRust, false);

  const extractions: ExtractionZone[] = [
    { id: 'gate', name: '西側防波堤ゲート', shortTag: '防', x: -138, z: -116, radius: 11.5, duration: 4.0, color: 0xf0b252, tollRate: 0.3, bonusCredits: 0, toxic: false, attractsEnemies: false },
    { id: 'drain', name: '東側廃油貯留ドック', shortTag: '油', x: 136, z: -114, radius: 10.5, duration: 5.5, color: 0x6ce87a, tollRate: 0, bonusCredits: 0, toxic: true, attractsEnemies: false },
    { id: 'cargo', name: '北側解体船積み埠頭', shortTag: '埠', x: 8, z: -148, radius: 13.0, duration: 8.0, color: 0x62d9eb, tollRate: 0, bonusCredits: 360, toxic: false, attractsEnemies: true },
  ];
  addExtractionMarkers(worldGroup, extractions);

  const lootNodes: LootNode[] = [
    { id: 'loot_1', kind: 'scrap', spotType: 'convoy', label: '解体輸送船の重鋼材', x: -38, z: 110, value: 300, collected: false },
    { id: 'loot_2', kind: 'supply', spotType: 'depot', label: '港湾野戦補給箱（弾薬・燃料・修理）', x: 38, z: 106, value: 150, collected: false },
    { id: 'loot_3', kind: 'intel', spotType: 'node', label: '密輸船航海ログ端末 #01', x: -56, z: 24, value: 490, collected: false },
    { id: 'loot_4', kind: 'armory', spotType: 'armory', label: '船渠・密輸武装コンテナ庫', x: 10, z: 10, value: 460, collected: false },
    { id: 'loot_5', kind: 'fuel_pod', spotType: 'depot', label: '西コンテナ迷路・重油燃料ポッド', x: -94, z: -12, value: 210, collected: false },
    { id: 'loot_6', kind: 'intel', spotType: 'node', label: '密輸船航海ログ端末 #02', x: 86, z: -4, value: 520, collected: false },
    { id: 'loot_7', kind: 'armory', spotType: 'armory', label: '解体クレーン駆動兵器庫', x: -64, z: -96, value: 480, collected: false },
    { id: 'loot_8', kind: 'scrap', spotType: 'depot', label: '耐塩装甲コンテナ資材', x: 84, z: -98, value: 410, collected: false },
    { id: 'loot_9', kind: 'supply', spotType: 'depot', label: '北埠頭前・野戦補給箱', x: 4, z: -112, value: 160, collected: false },
    { id: 'loot_10', kind: 'intel', spotType: 'node', label: '密輸船航海ログ端末 #03', x: -18, z: -126, value: 560, collected: false },
    { id: 'loot_11', kind: 'scrap', spotType: 'convoy', label: '艦載ソナー・光学部品', x: 56, z: 36, value: 350, collected: false },
    { id: 'loot_12', kind: 'scrap', spotType: 'convoy', label: '座礁船の防錆装甲板', x: 84, z: 38, value: 380, collected: false },
    { id: 'loot_13', kind: 'armory', spotType: 'catwalk', label: '第一座礁船甲板・特選武器庫', x: -26, y: 9.5, z: 26, value: 560, collected: false },
    { id: 'loot_14', kind: 'fuel_pod', spotType: 'catwalk', label: '第二座礁船甲板・艦載燃料ポッド', x: 48, y: 8.8, z: -26, value: 250, collected: false },
    { id: 'loot_15', kind: 'scrap', spotType: 'catwalk', label: '東干潟座礁船・密輸パーツ箱', x: 112, y: 8.0, z: 46, value: 440, collected: false },
    { id: 'loot_16', kind: 'fuel_pod', spotType: 'depot', label: '南東桟橋・船舶燃料補給所', x: 112, z: 96, value: 210, collected: false },
    { id: 'loot_17', kind: 'scrap', spotType: 'convoy', label: '干潟沈没コンテナの換金資材', x: -116, z: 86, value: 360, collected: false },
    { id: 'loot_18', kind: 'supply', spotType: 'depot', label: '防波堤前・緊急補給箱', x: -112, z: -118, value: 180, collected: false },
  ];

  const wreckPositions = [
    { x: 20, z: 48, rotY: 0.6 },
    { x: -52, z: -46, rotY: -1.1 },
    { x: 64, z: 82, rotY: 1.7 },
    { x: -32, z: -102, rotY: -0.4 },
    { x: 30, z: -118, rotY: 1.3 },
    { x: 104, z: -10, rotY: -0.8 },
  ];

  return {
    mapId: 'scrapyard',
    worldGroup,
    colliders,
    extractions,
    lootNodes,
    wreckPositions,
    spareWalkerPos: { x: 74, z: 44 },
    mode: 'story',
    mapLimit,
    rustedMetalTex: tex.rustedMetalTex,
  };
}

export function resolveCircleAABB(
  x: number,
  z: number,
  radius: number,
  colliders: AABB[],
  mapLimit: number
): { x: number; z: number } {
  let rx = Math.max(-mapLimit + radius, Math.min(mapLimit - radius, x));
  let rz = Math.max(-mapLimit + radius, Math.min(mapLimit - radius, z));

  for (let pass = 0; pass < 2; pass++) {
    for (const box of colliders) {
      const closestX = Math.max(box.minX, Math.min(rx, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(rz, box.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          rx += (dx / dist) * push;
          rz += (dz / dist) * push;
        } else {
          const penLeft = Math.abs(rx - box.minX);
          const penRight = Math.abs(box.maxX - rx);
          const penTop = Math.abs(rz - box.minZ);
          const penBot = Math.abs(box.maxZ - rz);
          const minPen = Math.min(penLeft, penRight, penTop, penBot);
          if (minPen === penLeft) rx = box.minX - radius;
          else if (minPen === penRight) rx = box.maxX + radius;
          else if (minPen === penTop) rz = box.minZ - radius;
          else rz = box.maxZ + radius;
        }
      }
    }
  }
  return { x: rx, z: rz };
}

export function segmentHitsCollider(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  colliders: AABB[],
  maxHeight = 2.6
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  for (const box of colliders) {
    if (box.height < maxHeight * 0.5) continue;
    let tmin = 0;
    let tmax = 1;
    if (Math.abs(dx) < 1e-6) {
      if (ax < box.minX || ax > box.maxX) continue;
    } else {
      let t1 = (box.minX - ax) / dx;
      let t2 = (box.maxX - ax) / dx;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (Math.abs(dz) < 1e-6) {
      if (az < box.minZ || az > box.maxZ) continue;
    } else {
      let t1 = (box.minZ - az) / dz;
      let t2 = (box.maxZ - az) / dz;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (tmin <= tmax && tmax >= 0 && tmin <= 1) return true;
  }
  return false;
}

export function segmentColliderHitT(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  colliders: AABB[]
): number | null {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  let bestT: number | null = null;
  for (const box of colliders) {
    let tmin = 0;
    let tmax = bestT !== null ? bestT : 1;

    if (Math.abs(dy) < 1e-6) {
      if (ay < 0 || ay > box.height) continue;
    } else {
      let t1 = (0 - ay) / dy;
      let t2 = (box.height - ay) / dy;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(dx) < 1e-6) {
      if (ax < box.minX || ax > box.maxX) continue;
    } else {
      let t1 = (box.minX - ax) / dx;
      let t2 = (box.maxX - ax) / dx;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(dz) < 1e-6) {
      if (az < box.minZ || az > box.maxZ) continue;
    } else {
      let t1 = (box.minZ - az) / dz;
      let t2 = (box.maxZ - az) / dz;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (tmin <= tmax && tmax >= 0 && tmin <= 1) {
      const hitT = Math.max(0, tmin);
      if (bestT === null || hitT < bestT) bestT = hitT;
    }
  }
  return bestT;
}

