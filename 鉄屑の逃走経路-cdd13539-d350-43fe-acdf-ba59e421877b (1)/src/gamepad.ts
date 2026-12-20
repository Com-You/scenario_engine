import { debugLog } from './debug_logger.js';

export interface GamepadFrameState {
  connected: boolean;
  id: string;
  anyInput: boolean;
  moveFwd: number;
  moveStrafe: number;
  lookYaw: number;
  lookPitch: number;
  fireR: boolean;
  fireL: boolean;
  shoulderPressed: boolean;
  packPressed: boolean;
  jumpPressed: boolean;
  flightHeld: boolean;
  thrusterDashHeld: boolean;
  skillPressed: boolean;
  switchUnitPressed: boolean;
  interactPressed: boolean;
  reloadPressed: boolean;
  pausePressed: boolean;
  cancelPressed: boolean;
  dpadUpPressed: boolean;
  dpadDownPressed: boolean;
  dpadLeftPressed: boolean;
  dpadRightPressed: boolean;
  shotDashTrigger: { fwd: number; strafe: number } | null;
}

type FlickDir = 'fwd' | 'back' | 'left' | 'right';

const DEADZONE = 0.15;
const TRIGGER_THRESHOLD = 0.25;
const FLICK_HIGH = 0.78;
const FLICK_NEUTRAL = 0.3;
const DOUBLE_FLICK_WINDOW_MS = 320;

function applyRadialDeadzone(x: number, y: number, deadzone: number, curveExp = 1.0): { x: number; y: number } {
  const mag = Math.hypot(x, y);
  if (mag <= deadzone) {
    return { x: 0, y: 0 };
  }
  const clampedMag = Math.min(1, mag);
  const norm = (clampedMag - deadzone) / (1 - deadzone);
  const curved = curveExp === 1.0 ? norm : Math.pow(norm, curveExp);
  const scale = curved / mag;
  return { x: x * scale, y: y * scale };
}

function isBtnDown(gp: Gamepad, idx: number, analogThreshold = 0.5): boolean {
  const b = gp.buttons[idx];
  if (!b) return false;
  return b.pressed || b.value >= analogThreshold;
}

export class GamepadManager {
  private connected = false;
  private activeIndex: number | null = null;
  private activeId = '';
  private prevButtons: boolean[] = new Array(18).fill(false);

  // Left-stick double-flick state for Shot-Dash emergency dodge
  private stickWasNeutral = true;
  private lastFlickDir: FlickDir | null = null;
  private lastFlickTimeMs = 0;

  private onConnectedHandler: (e: GamepadEvent) => void;
  private onDisconnectedHandler: (e: GamepadEvent) => void;

  constructor() {
    this.onConnectedHandler = (e: GamepadEvent) => {
      if (this.activeIndex === null) {
        this.activeIndex = e.gamepad.index;
      }
      this.connected = true;
      this.activeId = e.gamepad.id || 'Standard Gamepad';
      debugLog('INPUT', `ゲームパッド接続: #${e.gamepad.index} ${this.activeId} (mapping:${e.gamepad.mapping || 'unknown'})`);
    };
    this.onDisconnectedHandler = (e: GamepadEvent) => {
      const name = e.gamepad.id || 'Gamepad';
      if (this.activeIndex === e.gamepad.index) {
        this.activeIndex = null;
        this.prevButtons.fill(false);
        this.resetFlickState();
      }
      this.refreshConnectionStatus();
      debugLog('INPUT', `ゲームパッド切断: #${e.gamepad.index} ${name}`);
    };
    window.addEventListener('gamepadconnected', this.onConnectedHandler);
    window.addEventListener('gamepaddisconnected', this.onDisconnectedHandler);
    this.refreshConnectionStatus();
  }

  public isConnected(): boolean {
    return this.connected;
  }

  public getGamepadName(): string {
    return this.activeId;
  }

  public resetFlickState(): void {
    this.stickWasNeutral = true;
    this.lastFlickDir = null;
    this.lastFlickTimeMs = 0;
  }

  private getActiveGamepad(): Gamepad | null {
    let pads: (Gamepad | null)[];
    try {
      pads = Array.from(navigator.getGamepads?.() ?? []);
    } catch {
      return null;
    }

    if (this.activeIndex !== null) {
      const p = pads[this.activeIndex];
      if (p && p.connected) {
        this.connected = true;
        this.activeId = p.id || 'Standard Gamepad';
        return p;
      }
    }

    // Prefer a standard-mapped connected gamepad, else any connected gamepad
    let fallback: Gamepad | null = null;
    for (const p of pads) {
      if (!p || !p.connected) continue;
      if (p.mapping === 'standard') {
        this.activeIndex = p.index;
        this.connected = true;
        this.activeId = p.id || 'Standard Gamepad';
        return p;
      }
      if (!fallback) fallback = p;
    }
    if (fallback) {
      this.activeIndex = fallback.index;
      this.connected = true;
      this.activeId = fallback.id || 'Gamepad';
      return fallback;
    }

    this.connected = false;
    this.activeIndex = null;
    this.activeId = '';
    return null;
  }

  private refreshConnectionStatus(): void {
    this.getActiveGamepad();
  }

