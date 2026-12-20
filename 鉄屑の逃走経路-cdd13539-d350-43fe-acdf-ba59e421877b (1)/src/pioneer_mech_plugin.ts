import * as THREE from 'three';
import { BattlePluginContext } from './battle_plugin.js';
import { WalkerRig } from './entities.js';
import {
  createBeveledPlate,
  createHydraulicPiston,
  createMechMaterialPalette,
  createSensorOptic,
} from './mech_visuals.js';
import { CompassTargetItem, WorldMarkerItem } from './hud.js';
import { debugLog } from './debug_logger.js';

export type PioneerToolMode = 'pioneer' | 'combat';

export type SubterraneanPocketKind =
  | 'iron_pocket'
  | 'ice_pocket'
  | 'crystal_pocket'
  | 'biomass_pocket';

export interface PioneerHostCallbacks {
  getUpgradeLevel: (id: 'mining_laser' | 'env_shield' | 'cargo_bay' | 'frontier_thruster') => number;
  addResources: (
    delta: { iron?: number; ice?: number; crystal?: number },
    credits?: number
  ) => { iron: number; ice: number; crystal: number };
  boostTerraforming: (delta: { atmosphere?: number; hydrosphere?: number; biosphere?: number }) => void;
  damageNearbyResourceNodes: (
    ctx: BattlePluginContext,
    x: number,
    z: number,
    radius: number,
    damage: number
  ) => boolean;
  isBuildOrModalOpen: () => boolean;
  getBasePadPos: () => { x: number; y: number; z: number };
  onDirty: () => void;
}

interface SubterraneanOrePocket {
  id: string;
  kind: SubterraneanPocketKind;
  label: string;
  x: number;
  z: number;
  depth: number; // negative Y, e.g. -1.2 .. -3.4
  hp: number;
  maxHp: number;
  harvested: boolean;
  respawnTimer: number;
  scanRevealTimer: number;
  colorHex: number;
  clusterMesh: THREE.Group;
  beaconGroup: THREE.Group;
}

interface DrillDebrisParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
  active: boolean;
}

interface MagneticOreChunk {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  resource: 'iron' | 'ice' | 'crystal' | 'biomass';
  amount: number;
  credits: number;
}

// ============================================================================
// ISOLATED PROCEDURAL WEBAUDIO SYNTH FOR PIONEER MECH (TERRAFORMING-ONLY)
// ============================================================================

class PioneerAudioSynth {
  private ctx: AudioContext | null = null;
  private dest: AudioNode | null = null;

  private drillMasterGain: GainNode | null = null;
  private drillOsc: OscillatorNode | null = null;
  private drillLfo: OscillatorNode | null = null;
  private drillLfoGain: GainNode | null = null;
  private drillNoiseGain: GainNode | null = null;
  private drillNoiseFilter: BiquadFilterNode | null = null;
  private drillNoiseSrc: AudioBufferSourceNode | null = null;

  private sprayGain: GainNode | null = null;
  private spraySrc: AudioBufferSourceNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private crackleTimer = 0;
  private pickupCombo = 0;
  private pickupComboReset = 0;

  private ensureInit(bCtx: BattlePluginContext): boolean {
    const audioCtx = bCtx.getAudioContext?.() ?? null;
    const audioDest = bCtx.getAudioDestination?.() ?? null;
    if (!audioCtx || !audioDest || audioCtx.state === 'suspended') return false;
    if (this.ctx === audioCtx && this.drillMasterGain) return true;

    this.stopAll();
    this.ctx = audioCtx;
    this.dest = audioDest;

    // Shared 2-second white noise buffer for grinding/spraying/crackle
    const sr = audioCtx.sampleRate;
    const len = sr * 2;
    const buf = audioCtx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;

    // 1. Continuous Rotary Drill Chain
    const master = audioCtx.createGain();
    master.gain.value = 0.0001;
    master.connect(audioDest);

    const osc = audioCtx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 54;
    const oscFilter = audioCtx.createBiquadFilter();
    oscFilter.type = 'lowpass';
    oscFilter.frequency.value = 260;

    const lfo = audioCtx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 8.5;
    const lfoGain = audioCtx.createGain();
    lfoGain.gain.value = 14;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    const oscGain = audioCtx.createGain();
    oscGain.gain.value = 0.24;
    osc.connect(oscFilter);
    oscFilter.connect(oscGain);
    oscGain.connect(master);

    const nSrc = audioCtx.createBufferSource();
    nSrc.buffer = buf;
    nSrc.loop = true;
    const nFilter = audioCtx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.value = 340;
    nFilter.Q.value = 2.0;
    const nGain = audioCtx.createGain();
    nGain.gain.value = 0.28;
    nSrc.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(master);

    osc.start();
    lfo.start();
    nSrc.start();

    this.drillMasterGain = master;
    this.drillOsc = osc;
    this.drillLfo = lfo;
    this.drillLfoGain = lfoGain;
    this.drillNoiseFilter = nFilter;
    this.drillNoiseGain = nGain;
    this.drillNoiseSrc = nSrc;

    // 2. Continuous Bio-Sprayer Hiss Chain
    const spGain = audioCtx.createGain();
    spGain.gain.value = 0.0001;
    const spFilter = audioCtx.createBiquadFilter();
    spFilter.type = 'highpass';
    spFilter.frequency.value = 2600;
    const spSrc = audioCtx.createBufferSource();
    spSrc.buffer = buf;
    spSrc.loop = true;
    spSrc.connect(spFilter);
    spFilter.connect(spGain);
    spGain.connect(audioDest);
    spSrc.start();

    this.sprayGain = spGain;
    this.spraySrc = spSrc;

    return true;
  }

  public updateContinuous(
    bCtx: BattlePluginContext,
    dt: number,
    drilling: boolean,
    hittingOre: boolean,
    overdrive: boolean,
    spraying: boolean
  ): void {
    this.pickupComboReset = Math.max(0, this.pickupComboReset - dt);
    if (this.pickupComboReset <= 0) this.pickupCombo = 0;

    if (!this.ensureInit(bCtx) || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.drillMasterGain && this.drillOsc && this.drillLfo && this.drillNoiseFilter && this.drillNoiseGain) {
      const targetVol = drilling ? (hittingOre ? 0.34 : 0.24) : 0.0001;
      const targetFreq = hittingOre ? 44 : overdrive ? 72 : 56;
      const targetLfo = hittingOre ? 12.5 : overdrive ? 14 : 8.5;
      const targetBand = hittingOre ? 620 : 340;
      this.drillMasterGain.gain.setTargetAtTime(targetVol, now, 0.05);
      this.drillOsc.frequency.setTargetAtTime(targetFreq, now, 0.06);
      this.drillLfo.frequency.setTargetAtTime(targetLfo, now, 0.06);
      this.drillNoiseFilter.frequency.setTargetAtTime(targetBand, now, 0.06);
      this.drillNoiseGain.gain.setTargetAtTime(hittingOre ? 0.42 : 0.26, now, 0.05);
    }

    if (drilling) {
      this.crackleTimer -= dt;
      if (this.crackleTimer <= 0) {
        this.crackleTimer = hittingOre ? 0.08 + Math.random() * 0.06 : 0.14 + Math.random() * 0.12;
        this.playRockCrunch(hittingOre);
      }
    }

    if (this.sprayGain) {
      this.sprayGain.gain.setTargetAtTime(spraying ? 0.12 : 0.0001, now, 0.07);
    }
  }

  private playRockCrunch(hardOre: boolean): void {
    if (!this.ctx || !this.dest || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = hardOre ? 1400 + Math.random() * 1100 : 520 + Math.random() * 480;
    filt.Q.value = hardOre ? 3.2 : 1.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(hardOre ? 0.16 : 0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (hardOre ? 0.085 : 0.065));
    src.connect(filt);
    filt.connect(g);
    g.connect(this.dest);
    src.start(now, Math.random() * 1.4, 0.1);
  }

  public playSonarPulse(bCtx: BattlePluginContext, detectedCount: number): void {
    if (!this.ensureInit(bCtx) || !this.ctx || !this.dest) return;
    const now = this.ctx.currentTime;

    // Deep resonant sonar sweep 220Hz -> 85Hz
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.55);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    osc.connect(g);
    g.connect(this.dest);
    osc.start(now);
    osc.stop(now + 0.65);

    // Harmonic ping echoes if buried veins detected
    const pings = Math.min(3, detectedCount);
    for (let i = 0; i < pings; i++) {
      const t = now + 0.24 + i * 0.14;
      const pOsc = this.ctx.createOscillator();
      pOsc.type = 'triangle';
      pOsc.frequency.setValueAtTime(880 + i * 220, t);
      const pg = this.ctx.createGain();
      pg.gain.setValueAtTime(0.11, t);
      pg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      pOsc.connect(pg);
      pg.connect(this.dest);
      pOsc.start(t);
      pOsc.stop(t + 0.24);
    }
  }

