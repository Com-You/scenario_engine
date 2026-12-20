import { ArmorParts, ExtractionRouteId, ObjectiveCheckItem, PrepOutcome, WingmanOrder } from './types.js';
import { ExtractionZone, LootNode } from './world.js';
import { getPortraitContentHtml, getSpeakerMeta, PortraitId } from './portraits.js';

export interface WorldMarkerItem {
  kind: 'target' | 'defense' | 'loot' | 'enemy' | 'spare' | 'ally';
  label: string;
  dist: number;
  x: number; // viewport px
  y: number; // viewport px
  color: string;
  offscreen?: boolean;
  hpPct?: number;
  isHeavy?: boolean;
  tier?: 'grunt' | 'specialist' | 'elite' | 'ace';
  boostTag?: string;
}

export interface CompassTargetItem {
  shortTag: string;
  x: number;
  z: number;
  color: string;
  isPriority?: boolean;
}

export interface AimTargetInfo {
  label: string;
  hpPct: number;
  dist: number;
  inMeleeRange: boolean;
  isHeavy?: boolean;
  tier?: 'grunt' | 'specialist' | 'elite' | 'ace';
  boostTag?: string;
}

export interface HudUpdateData {
  unitName: string;
  modeBadge: string;
  locomotionLabel: string;
  onFoot: boolean;
  wingmanDisabled?: boolean;
  wingmanName: string;
  wingmanAlive: boolean;
  wingmanParked: boolean;
  wingmanHpPct: number;
  wingmanArmor: ArmorParts | null;
  wingmanHitFlash: number;
  wingmanOrder: WingmanOrder;
  lootValue: number;
  salvageCount: number;
  intelCount: number;
  missionMetricLabel: string;
  missionMetricValue: string;
  kills: number;
  elapsedSec: number;
  alertLevel: number; // 0..100
  pursuitZone: { x: number; z: number; radius: number } | null;
  armor: ArmorParts;
  pilotHp: number;
  fuel: number;
  maxFuel: number;
  heat: number;
  ammo: number;
  maxAmmo: number;
  reserveAmmo: number;
  reloading: boolean;
  reloadProgressR: number; // 0..1 (0 when not reloading)
  isMeleeR: boolean;
  weaponRName: string;
  weaponLName: string;
  ammoL: number;
  maxAmmoL: number;
  reserveAmmoL: number;
  reloadingL: boolean;
  reloadProgressL: number; // 0..1
  isMeleeL: boolean;
  shoulderLabel: string;
  shoulderCharges: number;
  shoulderMaxCharges: number;
  shoulderCooldown: number;
  shoulderMaxCooldown: number;
  packLabel: string;
  packCharges: number;
  packMaxCharges: number;
  packCooldown: number;
  packMaxCooldown: number;
  skillName: string;
  skillCode: string;
  skillIcon: string;
  skillAccent: string;
  skillCooldown: number;
  skillMaxCooldown: number;
  skillActiveTimer: number;
  skillActiveMaxDuration: number;
  skillReadyFlash: boolean;
  droneTimeLeft: number;
  altitude: number;
  flying: boolean;
  dashing: boolean;
  shotDashing?: boolean;
  sprinting: boolean;
  normalDashMode: boolean;
  crtNoiseMult: number;
  crtGlitchTimer?: number;
  partHitFlash?: ArmorParts;
  missionBannerText: string | null;
  missionBannerProgress: number; // 0..1
  missionBannerKind: 'clear' | 'phase' | 'defense' | null;
  missionClearAwaitingProceed: boolean;
  missionClearHoldProgress: number; // 0..1
  missionClearHolding: boolean;
  missionClearSubtitle: string;
  objectiveComplete: boolean;
  objectiveSummary: string;
  objectiveItems: ObjectiveCheckItem[];
  missionTypeLabel: string;
  compassTargets: CompassTargetItem[];
  interactPrompt: string | null;
  ejectProgress: number; // 0..1
  pointerLocked: boolean;
  gamepadConnected: boolean;
  gamepadName: string;
  hitMarkerTimer: number;
  hitMarkerKill: boolean;
  aimTarget: AimTargetInfo | null;
  worldMarkers: WorldMarkerItem[];
  playerX: number;
  playerZ: number;
  playerYaw: number;
  radarRange: number;
  wingmanPos: { x: number; z: number } | null;
  wingmanWaypoint: { x: number; z: number } | null;
  dronePos: { x: number; z: number } | null;
  sparePos: { x: number; z: number } | null;
  enemies: Array<{
    x: number;
    z: number;
    alive: boolean;
    isHeavy: boolean;
    isAce?: boolean;
    isTank?: boolean;
  }>;
  allies?: Array<{ x: number; z: number; alive: boolean; isTank: boolean; evacuated?: boolean }>;
  enemyPilots: Array<{ x: number; z: number; alive: boolean }>;
  lootNodes: LootNode[];
  destructibleTargets: Array<{ x: number; z: number; alive: boolean; label: string }>;
  defenseTarget: { x: number; z: number; hpPct: number; alive: boolean } | null;
  extractions: ExtractionZone[];
}

function partColor(pct: number): string {
  if (pct > 60) return '#8ac478';
  if (pct > 30) return '#d9963b';
  return '#d95342';
}

function shortWeaponName(name: string): string {
  const m = name.match(/「([^」]+)」/);
  if (m) return m[1];
  return name.replace(/^肩部/, '').slice(0, 14);
}

function bearingArrow(relRad: number): string {
  // relRad = 0 means straight ahead, +PI/2 right, -PI/2 left, PI behind
  const deg = (relRad * 180) / Math.PI;
  if (deg >= -22.5 && deg <= 22.5) return '↑';
  if (deg > 22.5 && deg < 67.5) return '↗';
  if (deg >= 67.5 && deg <= 112.5) return '→';
  if (deg > 112.5 && deg < 157.5) return '↘';
  if (deg < -22.5 && deg > -67.5) return '↖';
  if (deg <= -67.5 && deg >= -112.5) return '←';
  if (deg < -112.5 && deg > -157.5) return '↙';
  return '↓';
}

function inferSpeakerFromPrefix(msg: string): { speaker: PortraitId; cleanText: string } {
  const m = msg.match(/^([^「]+)「([\s\S]*)」$/);
  if (!m) {
    if (msg.includes('傍受通信')) return { speaker: 'enemy_comms', cleanText: msg };
    return { speaker: 'system', cleanText: msg };
  }
  const tag = m[1].trim();
  const body = `「${m[2]}」`;
  if (tag.includes('レン') || tag.includes('ハウンド')) return { speaker: 'ren', cleanText: body };
  if (tag.includes('サラ') || tag.includes('副操縦士') || tag.includes('僚機')) return { speaker: 'sara', cleanText: body };
  if (tag.includes('ゴルド')) return { speaker: 'gordo', cleanText: body };
  if (tag.includes('クロガネ')) return { speaker: 'kurogane', cleanText: body };
  if (tag.includes('エレナ')) return { speaker: 'elena', cleanText: body };
  if (tag.includes('傍受')) return { speaker: 'enemy_comms', cleanText: body };
  if (tag.includes('敵') || tag.includes('特務')) return { speaker: 'enemy_ace', cleanText: body };
  return { speaker: 'system', cleanText: `${tag}: ${m[2]}` };
}

export class HudRenderer {
  private radarCanvas: HTMLCanvasElement;
  private radarCtx: CanvasRenderingContext2D;
  private armorCanvas: HTMLCanvasElement;
  private armorCtx: CanvasRenderingContext2D;
  private gaugesCanvas: HTMLCanvasElement;
  private gaugesCtx: CanvasRenderingContext2D;
  private reticleCanvas: HTMLCanvasElement | null;
  private reticleCtx: CanvasRenderingContext2D | null;

  private elUnitName = document.getElementById('hud-unit-name')!;
  private elModeBadge = document.getElementById('hud-mode-badge')!;
  private elWingmanPanel = document.getElementById('hud-wingman-panel');
  private elWingmanLabel = document.getElementById('hud-wingman-label')!;
  private elWingmanStatus = document.getElementById('hud-wingman-status');
  private elWingmanHp = document.getElementById('hud-wingman-hp')!;
  private elWingmanBar = document.getElementById('hud-wingman-bar')!;
  private elWingmanHpBg = document.querySelector<HTMLElement>('#hud-wingman-panel .wingman-hp-bg');
  private elWingmanPartsRow = document.getElementById('hud-wingman-parts');
  private elOrdersBar = document.querySelector<HTMLElement>('.orders-bar');
  private elSwitchUnitBtn = document.getElementById('btn-switch-unit');
  private elWingmanParts = {
    head: document.getElementById('wm-hp-head'),
    arms: document.getElementById('wm-hp-arms'),
    torso: document.getElementById('wm-hp-torso'),
    legs: document.getElementById('wm-hp-legs'),
  };
  private radioAlertTimer: number | null = null;
  private elLoot = document.getElementById('hud-loot')!;
  private elIntel = document.getElementById('hud-intel')!;
  private elKills = document.getElementById('hud-kills')!;
  private elTimer = document.getElementById('hud-timer')!;
  private elAlert = document.getElementById('hud-alert')!;
  private elObjectiveStrip = document.getElementById('objective-strip')!;
  private elExtractCompass = document.getElementById('extract-compass')!;
  private elExtractBanner = document.getElementById('extract-banner')!;
  private elExtractTitle = document.getElementById('extract-title')!;
  private elExtractFill = document.getElementById('extract-bar-fill')!;
  private elMissionClearHold = document.getElementById('mission-clear-hold');
  private elMchPct = document.getElementById('mch-pct');
  private elMchSub = document.getElementById('mch-sub');
  private elMchBarFill = document.getElementById('mch-bar-fill');
  private elInteract = document.getElementById('interact-prompt')!;
  private elInteractText = document.getElementById('interact-prompt-text')!;
  private elEjectBarWrap = document.getElementById('eject-bar-wrap')!;
  private elEjectBarFill = document.getElementById('eject-bar-fill')!;
  private elAimHint = document.getElementById('aim-hint')!;
  private elRadio = document.getElementById('radio-feed')!;
  private elWarn = document.getElementById('malfunction-warn')!;
  private elWeaponRName = document.getElementById('hud-weapon-r-name')!;
  private elWeaponLName = document.getElementById('hud-weapon-l-name')!;
  private elShoulderName = document.getElementById('hud-shoulder-name')!;
  private elPackName = document.getElementById('hud-pack-name')!;
  private elWeaponR = document.getElementById('hud-weapon-r')!;
  private elWeaponL = document.getElementById('hud-weapon-l')!;
  private elShoulder = document.getElementById('hud-shoulder')!;
  private elPack = document.getElementById('hud-smoke')!;
  private elRowR = document.getElementById('wpn-row-r')!;
  private elRowL = document.getElementById('wpn-row-l')!;
  private elRowS = document.getElementById('wpn-row-s')!;
  private elRowP = document.getElementById('wpn-row-p')!;
  private elBarR = document.getElementById('wpn-bar-r')!;
  private elBarL = document.getElementById('wpn-bar-l')!;
  private elBarS = document.getElementById('wpn-bar-s')!;
  private elBarP = document.getElementById('wpn-bar-p')!;
  private elFlightState = document.getElementById('hud-flight-state')!;
  private elReserve = document.getElementById('hud-reserve-ammo')!;
  private elHudRoot = document.getElementById('hud')!;
  private elCrtOverlay = document.getElementById('crt-overlay')!;
  private elCrtStatic = document.getElementById('crt-static')!;
  private elSensorNoiseCanvas = document.getElementById('crt-sensor-noise') as HTMLCanvasElement | null;
  private sensorNoiseCtx: CanvasRenderingContext2D | null = null;
  private sensorNoiseImageData: ImageData | null = null;
  private elSensorChroma = document.getElementById('crt-sensor-chroma');
  private elSensorBanner = document.getElementById('sensor-damage-banner');
  private elSensorBannerText = document.getElementById('sensor-damage-text');
  private elPrepTags = document.getElementById('hud-prep-tags')!;
  private elGamepadBadge = document.getElementById('hud-gamepad-badge');

