import {
  countEquippedOccurrences,
  DEFAULT_EQUIPPED,
  DEFAULT_INVENTORY,
  EquippedLoadout,
  getPartById,
  isValidWingmanPreset,
  PART_SLOTS,
  slotMatchesCategory,
} from './parts.js';
import { createDefaultPilotProfile, sanitizePilotProfile } from './pilot.js';
import { AudioMode, isValidMapId, MapId, PersistentSave, WingmanPresetId } from './types.js';
import { debugLog, debugLogThrottled } from './debug_logger.js';

const SAVE_KEY = 'iron_scrap_mercenary_v1';
const memFallback = new Map<string, unknown>();

export function createDefaultSave(): PersistentSave {
  return {
    schemaVersion: 8,
    credits: 1200,
    missions: 0,
    extractions: 0,
    bestProfit: 0,
    equipped: { ...DEFAULT_EQUIPPED },
    inventory: { ...DEFAULT_INVENTORY },
    wingmanPreset: 'iron_mole',
    selectedMap: 'rustbelt',
    unlockedChapter: 1,
    clearedChapters: [],
    pilot: createDefaultPilotProfile(),
    audioMode: 'enhanced',
  };
}

export const DEFAULT_SAVE: PersistentSave = createDefaultSave();

function sanitizeSave(raw: unknown): PersistentSave {
  if (!raw || typeof raw !== 'object') {
    return createDefaultSave();
  }
  const r = raw as Partial<PersistentSave>;
  const inventory: Record<string, number> = {};
  if (r.inventory && typeof r.inventory === 'object') {
    for (const [k, v] of Object.entries(r.inventory)) {
      if (getPartById(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) {
        inventory[k] = Math.min(99, Math.round(v));
      }
    }
  } else {
    Object.assign(inventory, DEFAULT_INVENTORY);
  }

  const equipped: EquippedLoadout = { ...DEFAULT_EQUIPPED };
  if (r.equipped && typeof r.equipped === 'object') {
    for (const { slot } of PART_SLOTS) {
      const candidate = r.equipped[slot];
      const part = candidate ? getPartById(candidate) : undefined;
      if (part && slotMatchesCategory(slot, part.category) && (inventory[part.id] ?? 0) > 0) {
        equipped[slot] = part.id;
      }
    }
  }

  // Ensure every equipped part has enough copies in inventory
  for (const { slot } of PART_SLOTS) {
    const id = equipped[slot];
    const needed = countEquippedOccurrences(equipped, id);
    if (!inventory[id] || inventory[id] < needed) {
      inventory[id] = needed;
    }
  }

  const wingmanPreset: WingmanPresetId =
    typeof r.wingmanPreset === 'string' && isValidWingmanPreset(r.wingmanPreset)
      ? r.wingmanPreset
      : 'iron_mole';

  const clearedChapters: MapId[] = [];
  if (Array.isArray(r.clearedChapters)) {
    for (const cid of r.clearedChapters) {
      if (typeof cid === 'string' && isValidMapId(cid) && !clearedChapters.includes(cid)) {
        clearedChapters.push(cid);
      }
    }
  }

  const unlockedChapter = Number.isFinite(r.unlockedChapter)
    ? Math.max(1, Math.min(6, Math.round(r.unlockedChapter!)))
    : Math.max(1, Math.min(6, clearedChapters.length + 1));

  const selectedMap: MapId =
    typeof r.selectedMap === 'string' && isValidMapId(r.selectedMap)
      ? r.selectedMap
      : 'rustbelt';

  const audioMode: AudioMode =
    r.audioMode === 'standard' || r.audioMode === 'enhanced' || r.audioMode === 'off'
      ? r.audioMode
      : 'enhanced';

  return {
    schemaVersion: 8,
    credits: Number.isFinite(r.credits) ? Math.max(0, Math.round(r.credits!)) : DEFAULT_SAVE.credits,
    missions: Number.isFinite(r.missions) ? Math.max(0, Math.round(r.missions!)) : 0,
    extractions: Number.isFinite(r.extractions) ? Math.max(0, Math.round(r.extractions!)) : 0,
    bestProfit: Number.isFinite(r.bestProfit) ? Math.max(0, Math.round(r.bestProfit!)) : 0,
    equipped,
    inventory,
    wingmanPreset,
    selectedMap,
    unlockedChapter,
    clearedChapters,
    pilot: sanitizePilotProfile(r.pilot),
    audioMode,
  };
}

export async function loadSave(): Promise<PersistentSave> {
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      const result = await Promise.race([
        storage.get<PersistentSave>(SAVE_KEY, DEFAULT_SAVE),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 500)),
      ]);
      if (result) {
        const clean = sanitizeSave(result);
        debugLog(
          'SYSTEM',
          `セーブ読込完了 [Platform]: ${clean.credits}CR / 第${clean.unlockedChapter}章 / LV.${clean.pilot.level}`
        );
        return clean;
      }
    } catch (err) {
      debugLog('WARN', `セーブ読込失敗 [Platform]: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  try {
    const raw = window.localStorage?.getItem(SAVE_KEY);
    if (raw) {
      const clean = sanitizeSave(JSON.parse(raw));
      debugLog(
        'SYSTEM',
        `セーブ読込完了 [localStorage]: ${clean.credits}CR / 第${clean.unlockedChapter}章 / LV.${clean.pilot.level}`
      );
      return clean;
    }
  } catch (err) {
    const cached = memFallback.get(SAVE_KEY);
    if (cached) {
      const clean = sanitizeSave(cached);
      debugLog('WARN', `localStorage読込不可（メモリ退避データを使用）: ${err instanceof Error ? err.message : String(err)}`);
      return clean;
    }
  }
  debugLog('SYSTEM', 'セーブデータ未検出（新規初期データを作成）');
  return createDefaultSave();
}

export async function persistSave(save: PersistentSave): Promise<void> {
  const clean = sanitizeSave(save);
  memFallback.set(SAVE_KEY, clean);
  const storage = window.pillowfort?.storage;
  if (storage) {
    try {
      await storage.set(SAVE_KEY, clean);
      debugLogThrottled(
        'save_story',
        'SYSTEM',
        `セーブ保存完了 [Platform]: ${clean.credits}CR / 第${clean.unlockedChapter}章 / LV.${clean.pilot.level}`,
        1500
      );
      return;
    } catch (err) {
      debugLog('WARN', `セーブ保存失敗 [Platform]（フォールバック試行）: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  try {
    window.localStorage?.setItem(SAVE_KEY, JSON.stringify(clean));
    debugLogThrottled(
      'save_story',
      'SYSTEM',
      `セーブ保存完了 [localStorage]: ${clean.credits}CR / 第${clean.unlockedChapter}章 / LV.${clean.pilot.level}`,
      1500
    );
  } catch {
    debugLogThrottled('save_story_mem', 'SYSTEM', 'セーブ保存完了 [メモリ退避]', 3000);
  }
}

export function registerAutoSave(getSave: () => PersistentSave): () => void {
  const storage = window.pillowfort?.storage;
  if (storage?.onAutoSave) {
    return storage.onAutoSave(
      (reason) => {
        debugLogThrottled('autosave_story', 'SYSTEM', `オートセーブ実行 (${reason || '定期'})`, 8000);
        return { [SAVE_KEY]: sanitizeSave(getSave()) };
      },
      { intervalMs: 10000 }
    );
  }
  return () => {};
}
