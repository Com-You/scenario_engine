import { ScreenMode } from './types.js';

export type DebugLogCategory =
  | 'MISSION'
  | 'OBJ'
  | 'AI'
  | 'COMBAT'
  | 'UI'
  | 'INPUT'
  | 'AUDIO'
  | 'STAT'
  | 'SYSTEM'
  | 'WARN'
  | 'ERROR';

export type DebugLogFilter = 'all' | 'ops' | 'ai' | 'combat' | 'system';

export interface DebugLogEntry {
  id: number;
  wallTime: string;
  elapsedSec: number | null;
  category: DebugLogCategory;
  message: string;
  count: number;
  lastTimestampMs: number;
}

export interface DebugDiagnostics {
  fps: number;
  entities: number;
  projectiles: number;
  particles: number;
  heapMb: number | null;
  webglLost: boolean;
}

const MAX_LOG_ENTRIES = 600;
const DEDUP_WINDOW_MS = 2500;

const CATEGORY_META: Record<DebugLogCategory, { label: string; cls: string }> = {
  MISSION: { label: '作戦', cls: 'cat-mission' },
  OBJ: { label: '目標', cls: 'cat-obj' },
  AI: { label: 'AI', cls: 'cat-ai' },
  COMBAT: { label: '戦闘', cls: 'cat-combat' },
  UI: { label: 'UI', cls: 'cat-ui' },
  INPUT: { label: '操作', cls: 'cat-input' },
  AUDIO: { label: '音響', cls: 'cat-audio' },
  STAT: { label: '統計', cls: 'cat-stat' },
  SYSTEM: { label: '系統', cls: 'cat-system' },
  WARN: { label: '警告', cls: 'cat-warn' },
  ERROR: { label: '異常', cls: 'cat-error' },
};

const SCREEN_LABELS: Record<ScreenMode, string> = {
  title: 'タイトル',
  prep: '拠点・出撃準備',
  frontline: '前線作戦',
  survival: '連続突破サバイバル',
  arena: '対戦アリーナ',
  esports: 'Eスポーツ編・日本一への道',
  esports_world: 'Eスポーツ世界大会編・世界一への道',
  terraform: '惑星環境開拓',
  warlord: '領国覇道',
  commander: '指揮官モード・編成',
  commander_battle: '指揮官モード・戦場',
  cutscene: 'ブリーフィング',
  playing: '戦闘中',
  gameover: '戦果リザルト',
  ending: 'エンディング',
};

let debugModeEnabled = false;
let currentScreenMode: ScreenMode = 'title';
let activeFilter: DebugLogFilter = 'all';
let collapsed = false;
let nextEntryId = 1;
let entries: DebugLogEntry[] = [];
let pendingRenderEntries: DebugLogEntry[] = [];
let fullRebuildNeeded = false;
let rafScheduled = false;
let hooksInstalled = false;
let copyFeedbackTimer: number | null = null;
let warnTotalCount = 0;
let errorTotalCount = 0;
let diagDirty = false;
let lastDedupUpdatedId: number | null = null;

const throttleTimestamps = new Map<string, number>();

const diagnostics: DebugDiagnostics = {
  fps: 60,
  entities: 0,
  projectiles: 0,
  particles: 0,
  heapMb: null,
  webglLost: false,
};

// DOM refs (resolved lazily via initDebugPanel)
let elPanel: HTMLElement | null = null;
let elCount: HTMLElement | null = null;
let elDiagBar: HTMLElement | null = null;
let elFilters: HTMLElement | null = null;
let elList: HTMLElement | null = null;
let elBtnCopy: HTMLButtonElement | null = null;
let elBtnSave: HTMLButtonElement | null = null;
let elBtnClear: HTMLButtonElement | null = null;
let elBtnToggle: HTMLButtonElement | null = null;

function formatWallTime(d: Date): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

function formatElapsed(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec < 0) return '--:--';
  const total = Math.floor(sec);
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function formatEntryLine(entry: DebugLogEntry): string {
  const meta = CATEGORY_META[entry.category];
  const elapsed = entry.elapsedSec !== null ? ` [T+${formatElapsed(entry.elapsedSec)}]` : '';
  const repeat = entry.count > 1 ? ` (×${entry.count})` : '';
  return `[${entry.wallTime}]${elapsed} [${meta.label}] ${entry.message}${repeat}`;
}