  public poll(nowMs: number = performance.now()): GamepadFrameState {
    const gp = this.getActiveGamepad();
    if (!gp) {
      this.prevButtons.fill(false);
      this.resetFlickState();
      return {
        connected: false,
        id: '',
        anyInput: false,
        moveFwd: 0,
        moveStrafe: 0,
        lookYaw: 0,
        lookPitch: 0,
        fireR: false,
        fireL: false,
        shoulderPressed: false,
        packPressed: false,
        jumpPressed: false,
        flightHeld: false,
        thrusterDashHeld: false,
        skillPressed: false,
        switchUnitPressed: false,
        interactPressed: false,
        reloadPressed: false,
        pausePressed: false,
        cancelPressed: false,
        dpadUpPressed: false,
        dpadDownPressed: false,
        dpadLeftPressed: false,
        dpadRightPressed: false,
        shotDashTrigger: null,
      };
    }

    const rawLx = gp.axes[0] ?? 0;
    const rawLy = gp.axes[1] ?? 0;
    const rawRx = gp.axes[2] ?? 0;
    const rawRy = gp.axes[3] ?? 0;

    const leftStick = applyRadialDeadzone(rawLx, rawLy, DEADZONE, 1.0);
    const rightStick = applyRadialDeadzone(rawRx, rawRy, DEADZONE, 1.45);

    const moveStrafe = leftStick.x;
    const moveFwd = -leftStick.y; // Up on stick (negative Y) = forward (+1)
    const lookYaw = rightStick.x;
    const lookPitch = rightStick.y;

    // Double-flick detection on Left Stick for Shot-Dash emergency dodge
    let shotDashTrigger: { fwd: number; strafe: number } | null = null;
    const rawLMag = Math.hypot(rawLx, rawLy);
    if (rawLMag < FLICK_NEUTRAL) {
      this.stickWasNeutral = true;
    } else if (this.stickWasNeutral && rawLMag >= FLICK_HIGH) {
      this.stickWasNeutral = false;
      let dir: FlickDir;
      let f = 0;
      let s = 0;
      if (Math.abs(rawLy) >= Math.abs(rawLx)) {
        if (rawLy < 0) {
          dir = 'fwd';
          f = 1;
        } else {
          dir = 'back';
          f = -1;
        }
      } else {
        if (rawLx < 0) {
          dir = 'left';
          s = -1;
        } else {
          dir = 'right';
          s = 1;
        }
      }
      if (this.lastFlickDir === dir && nowMs - this.lastFlickTimeMs <= DOUBLE_FLICK_WINDOW_MS) {
        this.lastFlickDir = null;
        this.lastFlickTimeMs = 0;
        shotDashTrigger = { fwd: f, strafe: s };
      } else {
        this.lastFlickDir = dir;
        this.lastFlickTimeMs = nowMs;
      }
    }

    // Standard Gamepad button indices:
    // 0: A / Cross, 1: B / Circle, 2: X / Square, 3: Y / Triangle
    // 4: LB / L1, 5: RB / R1, 6: LT / L2, 7: RT / R2
    // 8: Select / Share, 9: Start / Options, 10: L3, 11: R3
    // 12: D-Pad Up, 13: D-Pad Down, 14: D-Pad Left, 15: D-Pad Right
    const curr: boolean[] = new Array(18).fill(false);
    curr[0] = isBtnDown(gp, 0);
    curr[1] = isBtnDown(gp, 1);
    curr[2] = isBtnDown(gp, 2);
    curr[3] = isBtnDown(gp, 3);
    curr[4] = isBtnDown(gp, 4);
    curr[5] = isBtnDown(gp, 5);
    curr[6] = isBtnDown(gp, 6, TRIGGER_THRESHOLD);
    curr[7] = isBtnDown(gp, 7, TRIGGER_THRESHOLD);
    curr[8] = isBtnDown(gp, 8);
    curr[9] = isBtnDown(gp, 9);
    curr[10] = isBtnDown(gp, 10);
    curr[11] = isBtnDown(gp, 11);
    curr[12] = isBtnDown(gp, 12);
    curr[13] = isBtnDown(gp, 13);
    curr[14] = isBtnDown(gp, 14);
    curr[15] = isBtnDown(gp, 15);

    const edge = (idx: number): boolean => curr[idx] && !this.prevButtons[idx];

    let anyBtn = false;
    for (let i = 0; i < 16; i++) {
      if (curr[i]) {
        anyBtn = true;
        break;
      }
    }
    const anyInput =
      anyBtn ||
      Math.abs(moveFwd) > 0.01 ||
      Math.abs(moveStrafe) > 0.01 ||
      Math.abs(lookYaw) > 0.01 ||
      Math.abs(lookPitch) > 0.01;

    const state: GamepadFrameState = {
      connected: true,
      id: this.activeId,
      anyInput,
      moveFwd,
      moveStrafe,
      lookYaw,
      lookPitch,
      fireR: curr[7],
      fireL: curr[6],
      shoulderPressed: edge(5),
      packPressed: edge(4),
      jumpPressed: edge(0),
      flightHeld: curr[0],
      thrusterDashHeld: curr[1] || curr[10],
      skillPressed: edge(2),
      switchUnitPressed: edge(3),
      interactPressed: edge(8),
      reloadPressed: edge(11),
      pausePressed: edge(9),
      cancelPressed: edge(1),
      dpadUpPressed: edge(12),
      dpadDownPressed: edge(13),
      dpadLeftPressed: edge(14),
      dpadRightPressed: edge(15),
      shotDashTrigger,
    };

    for (let i = 0; i < 16; i++) {
      this.prevButtons[i] = curr[i];
    }

    return state;
  }
}