  public playMagnetPickup(bCtx: BattlePluginContext): void {
    if (!this.ensureInit(bCtx) || !this.ctx || !this.dest) return;
    const now = this.ctx.currentTime;
    const semitone = Math.min(10, this.pickupCombo);
    this.pickupCombo = Math.min(12, this.pickupCombo + 1);
    this.pickupComboReset = 1.6;

    const freq = 523.25 * Math.pow(2, semitone / 12);
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.dest);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playSteamVent(bCtx: BattlePluginContext): void {
    if (!this.ensureInit(bCtx) || !this.ctx || !this.dest || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'highpass';
    filt.frequency.value = 1800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    src.connect(filt);
    filt.connect(g);
    g.connect(this.dest);
    src.start(now, 0, 0.9);
  }

  public stopAll(): void {
    try {
      this.drillOsc?.stop();
      this.drillLfo?.stop();
      this.drillNoiseSrc?.stop();
      this.spraySrc?.stop();
    } catch {
      // Ignore already-stopped nodes
    }
    this.drillMasterGain?.disconnect();
    this.drillLfoGain?.disconnect();
    this.sprayGain?.disconnect();
    this.drillMasterGain = null;
    this.drillOsc = null;
    this.drillLfo = null;
    this.drillLfoGain = null;
    this.drillNoiseFilter = null;
    this.drillNoiseGain = null;
    this.drillNoiseSrc = null;
    this.sprayGain = null;
    this.spraySrc = null;
    this.ctx = null;
    this.dest = null;
  }
}

// ============================================================================
// DEFORMABLE 128x128 HEIGHTFIELD TERRAIN (TERRAFORMING MODE ONLY)
// ============================================================================

const GRID_SEGMENTS = 160;
const GRID_VERTS = GRID_SEGMENTS + 1;
const TERRAIN_SPAN = 840; // covers full -420..+420m world
const HALF_SPAN = TERRAIN_SPAN * 0.5;
const CELL_SIZE = TERRAIN_SPAN / GRID_SEGMENTS;

class PioneerTerrainField {
  private heights = new Float32Array(GRID_VERTS * GRID_VERTS);
  private mesh: THREE.Mesh | null = null;
  private skirtMesh: THREE.Mesh | null = null;
  private mat: THREE.MeshStandardMaterial | null = null;
  private hiddenBaseGround: THREE.Mesh | null = null;
  private normalsDirty = false;
  private normalCooldown = 0;

  public init(ctx: BattlePluginContext, rootGroup: THREE.Group): void {
    this.heights.fill(0);
    this.normalsDirty = false;
    this.normalCooldown = 0;

    // Locate and hide the flat PlaneGeometry ground inside worldGroup (restored cleanly on cleanup)
    let templateMat: THREE.MeshStandardMaterial | null = null;
    ctx.world.worldGroup.traverse((obj) => {
      if (this.hiddenBaseGround) return;
      if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.PlaneGeometry) {
        const params = obj.geometry.parameters;
        if (params && params.width >= 350 && params.height >= 350) {
          this.hiddenBaseGround = obj;
          if (obj.material instanceof THREE.MeshStandardMaterial) {
            templateMat = obj.material;
          }
        }
      }
    });

    if (this.hiddenBaseGround) {
      this.hiddenBaseGround.visible = false;
    }

    const geo = new THREE.PlaneGeometry(TERRAIN_SPAN, TERRAIN_SPAN, GRID_SEGMENTS, GRID_SEGMENTS);
    geo.rotateX(-Math.PI / 2);

    const vertCount = geo.attributes.position.count;
    const colors = new Float32Array(vertCount * 3);
    colors.fill(1.0);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const srcMat = templateMat as THREE.MeshStandardMaterial | null;
    const mat = new THREE.MeshStandardMaterial({
      color: srcMat ? srcMat.color.clone() : new THREE.Color(0xc86442),
      map: srcMat?.map ?? null,
      normalMap: srcMat?.normalMap ?? null,
      roughnessMap: srcMat?.roughnessMap ?? null,
      roughness: srcMat?.roughness ?? 0.9,
      metalness: srcMat?.metalness ?? 0.06,
      vertexColors: true,
    });
    this.mat = mat;

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'pioneer_deformable_terrain';
    mesh.receiveShadow = true;
    rootGroup.add(mesh);
    this.mesh = mesh;

    // Outer flat skirt beyond +/-420m so horizon stays seamless
    const skirtGeo = new THREE.RingGeometry(HALF_SPAN - 2, 720, 40);
    skirtGeo.rotateX(-Math.PI / 2);
    const skirtMat = new THREE.MeshStandardMaterial({
      color: mat.color.clone(),
      map: srcMat?.map ?? null,
      roughness: 0.92,
      metalness: 0.05,
    });
    const skirt = new THREE.Mesh(skirtGeo, skirtMat);
    skirt.position.y = -0.04;
    skirt.receiveShadow = true;
    rootGroup.add(skirt);
    this.skirtMesh = skirt;
  }

  public setGroundTint(tintHex: number): void {
    if (this.mat) {
      this.mat.color.setHex(tintHex);
      this.mat.needsUpdate = true;
    }
    if (this.skirtMesh && this.skirtMesh.material instanceof THREE.MeshStandardMaterial) {
      this.skirtMesh.material.color.setHex(tintHex);
      this.skirtMesh.material.needsUpdate = true;
    }
  }

  /** Fast O(1) bilinear height lookup for walker/pilot physics */
  public getHeightAt(x: number, z: number): number {
    const gx = (x + HALF_SPAN) / CELL_SIZE;
    const gz = (z + HALF_SPAN) / CELL_SIZE;
    if (gx < 0 || gx >= GRID_SEGMENTS || gz < 0 || gz >= GRID_SEGMENTS) return 0;

    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;

    const i00 = iz * GRID_VERTS + ix;
    const h00 = this.heights[i00];
    const h10 = this.heights[i00 + 1];
    const h01 = this.heights[i00 + GRID_VERTS];
    const h11 = this.heights[i00 + GRID_VERTS + 1];

    const h0 = h00 + (h10 - h00) * fx;
    const h1 = h01 + (h11 - h01) * fx;
    return h0 + (h1 - h0) * fz;
  }

  /** Carves a trench/crater at (wx, wz) with raised spoil rim & strata vertex coloring. Returns volume carved. */
  public carveAt(
    wx: number,
    wz: number,
    radius: number,
    depthRate: number,
    maxDepth: number,
    padX: number,
    padZ: number,
    oreTint?: THREE.Color
  ): number {
    if (!this.mesh) return 0;
    // Protect Outpost Command Pad from being excavated
    if (Math.hypot(wx - padX, wz - padZ) < 8.5) return 0;

    const outerR = radius * 1.48;
    const minIx = Math.max(1, Math.floor((wx - outerR + HALF_SPAN) / CELL_SIZE));
    const maxIx = Math.min(GRID_SEGMENTS - 1, Math.ceil((wx + outerR + HALF_SPAN) / CELL_SIZE));
    const minIz = Math.max(1, Math.floor((wz - outerR + HALF_SPAN) / CELL_SIZE));
    const maxIz = Math.min(GRID_SEGMENTS - 1, Math.ceil((wz + outerR + HALF_SPAN) / CELL_SIZE));

    const posAttr = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const colAttr = this.mesh.geometry.attributes.color as THREE.BufferAttribute;

    let carvedSum = 0;
    let changed = false;

    for (let iz = minIz; iz <= maxIz; iz++) {
      const vz = -HALF_SPAN + iz * CELL_SIZE;
      for (let ix = minIx; ix <= maxIx; ix++) {
        const vx = -HALF_SPAN + ix * CELL_SIZE;
        if (Math.hypot(vx - padX, vz - padZ) < 8.0) continue;

        const d = Math.hypot(vx - wx, vz - wz);
        if (d > outerR) continue;

        const idx = iz * GRID_VERTS + ix;
        const curH = this.heights[idx];

        if (d < radius) {
          // Smooth bell curve excavation bowl
          const k = Math.cos((d / radius) * Math.PI * 0.5);
          const falloff = k * k;
          const nextH = Math.max(maxDepth, curH - depthRate * falloff);
          const delta = curH - nextH;
          if (delta > 0.0005) {
            this.heights[idx] = nextH;
            posAttr.setY(idx, nextH);
            carvedSum += delta;
            changed = true;
          }
          // Strata vertex coloring: deeper = darker basalt/ore-veined rock
          const depthT = Math.min(1, Math.max(0, -this.heights[idx] / 4.2));
          let tr = 1.0 - depthT * 0.56;
          let tg = 1.0 - depthT * 0.62;
          let tb = 1.0 - depthT * 0.64;
          if (oreTint) {
            tr = tr * 0.65 + oreTint.r * 0.35;
            tg = tg * 0.65 + oreTint.g * 0.35;
            tb = tb * 0.65 + oreTint.b * 0.35;
          }
          colAttr.setXYZ(idx, tr, tg, tb);
        } else {
          // Subtle raised spoil berm along trench rim
          const rimT = 1 - Math.abs((d - radius * 1.18) / (radius * 0.3));
          if (rimT > 0 && curH >= -0.2) {
            const nextH = Math.min(0.48, curH + depthRate * 0.14 * rimT);
            if (nextH > curH + 0.0005) {
              this.heights[idx] = nextH;
              posAttr.setY(idx, nextH);
              changed = true;
            }
          }
        }
      }
    }

    if (changed) {
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      this.normalsDirty = true;
    }
    return carvedSum;
  }