function matchesFilter(category: DebugLogCategory, filter: DebugLogFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'ops') return category === 'MISSION' || category === 'OBJ' || category === 'UI';
  if (filter === 'ai') return category === 'AI';
  if (filter === 'combat') return category === 'COMBAT' || category === 'INPUT';
  if (filter === 'system') {
    return (
      category === 'SYSTEM' ||
      category === 'AUDIO' ||
      category === 'STAT' ||
      category === 'WARN' ||
      category === 'ERROR'
    );
  }
  return true;
}

export function getScreenLabelJa(screen: ScreenMode): string {
  return SCREEN_LABELS[screen] ?? screen;
}

export function isDebugMode(): boolean {
  return debugModeEnabled;
}

export function getDebugLogEntries(): readonly DebugLogEntry[] {
  return entries;
}

export function getDebugLogCount(): number {
  return entries.length;
}

export function getDebugDiagnostics(): Readonly<DebugDiagnostics> {
  return diagnostics;
}

export function setDebugMode(enabled: boolean): void {
  if (debugModeEnabled === enabled) {
    updatePanelVisibility();
    return;
  }
  debugModeEnabled = enabled;
  if (enabled) {
    installGlobalErrorHooks();
    debugLog('SYSTEM', 'デバッグモードを有効化しました（UI・入力・音響・戦況・診断ログ記録開始）');
  }
  updatePanelVisibility();
}

export function setDebugPanelScreen(screen: ScreenMode): void {
  currentScreenMode = screen;
  diagDirty = true;
  updatePanelVisibility();
}

export function setDebugLogFilter(filter: DebugLogFilter): void {
  if (activeFilter === filter) return;
  activeFilter = filter;
  fullRebuildNeeded = true;
  syncFilterButtons();
  scheduleRender();
}

export function updateDebugDiagnostics(partial: Partial<DebugDiagnostics>): void {
  let changed = false;
  if (partial.fps !== undefined && partial.fps !== diagnostics.fps) {
    diagnostics.fps = partial.fps;
    changed = true;
  }
  if (partial.entities !== undefined && partial.entities !== diagnostics.entities) {
    diagnostics.entities = partial.entities;
    changed = true;
  }
  if (partial.projectiles !== undefined && partial.projectiles !== diagnostics.projectiles) {
    diagnostics.projectiles = partial.projectiles;
    changed = true;
  }
  if (partial.particles !== undefined && partial.particles !== diagnostics.particles) {
    diagnostics.particles = partial.particles;
    changed = true;
  }
  if (partial.heapMb !== undefined && partial.heapMb !== diagnostics.heapMb) {
    diagnostics.heapMb = partial.heapMb;
    changed = true;
  }
  if (partial.webglLost !== undefined && partial.webglLost !== diagnostics.webglLost) {
    diagnostics.webglLost = partial.webglLost;
    changed = true;
  }
  if (changed) {
    diagDirty = true;
    if (debugModeEnabled) {
      scheduleRender();
    }
  }
}

export function debugLog(category: DebugLogCategory, message: string, elapsedSec?: number | null): void {
  if (!debugModeEnabled) return;

  const nowDate = new Date();
  const nowMs = nowDate.getTime();
  const normalizedElapsed = elapsedSec === undefined ? null : elapsedSec;

  if (category === 'WARN') warnTotalCount += 1;
  else if (category === 'ERROR') errorTotalCount += 1;
  diagDirty = true;

  // Deduplicate identical consecutive messages within DEDUP_WINDOW_MS to prevent ring-buffer spam
  const last = entries.length > 0 ? entries[entries.length - 1] : null;
  if (
    last &&
    last.category === category &&
    last.message === message &&
    nowMs - last.lastTimestampMs <= DEDUP_WINDOW_MS
  ) {
    last.count += 1;
    last.lastTimestampMs = nowMs;
    last.wallTime = formatWallTime(nowDate);
    if (normalizedElapsed !== null) {
      last.elapsedSec = normalizedElapsed;
    }
    lastDedupUpdatedId = last.id;
    scheduleRender();
    return;
  }

  const entry: DebugLogEntry = {
    id: nextEntryId++,
    wallTime: formatWallTime(nowDate),
    elapsedSec: normalizedElapsed,
    category,
    message,
    count: 1,
    lastTimestampMs: nowMs,
  };

  if (entries.length >= MAX_LOG_ENTRIES) {
    entries.shift();
  }
  entries.push(entry);
  if (matchesFilter(category, activeFilter)) {
    pendingRenderEntries.push(entry);
  }
  scheduleRender();
}