  // Progressive head/antenna sensor CRT interference state
  private sensorNoiseTime = 0;
  private sensorNoiseTickAccum = 0;
  private sensorBurstTimer = 0;
  private sensorBurstCooldown = 1.1;
  private sensorBurstStrength = 0;
  private sensorNoiseSeed = 0x2468ace1;
  private sensorNoiseWasActive = false;

  // Active Skill CRT Badge elements
  private elSkillBadge = document.getElementById('hud-skill-badge')!;
  private elSkillIcon = document.getElementById('hud-skill-icon')!;
  private elSkillCode = document.getElementById('hud-skill-code')!;
  private elSkillName = document.getElementById('hud-skill-name')!;
  private elSkillStatus = document.getElementById('hud-skill-status')!;
  private elSkillBarFill = document.getElementById('hud-skill-bar-fill')!;
  private skillFlashApplied = false;

  // Crosshair elements
  private elCrosshair = document.getElementById('crosshair')!;
  private elCrosshairTag = document.getElementById('crosshair-tag')!;
  private elChHitMarker = document.getElementById('ch-hit-marker')!;
  private elChReloadArc = document.getElementById('ch-reload-arc') as unknown as SVGCircleElement;
  private elChLockRing = document.getElementById('ch-lock-ring')!;

  // World markers pool
  private elWorldMarkers = document.getElementById('world-markers')!;
  private markerPool: HTMLDivElement[] = [];

  private orderEls: Record<WingmanOrder, HTMLElement> = {
    cover: document.getElementById('order-1')!,
    follow: document.getElementById('order-2')!,
    decoy: document.getElementById('order-3')!,
    move: document.getElementById('order-4')!,
    hold: document.getElementById('order-5')!,
  };

  private barEls = {
    head: { txt: document.getElementById('hp-head')!, bar: document.getElementById('bar-head')!, row: document.getElementById('armor-row-head')! },
    arms: { txt: document.getElementById('hp-arms')!, bar: document.getElementById('bar-arms')!, row: document.getElementById('armor-row-arms')! },
    torso: { txt: document.getElementById('hp-torso')!, bar: document.getElementById('bar-torso')!, row: document.getElementById('armor-row-torso')! },
    legs: { txt: document.getElementById('hp-legs')!, bar: document.getElementById('bar-legs')!, row: document.getElementById('armor-row-legs')! },
  };

  private sweepAngle = 0;
  private readonly reloadArcCircumference = 2 * Math.PI * 19; // r=19

  constructor() {
    this.radarCanvas = document.getElementById('radar-canvas') as HTMLCanvasElement;
    this.radarCtx = this.radarCanvas.getContext('2d')!;
    this.armorCanvas = document.getElementById('armor-canvas') as HTMLCanvasElement;
    this.armorCtx = this.armorCanvas.getContext('2d')!;
    this.gaugesCanvas = document.getElementById('gauges-canvas') as HTMLCanvasElement;
    this.gaugesCtx = this.gaugesCanvas.getContext('2d')!;
    this.reticleCanvas = document.getElementById('reticle-arcs-canvas') as HTMLCanvasElement | null;
    this.reticleCtx = this.reticleCanvas ? this.reticleCanvas.getContext('2d') : null;
    if (this.elSensorNoiseCanvas) {
      this.sensorNoiseCtx = this.elSensorNoiseCanvas.getContext('2d');
      if (this.sensorNoiseCtx) {
        this.sensorNoiseImageData = this.sensorNoiseCtx.createImageData(
          this.elSensorNoiseCanvas.width,
          this.elSensorNoiseCanvas.height
        );
      }
    }
  }

  public setRadioComm(speaker: PortraitId, text: string, voiceSpeak?: (speaker: PortraitId, text: string) => void): void {
    const meta = getSpeakerMeta(speaker);
    this.elRadio.style.borderLeftColor = meta.accentColor;
    this.elRadio.innerHTML =
      `<div class="radio-comm-row">` +
        `<div class="crt-portrait ${meta.frameClass} crt-portrait-sm">${getPortraitContentHtml(speaker)}</div>` +
        `<div class="radio-comm-body">` +
          `<div class="radio-comm-head" style="color:${meta.accentColor};">${meta.name} <span class="radio-comm-call">${meta.callsign}</span></div>` +
          `<div class="radio-comm-text">${text}</div>` +
        `</div>` +
      `</div>`;
    voiceSpeak?.(speaker, text);
  }

  public flashRadioAlert(level: 'warn' | 'critical'): void {
    if (this.radioAlertTimer !== null) {
      window.clearTimeout(this.radioAlertTimer);
      this.radioAlertTimer = null;
    }
    this.elRadio.classList.remove('radio-alert-warn', 'radio-alert-critical');
    void this.elRadio.offsetWidth;
    const cls = level === 'critical' ? 'radio-alert-critical' : 'radio-alert-warn';
    this.elRadio.classList.add(cls);
    this.radioAlertTimer = window.setTimeout(() => {
      this.elRadio.classList.remove('radio-alert-warn', 'radio-alert-critical');
      this.radioAlertTimer = null;
    }, level === 'critical' ? 3200 : 2100);
  }

  public setRadioMessage(msg: string): void {
    const parsed = inferSpeakerFromPrefix(msg);
    this.setRadioComm(parsed.speaker, parsed.cleanText);
  }

  public setPrepTags(outcomes: PrepOutcome[]): void {
    this.elPrepTags.innerHTML = '';
    for (const o of outcomes) {
      const span = document.createElement('span');
      span.className = o.success ? 'prep-tag' : 'prep-tag fail';
      span.textContent = `${o.name}:${o.success ? '成功' : '露見'}`;
      this.elPrepTags.appendChild(span);
    }
  }

  public clearWorldMarkers(): void {
    for (const el of this.markerPool) {
      el.style.display = 'none';
    }
  }

