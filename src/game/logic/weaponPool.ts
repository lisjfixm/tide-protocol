/**
 * 《潮蝕協議》GDD 11.8.1 持久化武器池過濾
 * - 開局前可停用個別武器；停用後補給箱不再掉落該武器
 * - 武器池最少 15 把；低於下限拒絕再停用（「低於 15 把無法保存」）
 * - 僅適用武器；護甲／飾品不受此清單影響
 */
import { WEAPONS } from '../data/weapons';

export const WEAPON_POOL_MIN = 15;

const WEAPON_ID_SET = new Set(WEAPONS.map((w) => w.id));

/** 當前武器池狀態 */
export function getWeaponPoolStatus(disabledIds: readonly string[] | undefined): {
  total: number;
  disabled: number;
  available: number;
  min: number;
} {
  const clean = sanitizeDisabledWeaponIds(disabledIds);
  const total = WEAPONS.length;
  const disabled = clean.length;
  return {
    total,
    disabled,
    available: total - disabled,
    min: WEAPON_POOL_MIN,
  };
}

/**
 * 正規化停用清單：僅保留目錄內 id、去重、排除出戰鎖定的武器，
 * 且停用數量不得超過 (總數 − 最低池 15)。
 */
export function sanitizeDisabledWeaponIds(
  raw: unknown,
  lockedWeaponIds: readonly string[] = [],
): string[] {
  if (!Array.isArray(raw)) return [];
  const locked = new Set(lockedWeaponIds);
  const seen = new Set<string>();
  const out: string[] = [];
  const maxDisabled = Math.max(0, WEAPONS.length - WEAPON_POOL_MIN);
  for (const id of raw) {
    if (typeof id !== 'string' || !WEAPON_ID_SET.has(id) || seen.has(id) || locked.has(id)) continue;
    if (out.length >= maxDisabled) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

/** 切換單一武器的停用狀態；已達最低池或該武器正出戰（鎖定）時拒絕 */
export function toggleDisabledWeaponId(
  disabledIds: readonly string[] | undefined,
  weaponId: string,
  lockedWeaponIds: readonly string[] = [],
): { ok: boolean; ids: string[]; reason?: string } {
  const clean = sanitizeDisabledWeaponIds(disabledIds, lockedWeaponIds);
  if (!WEAPON_ID_SET.has(weaponId)) return { ok: false, ids: clean, reason: '未知武器' };
  if (clean.includes(weaponId)) {
    return { ok: true, ids: clean.filter((id) => id !== weaponId) };
  }
  if (lockedWeaponIds.includes(weaponId)) {
    return { ok: false, ids: clean, reason: '此武器正於出戰配置中，請先卸下再停用' };
  }
  const status = getWeaponPoolStatus(clean);
  if (status.available <= status.min) {
    return { ok: false, ids: clean, reason: `武器池最低需保留 ${WEAPON_POOL_MIN} 把` };
  }
  return { ok: true, ids: [...clean, weaponId] };
}

/** 取得實際可掉落的武器清單（排除停用武器；若全被排除則回退完整目錄以防空池） */
export function getEnabledWeapons(disabledIds: readonly string[] | undefined): typeof WEAPONS {
  const disabled = new Set(sanitizeDisabledWeaponIds(disabledIds));
  const enabled = WEAPONS.filter((w) => !disabled.has(w.id));
  return enabled.length > 0 ? enabled : WEAPONS;
}