export function debugLogThrottled(
  key: string,
  category: DebugLogCategory,
  message: string,
  minIntervalMs = 2000,
  elapsedSec?: number | null
): boolean {
  if (!debugModeEnabled) return false;
  const nowMs = performance.now();
  const prev = throttleTimestamps.get(key);
  if (prev !== undefined && nowMs - prev < minIntervalMs) {
    return false;
  }
  throttleTimestamps.set(key, nowMs);
  if (throttleTimestamps.size > 200) {
    // Prune stale throttle keys to keep memory bounded
    for (const [k, t] of throttleTimestamps) {
      if (nowMs - t > 60000) throttleTimestamps.delete(k);
    }
  }
  debugLog(category, message, elapsedSec);
  return true;
}

export function clearDebugLogs(): void {
  entries = [];
  pendingRenderEntries = [];
  throttleTimestamps.clear();
  warnTotalCount = 0;
  errorTotalCount = 0;
  lastDedupUpdatedId = null;
  diagDirty = true;
  fullRebuildNeeded = true;
  scheduleRender();
}

export function formatAllDebugLogs(): string {
  const heapStr = diagnostics.heapMb !== null ? `${diagnostics.heapMb}MB` : '計測不可';
  const header = [
    '========================================',
    '鉄屑の戦記 // デバッグ戦況・診断ログ',
    `出力日時: ${new Date().toLocaleString('ja-JP')}`,
    `現在画面: ${getScreenLabelJa(currentScreenMode)} / FPS: ${diagnostics.fps} / 機体:${diagnostics.entities} 弾:${diagnostics.projectiles} / Heap:${heapStr}`,
    `警告:${warnTotalCount}件 / 異常:${errorTotalCount}件 / 記録件数: ${entries.length} / 上限 ${MAX_LOG_ENTRIES}`,
    '========================================',
  ];
  return [...header, ...entries.map(formatEntryLine)].join('\n');
}

function fallbackCopyText(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function copyDebugLogs(): Promise<boolean> {
  const text = formatAllDebugLogs();
  let ok = false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      ok = true;
    } else {
      ok = fallbackCopyText(text);
    }
  } catch {
    ok = fallbackCopyText(text);
  }
  if (elBtnCopy) {
    elBtnCopy.textContent = ok ? 'コピー完了' : 'コピー失敗';
    if (copyFeedbackTimer !== null) {
      window.clearTimeout(copyFeedbackTimer);
    }
    copyFeedbackTimer = window.setTimeout(() => {
      if (elBtnCopy) elBtnCopy.textContent = 'ログをコピー';
      copyFeedbackTimer = null;
    }, 1500);
  }
  return ok;
}

export function saveDebugLogsToFile(): void {
  const text = formatAllDebugLogs();
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '_',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0'),
  ].join('');
  const filename = `iron_scrap_debug_log_${stamp}.txt`;
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function syncFilterButtons(): void {
  if (!elFilters) return;
  elFilters.querySelectorAll<HTMLButtonElement>('[data-dbg-filter]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.dbgFilter === activeFilter);
  });
}

function updatePanelVisibility(): void {
  if (!elPanel) return;
  const shouldShow = debugModeEnabled && currentScreenMode !== 'title';
  elPanel.classList.toggle('hidden', !shouldShow);
  elPanel.classList.toggle('playing-pos', currentScreenMode === 'playing');
  elPanel.classList.toggle('collapsed', collapsed);
  if (elBtnToggle) {
    elBtnToggle.textContent = collapsed ? '展開' : '折りたたみ';
  }
  if (shouldShow) {
    scheduleRender();
  }
}