  public update(d: HudUpdateData, dt: number): void {
    this.sweepAngle = (this.sweepAngle + dt * 2.1) % (Math.PI * 2);

    this.elUnitName.textContent = d.unitName;
    this.elModeBadge.textContent = d.onFoot ? d.modeBadge : `${d.modeBadge}・${d.locomotionLabel}`;
    this.elModeBadge.style.borderColor = d.onFoot ? '#ff604d' : '#f0b252';
    this.elModeBadge.style.color = d.onFoot ? '#ff988a' : '#f7d08a';

    // Wingman status badge + prominent core HP bar + 4-part mini telemetry (hidden/compact in 1v1 no-wingman modes)
    if (d.wingmanDisabled) {
      this.elWingmanLabel.textContent = d.wingmanName || '1対1決闘（僚機なし）';
      this.elWingmanLabel.style.color = '#72e0ee';
      this.elWingmanHp.textContent = 'SOLO';
      this.elWingmanHp.style.color = '#72e0ee';
      if (this.elWingmanStatus) {
        this.elWingmanStatus.textContent = '1v1';
        this.elWingmanStatus.className = 'wingman-status-badge status-parked';
      }
      if (this.elWingmanPanel) {
        this.elWingmanPanel.className = 'wingman-panel status-parked';
      }
      if (this.elWingmanHpBg) this.elWingmanHpBg.style.display = 'none';
      if (this.elWingmanPartsRow) this.elWingmanPartsRow.style.display = 'none';
      if (this.elOrdersBar) this.elOrdersBar.style.display = 'none';
      if (this.elSwitchUnitBtn) this.elSwitchUnitBtn.style.display = 'none';
    } else {
      if (this.elWingmanHpBg) this.elWingmanHpBg.style.display = '';
      if (this.elWingmanPartsRow) this.elWingmanPartsRow.style.display = '';
      if (this.elOrdersBar) this.elOrdersBar.style.display = '';
      if (this.elSwitchUnitBtn) this.elSwitchUnitBtn.style.display = '';

      const wingPct = d.wingmanAlive ? Math.max(0, Math.min(100, Math.round(d.wingmanHpPct))) : 0;
      const wingStatus: 'ok' | 'damaged' | 'critical' | 'down' | 'parked' = !d.wingmanAlive
        ? 'down'
        : d.wingmanParked
        ? 'parked'
        : wingPct <= 25
        ? 'critical'
        : wingPct <= 50
        ? 'damaged'
        : 'ok';
      const wingStatusText =
        wingStatus === 'down'
          ? '大破'
          : wingStatus === 'parked'
          ? '待機中'
          : wingStatus === 'critical'
          ? '危険'
          : wingStatus === 'damaged'
          ? '損傷'
          : '正常';
      const wingBarCol =
        wingStatus === 'down' || wingStatus === 'critical'
          ? '#ff5a46'
          : wingStatus === 'damaged'
          ? '#f0b252'
          : wingStatus === 'parked'
          ? '#72e0ee'
          : '#8ac478';

      this.elWingmanLabel.textContent = d.wingmanName;
      this.elWingmanLabel.style.color =
        wingStatus === 'down' ? '#ff8475' : wingStatus === 'critical' ? '#ffb0a6' : '#edf4e2';
      this.elWingmanHp.textContent = d.wingmanAlive ? `${wingPct}%` : '0%';
      this.elWingmanHp.style.color = wingBarCol;
      this.elWingmanBar.style.width = `${wingPct}%`;
      this.elWingmanBar.style.background = wingBarCol;

      if (this.elWingmanStatus) {
        this.elWingmanStatus.textContent = wingStatusText;
        this.elWingmanStatus.className = `wingman-status-badge status-${wingStatus}`;
      }
      if (this.elWingmanPanel) {
        this.elWingmanPanel.className = `wingman-panel status-${wingStatus}${d.wingmanHitFlash > 0.05 ? ' hit-flash' : ''}`;
      }
      (['head', 'arms', 'torso', 'legs'] as const).forEach((part) => {
        const el = this.elWingmanParts[part];
        if (!el) return;
        const val = d.wingmanAlive && d.wingmanArmor ? Math.max(0, Math.round(d.wingmanArmor[part])) : 0;
        el.textContent = `${val}`;
        el.style.color = d.wingmanAlive ? partColor(val) : '#a84a3e';
      });

      (Object.keys(this.orderEls) as WingmanOrder[]).forEach((k) => {
        this.orderEls[k]?.classList.toggle('active', k === d.wingmanOrder);
      });
    }

    this.elLoot.textContent =
      d.salvageCount > 0
        ? `${d.lootValue.toLocaleString()} CR (+部品${d.salvageCount})`
        : `${d.lootValue.toLocaleString()} CR`;
    const intelLabelEl = document.getElementById('hud-intel-label');
    if (intelLabelEl) intelLabelEl.textContent = d.missionMetricLabel;
    this.elIntel.textContent = d.missionMetricValue;
    this.elKills.textContent = `${d.kills}`;

    const alertPct = Math.round(d.alertLevel);
    if (d.pursuitZone) {
      this.elAlert.textContent = `追撃中 (${alertPct}%)`;
      this.elAlert.style.color = '#ff604d';
    } else if (alertPct >= 45) {
      this.elAlert.textContent = `警戒 (${alertPct}%)`;
      this.elAlert.style.color = '#f0b252';
    } else {
      this.elAlert.textContent = `通常 (${alertPct}%)`;
      this.elAlert.style.color = '#9be885';
    }

    const mins = Math.floor(d.elapsedSec / 60);
    const secs = Math.floor(d.elapsedSec % 60);
    this.elTimer.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    // Chapter Mission Objective Strip
    this.elObjectiveStrip.classList.toggle('complete', d.objectiveComplete);
    if (d.objectiveComplete) {
      this.elObjectiveStrip.innerHTML = `<span class="obj-tag">★ MISSION CLEAR</span><span class="obj-item done">✓ 作戦目標達成！ 戦区制圧完了</span>`;
    } else {
      const itemsHtml = d.objectiveItems
        .map(
          (it) =>
            `<span class="obj-item${it.done ? ' done' : ''}">${it.done ? '✓' : '□'} ${it.label} ${it.progressText}</span>`
        )
        .join('');
      this.elObjectiveStrip.innerHTML = `<span class="obj-tag">【${d.missionTypeLabel}】</span>${itemsHtml}`;
    }

    // Tactical Objective Compass Strip
    this.updateObjectiveCompass(d);

    if (d.missionClearAwaitingProceed && this.elMissionClearHold) {
      this.elExtractBanner.classList.remove('active', 'locked');
      this.elMissionClearHold.classList.add('active');
      this.elMissionClearHold.classList.toggle('holding', d.missionClearHolding);
      const pct = Math.min(100, Math.max(0, d.missionClearHoldProgress * 100));
      if (this.elMchPct) {
        this.elMchPct.textContent = `${Math.round(pct)}%`;
      }
      if (this.elMchBarFill) {
        this.elMchBarFill.style.width = `${pct.toFixed(1)}%`;
      }
      if (this.elMchSub) {
        this.elMchSub.textContent = d.missionClearHolding
          ? '帰還シーケンス進行中――デブリーフィング通信確立中...'
          : d.missionClearSubtitle;
      }
    } else {
      this.elMissionClearHold?.classList.remove('active', 'holding');
      if (d.missionBannerText) {
        this.elExtractBanner.classList.add('active');
        this.elExtractBanner.classList.toggle('locked', d.missionBannerKind === 'phase');
        this.elExtractTitle.textContent = d.missionBannerText;
        this.elExtractFill.style.width = `${Math.min(100, Math.max(0, Math.round(d.missionBannerProgress * 100)))}%`;
        this.elExtractFill.style.background =
          d.missionBannerKind === 'clear'
            ? 'linear-gradient(90deg, #9be885, #f0b252)'
            : d.missionBannerKind === 'defense'
            ? 'linear-gradient(90deg, #4af0c8, #72e0ee)'
            : 'linear-gradient(90deg, #ff604d, #f0b252)';
      } else {
        this.elExtractBanner.classList.remove('active', 'locked');
      }
    }

    // Interact & Eject Progress Prompt
    if (d.interactPrompt) {
      this.elInteract.classList.add('active');
      this.elInteract.classList.toggle('ejecting', d.ejectProgress > 0.05);
      this.elInteractText.textContent = d.interactPrompt;
      if (d.ejectProgress > 0.05) {
        this.elEjectBarWrap.classList.remove('hidden');
        this.elEjectBarFill.style.width = `${Math.min(100, Math.round(d.ejectProgress * 100))}%`;
      } else {
        this.elEjectBarWrap.classList.add('hidden');
      }
    } else {
      this.elInteract.classList.remove('active', 'ejecting');
      this.elEjectBarWrap.classList.add('hidden');
    }

    // Subtle gamepad connected badge in HUD
    if (this.elGamepadBadge) {
      this.elGamepadBadge.classList.toggle('hidden', !d.gamepadConnected);
      if (d.gamepadConnected && d.gamepadName) {
        this.elGamepadBadge.title = `コントローラー接続中: ${d.gamepadName}`;
      }
    }

    // Subtle pointer-lock aim hint when unlocked (hidden when gamepad is connected)
    this.elAimHint.classList.toggle('hidden', d.pointerLocked || d.gamepadConnected);

    // Armor bars (when on foot, reflects fragile pilot vitality)
    const parts: ArmorParts = d.onFoot
      ? { head: d.pilotHp, arms: d.pilotHp, torso: d.pilotHp, legs: d.pilotHp }
      : d.armor;
    (['head', 'arms', 'torso', 'legs'] as const).forEach((k) => {
      const val = Math.max(0, Math.round(parts[k]));
      const col = partColor(val);
      this.barEls[k].txt.textContent = `${val}%`;
      this.barEls[k].txt.style.color = col;
      this.barEls[k].bar.style.width = `${val}%`;
      this.barEls[k].bar.style.background = col;
      this.barEls[k].row.classList.toggle('critical', val <= 35 || (d.onFoot && val <= 60));
      this.barEls[k].row.classList.toggle('part-hit-flash', (d.partHitFlash?.[k] ?? 0) > 0.06);
    });

    // Malfunction warnings & CRT sensor static
    const warns: string[] = [];
    if (d.onFoot) {
      if (d.wingmanAlive && d.sparePos) {
        warns.push('歩兵状態: [E]待機機体/後方拠点のサブ機へ搭乗 / [Tab]僚機切替 / [Q/X]対ウォーカー地雷');
      } else if (d.sparePos) {
        warns.push('歩兵状態: [E]待機機体 または 後方拠点のサブ機へ搭乗 / [Q/X]対ウォーカー地雷');
      } else if (d.wingmanAlive) {
        warns.push('歩兵状態: [E]待機機体へ再搭乗 / [Tab]僚機切替 / [Q/X]対ウォーカー地雷');
      } else {
        warns.push('歩兵状態: 被弾に注意し [Q/X]対ウォーカー地雷で生存・任務続行せよ');
      }
    } else {
      if (d.armor.legs < 60) warns.push('脚部損傷: 歩行/通常ダッシュ低下(スラスター有効)');
      if (d.armor.arms < 45) warns.push('腕部損傷: 精度・連射低下');
      if (d.armor.head <= 0) {
        warns.push('頭部センサー大破: 映像ノイズ最大・レーダー大幅低下');
      } else if (d.armor.head < 35) {
        warns.push('頭部センサー重度損傷: 映像乱れ・レーダー低下');
      } else if (d.armor.head < 70) {
        warns.push('頭部センサー損傷: 映像ノイズ発生');
      }
      if (d.armor.torso < 28) warns.push('警告: 胴体装甲限界！ [E長押し]緊急脱出');
      if (d.pursuitZone) warns.push('敵増援警戒中: 周囲の重装甲部隊に注意');
    }
    this.elWarn.textContent = warns.join(' / ');
    this.elWarn.classList.toggle('active', warns.length > 0);

    // Progressive CRT sensor interference from head/antenna damage + impact glitch merge
    this.updateSensorInterference(d, dt);

    // Crosshair feedback: spread, hit-marker, reload arc, target lock & melee range
    this.updateCrosshair(d);

    // Weapon & modular slot readouts with progress bars
    this.updateWeaponSlots(d);
    this.updateSkillBadge(d);

    this.drawArmorWireframe(parts, d.onFoot, d.partHitFlash);
    this.drawReticlePeripheralHud(d, parts);
    this.drawAnalogGauges(
      d.fuel / Math.max(1, d.maxFuel),
      d.onFoot ? d.pilotHp / 100 : d.heat / 100,
      d.isMeleeR ? 1 : d.ammo / Math.max(1, d.maxAmmo),
      d.isMeleeR ? '∞' : `${d.ammo}`,
      d.onFoot
    );
    this.drawRadar(d);
    this.updateWorldMarkers(d.worldMarkers);
  }

  public resetSensorInterference(): void {
    this.sensorBurstTimer = 0;
    this.sensorBurstStrength = 0;
    this.sensorBurstCooldown = 1.1;
    this.sensorNoiseTickAccum = 0;
    this.sensorNoiseWasActive = false;
    if (this.elSensorNoiseCanvas) {
      this.elSensorNoiseCanvas.style.opacity = '0';
      if (this.sensorNoiseCtx) {
        this.sensorNoiseCtx.clearRect(0, 0, this.elSensorNoiseCanvas.width, this.elSensorNoiseCanvas.height);
      }
    }
    if (this.elCrtOverlay) {
      this.elCrtOverlay.style.opacity = '';
      this.elCrtOverlay.style.backgroundPosition = '';
    }
    this.elCrtStatic.style.opacity = '0';
    this.elCrtStatic.style.transform = '';
    if (this.elSensorChroma) {
      this.elSensorChroma.style.opacity = '0';
      this.elSensorChroma.style.transform = '';
    }
    this.elHudRoot.classList.remove('sensor-glitch', 'sensor-glitch-heavy');
    if (this.elSensorBanner) {
      this.elSensorBanner.classList.remove('active', 'tier-heavy', 'tier-destroyed');
    }
  }

  private nextNoiseRand(): number {
    let x = this.sensorNoiseSeed | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.sensorNoiseSeed = x;
    return (x >>> 0) / 4294967296;
  }

