import * as THREE from 'three';
import {
  animateWalkerRig,
  applyWalkerVisualCustomization,
  createRigFromTemplate,
  WalkerRig,
} from './entities.js';
import { computeWalkerStats, DEFAULT_EQUIPPED, EquippedLoadout, LocomotionType } from './parts.js';
import { createWalkerEnvMap } from './mech_visuals.js';
import { debugLog } from './debug_logger.js';

export type HangarCameraPreset = 'full' | 'weapons' | 'legs' | 'back';

function createHazardStripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b1e19';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#d99b43';
  const step = 32;
  for (let x = -64; x < c.width + 64; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 15, 0);
    ctx.lineTo(x + 39, c.height);
    ctx.lineTo(x + 24, c.height);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle grime overlay
  ctx.fillStyle = 'rgba(12, 14, 10, 0.28)';
  for (let i = 0; i < 60; i++) {
    ctx.fillRect((i * 41) % c.width, (i * 19) % c.height, 6, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFloorGridTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1a1f1a';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(155, 232, 133, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 254);

  ctx.strokeStyle = 'rgba(155, 232, 133, 0.06)';
  ctx.lineWidth = 1;
  for (let i = 32; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.moveTo(0, i);
    ctx.lineTo(256, i);
    ctx.stroke();
  }

  // Rivet dots at corners
  ctx.fillStyle = 'rgba(217, 155, 67, 0.25)';
  for (const [rx, ry] of [
    [10, 10],
    [246, 10],
    [10, 246],
    [246, 246],
  ]) {
    ctx.fillRect(rx - 2, ry - 2, 4, 4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 7);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class HangarPreview {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private turntableGroup: THREE.Group;
  private pulseRingMat: THREE.MeshBasicMaterial;
  private rig: WalkerRig | null = null;
  private equipped: EquippedLoadout = { ...DEFAULT_EQUIPPED };
  private previewEquipped: EquippedLoadout | null = null;
  private activeLocomotion: LocomotionType = 'biped';

  private visible = false;
  private rafId: number | null = null;
  private lastTimeMs = 0;

  // Interactive orbit camera state
  private autoRotate = true;
  private yaw = 0.48;
  private targetYaw = 0.48;
  private pitch = 0.14;
  private targetPitch = 0.14;
  private dist = 14.2;
  private targetDist = 14.2;
  private lookY = 3.15;
  private targetLookY = 3.15;

  private dragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private pulseFlash = 0;

  private resizeObserver: ResizeObserver | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      debugLog('ERROR', 'WebGLコンテキスト喪失（格納庫3Dプレビュー）');
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      debugLog('SYSTEM', 'WebGLコンテキスト復旧（格納庫3Dプレビュー）');
    });
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a211b);
    this.scene.fog = new THREE.FogExp2(0x1a211b, 0.02);
    this.scene.environment = createWalkerEnvMap(this.renderer);
    this.scene.environmentIntensity = 0.52;

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.2, 120);

    // Industrial Hangar Lighting (balanced warm key + cool rim + subtle under-fill)
    const hemi = new THREE.HemisphereLight(0xdcead6, 0x3b3528, 1.35);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe6bf, 2.75);
    keyLight.position.set(8.5, 14.0, 11.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 40;
    const d = 9.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0006;
    this.scene.add(keyLight);

    const frontFill = new THREE.DirectionalLight(0xd9ebd0, 0.95);
    frontFill.position.set(-4.5, 5.0, 12.0);
    this.scene.add(frontFill);

    const rimLight = new THREE.DirectionalLight(0x7be0ff, 2.1);
    rimLight.position.set(-9.5, 8.5, -9.5);
    this.scene.add(rimLight);

    const bounceLight = new THREE.PointLight(0xf5b14c, 2.2, 22, 1.2);
    bounceLight.position.set(0, 2.0, 6.2);
    this.scene.add(bounceLight);

    // Hangar Floor
    const floorTex = createFloorGridTexture();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 42),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.78,
        metalness: 0.35,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.22;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Background Hangar Gantry Pillars (industrial depth framing)
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x252b24,
      roughness: 0.72,
      metalness: 0.45,
    });
    const beamMat = new THREE.MeshStandardMaterial({
      color: 0x353b32,
      roughness: 0.65,
      metalness: 0.55,
    });
    for (const px of [-7.5, 7.5]) {
      for (const pz of [-6.5, -12.5]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 12, 0.9), pillarMat);
        pillar.position.set(px, 5.8, pz);
        this.scene.add(pillar);
      }
    }
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.65, 0.8), beamMat);
    topBeam.position.set(0, 9.6, -6.5);
    this.scene.add(topBeam);

    // Subtle overhead sodium strip lamps
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffd28a });
    for (const lx of [-3.4, 0, 3.4]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.22), lampMat);
      lamp.position.set(lx, 9.22, -6.4);
      this.scene.add(lamp);
    }

    // Hydraulic Turntable Group (mech + platform rotate together)
    this.turntableGroup = new THREE.Group();
    this.scene.add(this.turntableGroup);

    const hazardTex = createHazardStripeTexture();
    const baseTopMat = new THREE.MeshStandardMaterial({
      color: 0x232922,
      roughness: 0.62,
      metalness: 0.52,
    });
    const baseSideMat = new THREE.MeshStandardMaterial({
      map: hazardTex,
      roughness: 0.65,
      metalness: 0.3,
    });
    const turntableMesh = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.85, 0.24, 32), [
      baseSideMat,
      baseTopMat,
      baseTopMat,
    ]);
    turntableMesh.position.y = -0.12;
    turntableMesh.receiveShadow = true;
    this.turntableGroup.add(turntableMesh);

    // Inner tactical deck rings
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.65, 2.78, 48),
      new THREE.MeshBasicMaterial({
        color: 0x9be885,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.015;
    this.turntableGroup.add(innerRing);

    this.pulseRingMat = new THREE.MeshBasicMaterial({
      color: 0xf0b252,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });
    const outerGlowRing = new THREE.Mesh(new THREE.RingGeometry(3.38, 3.52, 48), this.pulseRingMat);
    outerGlowRing.rotation.x = -Math.PI / 2;
    outerGlowRing.position.y = 0.018;
    this.turntableGroup.add(outerGlowRing);

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.bindPointerControls();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      if (this.canvas.parentElement) {
        this.resizeObserver.observe(this.canvas.parentElement);
      }
    }
    this.resize();
  }

  private bindPointerControls(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.canvas.setPointerCapture?.(e.pointerId);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.dragStartX;
      const dy = e.clientY - this.dragStartY;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.targetYaw -= dx * 0.011;
      this.targetPitch = Math.max(-0.08, Math.min(0.68, this.targetPitch + dy * 0.0075));
    });

    const endDrag = (e: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      try {
        this.canvas.releasePointerCapture?.(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    };
    this.canvas.addEventListener('pointerup', endDrag);
    this.canvas.addEventListener('pointercancel', endDrag);

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.targetDist = Math.max(5.6, Math.min(15.5, this.targetDist + e.deltaY * 0.006));
      },
      { passive: false }
    );
  }

  public initModel(playerWalkerTemplate: THREE.Group, rustedMetalTex: THREE.Texture | null): void {
    if (this.rig) {
      this.turntableGroup.remove(this.rig.root);
    }
    this.rig = createRigFromTemplate(playerWalkerTemplate, rustedMetalTex);
    this.rig.root.position.set(0, 0, 0);
    // Face the camera initially (+Z faces front of walker in model space; player mech faces -Z in combat, so rotate PI to face camera)
    this.rig.root.rotation.y = Math.PI;
    this.turntableGroup.add(this.rig.root);
    this.applyCurrentVisuals(false);
  }

  public setLoadout(equipped: EquippedLoadout): void {
    this.equipped = { ...equipped };
    if (!this.previewEquipped) {
      this.applyCurrentVisuals(true);
    }
  }

  public setPreviewLoadout(preview: EquippedLoadout | null): void {
    this.previewEquipped = preview ? { ...preview } : null;
    this.applyCurrentVisuals(true);
  }

  private customTint: { armorTint?: number; accentTint?: number; visorColor?: number } | null = null;

  public setCustomTint(tint: { armorTint?: number; accentTint?: number; visorColor?: number } | null): void {
    this.customTint = tint ? { ...tint } : null;
    this.applyCurrentVisuals(true);
  }

  private applyCurrentVisuals(triggerFlash: boolean): void {
    if (!this.rig) return;
    const active = this.previewEquipped ?? this.equipped;
    const st = computeWalkerStats(active);
    this.activeLocomotion = st.locomotion;
    applyWalkerVisualCustomization(this.rig, st, this.customTint ?? undefined);
    if (triggerFlash) {
      this.pulseFlash = 1.0;
    }
    if (this.visible) {
      this.renderOnce(0);
    }
  }

  public setCameraPreset(preset: HangarCameraPreset): void {
    if (preset === 'full') {
      this.targetYaw = 0.45;
      this.targetPitch = 0.14;
      this.targetDist = 14.2;
      this.targetLookY = 3.15;
    } else if (preset === 'weapons') {
      this.targetYaw = 0.55;
      this.targetPitch = 0.1;
      this.targetDist = 9.4;
      this.targetLookY = 4.1;
    } else if (preset === 'legs') {
      this.targetYaw = 0.62;
      this.targetPitch = 0.06;
      this.targetDist = 9.8;
      this.targetLookY = 1.7;
    } else if (preset === 'back') {
      this.targetYaw = Math.PI + 0.42;
      this.targetPitch = 0.2;
      this.targetDist = 12.2;
      this.targetLookY = 3.55;
    }
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
  }

  public isAutoRotate(): boolean {
    return this.autoRotate;
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const w = Math.max(240, Math.floor(parent ? parent.clientWidth : this.canvas.clientWidth || 320));
    const h = Math.max(220, Math.floor(parent ? parent.clientHeight : this.canvas.clientHeight || 340));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.visible) {
      this.renderOnce(0);
    }
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible) {
      this.resize();
      if (this.rafId === null) {
        this.lastTimeMs = performance.now();
        const loop = (now: number) => {
          if (!this.visible) {
            this.rafId = null;
            return;
          }
          const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimeMs) * 0.001));
          this.lastTimeMs = now;
          this.renderOnce(dt);
          this.rafId = requestAnimationFrame(loop);
        };
        this.rafId = requestAnimationFrame(loop);
      }
    } else if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private renderOnce(dt: number): void {
    if (this.autoRotate && !this.dragging && dt > 0) {
      this.targetYaw += dt * 0.36;
    }

    const smooth = dt > 0 ? 1 - Math.exp(-10 * dt) : 1;
    this.yaw += (this.targetYaw - this.yaw) * smooth;
    this.pitch += (this.targetPitch - this.pitch) * smooth;
    this.dist += (this.targetDist - this.dist) * smooth;
    this.lookY += (this.targetLookY - this.lookY) * smooth;

    if (this.pulseFlash > 0 && dt > 0) {
      this.pulseFlash = Math.max(0, this.pulseFlash - dt * 2.8);
    }
    this.pulseRingMat.color.setHex(this.pulseFlash > 0.05 ? 0x72f2ff : 0xf0b252);
    this.pulseRingMat.opacity = 0.32 + this.pulseFlash * 0.58;

    if (this.rig && dt > 0) {
      animateWalkerRig(this.rig, dt, 0, 0, false, undefined, this.activeLocomotion, false, {
        grounded: true,
        dashing: false,
        flying: false,
        vy: 0,
        forwardVel: 0,
        strafeVel: 0,
        aimPitch: 0,
        yaw: 0,
        weightFactor: 1.0,
      });
    }

    const horiz = Math.cos(this.pitch) * this.dist;
    const camX = Math.sin(this.yaw) * horiz;
    const camY = this.lookY + Math.sin(this.pitch) * this.dist;
    const camZ = Math.cos(this.yaw) * horiz;
    this.camera.position.set(camX, Math.max(0.6, camY), camZ);
    this.camera.lookAt(0, this.lookY, 0);

    this.renderer.render(this.scene, this.camera);
  }
}