  /** Terraforming Bio-Sprayer: smoothly levels carved ground & tints lush green bio-moss */
  public sprayAndLevelAt(wx: number, wz: number, radius: number, dt: number): number {
    if (!this.mesh) return 0;
    const minIx = Math.max(1, Math.floor((wx - radius + HALF_SPAN) / CELL_SIZE));
    const maxIx = Math.min(GRID_SEGMENTS - 1, Math.ceil((wx + radius + HALF_SPAN) / CELL_SIZE));
    const minIz = Math.max(1, Math.floor((wz - radius + HALF_SPAN) / CELL_SIZE));
    const maxIz = Math.min(GRID_SEGMENTS - 1, Math.ceil((wz + radius + HALF_SPAN) / CELL_SIZE));

    const posAttr = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const colAttr = this.mesh.geometry.attributes.color as THREE.BufferAttribute;

    let seededWeight = 0;
    let changedH = false;
    let changedC = false;

    for (let iz = minIz; iz <= maxIz; iz++) {
      const vz = -HALF_SPAN + iz * CELL_SIZE;
      for (let ix = minIx; ix <= maxIx; ix++) {
        const vx = -HALF_SPAN + ix * CELL_SIZE;
        const d = Math.hypot(vx - wx, vz - wz);
        if (d > radius) continue;

        const idx = iz * GRID_VERTS + ix;
        const falloff = 1 - d / radius;
        const curH = this.heights[idx];

        if (Math.abs(curH) > 0.01) {
          const nextH = curH + (0 - curH) * Math.min(1, dt * 2.2 * falloff);
          this.heights[idx] = Math.abs(nextH) < 0.015 ? 0 : nextH;
          posAttr.setY(idx, this.heights[idx]);
          changedH = true;
        }

        // Blend vertex color toward verdant green bio-moss
        const cr = colAttr.getX(idx);
        const cg = colAttr.getY(idx);
        const cb = colAttr.getZ(idx);
        const blend = Math.min(1, dt * 1.8 * falloff);
        const nr = cr + (0.52 - cr) * blend;
        const ng = cg + (1.0 - cg) * blend;
        const nb = cb + (0.50 - cb) * blend;
        if (Math.abs(nr - cr) + Math.abs(ng - cg) > 0.002) {
          colAttr.setXYZ(idx, nr, ng, nb);
          changedC = true;
          seededWeight += falloff * dt;
        }
      }
    }

    if (changedH) {
      posAttr.needsUpdate = true;
      this.normalsDirty = true;
    }
    if (changedC) {
      colAttr.needsUpdate = true;
    }
    return seededWeight;
  }

  public tick(dt: number): void {
    if (!this.normalsDirty || !this.mesh) return;
    this.normalCooldown -= dt;
    if (this.normalCooldown <= 0) {
      this.mesh.geometry.computeVertexNormals();
      this.normalsDirty = false;
      this.normalCooldown = 0.07; // ~14Hz smooth normal updates
    }
  }

  public cleanup(rootGroup: THREE.Group | null): void {
    if (this.hiddenBaseGround) {
      this.hiddenBaseGround.visible = true;
      this.hiddenBaseGround = null;
    }
    if (this.mesh) {
      rootGroup?.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mat?.dispose();
      this.mesh = null;
      this.mat = null;
    }
    if (this.skirtMesh) {
      rootGroup?.remove(this.skirtMesh);
      this.skirtMesh.geometry.dispose();
      (this.skirtMesh.material as THREE.Material).dispose();
      this.skirtMesh = null;
    }
    this.heights.fill(0);
  }
}

// ============================================================================
// PIONEER-SPEC MECH PLUGIN (TERRAFORMING MODE ONLY)
// ============================================================================

export class PioneerMechPlugin {
  private host: PioneerHostCallbacks;
  private terrain = new PioneerTerrainField();
  private audioSynth = new PioneerAudioSynth();

  private rootGroup: THREE.Group | null = null;
  private mode: PioneerToolMode = 'pioneer';

  // Walker Rig Attachments (attached ONLY during Terraforming mode)
  private attachedRig: WalkerRig | null = null;
  private drillGroup: THREE.Group | null = null;
  private augerSpinGroup: THREE.Group | null = null;
  private pistonTop: THREE.Object3D | null = null;
  private pistonBot: THREE.Object3D | null = null;
  private drillTipMat: THREE.MeshBasicMaterial | null = null;
  private drillLight: THREE.PointLight | null = null;

  private sprayerGroup: THREE.Group | null = null;
  private sprayMistCone: THREE.Mesh | null = null;
  private magnetRing: THREE.Mesh | null = null;

  private scannerPodGroup: THREE.Group | null = null;
  private scannerDish: THREE.Object3D | null = null;

  // Drilling & Heat state
  private drillHeat = 0; // 0..100
  private overheated = false;
  private overheatTimer = 0;
  private drillSpinVel = 0;
  private drillStrokePhase = 0;
  private soilCarveAccum = 0;
  private isActivelyDrilling = false;
  private isHittingOre = false;
  private isSpraying = false;
  private sprayTerraAccum = 0;
  private currentDepthMeters = 0;
  private lockedPocketLabel = '';

  // Subterranean Sonar Pulse state
  private sonarCooldown = 0;
  private sonarWaveMesh: THREE.Mesh | null = null;
  private sonarWaveAge = 99;
  private sonarOrigin = new THREE.Vector3();

  // Buried Subterranean Ore Pockets
  private pockets: SubterraneanOrePocket[] = [];

  // Pooled Debris & Magnetic Ore Chunks
  private debrisPool: DrillDebrisParticle[] = [];
  private magneticChunks: MagneticOreChunk[] = [];
  private debrisEmitCd = 0;

  // HUD Button bindings
  private boundButtons: Array<{ el: HTMLElement; fn: EventListener }> = [];
  private hudSyncCd = 0;

  constructor(host: PioneerHostCallbacks) {
    this.host = host;
  }

  public getMode(): PioneerToolMode {
    return this.mode;
  }

  public isPioneerActive(ctx: BattlePluginContext): boolean {
    return this.mode === 'pioneer' && ctx.getActiveUnit?.() !== 'pilot' && !this.host.isBuildOrModalOpen();
  }

  public suppressDefaultCombatFire(): boolean {
    return this.mode === 'pioneer' && !this.host.isBuildOrModalOpen();
  }

  public getGroundHeightOffset(x: number, z: number): number {
    return this.terrain.getHeightAt(x, z);
  }

  public setGroundTint(tintHex: number): void {
    this.terrain.setGroundTint(tintHex);
  }