function createLogRowElement(entry: DebugLogEntry): HTMLDivElement {
  const row = document.createElement('div');
  const meta = CATEGORY_META[entry.category];
  row.className = `dbg-log-row ${meta.cls}`;
  row.dataset.entryId = String(entry.id);

  const timeSpan = document.createElement('span');
  timeSpan.className = 'dbg-log-time';
  timeSpan.textContent =
    entry.elapsedSec !== null ? `T+${formatElapsed(entry.elapsedSec)}` : entry.wallTime.slice(0, 8);

  const catSpan = document.createElement('span');
  catSpan.className = `dbg-log-cat ${meta.cls}`;
  catSpan.textContent = meta.label;

  const msgSpan = document.createElement('span');
  msgSpan.className = 'dbg-log-msg';
  msgSpan.textContent = entry.message;

  row.appendChild(timeSpan);
  row.appendChild(catSpan);
  row.appendChild(msgSpan);

  if (entry.count > 1) {
    const repSpan = document.createElement('span');
    repSpan.className = 'dbg-log-repeat';
    repSpan.textContent = `×${entry.count}`;
    row.appendChild(repSpan);
  }
  return row;
}

function renderDiagBar(): void {
  if (!elDiagBar) return;
  const screenText = getScreenLabelJa(currentScreenMode);
  const heapPart = diagnostics.heapMb !== null ? ` | MEM:${diagnostics.heapMb}MB` : '';
  const glPart = diagnostics.webglLost ? ' | GL喪失' : '';
  const entityPart =
    currentScreenMode === 'playing' ? ` | 機:${diagnostics.entities} 弾:${diagnostics.projectiles}` : '';
  elDiagBar.textContent = `FPS:${diagnostics.fps} | ${screenText}${entityPart}${heapPart}${glPart} | 警:${warnTotalCount} 異:${errorTotalCount}`;
  elDiagBar.classList.toggle('has-error', errorTotalCount > 0 || diagnostics.webglLost);
  elDiagBar.classList.toggle(
    'has-warn',
    errorTotalCount === 0 && !diagnostics.webglLost && (warnTotalCount > 0 || diagnostics.fps < 30)
  );
}

function scheduleRender(): void {
  if (rafScheduled || !elPanel) return;
  rafScheduled = true;
  window.requestAnimationFrame(() => {
    rafScheduled = false;
    flushRender();
  });
}

function flushRender(): void {
  if (!elPanel || !elList || !elCount) return;

  const filteredTotal =
    activeFilter === 'all' ? entries.length : entries.filter((e) => matchesFilter(e.category, activeFilter)).length;
  elCount.textContent = activeFilter === 'all' ? `${entries.length}件` : `${filteredTotal}/${entries.length}件`;

  if (diagDirty) {
    diagDirty = false;
    renderDiagBar();
  }

  if (!debugModeEnabled || currentScreenMode === 'title') {
    return;
  }

  const wasAtBottom = elList.scrollHeight - elList.scrollTop - elList.clientHeight < 24;

  if (fullRebuildNeeded) {
    fullRebuildNeeded = false;
    pendingRenderEntries = [];
    lastDedupUpdatedId = null;
    elList.textContent = '';
    const visibleEntries =
      activeFilter === 'all' ? entries : entries.filter((e) => matchesFilter(e.category, activeFilter));
    if (visibleEntries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'dbg-log-empty';
      empty.textContent =
        entries.length === 0 ? 'ログはまだ記録されていません' : '該当カテゴリのログはありません';
      elList.appendChild(empty);
    } else {
      const frag = document.createDocumentFragment();
      for (const e of visibleEntries) {
        frag.appendChild(createLogRowElement(e));
      }
      elList.appendChild(frag);
    }
  } else {
    if (pendingRenderEntries.length > 0) {
      const emptyEl = elList.querySelector('.dbg-log-empty');
      if (emptyEl) emptyEl.remove();

      const batch = pendingRenderEntries;
      pendingRenderEntries = [];
      const frag = document.createDocumentFragment();
      for (const e of batch) {
        if (matchesFilter(e.category, activeFilter)) {
          frag.appendChild(createLogRowElement(e));
        }
      }
      elList.appendChild(frag);

      while (elList.childElementCount > MAX_LOG_ENTRIES) {
        elList.firstElementChild?.remove();
      }
    }

    if (lastDedupUpdatedId !== null) {
      const targetId = String(lastDedupUpdatedId);
      lastDedupUpdatedId = null;
      const lastEntry = entries.length > 0 ? entries[entries.length - 1] : null;
      if (lastEntry && String(lastEntry.id) === targetId) {
        const lastRow = elList.lastElementChild as HTMLElement | null;
        if (lastRow && lastRow.dataset.entryId === targetId) {
          let repSpan = lastRow.querySelector('.dbg-log-repeat') as HTMLSpanElement | null;
          if (!repSpan) {
            repSpan = document.createElement('span');
            repSpan.className = 'dbg-log-repeat';
            lastRow.appendChild(repSpan);
          }
          repSpan.textContent = `×${lastEntry.count}`;
          const timeSpan = lastRow.querySelector('.dbg-log-time');
          if (timeSpan) {
            timeSpan.textContent =
              lastEntry.elapsedSec !== null
                ? `T+${formatElapsed(lastEntry.elapsedSec)}`
                : lastEntry.wallTime.slice(0, 8);
          }
        }
      }
    }
  }

  if (wasAtBottom && !collapsed) {
    elList.scrollTop = elList.scrollHeight;
  }
}