  private updateSensorInterference(d: HudUpdateData, dt: number): void {
    const safeDt = Math.min(0.05, Math.max(0, dt));
    const hitGlitch = d.crtGlitchTimer ?? 0;
    const hitStaticOp = hitGlitch > 0 ? Math.min(0.84, 0.26 + hitGlitch * 1.35) : 0;

    // Human pilot on foot uses direct vision (no mech CRT optical sensor); head >= 70% is clean
    const headHp = d.onFoot ? 100 : Math.max(0, Math.min(100, d.armor.head));
    if (d.onFoot || headHp >= 70) {
      if (this.sensorNoiseWasActive) {
        this.resetSensorInterference();
      }
      this.elCrtStatic.style.opacity = hitStaticOp > 0.01 ? hitStaticOp.toFixed(2) : '0';
      return;
    }

    this.sensorNoiseWasActive = true;
    this.sensorNoiseTime += safeDt;

    // Damage tiers: light (35..69%), heavy (1..34%), destroyed (0%)
    const isDestroyed = headHp <= 0;
    const isHeavy = !isDestroyed && headHp < 35;

    // Better head parts still reduce static modestly (~20-25%), while keeping damage unmistakably readable
    const shieldScale = isDestroyed ? 1.0 : 0.72 + 0.28 * Math.max(0.25, Math.min(1.15, d.crtNoiseMult));
    const rawSeverity = isDestroyed
      ? 1.0
      : isHeavy
      ? 0.44 + ((35 - headHp) / 35) * 0.36
      : 0.14 + ((70 - headHp) / 35) * 0.28;
    const severity = Math.min(1.0, rawSeverity * shieldScale);

    // Periodic sync-tear / static glitch bursts
    if (this.sensorBurstTimer > 0) {
      this.sensorBurstTimer = Math.max(0, this.sensorBurstTimer - safeDt);
      if (this.sensorBurstTimer <= 0) {
        this.sensorBurstStrength = 0;
      }
    } else {
      this.sensorBurstCooldown -= safeDt;
      if (this.sensorBurstCooldown <= 0) {
        if (isDestroyed) {
          this.sensorBurstTimer = 0.22 + this.nextNoiseRand() * 0.26;
          this.sensorBurstStrength = 0.78 + this.nextNoiseRand() * 0.22;
          this.sensorBurstCooldown = 0.32 + this.nextNoiseRand() * 0.78;
        } else if (isHeavy) {
          this.sensorBurstTimer = 0.14 + this.nextNoiseRand() * 0.18;
          this.sensorBurstStrength = 0.52 + this.nextNoiseRand() * 0.34;
          this.sensorBurstCooldown = 0.85 + this.nextNoiseRand() * 1.25;
        } else {
          this.sensorBurstTimer = 0.08 + this.nextNoiseRand() * 0.1;
          this.sensorBurstStrength = 0.24 + this.nextNoiseRand() * 0.24;
          this.sensorBurstCooldown = 2.1 + this.nextNoiseRand() * 2.4;
        }
      }
    }

    const burst = this.sensorBurstTimer > 0 ? this.sensorBurstStrength : 0;

    // 1) Scanline jitter on #crt-overlay
    const scanBaseOp = 0.48 + severity * 0.24 + burst * 0.12;
    const scanJitterY =
      (Math.sin(this.sensorNoiseTime * (isDestroyed ? 42 : isHeavy ? 28 : 16)) * (0.7 + severity * 1.6) +
        (burst > 0 ? (this.nextNoiseRand() - 0.5) * 5.0 * burst : 0));
    this.elCrtOverlay.style.opacity = Math.min(0.86, scanBaseOp).toFixed(2);
    this.elCrtOverlay.style.backgroundPosition = `0px ${scanJitterY.toFixed(1)}px`;

    // 2) Fine CRT static layer (#crt-static) merged with impact glitch
    const sensorStaticOp = Math.min(
      0.78,
      severity * (0.24 + this.nextNoiseRand() * 0.22) + burst * 0.34
    );
    const mergedStaticOp = Math.max(hitStaticOp, sensorStaticOp);
    this.elCrtStatic.style.opacity = mergedStaticOp.toFixed(2);
    if (burst > 0.2) {
      const tearX = (this.nextNoiseRand() - 0.5) * (isDestroyed ? 14 : 8) * burst;
      this.elCrtStatic.style.transform = `translate3d(${tearX.toFixed(1)}px, 0, 0)`;
    } else if (this.elCrtStatic.style.transform) {
      this.elCrtStatic.style.transform = '';
    }

    // 3) Procedural CRT static snow + horizontal tear bands canvas (~24Hz)
    this.sensorNoiseTickAccum += safeDt;
    if (this.sensorNoiseTickAccum >= 0.042) {
      this.sensorNoiseTickAccum = 0;
      this.renderSensorNoiseCanvas(severity, burst, isHeavy, isDestroyed);
    }
    if (this.elSensorNoiseCanvas) {
      const canvasOp = isDestroyed
        ? Math.min(0.9, 0.66 + burst * 0.24)
        : isHeavy
        ? Math.min(0.76, 0.42 + severity * 0.28 + burst * 0.22)
        : Math.min(0.46, 0.18 + severity * 0.36 + burst * 0.18);
      this.elSensorNoiseCanvas.style.opacity = canvasOp.toFixed(2);
    }

    // 4) Chromatic / signal distortion layer + subtle HUD glitch classes
    if (this.elSensorChroma) {
      const chromaOp = isDestroyed
        ? 0.26 + burst * 0.36 + Math.abs(Math.sin(this.sensorNoiseTime * 9.5)) * 0.08
        : isHeavy
        ? 0.10 + burst * 0.30
        : burst * 0.14;
      if (chromaOp > 0.02) {
        const chromaX = (this.nextNoiseRand() - 0.5) * (isDestroyed ? 9 : 5) * (0.35 + burst);
        this.elSensorChroma.style.opacity = Math.min(0.72, chromaOp).toFixed(2);
        this.elSensorChroma.style.transform = `translate3d(${chromaX.toFixed(1)}px, 0, 0)`;
      } else {
        this.elSensorChroma.style.opacity = '0';
        this.elSensorChroma.style.transform = '';
      }
    }

    const hudGlitchOn = isDestroyed ? burst > 0.15 || Math.sin(this.sensorNoiseTime * 19) > 0.72 : isHeavy ? burst > 0.28 : burst > 0.4;
    const hudGlitchHeavyOn = isDestroyed && burst > 0.65;
    this.elHudRoot.classList.toggle('sensor-glitch', hudGlitchOn);
    this.elHudRoot.classList.toggle('sensor-glitch-heavy', hudGlitchHeavyOn);

    // 5) Dedicated top-center sensor warning banner for heavy/destroyed tiers
    if (this.elSensorBanner && this.elSensorBannerText) {
      if (isDestroyed) {
        this.elSensorBanner.classList.add('active', 'tier-destroyed');
        this.elSensorBanner.classList.remove('tier-heavy');
        this.elSensorBannerText.textContent = 'NO SIGNAL // 頭部センサー大破 (0%) — 予備光学映像稼働中';
      } else if (isHeavy) {
        this.elSensorBanner.classList.add('active', 'tier-heavy');
        this.elSensorBanner.classList.remove('tier-destroyed');
        this.elSensorBannerText.textContent = `警告 // 頭部センサー重度損傷 (${Math.round(headHp)}%) — 映像ノイズ・レーダー低下`;
      } else {
        this.elSensorBanner.classList.remove('active', 'tier-heavy', 'tier-destroyed');
      }
    }
  }