  public init(ctx: BattlePluginContext, parentGroup: THREE.Group): void {
    this.cleanup(ctx);
    this.rootGroup = new THREE.Group();
    this.rootGroup.name = 'pioneer_mech_plugin_root';
    parentGroup.add(this.rootGroup);

    this.mode = 'pioneer';
    this.drillHeat = 0;
    this.overheated = false;
    this.overheatTimer = 0;
    this.drillSpinVel = 2.0;
    this.soilCarveAccum = 0;
    this.sprayTerraAccum = 0;
    this.sonarCooldown = 0;
    this.sonarWaveAge = 99;
    this.isActivelyDrilling = false;
    this.isHittingOre = false;
    this.isSpraying = false;
    this.currentDepthMeters = 0;
    this.lockedPocketLabel = '';

    // 1. Initialize deformable 128x128 heightfield terrain
    this.terrain.init(ctx, this.rootGroup);

    // 2. Spawn 24 subterranean buried ore pockets
    this.spawnSubterraneanPockets();

    // 3. Create debris particle pool & sonar pulse dome
    this.initVfxPools();

    // 4. Attach Pioneer Drill, Bio-Sprayer & Scanner Pod to lead walker rig
    this.ensureRigAttachments(ctx);

    // 5. Bind Pioneer HUD bar buttons
    this.bindPioneerHudButtons(ctx);
    this.syncPioneerHud(ctx);

    debugLog('MISSION', '[開拓仕様プラグイン] 回転掘削ドリル・地下鉱脈スキャナー・変形地形を初期化完了');
  }

  private spawnSubterraneanPockets(): void {
    if (!this.rootGroup) return;
    this.pockets = [];
    const pad = this.host.getBasePadPos();

    const kinds: SubterraneanPocketKind[] = [
      'iron_pocket',
      'ice_pocket',
      'crystal_pocket',
      'biomass_pocket',
    ];

    // Deterministic ring + radial scatter of 24 subterranean deposits
    let seed = 4207;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Place 4 starter pockets relatively close (26-44m) so players discover excavation quickly!
    const presetSpots: Array<{ x: number; z: number; kind: SubterraneanPocketKind; depth: number }> = [
      { x: pad.x - 24, z: pad.z - 28, kind: 'iron_pocket', depth: -1.35 },
      { x: pad.x + 26, z: pad.z - 32, kind: 'ice_pocket', depth: -1.55 },
      { x: pad.x - 14, z: pad.z - 48, kind: 'crystal_pocket', depth: -2.05 },
      { x: pad.x + 18, z: pad.z - 54, kind: 'biomass_pocket', depth: -1.45 },
    ];

    const allSpots = [...presetSpots];
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2 + rand() * 0.35;
      const dist = 42 + rand() * 125;
      const px = Math.max(-175, Math.min(175, Math.cos(ang) * dist));
      const pz = Math.max(-175, Math.min(175, Math.sin(ang) * dist));
      if (Math.hypot(px - pad.x, pz - pad.z) < 22) continue;
      const kind = kinds[i % kinds.length];
      const depth = kind === 'crystal_pocket' ? -(2.1 + rand() * 1.3) : -(1.2 + rand() * 1.6);
      allSpots.push({ x: px, z: pz, kind, depth });
    }

    allSpots.forEach((sp, idx) => {
      const meta = this.getPocketMeta(sp.kind);
      const clusterGroup = new THREE.Group();
      clusterGroup.position.set(sp.x, sp.depth, sp.z);

      const oreMat = new THREE.MeshStandardMaterial({
        color: meta.colorHex,
        emissive: meta.colorHex,
        emissiveIntensity: 0.65,
        roughness: 0.25,
        metalness: 0.45,
      });

      // Multi-crystal subterranean deposit cluster (physically buried until excavated!)
      for (let c = 0; c < 4; c++) {
        const ang = (c / 4) * Math.PI * 2 + 0.4;
        const r = c === 0 ? 0 : 0.95;
        const shard = new THREE.Mesh(
          new THREE.OctahedronGeometry(c === 0 ? 1.35 : 0.85, 0),
          oreMat
        );
        shard.position.set(Math.cos(ang) * r, c === 0 ? 0.5 : 0.25, Math.sin(ang) * r);
        shard.scale.set(0.95, 1.35, 0.95);
        shard.rotation.set(c * 0.4, ang, c * 0.25);
        clusterGroup.add(shard);
      }
      this.rootGroup!.add(clusterGroup);

      // Holographic X-ray scan beacon (visible through terrain when swept by [Q] Sonar Pulse!)
      const beaconGroup = new THREE.Group();
      beaconGroup.position.set(sp.x, 0.25, sp.z);
      beaconGroup.visible = false;

      const wireMat = new THREE.MeshBasicMaterial({
        color: meta.colorHex,
        wireframe: true,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
      });
      const holoCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), wireMat);
      holoCrystal.position.y = sp.depth + 0.6;
      beaconGroup.add(holoCrystal);