function installGlobalErrorHooks(): void {
  if (hooksInstalled) return;
  hooksInstalled = true;

  window.addEventListener('error', (ev) => {
    if (!debugModeEnabled) return;
    const loc = ev.filename ? ` (${ev.filename.split('/').pop()}:${ev.lineno}:${ev.colno})` : '';
    debugLog('ERROR', `実行時エラー: ${ev.message || '不明なエラー'}${loc}`);
  });

  window.addEventListener('unhandledrejection', (ev) => {
    if (!debugModeEnabled) return;
    const reason =
      ev.reason instanceof Error
        ? ev.reason.message
        : typeof ev.reason === 'string'
        ? ev.reason
        : String(ev.reason);
    debugLog('ERROR', `未処理Promise拒否: ${reason}`);
  });

  const origWarn = console.warn.bind(console);
  const origError = console.error.bind(console);

  const stringifyArgs = (args: unknown[]): string =>
    args
      .map((a) => {
        if (typeof a === 'string') return a;
        if (a instanceof Error) return a.message;
        try {
          return JSON.stringify(a);
        } catch {
          return String(a);
        }
      })
      .join(' ')
      .slice(0, 220);

  console.warn = (...args: unknown[]) => {
    origWarn(...args);
    if (debugModeEnabled) {
      debugLog('WARN', stringifyArgs(args));
    }
  };

  console.error = (...args: unknown[]) => {
    origError(...args);
    if (debugModeEnabled) {
      debugLog('ERROR', stringifyArgs(args));
    }
  };
}

export function initDebugPanel(): void {
  elPanel = document.getElementById('debug-log-panel');
  elCount = document.getElementById('dbg-log-count');
  elDiagBar = document.getElementById('dbg-diag-bar');
  elFilters = document.getElementById('dbg-log-filters');
  elList = document.getElementById('dbg-log-list');
  elBtnCopy = document.getElementById('btn-dbg-copy') as HTMLButtonElement | null;
  elBtnSave = document.getElementById('btn-dbg-save') as HTMLButtonElement | null;
  elBtnClear = document.getElementById('btn-dbg-clear') as HTMLButtonElement | null;
  elBtnToggle = document.getElementById('btn-dbg-toggle') as HTMLButtonElement | null;

  if (!elPanel) return;

  // Prevent clicks/wheel inside debug panel from firing weapons or locking pointer
  for (const evtName of ['mousedown', 'pointerdown', 'click', 'wheel'] as const) {
    elPanel.addEventListener(evtName, (e) => {
      e.stopPropagation();
    });
  }

  elBtnToggle?.addEventListener('click', () => {
    collapsed = !collapsed;
    updatePanelVisibility();
  });

  elBtnCopy?.addEventListener('click', () => {
    void copyDebugLogs();
  });

  elBtnSave?.addEventListener('click', () => {
    saveDebugLogsToFile();
  });

  elBtnClear?.addEventListener('click', () => {
    clearDebugLogs();
  });

  elFilters?.querySelectorAll<HTMLButtonElement>('[data-dbg-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = btn.dataset.dbgFilter as DebugLogFilter | undefined;
      if (f) setDebugLogFilter(f);
    });
  });

  syncFilterButtons();
  diagDirty = true;
  fullRebuildNeeded = true;
  updatePanelVisibility();
}