  private renderSensorNoiseCanvas(severity: number, burst: number, isHeavy: boolean, isDestroyed: boolean): void {
    const canvas = this.elSensorNoiseCanvas;
    const ctx = this.sensorNoiseCtx;
    const img = this.sensorNoiseImageData;
    if (!canvas || !ctx || !img) return;

    const w = canvas.width;
    const h = canvas.height;
    const data = img.data;
    const halfW = w * 0.5;
    const halfH = h * 0.5;

    // Base grain density & brightness; keep center sightline softer so aiming/combat remains playable
    const grainProb = Math.min(0.68, 0.05 + severity * 0.32 + burst * 0.22);
    const baseAlpha = Math.min(205, Math.round(48 + severity * 105 + burst * 55));

    // Rolling horizontal sync bar position
    const syncBarY = ((this.sensorNoiseTime * (isDestroyed ? 64 : 36)) % (h + 26)) - 13;
    const syncBarHalfH = isDestroyed ? 9 : isHeavy ? 6 : 0;

    // Precompute a few horizontal tear band rows for heavy/destroyed/burst
    const tearCount = isDestroyed ? 4 + (burst > 0.2 ? 3 : 0) : isHeavy ? 1 + (burst > 0.2 ? 3 : 0) : burst > 0.1 ? 1 : 0;
    const tearYs: number[] = [];
    const tearHs: number[] = [];
    for (let i = 0; i < tearCount; i++) {
      tearYs.push(Math.floor(this.nextNoiseRand() * h));
      tearHs.push(1 + Math.floor(this.nextNoiseRand() * (isDestroyed ? 5 : 3)));
    }

    for (let y = 0; y < h; y++) {
      const dyNorm = (y - halfH) / halfH;
      const dy2 = dyNorm * dyNorm;

      let inTear = false;
      for (let t = 0; t < tearYs.length; t++) {
        if (y >= tearYs[t] && y < tearYs[t] + tearHs[t]) {
          inTear = true;
          break;
        }
      }
      const inSyncBar = syncBarHalfH > 0 && Math.abs(y - syncBarY) < syncBarHalfH;
      const rowBoost = inTear ? 0.42 : inSyncBar ? 0.22 : 0;

      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) << 2;
        const dxNorm = (x - halfW) / halfW;
        // Radial center-relief mask: ~0.42 at exact crosshair center, ~1.0 toward edges
        const distSq = Math.min(1.0, dxNorm * dxNorm + dy2);
        const centerMask = isDestroyed ? 0.44 + distSq * 0.56 : 0.36 + distSq * 0.64;

        const r = this.nextNoiseRand();
        const threshold = (grainProb + rowBoost) * centerMask;

        if (r < threshold) {
          const lum = 135 + Math.floor(this.nextNoiseRand() * 120);
          if (inTear && this.nextNoiseRand() < 0.34) {
            // Subtle CRT phosphor amber/cyan/red tear streak
            const tint = this.nextNoiseRand();
            if (tint < 0.45) {
              data[idx] = Math.min(255, lum + 30);
              data[idx + 1] = Math.floor(lum * 0.72);
              data[idx + 2] = Math.floor(lum * 0.45);
            } else if (tint < 0.8) {
              data[idx] = Math.floor(lum * 0.52);
              data[idx + 1] = Math.min(255, lum + 20);
              data[idx + 2] = Math.min(255, lum + 25);
            } else {
              data[idx] = Math.floor(lum * 0.78);
              data[idx + 1] = Math.min(255, lum + 24);
              data[idx + 2] = Math.floor(lum * 0.72);
            }
          } else {
            // Classic weathered green-white CRT phosphor static
            data[idx] = Math.floor(lum * 0.84);
            data[idx + 1] = Math.min(255, Math.floor(lum * 1.02));
            data[idx + 2] = Math.floor(lum * 0.80);
          }
          const pxAlpha = Math.min(230, Math.round((baseAlpha + (inTear ? 55 : 0)) * centerMask));
          data[idx + 3] = pxAlpha;
        } else {
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
          data[idx + 3] = 0;
        }
      }
    }

    ctx.putImageData(img, 0, 0);

    // Crisp horizontal sync-tear glitch bars during heavy/destroyed/burst
    if (tearCount > 0) {
      for (let i = 0; i < tearYs.length; i++) {
        const ty = tearYs[i];
        const th = tearHs[i];
        const barAlpha = isDestroyed ? 0.24 + burst * 0.22 : 0.14 + burst * 0.18;
        ctx.fillStyle =
          i % 2 === 0
            ? `rgba(182, 226, 168, ${barAlpha.toFixed(2)})`
            : `rgba(240, 178, 92, ${(barAlpha * 0.85).toFixed(2)})`;
        const barX = Math.floor(this.nextNoiseRand() * w * 0.35);
        const barW = Math.floor(w * (0.45 + this.nextNoiseRand() * 0.55));
        ctx.fillRect(barX, ty, barW, th);
      }
    }
  }

  private updateSkillBadge(d: HudUpdateData): void {
    this.elSkillBadge.style.setProperty('--skill-accent', d.onFoot ? '#f0b252' : d.skillAccent);
    if (d.onFoot) {
      this.elSkillBadge.classList.toggle('disabled-foot', d.packCharges <= 0);
      this.elSkillBadge.classList.toggle('cooling', d.packCooldown > 0.05);
      this.elSkillBadge.classList.remove('active-buff', 'ready-flash');
      this.elSkillIcon.textContent = '◈';
      this.elSkillCode.textContent = 'INFANTRY // [Q / X] 設置';
      this.elSkillName.textContent = '対ウォーカー地雷';
      this.elSkillStatus.textContent =
        d.packCooldown > 0.05 ? `${d.packCooldown.toFixed(1)}s` : d.packCharges > 0 ? `×${d.packCharges}` : 'EMPTY';
      const frac =
        d.packCooldown > 0.05
          ? 1 - d.packCooldown / Math.max(0.1, d.packMaxCooldown)
          : d.packCharges / Math.max(1, d.packMaxCharges);
      this.elSkillBarFill.style.width = `${Math.max(0, Math.min(100, Math.round(frac * 100)))}%`;
      this.skillFlashApplied = false;
      return;
    }

    this.elSkillBadge.classList.remove('disabled-foot');
    this.elSkillIcon.textContent = d.skillIcon;
    this.elSkillName.textContent = d.skillName;

    if (d.skillActiveTimer > 0.05) {
      const frac = d.skillActiveTimer / Math.max(0.1, d.skillActiveMaxDuration);
      this.elSkillCode.textContent = `${d.skillCode} / 発動中`;
      this.elSkillStatus.textContent = `ACTIVE ${d.skillActiveTimer.toFixed(1)}s`;
      this.elSkillBarFill.style.width = `${Math.max(0, Math.min(100, Math.round(frac * 100)))}%`;
      this.elSkillBadge.classList.add('active-buff');
      this.elSkillBadge.classList.remove('cooling');
      this.skillFlashApplied = false;
    } else if (d.skillCooldown > 0.05) {
      const frac = 1 - d.skillCooldown / Math.max(0.1, d.skillMaxCooldown);
      this.elSkillCode.textContent = `${d.skillCode} / チャージ中`;
      this.elSkillStatus.textContent = `CT ${d.skillCooldown.toFixed(1)}s`;
      this.elSkillBarFill.style.width = `${Math.max(0, Math.min(100, Math.round(frac * 100)))}%`;
      this.elSkillBadge.classList.add('cooling');
      this.elSkillBadge.classList.remove('active-buff', 'ready-flash');
      this.skillFlashApplied = false;
    } else {
      this.elSkillCode.textContent = `${d.skillCode} / 特殊スキル`;
      this.elSkillStatus.textContent = 'READY';
      this.elSkillBarFill.style.width = '100%';
      this.elSkillBadge.classList.remove('cooling', 'active-buff');
      if (d.skillReadyFlash && !this.skillFlashApplied) {
        this.skillFlashApplied = true;
        this.elSkillBadge.classList.remove('ready-flash');
        void this.elSkillBadge.offsetWidth;
        this.elSkillBadge.classList.add('ready-flash');
      } else if (!d.skillReadyFlash) {
        this.skillFlashApplied = false;
      }
    }
  }

  private updateObjectiveCompass(d: HudUpdateData): void {
    const htmlParts: string[] = [];
    for (const ct of d.compassTargets) {
      const dx = ct.x - d.playerX;
      const dz = ct.z - d.playerZ;
      const dist = Math.round(Math.hypot(dx, dz));
      const worldAngle = Math.atan2(dx, -dz);
      let rel = worldAngle + d.playerYaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      const arrow = bearingArrow(rel);
      const reqTag = ct.isPriority ? `<span style="color:#d9963b;font-weight:700;">◆</span>` : '';
      htmlParts.push(
        `<span class="compass-item${ct.isPriority ? ' required-route' : ''}" style="border-left-color:${ct.isPriority ? '#d9963b' : ct.color};">` +
          `<span class="compass-arrow" style="color:${ct.color};">${arrow}</span>` +
          `${reqTag}` +
          `<span class="compass-tag" style="color:${ct.color};">${ct.shortTag}</span>` +
          `<span class="compass-dist">${dist}m</span>` +
        `</span>`
      );
    }
    this.elExtractCompass.innerHTML = htmlParts.join('');
  }

  private updateCrosshair(d: HudUpdateData): void {
    const spreadScale = !d.onFoot && d.armor.arms < 50 ? 1.32 : 1.0;
    this.elCrosshair.style.transform = `translate(-50%, -50%) scale(${spreadScale})`;

    // Hit marker flash
    if (d.hitMarkerTimer > 0) {
      const alpha = Math.min(1, d.hitMarkerTimer * 4.5);
      this.elChHitMarker.style.opacity = alpha.toFixed(2);
      this.elChHitMarker.classList.toggle('kill', d.hitMarkerKill);
    } else {
      this.elChHitMarker.style.opacity = '0';
      this.elChHitMarker.classList.remove('kill');
    }

    // Reload / Overheat radial arc around reticle
    const reloadFrac = Math.max(d.reloadProgressR, d.reloadProgressL);
    if (reloadFrac > 0.01) {
      this.elChReloadArc.style.opacity = '0.95';
      this.elChReloadArc.style.stroke = '#d9963b';
      this.elChReloadArc.style.strokeDasharray = `${this.reloadArcCircumference.toFixed(1)}`;
      this.elChReloadArc.style.strokeDashoffset = `${(this.reloadArcCircumference * (1 - reloadFrac)).toFixed(1)}`;
    } else if (d.heat > 78) {
      this.elChReloadArc.style.opacity = '0.9';
      this.elChReloadArc.style.stroke = '#d95342';
      const heatFrac = Math.min(1, (d.heat - 78) / 22);
      this.elChReloadArc.style.strokeDasharray = `${this.reloadArcCircumference.toFixed(1)}`;
      this.elChReloadArc.style.strokeDashoffset = `${(this.reloadArcCircumference * (1 - heatFrac)).toFixed(1)}`;
    } else {
      this.elChReloadArc.style.opacity = '0';
    }

    // Target lock ring & reticle status tag
    const hasTarget = Boolean(d.aimTarget);
    const meleeReady = Boolean(d.aimTarget?.inMeleeRange);
    this.elChLockRing.classList.toggle('locked', hasTarget);
    this.elChLockRing.classList.toggle('melee', meleeReady);

    if (d.aimTarget) {
      this.elCrosshairTag.classList.add('active');
      this.elCrosshairTag.classList.toggle('melee', meleeReady);
      this.elCrosshairTag.classList.toggle('warn', false);
      const boostSuffix = d.aimTarget.boostTag ? ` [${d.aimTarget.boostTag}]` : '';
      this.elCrosshairTag.textContent = meleeReady
        ? `[近接射程] ${d.aimTarget.label} (${d.aimTarget.hpPct}% / ${d.aimTarget.dist}m)${boostSuffix}`
        : `${d.aimTarget.label}  HP ${d.aimTarget.hpPct}%  ${d.aimTarget.dist}m${boostSuffix}`;
    } else if (d.reloading || d.reloadingL) {
      this.elCrosshairTag.classList.add('active', 'warn');
      this.elCrosshairTag.classList.remove('melee');
      this.elCrosshairTag.textContent = 'リロード中...';
    } else if (d.heat >= 92) {
      this.elCrosshairTag.classList.add('active', 'warn');
      this.elCrosshairTag.classList.remove('melee');
      this.elCrosshairTag.textContent = '過熱警告 — 冷却待機';
    } else {
      this.elCrosshairTag.classList.remove('active', 'melee', 'warn');
    }
  }

  private updateWeaponSlots(d: HudUpdateData): void {
    if (d.onFoot) {
      this.elWeaponRName.textContent = '携帯カービン';
      this.elWeaponR.textContent = d.reloading ? '装填中' : `${d.ammo} / ${d.reserveAmmo}`;
      this.elBarR.style.width = `${Math.round((d.reloading ? d.reloadProgressR : d.ammo / Math.max(1, d.maxAmmo)) * 100)}%`;
      this.elRowR.classList.toggle('reloading', d.reloading);
      this.elRowR.classList.toggle('empty', !d.reloading && d.ammo <= 0 && d.reserveAmmo <= 0);

      this.elWeaponLName.textContent = '左手装備なし';
      this.elWeaponL.textContent = '---';
      this.elBarL.style.width = '0%';
      this.elRowL.classList.remove('reloading', 'empty');

      this.elShoulderName.textContent = '肩部装備なし';
      this.elShoulder.textContent = '---';
      this.elBarS.style.width = '0%';
      this.elRowS.classList.remove('cooldown', 'empty');

      this.elPackName.textContent = '対ウォーカー地雷';
      this.elPack.textContent = d.packCooldown > 0.05 ? `${d.packCooldown.toFixed(1)}s` : `×${d.packCharges}`;
      const mineBar = d.packCooldown > 0.05 ? 1 - d.packCooldown / Math.max(0.1, d.packMaxCooldown) : d.packCharges / Math.max(1, d.packMaxCharges);
      this.elBarP.style.width = `${Math.max(0, Math.min(100, Math.round(mineBar * 100)))}%`;
      this.elRowP.classList.toggle('cooldown', d.packCooldown > 0.05);
      this.elRowP.classList.toggle('empty', d.packCharges <= 0);

      this.elFlightState.textContent =
        d.altitude > 0.25
          ? `歩兵・跳躍中 (${d.altitude.toFixed(1)}m)`
          : d.dashing
          ? '歩兵・緊急回避!'
          : d.sprinting
          ? '歩兵・スプリント'
          : '歩兵・隠密移動';
      this.elFlightState.style.color = d.dashing ? '#f0b252' : '#b4c2a7';
      this.elReserve.textContent = d.reloading ? '装填中...' : `予備弾 ${d.reserveAmmo}`;
      return;
    }

    // Right hand
    const emptyR = !d.isMeleeR && !d.reloading && d.ammo <= 0 && d.reserveAmmo <= 0;
    this.elWeaponRName.textContent = shortWeaponName(d.weaponRName);
    this.elWeaponR.textContent = d.isMeleeR
      ? d.weaponRName.includes('素手')
        ? '素手 ∞'
        : '近接 ∞'
      : d.reloading
      ? '装填中'
      : emptyR
      ? '弾切/投擲可'
      : `${d.ammo} / ${d.reserveAmmo}`;
    const barR = d.isMeleeR ? 1 : d.reloading ? d.reloadProgressR : d.ammo / Math.max(1, d.maxAmmo);
    this.elBarR.style.width = `${Math.max(0, Math.min(100, Math.round(barR * 100)))}%`;
    this.elRowR.classList.toggle('reloading', d.reloading);
    this.elRowR.classList.toggle('empty', emptyR);
    this.elRowR.classList.toggle('melee-ready', d.isMeleeR && Boolean(d.aimTarget?.inMeleeRange));

    // Left hand
    const emptyL = !d.isMeleeL && !d.reloadingL && d.ammoL <= 0 && d.reserveAmmoL <= 0;
    this.elWeaponLName.textContent = shortWeaponName(d.weaponLName);
    this.elWeaponL.textContent = d.isMeleeL
      ? d.weaponLName.includes('素手')
        ? '素手 ∞'
        : '近接 ∞'
      : d.reloadingL
      ? '装填中'
      : emptyL
      ? '弾切/投擲可'
      : `${d.ammoL} / ${d.reserveAmmoL}`;
    const barL = d.isMeleeL ? 1 : d.reloadingL ? d.reloadProgressL : d.ammoL / Math.max(1, d.maxAmmoL);
    this.elBarL.style.width = `${Math.max(0, Math.min(100, Math.round(barL * 100)))}%`;
    this.elRowL.classList.toggle('reloading', d.reloadingL);
    this.elRowL.classList.toggle('empty', emptyL);
    this.elRowL.classList.toggle('melee-ready', d.isMeleeL && Boolean(d.aimTarget?.inMeleeRange));

    // Shoulder
    this.elShoulderName.textContent = shortWeaponName(d.shoulderLabel);
    this.elShoulder.textContent = d.shoulderCooldown > 0.05 ? `${d.shoulderCooldown.toFixed(1)}s` : `×${d.shoulderCharges}`;
    const barS =
      d.shoulderCooldown > 0.05
        ? 1 - d.shoulderCooldown / Math.max(0.1, d.shoulderMaxCooldown)
        : d.shoulderCharges / Math.max(1, d.shoulderMaxCharges);
    this.elBarS.style.width = `${Math.max(0, Math.min(100, Math.round(barS * 100)))}%`;
    this.elRowS.classList.toggle('cooldown', d.shoulderCooldown > 0.05);
    this.elRowS.classList.toggle('empty', d.shoulderCharges <= 0);

    // Backpack
    this.elPackName.textContent = d.packLabel;
    this.elPack.textContent =
      d.droneTimeLeft > 0.1
        ? `稼働${d.droneTimeLeft.toFixed(0)}s`
        : d.packCooldown > 0.05
        ? `${d.packCooldown.toFixed(1)}s`
        : `×${d.packCharges}`;
    const barP =
      d.packCooldown > 0.05
        ? 1 - d.packCooldown / Math.max(0.1, d.packMaxCooldown)
        : d.packCharges / Math.max(1, d.packMaxCharges);
    this.elBarP.style.width = `${Math.max(0, Math.min(100, Math.round(barP * 100)))}%`;
    this.elRowP.classList.toggle('cooldown', d.packCooldown > 0.05);
    this.elRowP.classList.toggle('empty', d.packCharges <= 0 && d.droneTimeLeft <= 0.1);

    if (d.shotDashing) {
      this.elFlightState.textContent = d.altitude > 0.25 ? '空中ショットダッシュ!' : 'ショットダッシュ!';
      this.elFlightState.style.color = '#a8f8ff';
    } else if (d.flying && d.dashing) {
      this.elFlightState.textContent = `飛行＋スラスター! ${d.altitude.toFixed(1)}m`;
      this.elFlightState.style.color = '#72f2ff';
    } else if (d.flying) {
      this.elFlightState.textContent = `飛行噴射 ALT ${d.altitude.toFixed(1)}m`;
      this.elFlightState.style.color = '#72f2ff';
    } else if (d.dashing) {
      this.elFlightState.textContent = 'スラスターダッシュ! (脚損無効)';
      this.elFlightState.style.color = '#72f2ff';
    } else if (d.sprinting) {
      this.elFlightState.textContent =
        d.armor.legs < 60 ? '通常ダッシュ(脚部損傷低下)' : '通常ダッシュ中 [Alt:徒歩]';
      this.elFlightState.style.color = d.armor.legs < 60 ? '#f0b252' : '#9be885';
    } else if (d.altitude > 0.25) {
      this.elFlightState.textContent = `滞空中 ALT ${d.altitude.toFixed(1)}m`;
      this.elFlightState.style.color = '#9be885';
    } else if (d.onFoot) {
      this.elFlightState.textContent = '歩兵モード';
      this.elFlightState.style.color = '#f0b252';
    } else if (d.normalDashMode) {
      this.elFlightState.textContent =
        d.armor.legs < 60 ? '移動: 通常ダッシュ(脚損)' : '移動: 通常ダッシュ [Alt:徒歩]';
      this.elFlightState.style.color = d.armor.legs < 60 ? '#f0b252' : '#9be885';
    } else {
      this.elFlightState.textContent = '移動: 徒歩 [Alt:ダッシュ]';
      this.elFlightState.style.color = '#c7d4bc';
    }
    this.elReserve.textContent = d.reloading || d.reloadingL ? 'リロード中...' : `排熱 ${Math.round(d.heat)}%`;
  }

  private updateWorldMarkers(items: WorldMarkerItem[]): void {
    // Grow pool if needed
    while (this.markerPool.length < items.length) {
      const div = document.createElement('div');
      div.className = 'wm-item';
      this.elWorldMarkers.appendChild(div);
      this.markerPool.push(div);
    }

    for (let i = 0; i < this.markerPool.length; i++) {
      const el = this.markerPool[i];
      if (i >= items.length) {
        el.style.display = 'none';
        continue;
      }
      const m = items[i];
      el.style.display = 'flex';
      el.style.transform = `translate3d(${Math.round(m.x)}px, ${Math.round(m.y)}px, 0) translate(-50%, -100%)`;
      const tierCls = m.tier === 'ace' ? ' wm-ace' : m.tier === 'elite' ? ' wm-elite' : '';
      el.className = `wm-item wm-${m.kind}${m.offscreen ? ' wm-edge' : ''}${m.isHeavy ? ' wm-heavy' : ''}${tierCls}`;
      el.style.setProperty('--wm-color', m.color);

      if ((m.kind === 'enemy' || m.kind === 'target' || m.kind === 'defense' || m.kind === 'ally') && m.hpPct !== undefined) {
        const boostHtml = m.boostTag ? ` <span style="color:#72f2ff;">${m.boostTag}</span>` : '';
        el.innerHTML =
          `<div class="wm-label">${m.label}${boostHtml} <span class="wm-dist">${m.dist}m</span></div>` +
          `<div class="wm-hp-bg"><div class="wm-hp-fill" style="width:${m.hpPct}%;background:${m.color};"></div></div>`;
      } else {
        el.innerHTML =
          `<div class="wm-pill">` +
            `<span class="wm-dot" style="background:${m.color};"></span>` +
            `<span>${m.label}</span>` +
            `<span class="wm-dist">${m.dist}m</span>` +
          `</div>`;
      }
    }
  }

  private drawArmorWireframe(parts: ArmorParts, onFoot: boolean, partHitFlash?: ArmorParts): void {
    const ctx = this.armorCtx;
    const w = this.armorCanvas.width;
    const h = this.armorCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle tactical grid backdrop
    ctx.strokeStyle = 'rgba(155, 232, 133, 0.12)';
    ctx.lineWidth = 1;
    for (let gx = 16; gx < w; gx += 20) {
      ctx.beginPath();
      ctx.moveTo(gx, 4);
      ctx.lineTo(gx, h - 4);
      ctx.stroke();
    }
    for (let gy = 16; gy < h; gy += 20) {
      ctx.beginPath();
      ctx.moveTo(4, gy);
      ctx.lineTo(w - 4, gy);
      ctx.stroke();
    }

    const drawPart = (x: number, y: number, pw: number, ph: number, hp: number, flashAmt: number, label?: string) => {
      const col = partColor(hp);
      const critical = hp <= 35;
      const hitHot = flashAmt > 0.05;
      ctx.save();
      ctx.fillStyle = hitHot
        ? `rgba(255, 86, 52, ${(0.42 + flashAmt * 0.45).toFixed(2)})`
        : critical
        ? col + '6e'
        : col + '3d';
      ctx.strokeStyle = hitHot ? '#fff0d8' : col;
      ctx.lineWidth = hitHot ? 3.0 : critical ? 2.6 : 2.0;
      if (hitHot) {
        ctx.shadowColor = '#ff4a32';
        ctx.shadowBlur = 12;
      } else if (critical) {
        ctx.shadowColor = '#ff604d';
        ctx.shadowBlur = 8;
      }
      ctx.fillRect(x, y, pw, ph);
      ctx.strokeRect(x, y, pw, ph);
      ctx.restore();

      if (label) {
        ctx.fillStyle = '#f3faeb';
        ctx.font = 'bold 10px SpaceMono, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + pw / 2, y + ph / 2);
      }
    };

    const sx = w / 116;
    const sy = h / 136;
    const r = (x: number, y: number, pw: number, ph: number, hp: number, partKey: keyof ArmorParts, label?: string) =>
      drawPart(x * sx, y * sy, pw * sx, ph * sy, hp, partHitFlash?.[partKey] ?? 0, label);

    if (onFoot) {
      r(44, 12, 28, 24, parts.head, 'head', `${Math.round(parts.head)}`);
      r(38, 40, 40, 42, parts.torso, 'torso', `${Math.round(parts.torso)}`);
      r(22, 42, 12, 34, parts.arms, 'arms');
      r(82, 42, 12, 34, parts.arms, 'arms');
      r(39, 86, 16, 42, parts.legs, 'legs');
      r(61, 86, 16, 42, parts.legs, 'legs');
      return;
    }

    // Joint connector lines
    ctx.strokeStyle = 'rgba(155, 232, 133, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(58 * sx, 28 * sy);
    ctx.lineTo(58 * sx, 84 * sy);
    ctx.moveTo(24 * sx, 46 * sy);
    ctx.lineTo(92 * sx, 46 * sy);
    ctx.stroke();

    // Head sensor dome
    r(40, 8, 36, 22, parts.head, 'head', `${Math.round(parts.head)}%`);
    // Torso cockpit chassis
    r(32, 34, 52, 44, parts.torso, 'torso', `${Math.round(parts.torso)}%`);
    // Left & Right armored arms
    r(10, 36, 18, 44, parts.arms, 'arms', 'L');
    r(88, 36, 18, 48, parts.arms, 'arms', 'R');
    // Left & Right heavy legs
    r(30, 82, 24, 46, parts.legs, 'legs', `${Math.round(parts.legs)}%`);
    r(62, 82, 24, 46, parts.legs, 'legs', `${Math.round(parts.legs)}%`);
  }

  private drawReticlePeripheralHud(d: HudUpdateData, parts: ArmorParts): void {
    if (!this.reticleCanvas || !this.reticleCtx) return;
    const ctx = this.reticleCtx;
    const w = this.reticleCanvas.width;
    const h = this.reticleCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    ctx.clearRect(0, 0, w, h);

    const heatRatio = Math.max(0, Math.min(1, d.onFoot ? d.pilotHp / 100 : d.heat / 100));
    const arcR = 114;
    const arcSpan = 1.06;

    // --- RIGHT CURVED ARC: HEAT / THERMAL (or PILOT HP when on foot) ---
    const rightStart = -arcSpan * 0.5;
    const rightEnd = arcSpan * 0.5;
    const arcColor = d.onFoot
      ? heatRatio <= 0.55
        ? '#d95342'
        : '#8ac478'
      : heatRatio > 0.78
      ? '#d95342'
      : heatRatio > 0.5
      ? '#d9963b'
      : '#6db8c4';

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, arcR, rightStart, rightEnd);
    ctx.strokeStyle = 'rgba(10, 12, 9, 0.76)';
    ctx.lineWidth = 9;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, arcR, rightStart, rightEnd);
    ctx.strokeStyle = 'rgba(196, 202, 184, 0.16)';
    ctx.lineWidth = 5;
    ctx.stroke();

    if (heatRatio > 0.01) {
      const fillStart = rightEnd - (rightEnd - rightStart) * heatRatio;
      ctx.beginPath();
      ctx.arc(cx, cy, arcR, fillStart, rightEnd);
      ctx.strokeStyle = arcColor;
      ctx.lineWidth = (!d.onFoot && heatRatio > 0.78) || (d.onFoot && heatRatio <= 0.55) ? 6.5 : 5;
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(8, 10, 7, 0.8)';
    ctx.lineWidth = 1.5;
    for (let i = 1; i < 6; i++) {
      const a = rightStart + ((rightEnd - rightStart) * i) / 6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (arcR - 5), cy + Math.sin(a) * (arcR - 5));
      ctx.lineTo(cx + Math.cos(a) * (arcR + 5), cy + Math.sin(a) * (arcR + 5));
      ctx.stroke();
    }

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(10, 12, 9, 0.8)';
    ctx.fillRect(cx + arcR + 11, cy - 16, 50, 32);
    ctx.fillStyle = arcColor;
    ctx.fillRect(cx + arcR + 11, cy - 16, 2.5, 32);
    ctx.fillStyle = '#9ea595';
    ctx.font = 'bold 9px ChakraPetch, sans-serif';
    ctx.fillText(d.onFoot ? 'VITAL' : heatRatio > 0.85 ? 'WARN' : 'HEAT', cx + arcR + 17, cy - 6);
    ctx.fillStyle = arcColor;
    ctx.font = 'bold 12px SpaceMono, monospace';
    ctx.fillText(`${Math.round(heatRatio * 100)}%`, cx + arcR + 17, cy + 7);
    ctx.restore();

    // --- BOTTOM PERIPHERAL STRIP: 4-LIMB INTEGRITY (or PILOT VITAL) + R/L AMMO ---
    const barY = cy + arcR - 14;

    ctx.save();
    if (d.onFoot) {
      const hp = Math.max(0, Math.round(d.pilotHp));
      const col = hp <= 55 ? '#d95342' : '#8ac478';
      const pillW = 136;
      const px = cx - pillW / 2;
      ctx.fillStyle = hp <= 55 ? 'rgba(56, 15, 12, 0.86)' : 'rgba(10, 12, 9, 0.78)';
      ctx.fillRect(px, barY, pillW, 18);
      ctx.fillStyle = 'rgba(196, 202, 184, 0.14)';
      ctx.fillRect(px, barY, pillW, 1);
      ctx.fillStyle = col;
      ctx.fillRect(px, barY + 15.5, pillW * (hp / 100), 2.5);
      ctx.fillStyle = hp <= 55 ? '#f5b8ae' : '#ecece2';
      ctx.font = 'bold 9.5px SpaceMono, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`歩兵HP ${hp}%`, cx, barY + 7.5);
    } else {
      const limbItems: Array<{ tag: string; hp: number }> = [
        { tag: '頭', hp: parts.head },
        { tag: '腕', hp: parts.arms },
        { tag: '胴', hp: parts.torso },
        { tag: '脚', hp: parts.legs },
      ];
      const pillW = 40;
      const pillGap = 4;
      const totalW = limbItems.length * pillW + (limbItems.length - 1) * pillGap;
      const startX = cx - totalW / 2;
      for (let i = 0; i < limbItems.length; i++) {
        const it = limbItems[i];
        const hp = Math.max(0, Math.round(it.hp));
        const col = partColor(hp);
        const px = startX + i * (pillW + pillGap);

        ctx.fillStyle = hp <= 35 ? 'rgba(56, 15, 12, 0.86)' : 'rgba(10, 12, 9, 0.78)';
        ctx.fillRect(px, barY, pillW, 18);
        ctx.fillStyle = 'rgba(196, 202, 184, 0.14)';
        ctx.fillRect(px, barY, pillW, 1);

        ctx.fillStyle = col;
        ctx.fillRect(px, barY + 15.5, pillW * (hp / 100), 2.5);

        ctx.fillStyle = hp <= 35 ? '#f5b8ae' : '#ecece2';
        ctx.font = 'bold 9.5px SpaceMono, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${it.tag}${hp}`, px + pillW / 2, barY + 7.5);
      }
    }

    const rTxt = d.isMeleeR ? 'R:刃' : d.reloading ? 'R:装填' : `R:${d.ammo}`;
    const lTxt = d.onFoot ? `地雷:${d.packCharges}` : d.isMeleeL ? 'L:刃' : d.reloadingL ? 'L:装填' : `L:${d.ammoL}`;
    ctx.font = 'bold 10px SpaceMono, monospace';
    ctx.fillStyle = 'rgba(10, 12, 9, 0.76)';
    ctx.fillRect(cx - 86, barY - 19, 46, 15);
    ctx.fillRect(cx + 40, barY - 19, 46, 15);
    ctx.fillStyle = d.onFoot ? '#f0b252' : d.reloadingL ? '#d9963b' : '#8ac478';
    ctx.fillRect(cx - 86, barY - 19, 2, 15);
    ctx.fillText(lTxt, cx - 63, barY - 11.5);
    ctx.fillStyle = d.reloading ? '#d9963b' : '#8ac478';
    ctx.fillRect(cx + 84, barY - 19, 2, 15);
    ctx.fillText(rTxt, cx + 63, barY - 11.5);
    ctx.restore();
  }

  private drawAnalogGauges(
    _fuelRatio: number,
    heatOrHpRatio: number,
    ammoRatio: number,
    ammoTxt: string,
    onFoot: boolean
  ): void {
    const ctx = this.gaugesCtx;
    const w = this.gaugesCanvas.width;
    const h = this.gaugesCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const dials = onFoot
      ? [
          { cx: 68, cy: 37, r: 28, val: heatOrHpRatio, label: '体力', txt: `${Math.round(heatOrHpRatio * 100)}%`, warnLow: true },
          { cx: 180, cy: 37, r: 28, val: ammoRatio, label: '携帯弾', txt: ammoTxt, warnLow: true },
        ]
      : [
          { cx: 68, cy: 37, r: 28, val: heatOrHpRatio, label: '排熱', txt: `${Math.round(heatOrHpRatio * 100)}%`, warnLow: false },
          { cx: 180, cy: 37, r: 28, val: ammoRatio, label: '右手弾', txt: ammoTxt, warnLow: true },
        ];

    const startA = Math.PI * 0.78;
    const sweepA = Math.PI * 1.44;

    for (const d of dials) {
      const clamped = Math.max(0, Math.min(1, d.val));
      const isDanger = d.warnLow ? clamped < 0.25 : clamped > 0.78;
      const accent = isDanger ? '#d95342' : d.warnLow ? '#8ac478' : '#d9963b';

      // Recessed gunmetal dial well
      ctx.beginPath();
      ctx.arc(d.cx, d.cy, d.r + 3, 0, Math.PI * 2);
      ctx.fillStyle = '#090b08';
      ctx.fill();
      ctx.strokeStyle = 'rgba(196, 202, 184, 0.24)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Etched radial instrument ticks
      for (let i = 0; i <= 12; i++) {
        const a = startA + (sweepA * i) / 12;
        const isMajor = i % 3 === 0;
        const rIn = d.r - (isMajor ? 6 : 3.5);
        ctx.beginPath();
        ctx.moveTo(d.cx + Math.cos(a) * rIn, d.cy + Math.sin(a) * rIn);
        ctx.lineTo(d.cx + Math.cos(a) * d.r, d.cy + Math.sin(a) * d.r);
        ctx.strokeStyle = isMajor ? 'rgba(212, 218, 198, 0.45)' : 'rgba(196, 202, 184, 0.18)';
        ctx.lineWidth = isMajor ? 1.4 : 0.9;
        ctx.stroke();
      }

      // Crisp segmented value arc (butt lineCap, no blobby round caps)
      const endAngle = startA + clamped * sweepA;
      ctx.beginPath();
      ctx.arc(d.cx, d.cy, d.r - 2, startA, endAngle);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'butt';
      ctx.stroke();

      // Precision instrument needle
      ctx.beginPath();
      ctx.moveTo(d.cx - Math.cos(endAngle) * 4, d.cy - Math.sin(endAngle) * 4);
      ctx.lineTo(d.cx + Math.cos(endAngle) * (d.r - 7), d.cy + Math.sin(endAngle) * (d.r - 7));
      ctx.strokeStyle = '#f0b65a';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Center pivot rivet
      ctx.beginPath();
      ctx.arc(d.cx, d.cy, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = '#d9963b';
      ctx.fill();

      // Tabular digital readout
      ctx.fillStyle = isDanger ? '#f29a8e' : '#ecece2';
      ctx.font = 'bold 11.5px SpaceMono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(d.txt, d.cx, d.cy + 18);

      // Gauge label
      ctx.fillStyle = '#9ea595';
      ctx.font = 'bold 10px ChakraPetch, sans-serif';
      ctx.fillText(d.label, d.cx, d.cy + 34);
    }
  }

  private drawRadar(d: HudUpdateData): void {
    const ctx = this.radarCtx;
    const size = this.radarCanvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const r = size / 2 - 4;
    ctx.clearRect(0, 0, size, size);

    // Subtle forward FOV cone (player faces up on radar)
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, -Math.PI / 2 - 0.56, -Math.PI / 2 + 0.56);
    ctx.closePath();
    ctx.fillStyle = 'rgba(155, 232, 133, 0.10)';
    ctx.fill();

    // Range rings & crosshair lines
    ctx.strokeStyle = 'rgba(155, 232, 133, 0.26)';
    ctx.lineWidth = 1;
    for (const frac of [0.33, 0.66, 1.0]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * frac, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();

    // Radar sweep wedge
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, this.sweepAngle, this.sweepAngle + 0.45);
    ctx.closePath();
    ctx.fillStyle = 'rgba(155, 232, 133, 0.14)';
    ctx.fill();

    const cosY = Math.cos(d.playerYaw);
    const sinY = Math.sin(d.playerYaw);

    // Cardinal North indicator on ring
    const nx = cx + sinY * (r - 9);
    const ny = cy - cosY * (r - 9);
    ctx.fillStyle = 'rgba(240, 178, 82, 0.85)';
    ctx.font = 'bold 9px SpaceMono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny);
    ctx.textBaseline = 'alphabetic';

    const toRadar = (wx: number, wz: number, clampEdge = false, edgeInset = 11) => {
      const dx = wx - d.playerX;
      const dz = wz - d.playerZ;
      const rx = dx * cosY - dz * sinY;
      const ry = dx * sinY + dz * cosY;
      let sx = (rx / d.radarRange) * r;
      let sy = (ry / d.radarRange) * r;
      const dist = Math.hypot(sx, sy);
      if (dist > r - edgeInset) {
        if (!clampEdge) return null;
        sx = (sx / dist) * (r - edgeInset);
        sy = (sy / dist) * (r - edgeInset);
      }
      return { x: cx + sx, y: cy + sy };
    };

    // Pursuit Zone danger ring
    if (d.pursuitZone) {
      const pz = toRadar(d.pursuitZone.x, d.pursuitZone.z, true, 10)!;
      const radPx = Math.max(10, Math.min(r * 0.55, (d.pursuitZone.radius / d.radarRange) * r));
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(255, 70, 50, 0.2)';
      ctx.strokeStyle = 'rgba(255, 96, 77, 0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pz.x, pz.y, radPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Loot nodes (distinct colors per supply spot kind; enemy_drop pulses bright magenta-gold)
    for (const l of d.lootNodes) {
      if (l.collected) continue;
      const isDrop = l.kind === 'enemy_drop';
      const p = toRadar(l.x, l.z, isDrop, 8);
      if (!p) continue;
      if (isDrop) {
        ctx.fillStyle = '#ff66cc';
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = 1.4;
        ctx.fillRect(p.x - 3.6, p.y - 3.6, 7.2, 7.2);
        ctx.strokeRect(p.x - 3.6, p.y - 3.6, 7.2, 7.2);
      } else if (l.kind === 'armory') {
        ctx.fillStyle = '#ffd24c';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 3.8);
        ctx.lineTo(p.x + 3.8, p.y);
        ctx.lineTo(p.x, p.y + 3.8);
        ctx.lineTo(p.x - 3.8, p.y);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle =
          l.kind === 'intel'
            ? '#62e8ff'
            : l.kind === 'fuel_pod'
            ? '#4af0c8'
            : l.kind === 'supply'
            ? '#9be885'
            : '#f0b252';
        ctx.fillRect(p.x - 2.6, p.y - 2.6, 5.2, 5.2);
      }
    }

    // Spare walker
    if (d.sparePos) {
      const p = toRadar(d.sparePos.x, d.sparePos.z, d.onFoot, 10);
      if (p) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(p.x - 4.5, p.y - 4.5, 9, 9);
      }
    }

    // Wingman waypoint marker
    if (d.wingmanWaypoint) {
      const p = toRadar(d.wingmanWaypoint.x, d.wingmanWaypoint.z, true, 10)!;
      ctx.strokeStyle = '#72f2ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Active Drone
    if (d.dronePos) {
      const p = toRadar(d.dronePos.x, d.dronePos.z, false, 6);
      if (p) {
        ctx.fillStyle = '#72f2ff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Wingman
    if (d.wingmanPos) {
      const p = toRadar(d.wingmanPos.x, d.wingmanPos.z, true, 10)!;
      ctx.fillStyle = '#9be885';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0d140d';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Allied Company Walkers & Tanks (Frontline mode)
    if (d.allies && d.allies.length > 0) {
      for (const a of d.allies) {
        if (!a.alive || a.evacuated) continue;
        const p = toRadar(a.x, a.z, false, 7);
        if (!p) continue;
        if (a.isTank) {
          ctx.fillStyle = '#38bdf8';
          ctx.strokeStyle = '#082f49';
          ctx.lineWidth = 1.0;
          ctx.fillRect(p.x - 3.6, p.y - 2.8, 7.2, 5.6);
          ctx.strokeRect(p.x - 3.6, p.y - 2.8, 7.2, 5.6);
        } else {
          ctx.fillStyle = '#5eead4';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0c2420';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      }
    }

    // Enemies (Heavy walkers and Ace bosses get ringed blips; Tanks get armored square blips; Aces clamp to radar edge!)
    for (const e of d.enemies) {
      if (!e.alive) continue;
      const p = toRadar(e.x, e.z, Boolean(e.isAce), 9);
      if (!p) continue;
      if (e.isTank) {
        ctx.fillStyle = '#eb9238';
        ctx.strokeStyle = '#3b1c08';
        ctx.lineWidth = 1.1;
        ctx.fillRect(p.x - 4.0, p.y - 3.2, 8.0, 6.4);
        ctx.strokeRect(p.x - 4.0, p.y - 3.2, 8.0, 6.4);
        continue;
      }
      ctx.fillStyle = e.isAce ? '#ffd24c' : e.isHeavy ? '#ff4633' : '#f25c49';
      ctx.beginPath();
      ctx.arc(p.x, p.y, e.isAce ? 5.2 : e.isHeavy ? 4.6 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (e.isAce) {
        ctx.strokeStyle = '#ff604d';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 8.0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.isHeavy) {
        ctx.strokeStyle = '#ffe082';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 6.8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Ejected Enemy Human Pilots (bright orange-red diamond)
    for (const ep of d.enemyPilots) {
      if (!ep.alive) continue;
      const p = toRadar(ep.x, ep.z, false, 6);
      if (!p) continue;
      ctx.fillStyle = '#ff9d4d';
      ctx.strokeStyle = '#ff3b28';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 3.8);
      ctx.lineTo(p.x + 3.8, p.y);
      ctx.lineTo(p.x, p.y + 3.8);
      ctx.lineTo(p.x - 3.8, p.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Destructible Mission Targets (clamped to radar edge with bright amber-red star/diamond)
    for (const dt of d.destructibleTargets) {
      if (!dt.alive) continue;
      const p = toRadar(dt.x, dt.z, true, 12)!;
      ctx.fillStyle = 'rgba(20, 8, 6, 0.9)';
      ctx.strokeStyle = '#ff9838';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 7.5);
      ctx.lineTo(p.x + 7.5, p.y);
      ctx.lineTo(p.x, p.y + 7.5);
      ctx.lineTo(p.x - 7.5, p.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffd24c';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', p.x, p.y + 0.5);
      ctx.textBaseline = 'alphabetic';
    }

    // Allied Defense Objective (clamped to radar edge with cyan/green shield badge)
    if (d.defenseTarget && d.defenseTarget.alive) {
      const p = toRadar(d.defenseTarget.x, d.defenseTarget.z, true, 12)!;
      const col = d.defenseTarget.hpPct > 50 ? '#4af0c8' : d.defenseTarget.hpPct > 25 ? '#f0b252' : '#ff604d';
      ctx.fillStyle = 'rgba(8, 18, 16, 0.92)';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = col;
      ctx.font = 'bold 9.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('防', p.x, p.y + 0.5);
      ctx.textBaseline = 'alphabetic';
    }

    // Player center chevron
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 5.5);
    ctx.lineTo(cx + 4.2, cy + 4.2);
    ctx.lineTo(cx - 4.2, cy + 4.2);
    ctx.closePath();
    ctx.fill();

    // Subtle radar CRT static interference when head/antenna sensor is damaged
    if (!d.onFoot && d.armor.head < 70) {
      const dmgFrac = d.armor.head <= 0 ? 1.0 : Math.min(1, (70 - d.armor.head) / 70);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();

      const lineCount = Math.round(4 + dmgFrac * 14);
      for (let i = 0; i < lineCount; i++) {
        const ly = Math.floor(this.nextNoiseRand() * size);
        const lh = 1 + (dmgFrac > 0.55 && this.nextNoiseRand() < 0.35 ? 1 : 0);
        const lx = Math.floor(this.nextNoiseRand() * size * 0.4);
        const lw = Math.floor(size * (0.25 + this.nextNoiseRand() * 0.65));
        const a = (0.12 + dmgFrac * 0.28) * (0.5 + this.nextNoiseRand() * 0.5);
        ctx.fillStyle =
          d.armor.head <= 0 && i % 3 === 0
            ? `rgba(240, 128, 92, ${a.toFixed(2)})`
            : `rgba(176, 228, 164, ${a.toFixed(2)})`;
        ctx.fillRect(lx, ly, lw, lh);
      }

      if (d.armor.head <= 0) {
        ctx.fillStyle = 'rgba(217, 83, 66, 0.14)';
        ctx.fillRect(0, 0, size, size);
      }
      ctx.restore();
    }
  }
}