      const ringMat = new THREE.MeshBasicMaterial({
        color: meta.colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
        depthTest: false,
      });
      const surfRing = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.75, 20), ringMat);
      surfRing.rotation.x = -Math.PI / 2;
      beaconGroup.add(surfRing);

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.42, 4.5, 8, 1, true),
        new THREE.MeshBasicMaterial({
          color: meta.colorHex,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
          depthTest: false,
        })
      );
      pillar.position.y = 2.1;
      beaconGroup.add(pillar);

      this.rootGroup!.add(beaconGroup);

      this.pockets.push({
        id: `sub_${idx + 1}`,
        kind: sp.kind,
        label: meta.label,
        x: sp.x,
        z: sp.z,
        depth: sp.depth,
        hp: meta.maxHp,
        maxHp: meta.maxHp,
        harvested: false,
        respawnTimer: 0,
        scanRevealTimer: 0,
        colorHex: meta.colorHex,
        clusterMesh: clusterGroup,
        beaconGroup,
      });
    });
  }

  private getPocketMeta(kind: SubterraneanPocketKind): {
    label: string;
    colorHex: number;
    maxHp: number;
  } {
    if (kind === 'ice_pocket') {
      return { label: '地下氷床ポケット', colorHex: 0x38bdf8, maxHp: 46 };
    }
    if (kind === 'crystal_pocket') {
      return { label: '深層希少結晶層', colorHex: 0xc084fc, maxHp: 62 };
    }
    if (kind === 'biomass_pocket') {
      return { label: '古代バイオマス層', colorHex: 0x4ade80, maxHp: 42 };
    }
    return { label: '地下赤鉄鉱脈', colorHex: 0xf59e0b, maxHp: 50 };
  }

  private initVfxPools(): void {
    if (!this.rootGroup) return;
    this.debrisPool = [];
    const rockGeo = new THREE.TetrahedronGeometry(0.28, 0);
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? 0xff9b3d : 0x7c4a32,
        emissive: i % 3 === 0 ? 0xff6a1a : 0x000000,
        emissiveIntensity: i % 3 === 0 ? 0.9 : 0,
        roughness: 0.85,
      });
      const mesh = new THREE.Mesh(rockGeo, mat);
      mesh.visible = false;
      this.rootGroup.add(mesh);
      this.debrisPool.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        life: 0,
        maxLife: 0.6,
        active: false,
      });
    }

    // Expanding 3D Subterranean Sonar Pulse Ring/Dome
    const waveGeo = new THREE.RingGeometry(0.85, 1.0, 48);
    waveGeo.rotateX(-Math.PI / 2);
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    });
    this.sonarWaveMesh = new THREE.Mesh(waveGeo, waveMat);
    this.sonarWaveMesh.visible = false;
    this.rootGroup.add(this.sonarWaveMesh);
  }

  private ensureRigAttachments(ctx: BattlePluginContext): void {
    const rig = ctx.getLeadWalkerRig?.() ?? null;
    if (!rig) return;
    if (this.attachedRig === rig && this.drillGroup) {
      this.syncRigAttachmentVisibility();
      return;
    }
    this.detachRigAttachments();
    this.attachedRig = rig;

    const mats = createMechMaterialPalette(0xd49635, 0x38bdf8, 0x38bdf8);

    // === 1. RIGHT ARM: HEAVY ROTARY MINING DRILL (回転掘削ドリル) ===
    if (rig.armR) {
      const drillRoot = new THREE.Group();
      drillRoot.name = 'pioneer_rotary_drill';
      drillRoot.position.set(0.0, -0.34, 0.36);

      // Armored hazard-striped cowling housing
      const housing = createBeveledPlate(0.92, 0.86, 1.18, mats.hazard, 0.05, true);
      housing.position.set(0, 0, 0.32);
      drillRoot.add(housing);

      const collarPlate = createBeveledPlate(1.06, 0.96, 0.32, mats.armorSecondary, 0.04, true);
      collarPlate.position.set(0, 0, 0.92);
      drillRoot.add(collarPlate);

      // Twin reciprocating hydraulic shock pistons
      const pTop = createHydraulicPiston(0.95, 0.055, 0.1, mats.chrome, mats.dark, mats.accent);
      pTop.rotation.x = Math.PI / 2;
      pTop.position.set(0, 0.48, 0.65);
      drillRoot.add(pTop);
      this.pistonTop = pTop;

      const pBot = createHydraulicPiston(0.95, 0.055, 0.1, mats.chrome, mats.dark, mats.accent);
      pBot.rotation.x = Math.PI / 2;
      pBot.position.set(0, -0.48, 0.65);
      drillRoot.add(pBot);
      this.pistonBot = pBot;

      // Spinning helical auger assembly
      const augerGroup = new THREE.Group();
      augerGroup.position.set(0, 0, 1.08);

      const chuck = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.54, 0.34, 10), mats.gun);
      chuck.rotation.x = Math.PI / 2;
      chuck.position.z = 0.12;
      augerGroup.add(chuck);

      const coreCone = new THREE.Mesh(new THREE.ConeGeometry(0.46, 2.05, 10), mats.gun);
      coreCone.rotation.x = Math.PI / 2;
      coreCone.position.z = 1.24;
      coreCone.castShadow = true;
      augerGroup.add(coreCone);

      // 3 spiral cutting flutes around the auger cone
      for (let f = 0; f < 3; f++) {
        const baseAngle = (f / 3) * Math.PI * 2;
        const pts: THREE.Vector3[] = [];
        const steps = 18;
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const ang = baseAngle + t * Math.PI * 4.2;
          const rad = (1 - t * 0.88) * 0.50;
          pts.push(new THREE.Vector3(Math.cos(ang) * rad, Math.sin(ang) * rad, 0.26 + t * 1.92));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const fluteGeo = new THREE.TubeGeometry(curve, 20, 0.055, 5, false);
        const flute = new THREE.Mesh(fluteGeo, mats.chrome);
        augerGroup.add(flute);
      }

      // Heated plasma cutting tip
      const tipMat = new THREE.MeshBasicMaterial({ color: 0xffa63d });
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.46, 8), tipMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 2.34;
      augerGroup.add(tip);
      this.drillTipMat = tipMat;

      const dLight = new THREE.PointLight(0xff8a2b, 0, 7.5);
      dLight.position.set(0, 0, 2.55);
      augerGroup.add(dLight);
      this.drillLight = dLight;

      drillRoot.add(augerGroup);
      this.augerSpinGroup = augerGroup;

      rig.armR.add(drillRoot);
      this.drillGroup = drillRoot;
    }

    // === 2. LEFT ARM: BIO-SPRAYER & CARGO MAGNET UNIT (環境散布・自動回収ユニット) ===
    if (rig.armL) {
      const sprayRoot = new THREE.Group();
      sprayRoot.name = 'pioneer_bio_sprayer';
      sprayRoot.position.set(0.0, -0.34, 0.36);

      const body = createBeveledPlate(0.76, 0.72, 1.05, mats.armorSecondary, 0.04, true);
      body.position.set(0, 0, 0.35);
      sprayRoot.add(body);

      // Twin pressurized bio-catalyst canisters
      const tankMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x15803d,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.45,
      });
      for (const sx of [-0.34, 0.34]) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.92, 8), tankMat);
        tank.rotation.x = Math.PI / 2;
        tank.position.set(sx, 0.24, 0.42);
        sprayRoot.add(tank);
      }

      // Wide diffuser nozzle
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.52, 10), mats.gun);
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(0, 0, 1.08);
      sprayRoot.add(nozzle);

      // Glowing magnetic collector ring
      const magRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.055, 6, 16),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      magRing.position.set(0, 0, 1.26);
      sprayRoot.add(magRing);
      this.magnetRing = magRing;

      // Pressurized green/cyan bio-mist cone (visible when spraying RMB)
      const mistGeo = new THREE.ConeGeometry(2.1, 6.4, 14, 1, true);
      mistGeo.rotateX(-Math.PI / 2);
      const mistMat = new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mist = new THREE.Mesh(mistGeo, mistMat);
      mist.position.set(0, 0, 4.4);
      mist.visible = false;
      sprayRoot.add(mist);
      this.sprayMistCone = mist;

      rig.armL.add(sprayRoot);
      this.sprayerGroup = sprayRoot;
    }

    // === 3. LEFT SHOULDER: SUBTERRANEAN SONAR SCANNER POD (地下鉱脈スキャナー) ===
    if (rig.torso) {
      const pod = new THREE.Group();
      pod.name = 'pioneer_sonar_pod';
      pod.position.set(-0.92, 1.46, 0.08);

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.65, 8), mats.dark);
      mast.position.y = 0.22;
      pod.add(mast);

      const dishPivot = new THREE.Group();
      dishPivot.position.y = 0.62;
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.14, 0.24, 12), mats.hazard);
      dish.rotation.x = Math.PI / 2.4;
      dishPivot.add(dish);
      const optic = createSensorOptic(0.16, mats.dark, mats.opticDark, mats.cyan);
      optic.position.set(0, 0.06, 0.18);
      dishPivot.add(optic);
      pod.add(dishPivot);
      this.scannerDish = dishPivot;

      rig.torso.add(pod);
      this.scannerPodGroup = pod;
    }

    this.syncRigAttachmentVisibility();
  }

  private syncRigAttachmentVisibility(): void {
    const rig = this.attachedRig;
    if (!rig) return;
    const isPioneer = this.mode === 'pioneer';

    if (rig.armRAttachments) rig.armRAttachments.visible = !isPioneer;
    if (rig.armLAttachments) rig.armLAttachments.visible = !isPioneer;
    if (this.drillGroup) this.drillGroup.visible = isPioneer;
    if (this.sprayerGroup) this.sprayerGroup.visible = isPioneer;
    if (this.scannerPodGroup) this.scannerPodGroup.visible = true; // Scanner pod stays mounted on Pioneer walker
  }

  private detachRigAttachments(): void {
    const rig = this.attachedRig;
    if (rig) {
      if (rig.armRAttachments) rig.armRAttachments.visible = true;
      if (rig.armLAttachments) rig.armLAttachments.visible = true;
      if (this.drillGroup && rig.armR) rig.armR.remove(this.drillGroup);
      if (this.sprayerGroup && rig.armL) rig.armL.remove(this.sprayerGroup);
      if (this.scannerPodGroup && rig.torso) rig.torso.remove(this.scannerPodGroup);
    }
    this.disposeObject3D(this.drillGroup);
    this.disposeObject3D(this.sprayerGroup);
    this.disposeObject3D(this.scannerPodGroup);

    this.attachedRig = null;
    this.drillGroup = null;
    this.augerSpinGroup = null;
    this.pistonTop = null;
    this.pistonBot = null;
    this.drillTipMat = null;
    this.drillLight = null;
    this.sprayerGroup = null;
    this.sprayMistCone = null;
    this.magnetRing = null;
    this.scannerPodGroup = null;
    this.scannerDish = null;
  }

  private disposeObject3D(obj: THREE.Object3D | null): void {
    if (!obj) return;
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry?.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => m.dispose());
        } else {
          child.material?.dispose();
        }
      }
    });
  }

  public toggleMode(ctx: BattlePluginContext): void {
    this.mode = this.mode === 'pioneer' ? 'combat' : 'pioneer';
    this.syncRigAttachmentVisibility();
    ctx.playUiClick?.();
    if (this.mode === 'pioneer') {
      ctx.setRadioMessage(
        '開拓仕様「⛏ 開拓ドリル仕様へ換装！ [左クリック/F]回転ドリル掘削 / [右クリック]環境散布・整地 / [Q]地下鉱脈スキャナー」'
      );
    } else {
      this.isActivelyDrilling = false;
      this.isSpraying = false;
      if (this.sprayMistCone) this.sprayMistCone.visible = false;
      if (this.drillLight) this.drillLight.intensity = 0;
      ctx.setRadioMessage('開拓仕様「⚔ 戦闘武装仕様へ換装！ 通常の射撃・近接・肩部武装が使用可能です。」');
    }
    this.syncPioneerHud(ctx);
  }

  public triggerSonarPulse(ctx: BattlePluginContext): boolean {
    if (ctx.getActiveUnit?.() === 'pilot') {
      ctx.playAlarm(320);
      ctx.setRadioMessage('開拓仕様「地下スキャナーはウォーカー搭乗中のみ起動可能です。」');
      return true;
    }
    if (this.sonarCooldown > 0) {
      ctx.playAlarm(300);
      return true;
    }

    const pos = ctx.getPlayerPos();
    const scanRange = 68 + this.host.getUpgradeLevel('mining_laser') * 14;
    this.sonarCooldown = 7.5;
    this.sonarWaveAge = 0;
    this.sonarOrigin.set(pos.x, pos.y + 0.6, pos.z);
    if (this.sonarWaveMesh) {
      this.sonarWaveMesh.position.set(pos.x, pos.y + 0.45, pos.z);
      this.sonarWaveMesh.scale.setScalar(1);
      this.sonarWaveMesh.visible = true;
    }

    let foundCount = 0;
    for (const p of this.pockets) {
      if (p.harvested) continue;
      const d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (d <= scanRange) {
        p.scanRevealTimer = 15.0;
        p.beaconGroup.visible = true;
        foundCount++;
      }
    }

    this.audioSynth.playSonarPulse(ctx, foundCount);
    ctx.addCameraShake?.(0.14);
    if (foundCount > 0) {
      ctx.setRadioMessage(
        `地下スキャナー「📡 地中鉱脈反応を ${foundCount}箇所 探知！（15秒間ホロ表示） マーカー地点をドリルで掘り進めてください！」`
      );
    } else {
      ctx.setRadioMessage('地下スキャナー「📡 半径内（約70m）に未採掘の地下鉱脈反応なし。別エリアへ移動してください。」');
    }
    this.syncPioneerHud(ctx);
    return true;
  }

  public onKeyDown(ctx: BattlePluginContext, code: string, repeat: boolean): boolean {
    if (repeat || this.host.isBuildOrModalOpen()) return false;
    const onFoot = ctx.getActiveUnit?.() === 'pilot';
    if (onFoot) return false;

    if (code === 'KeyV') {
      this.toggleMode(ctx);
      return true;
    }
    if (code === 'KeyQ' && this.mode === 'pioneer') {
      return this.triggerSonarPulse(ctx);
    }
    return false;
  }

  public onStep(ctx: BattlePluginContext, dt: number): void {
    this.ensureRigAttachments(ctx);
    this.terrain.tick(dt);
    this.sonarCooldown = Math.max(0, this.sonarCooldown - dt);

    const onFoot = ctx.getActiveUnit?.() === 'pilot';
    const pioneerReady = this.isPioneerActive(ctx);
    const pos = ctx.getPlayerPos();
    this.currentDepthMeters = Math.min(0, this.terrain.getHeightAt(pos.x, pos.z));

    // 1. Update Sonar Wave expansion & pocket beacons
    this.updateSonarAndPockets(dt);

    // 2. Scanner pod dish gentle rotation
    if (this.scannerDish) {
      this.scannerDish.rotation.y += dt * (this.sonarWaveAge < 1.8 ? 11.0 : 2.1);
    }

    // 3. Handle Drilling & Bio-Spraying in Pioneer Mode
    const wantDrill = pioneerReady && Boolean(ctx.isPrimaryFireHeld?.());
    const wantSpray = pioneerReady && !wantDrill && Boolean(ctx.isSecondaryFireHeld?.());

    if (this.overheated) {
      this.overheatTimer -= dt;
      this.drillHeat = Math.max(0, this.drillHeat - dt * 55);
      if (this.overheatTimer <= 0) {
        this.overheated = false;
        this.drillHeat = 0;
      }
    }

    const canDrill = wantDrill && !this.overheated;
    this.isActivelyDrilling = canDrill;
    this.isHittingOre = false;
    this.isSpraying = wantSpray;
    this.lockedPocketLabel = '';

    const miningLv = this.host.getUpgradeLevel('mining_laser');
    const thrusterLv = this.host.getUpgradeLevel('frontier_thruster');
    const envLv = this.host.getUpgradeLevel('env_shield');

    const overdrive = canDrill && this.drillHeat >= 68;

    if (canDrill) {
      const heatRate = (21 - thrusterLv * 3.5);
      this.drillHeat = Math.min(100, this.drillHeat + dt * heatRate);
      if (this.drillHeat >= 100) {
        this.overheated = true;
        this.overheatTimer = 1.8;
        this.audioSynth.playSteamVent(ctx);
        ctx.spawnSparks(pos.x, pos.y + 2.8, pos.z, 0xe2e8f0, 14);
        ctx.setRadioMessage('開拓ドリル「蒸気ブロー冷却中（1.8秒）――過給帯(70-95%)で止めると高効率で連続掘削できます！」');
      } else {
        this.performDrilling(ctx, dt, miningLv, overdrive);
      }
    } else if (!this.overheated) {
      this.drillHeat = Math.max(0, this.drillHeat - dt * (28 + thrusterLv * 6));
    }

    if (wantSpray) {
      this.performBioSpraying(ctx, dt, envLv);
    }

    // 4. Animate Drill Auger, Hydraulic Pistons, Heat Tip & Sprayer Mist
    this.animatePioneerRig(dt, canDrill, overdrive, wantSpray);

    // 5. Update Flying Debris & Magnetic Collectible Ore Chunks
    this.updateDebrisAndMagneticChunks(ctx, dt, pos, onFoot);

    // 6. Update Procedural WebAudio
    this.audioSynth.updateContinuous(
      ctx,
      dt,
      canDrill,
      this.isHittingOre,
      overdrive,
      wantSpray
    );

    // 7. Sync Pioneer HUD bar at ~10Hz
    this.hudSyncCd -= dt;
    if (this.hudSyncCd <= 0) {
      this.hudSyncCd = 0.1;
      this.syncPioneerHud(ctx);
    }
  }

  private performDrilling(
    ctx: BattlePluginContext,
    dt: number,
    miningLv: number,
    overdrive: boolean
  ): void {
    const pos = ctx.getPlayerPos();
    const yaw = ctx.getCameraYaw?.() ?? 0;
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);

    // Drill contact point right in front of the walker's right-arm auger
    const drillX = pos.x + fwdX * 4.1;
    const drillZ = pos.z + fwdZ * 4.1;
    const pad = this.host.getBasePadPos();

    const speedMult = (1 + miningLv * 0.32) * (overdrive ? 1.32 : 1.0);
    const boreRadius = 6.8 + miningLv * 0.85;
    const maxDepth = -(3.0 + miningLv * 0.6); // -3.0m -> -4.8m at LV3

    // Check if near any buried subterranean ore pocket
    let nearestPocket: SubterraneanOrePocket | null = null;
    let nearestDist = boreRadius + 3.2;
    for (const p of this.pockets) {
      if (p.harvested) continue;
      const d = Math.hypot(p.x - drillX, p.z - drillZ);
      if (d < nearestDist) {
        nearestDist = d;
        nearestPocket = p;
      }
    }

    const oreTint = nearestPocket ? new THREE.Color(nearestPocket.colorHex) : undefined;
    const carved = this.terrain.carveAt(
      drillX,
      drillZ,
      boreRadius,
      dt * 2.9 * speedMult,
      maxDepth,
      pad.x,
      pad.z,
      oreTint
    );

    const groundY = this.terrain.getHeightAt(drillX, drillZ);

    // 1. Damage surface resource nodes in front of the drill
    const hitSurfaceNode = this.host.damageNearbyResourceNodes(
      ctx,
      drillX,
      drillZ,
      boreRadius + 1.4,
      dt * 68 * speedMult
    );
    if (hitSurfaceNode) {
      this.isHittingOre = true;
    }

    // 2. Check subterranean ore pocket excavation
    if (nearestPocket) {
      this.lockedPocketLabel = nearestPocket.label;
      // If terrain has been carved down near the pocket (or drilling right over it), bite into the vein!
      if (groundY <= nearestPocket.depth + 1.15 || nearestDist < 3.4) {
        this.isHittingOre = true;
        nearestPocket.scanRevealTimer = Math.max(nearestPocket.scanRevealTimer, 2.5);
        nearestPocket.beaconGroup.visible = true;
        nearestPocket.hp -= dt * 36 * speedMult;
        if (nearestPocket.hp <= 0) {
          this.harvestSubterraneanPocket(ctx, nearestPocket);
        }
      }
    }

    // 3. Baseline regolith excavation yields occasional iron/ice chunks anywhere!
    if (carved > 0.01) {
      this.soilCarveAccum += carved;
      if (this.soilCarveAccum >= 4.2) {
        this.soilCarveAccum -= 4.2;
        const kind = Math.random() < 0.68 ? 'iron' : 'ice';
        this.spawnMagneticChunk(drillX, groundY + 0.5, drillZ, kind, 2 + miningLv, 12);
      }
    }

    // 4. Tactile camera rumble & flying dirt/ore debris
    ctx.addCameraShake?.(this.isHittingOre ? 0.24 : overdrive ? 0.17 : 0.12);

    this.debrisEmitCd -= dt;
    if (this.debrisEmitCd <= 0) {
      this.debrisEmitCd = this.isHittingOre ? 0.032 : 0.055;
      this.emitDrillDebris(
        drillX,
        groundY + 0.45,
        drillZ,
        -fwdX,
        -fwdZ,
        this.isHittingOre && nearestPocket ? nearestPocket.colorHex : 0x9b5438
      );
      if (this.isHittingOre || Math.random() < 0.45) {
        ctx.spawnSparks(
          drillX,
          groundY + 0.6,
          drillZ,
          this.isHittingOre && nearestPocket ? nearestPocket.colorHex : 0xff9b3d,
          this.isHittingOre ? 5 : 2
        );
      }
    }
  }

  private harvestSubterraneanPocket(ctx: BattlePluginContext, pocket: SubterraneanOrePocket): void {
    if (pocket.harvested) return;
    pocket.harvested = true;
    pocket.respawnTimer = 65;
    pocket.clusterMesh.visible = false;
    pocket.beaconGroup.visible = false;

    const miningLv = this.host.getUpgradeLevel('mining_laser');
    const mult = 1 + miningLv * 0.4;
    const chunkCount = 6;

    const resType: 'iron' | 'ice' | 'crystal' | 'biomass' =
      pocket.kind === 'ice_pocket'
        ? 'ice'
        : pocket.kind === 'crystal_pocket'
        ? 'crystal'
        : pocket.kind === 'biomass_pocket'
        ? 'biomass'
        : 'iron';

    const perChunkAmt =
      resType === 'crystal'
        ? Math.max(1, Math.round((8 * mult) / chunkCount))
        : Math.max(2, Math.round((18 * mult) / chunkCount));

    for (let i = 0; i < chunkCount; i++) {
      this.spawnMagneticChunk(
        pocket.x + (Math.random() - 0.5) * 2.2,
        pocket.depth + 1.0,
        pocket.z + (Math.random() - 0.5) * 2.2,
        resType,
        perChunkAmt,
        resType === 'crystal' ? 18 : 10
      );
    }

    if (pocket.kind === 'ice_pocket') {
      this.host.boostTerraforming({ hydrosphere: 0.5 });
    } else if (pocket.kind === 'biomass_pocket') {
      this.host.boostTerraforming({ biosphere: 1.2, atmosphere: 0.4 });
    }

    ctx.spawnExplosion(pocket.x, pocket.depth + 1.0, pocket.z, 0.85);
    ctx.spawnSparks(pocket.x, pocket.depth + 1.2, pocket.z, pocket.colorHex, 24);
    ctx.addCameraShake?.(0.45);
    ctx.setRadioMessage(
      `開拓ドリル「★ ${pocket.label} を掘削突破！ 磁力回収ユニットで資源チャンクを自動吸引中！」`
    );
    this.host.onDirty();
  }

  private performBioSpraying(ctx: BattlePluginContext, dt: number, envLv: number): void {
    const pos = ctx.getPlayerPos();
    const yaw = ctx.getCameraYaw?.() ?? 0;
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);

    const sprayX = pos.x + fwdX * 6.5;
    const sprayZ = pos.z + fwdZ * 6.5;
    const radius = 5.5 + envLv * 1.4;

    const seeded = this.terrain.sprayAndLevelAt(sprayX, sprayZ, radius, dt);
    if (seeded > 0.02) {
      this.sprayTerraAccum += seeded;
      if (this.sprayTerraAccum >= 1.2) {
        this.sprayTerraAccum -= 1.2;
        this.host.boostTerraforming({ biosphere: 0.35, atmosphere: 0.15 });
        this.host.onDirty();
      }
    }

    if (Math.random() < dt * 8) {
      const gy = this.terrain.getHeightAt(sprayX, sprayZ);
      ctx.spawnSparks(
        sprayX + (Math.random() - 0.5) * 3.5,
        gy + 0.8,
        sprayZ + (Math.random() - 0.5) * 3.5,
        0x4ade80,
        2
      );
    }
  }

  private animatePioneerRig(
    dt: number,
    drilling: boolean,
    overdrive: boolean,
    spraying: boolean
  ): void {
    const targetSpin = drilling ? (overdrive ? 26.0 : 18.0) : 2.2;
    this.drillSpinVel += (targetSpin - this.drillSpinVel) * Math.min(1, dt * 8);

    if (this.augerSpinGroup) {
      this.augerSpinGroup.rotation.z += dt * this.drillSpinVel;
    }

    if (this.drillGroup) {
      const targetPitch = drilling ? 0.30 : 0.0;
      this.drillGroup.rotation.x += (targetPitch - this.drillGroup.rotation.x) * Math.min(1, dt * 10);
    }

    if (drilling) {
      this.drillStrokePhase += dt * (overdrive ? 28 : 20);
      const stroke = Math.sin(this.drillStrokePhase) * 0.13;
      if (this.pistonTop) this.pistonTop.position.z = 0.65 + stroke;
      if (this.pistonBot) this.pistonBot.position.z = 0.65 - stroke;
      if (this.augerSpinGroup) this.augerSpinGroup.position.z = 1.08 + Math.abs(stroke) * 0.6;
    } else {
      if (this.pistonTop) this.pistonTop.position.z = 0.65;
      if (this.pistonBot) this.pistonBot.position.z = 0.65;
      if (this.augerSpinGroup) this.augerSpinGroup.position.z = 1.08;
    }

    if (this.drillTipMat && this.drillLight) {
      if (this.overheated) {
        this.drillTipMat.color.setHex(0xff3333);
        this.drillLight.intensity = 2.5;
      } else if (drilling) {
        this.drillTipMat.color.setHex(overdrive ? 0xffef7a : 0xff8a2b);
        this.drillLight.intensity = overdrive ? 3.8 : 2.2;
      } else {
        this.drillTipMat.color.setHex(0x8a5a32);
        this.drillLight.intensity = 0;
      }
    }

    if (this.sprayMistCone) {
      this.sprayMistCone.visible = spraying;
      if (spraying) {
        this.sprayMistCone.rotation.z += dt * 4.5;
      }
    }
    if (this.magnetRing) {
      this.magnetRing.rotation.z -= dt * (this.magneticChunks.length > 0 ? 12.0 : 1.8);
    }
  }

  private emitDrillDebris(
    x: number,
    y: number,
    z: number,
    backX: number,
    backZ: number,
    colorHex: number
  ): void {
    for (const p of this.debrisPool) {
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.45 + Math.random() * 0.35;
      p.mesh.visible = true;
      p.mesh.position.set(x + (Math.random() - 0.5) * 1.4, y, z + (Math.random() - 0.5) * 1.4);
      const sc = 0.7 + Math.random() * 1.25;
      p.mesh.scale.setScalar(sc);
      const mat = p.mesh.material as THREE.MeshStandardMaterial;
      mat.color.setHex(colorHex);
      p.vx = backX * (3.5 + Math.random() * 5.0) + (Math.random() - 0.5) * 6.0;
      p.vy = 4.5 + Math.random() * 5.5;
      p.vz = backZ * (3.5 + Math.random() * 5.0) + (Math.random() - 0.5) * 6.0;
      p.rx = (Math.random() - 0.5) * 14;
      p.ry = (Math.random() - 0.5) * 14;
      break;
    }
  }

  private spawnMagneticChunk(
    x: number,
    y: number,
    z: number,
    resource: 'iron' | 'ice' | 'crystal' | 'biomass',
    amount: number,
    credits: number
  ): void {
    if (!this.rootGroup || this.magneticChunks.length >= 36) return;
    const colorHex =
      resource === 'ice'
        ? 0x38bdf8
        : resource === 'crystal'
        ? 0xc084fc
        : resource === 'biomass'
        ? 0x4ade80
        : 0xf59e0b;

    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.5,
      })
    );
    mesh.position.set(x, y, z);
    this.rootGroup.add(mesh);

    const ang = Math.random() * Math.PI * 2;
    this.magneticChunks.push({
      mesh,
      vx: Math.cos(ang) * (2.5 + Math.random() * 3.5),
      vy: 5.5 + Math.random() * 4.0,
      vz: Math.sin(ang) * (2.5 + Math.random() * 3.5),
      age: 0,
      resource,
      amount,
      credits,
    });
  }

  private updateDebrisAndMagneticChunks(
    ctx: BattlePluginContext,
    dt: number,
    playerPos: { x: number; y: number; z: number },
    onFoot: boolean
  ): void {
    // Update debris
    for (const p of this.debrisPool) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 18.0 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.rx * dt;
      p.mesh.rotation.y += p.ry * dt;
    }

    // Update magnetic ore chunks
    const magnetRange = (onFoot ? 6.5 : 12.0) + this.host.getUpgradeLevel('cargo_bay') * 4.0;
    for (let i = this.magneticChunks.length - 1; i >= 0; i--) {
      const c = this.magneticChunks[i];
      c.age += dt;
      c.mesh.rotation.y += dt * 5.0;
      c.mesh.rotation.x += dt * 3.2;

      const dx = playerPos.x - c.mesh.position.x;
      const dy = playerPos.y + 2.4 - c.mesh.position.y;
      const dz = playerPos.z - c.mesh.position.z;
      const dist = Math.hypot(dx, dy, dz);

      if (c.age > 0.25 && dist < magnetRange) {
        // Magnetic suction pull into walker cargo bay!
        const pull = 22.0 + (1 - dist / magnetRange) * 28.0;
        const inv = 1 / Math.max(0.01, dist);
        c.vx += dx * inv * pull * dt * 4.2;
        c.vy += dy * inv * pull * dt * 4.2;
        c.vz += dz * inv * pull * dt * 4.2;
        c.vx *= 0.88;
        c.vy *= 0.88;
        c.vz *= 0.88;
      } else {
        c.vy -= 14.5 * dt;
        const floor = this.terrain.getHeightAt(c.mesh.position.x, c.mesh.position.z) + 0.35;
        if (c.mesh.position.y < floor) {
          c.mesh.position.y = floor;
          c.vy = Math.abs(c.vy) * 0.3;
          c.vx *= 0.72;
          c.vz *= 0.72;
        }
      }

      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y += c.vy * dt;
      c.mesh.position.z += c.vz * dt;

      if (dist < 2.6 || c.age > 18) {
        if (dist < 2.6) {
          if (c.resource === 'biomass') {
            this.host.addResources({ iron: 1, ice: 2 }, c.credits);
            this.host.boostTerraforming({ biosphere: 0.18 });
          } else if (c.resource === 'iron') {
            this.host.addResources({ iron: c.amount }, c.credits);
          } else if (c.resource === 'ice') {
            this.host.addResources({ ice: c.amount }, c.credits);
          } else {
            this.host.addResources({ crystal: c.amount }, c.credits);
          }
          this.audioSynth.playMagnetPickup(ctx);
          this.host.onDirty();
        }
        this.rootGroup?.remove(c.mesh);
        c.mesh.geometry.dispose();
        (c.mesh.material as THREE.Material).dispose();
        this.magneticChunks.splice(i, 1);
      }
    }
  }

  private updateSonarAndPockets(dt: number): void {
    if (this.sonarWaveMesh && this.sonarWaveAge < 1.8) {
      this.sonarWaveAge += dt;
      const t = this.sonarWaveAge / 1.8;
      const rad = 2 + t * 72;
      this.sonarWaveMesh.scale.setScalar(rad);
      const mat = this.sonarWaveMesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, (1 - t) * 0.75);
      if (this.sonarWaveAge >= 1.8) {
        this.sonarWaveMesh.visible = false;
      }
    }

    for (const p of this.pockets) {
      if (p.harvested) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.harvested = false;
          p.hp = p.maxHp;
          p.clusterMesh.visible = true;
        }
        continue;
      }
      if (p.scanRevealTimer > 0) {
        p.scanRevealTimer -= dt;
        p.beaconGroup.rotation.y += dt * 1.8;
        if (p.scanRevealTimer <= 0) {
          p.beaconGroup.visible = false;
        }
      }
    }
  }

  public onBeforeHudUpdate(
    ctx: BattlePluginContext,
    project: (wx: number, wy: number, wz: number) => { sx: number; sy: number; inFront: boolean },
    clampEdge: (sx: number, sy: number, inFront: boolean) => { mx: number; my: number; offscreen: boolean },
    worldMarkers: WorldMarkerItem[],
    compassTargets: CompassTargetItem[]
  ): void {
    const pos = ctx.getPlayerPos();
    for (const p of this.pockets) {
      if (p.harvested || p.scanRevealTimer <= 0) continue;
      const dist = Math.round(Math.hypot(p.x - pos.x, p.z - pos.z));
      const pr = project(p.x, 1.8, p.z);
      const clamped = clampEdge(pr.sx, pr.sy, pr.inFront);
      const colStr = `#${p.colorHex.toString(16).padStart(6, '0')}`;
      worldMarkers.push({
        kind: 'target',
        label: `📡 ${p.label} (深度${p.depth.toFixed(1)}m)`,
        dist,
        x: clamped.mx,
        y: clamped.my,
        color: colStr,
        offscreen: clamped.offscreen,
      });
      if (dist <= 85) {
        compassTargets.push({
          shortTag: '地下鉱脈',
          x: p.x,
          z: p.z,
          color: colStr,
          isPriority: false,
        });
      }
    }
  }

  private bindPioneerHudButtons(ctx: BattlePluginContext): void {
    this.unbindPioneerHudButtons();
    const bind = (id: string, cb: () => void) => {
      const el = document.getElementById(id);
      if (!el) return;
      const fn: EventListener = (e) => {
        e.stopPropagation();
        cb();
      };
      el.addEventListener('click', fn);
      this.boundButtons.push({ el, fn });
    };
    bind('tf-pioneer-toggle', () => this.toggleMode(ctx));
    bind('tf-pioneer-scan', () => this.triggerSonarPulse(ctx));
  }

  private unbindPioneerHudButtons(): void {
    for (const { el, fn } of this.boundButtons) {
      el.removeEventListener('click', fn);
    }
    this.boundButtons = [];
  }

  public syncPioneerHud(ctx: BattlePluginContext): void {
    const bar = document.getElementById('tf-pioneer-bar');
    if (!bar) return;

    const onFoot = ctx.getActiveUnit?.() === 'pilot';
    const hideBar = onFoot || this.host.isBuildOrModalOpen();
    bar.classList.toggle('hidden', hideBar);
    if (hideBar) return;

    const isPioneer = this.mode === 'pioneer';
    const toggleBtn = document.getElementById('tf-pioneer-toggle');
    if (toggleBtn) {
      toggleBtn.textContent = isPioneer ? '⛏ 開拓ドリル仕様 [V]' : '⚔ 戦闘武装仕様 [V]';
      toggleBtn.className = `tf-pioneer-mode-btn ${isPioneer ? 'pioneer' : 'combat'}`;
    }

    const depthEl = document.getElementById('tf-pioneer-depth');
    if (depthEl) {
      depthEl.textContent = `深度 ${this.currentDepthMeters.toFixed(1)}m`;
    }

    const heatFill = document.getElementById('tf-pioneer-heat-fill');
    const heatLabel = document.getElementById('tf-pioneer-heat-label');
    if (heatFill) {
      heatFill.style.width = `${Math.round(this.drillHeat)}%`;
      heatFill.className = `tf-pioneer-heat-fill${
        this.overheated ? ' overheat' : this.drillHeat >= 68 ? ' overdrive' : ''
      }`;
    }
    if (heatLabel) {
      heatLabel.textContent = this.overheated
        ? '冷却中'
        : this.drillHeat >= 68
        ? '過給+30%'
        : `${Math.round(this.drillHeat)}%`;
    }

    const scanBtn = document.getElementById('tf-pioneer-scan');
    if (scanBtn) {
      scanBtn.textContent =
        this.sonarCooldown > 0
          ? `📡 スキャン (${Math.ceil(this.sonarCooldown)}s)`
          : '📡 地中スキャン [Q]';
    }

    const hintEl = document.getElementById('tf-pioneer-hint');
    if (hintEl) {
      if (!isPioneer) {
        hintEl.textContent = '戦闘武装モード中 — [V]で開拓ドリル仕様へ戻す';
      } else if (this.lockedPocketLabel) {
        hintEl.textContent = `⛏ 鉱脈ロック: ${this.lockedPocketLabel} を掘削中！`;
      } else {
        hintEl.textContent = '[左クリック/F] 地中掘削 / [右クリック] 緑化・整地 / 自動磁力回収ON';
      }
    }
  }

  public cleanup(_ctx: BattlePluginContext): void {
    this.audioSynth.stopAll();
    this.detachRigAttachments();
    this.unbindPioneerHudButtons();
    this.terrain.cleanup(this.rootGroup);

    document.getElementById('tf-pioneer-bar')?.classList.add('hidden');

    for (const c of this.magneticChunks) {
      this.rootGroup?.remove(c.mesh);
      c.mesh.geometry.dispose();
      (c.mesh.material as THREE.Material).dispose();
    }
    this.magneticChunks = [];
    this.debrisPool = [];
    this.pockets = [];
    this.sonarWaveMesh = null;

    if (this.rootGroup) {
      this.rootGroup.parent?.remove(this.rootGroup);
      this.disposeObject3D(this.rootGroup);
      this.rootGroup = null;
    }
  }
}
