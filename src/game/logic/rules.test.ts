import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_PLAYER_STATS,
  STAT_CAPS,
  TERMINAL_COSTS,
  type DifficultyId,
  type ElementPairKey,
  type ModuleCardDef,
  type ChestTier,
} from '../data/types';
import { applyHalfStrengthStats, computeIncomingDamage, computeHitDamage, computePlayerStats } from './stats';
import { BASE_TIER_WEIGHTS, computeTierWeights, getCardIntraWeight, rollModuleChoices, type ModulePoolState } from './modulePool';
import { computeRunRewards, rollSupplyChest } from './chestLoot';
import {
  accumulateLifetimeStats,
  advanceDailyStreak,
  applyLoadoutPreset,
  autoEquipBestLoadout,
  claimAllMilestones,
  claimDailyContract,
  claimMilestone,
  createInitialProfile,
  exportProfileJson,
  getMaxWeaponSlots,
  importProfileJson,
  openSupplyChest,
  openSupplyChestsBatch,
  profileToLoadout,
  recordRunMasteryAndContracts,
  saveLoadoutPreset,
  selectOrUnlockClass,
  toggleEquipWeapon,
  toggleWeaponPoolId,
  unlockSkillNode,
  upgradeAccessoryLevel,
  upgradeAllAffordableGear,
  upgradeArmorLevel,
  upgradeWeaponLevel,
  type MetaProfile,
} from './metaStore';
import { evaluateMilestones, MILESTONES, MILESTONE_MAP } from '../data/milestones';
import { evaluateLoadout } from './loadoutAdvisor';
import { buildRegionRecords, buildWeaponKillBoard, formatRecordDuration, getFastestClear } from './leaderboard';
import { GUIDE_SOURCE_NOTE, RECOMMENDED_SKILL_TREE_ORDER, UPGRADE_GUIDE_TIERS } from '../data/guides';
import { clampSandboxWave, SANDBOX_WAVE_MAX, SANDBOX_WAVE_MIN } from './sandboxRules';
import { SpatialHashGrid } from './spatialGrid';
import { generateDailyContracts, getNextStreakTier, getTodayDateKey, isPreviousDateKey } from '../data/dailyContracts';
import {
  getModulePoolStatus,
  MODULE_POOL_MIN,
  sanitizeDisabledModuleIds,
  toggleDisabledModuleId,
} from './modulePool';
import { MODULE_CARDS } from '../data/modules';
import {
  getEnabledWeapons,
  getWeaponPoolStatus,
  sanitizeDisabledWeaponIds,
  toggleDisabledWeaponId,
  WEAPON_POOL_MIN,
} from './weaponPool';
import {
  applyChallengeRewardMultiplier,
  CHALLENGE_MAP,
  computeChallengeMultiplier,
  getActiveChallenges,
  getAvailableChallenges,
  hasChallengeEffect,
  toggleChallengeId,
} from '../data/challenges';
import {
  computeCameraRelativeMove,
  findSafeSpawnPoint,
  resolveCircleObstacles,
  resolveEnemyPlayerSeparation,
  separateCircleBodies,
} from './physics';
import { buildSkillTreeGraph } from './skillTreeLayout';
import { PENDING_SKILL_SUBTREES, SKILL_TREE_NODES } from '../data/skillTree';
import { REGIONS, REGION_MAP } from '../data/regions';
import { ARMOR_MAP, ACCESSORY_MAP, CHEST_ORDER } from '../data/equipment';
import { WEAPON_MAP, WEAPONS, getWeaponLevelStats } from '../data/weapons';
import { isUrbanCityRegion } from '../engine/horrorVista';
import { previewStatsWithCard } from '../../components/ModuleSelectModal';

test('GDD 2.1.1.1 base stats and hard caps are strictly enforced', () => {
  const base = computePlayerStats([], { weaponIds: ['standard_blade'], weaponLevels: { standard_blade: 1 }, armor: {} }, {});
  assert.equal(base.maxHealth, 50);
  assert.equal(base.critChance, 1);
  assert.equal(base.critDamage, 2);
  assert.equal(base.attackSpeedPct, 100);
  assert.equal(base.jumpHeight, 7.2);
  assert.equal(base.payloadSize, 2);
  assert.equal(base.pickupRange, 6.2);

  // Stack extreme modules to verify hard caps
  const capped = computePlayerStats(
    ['core_hub', 'arm_1', 'arm_2', 'arm_3', 'luck_1', 'luck_2', 'luck_3'],
    { weaponIds: ['standard_blade'], weaponLevels: { standard_blade: 1 }, armor: {} },
    {
      mythic_armor: 10,
      refined_thorns: 40,
      refined_knockbackResist: 15,
      mythic_probeLuck: 3,
      advanced_windSheer: 20,
    },
  );
  assert.equal(capped.armor, STAT_CAPS.armor);
  assert.equal(capped.thorns, STAT_CAPS.thorns);
  assert.equal(capped.knockbackResist, STAT_CAPS.knockbackResist);
  assert.equal(capped.probeLuck, STAT_CAPS.probeLuck);
  assert.equal(capped.evasion, STAT_CAPS.evasion);
});

test('GDD 3.4.3 thorns reflect calculates before armor reduction', () => {
  const stats = { ...BASE_PLAYER_STATS, armor: 50, thorns: 30, evasion: 0 };
  const result = computeIncomingDamage({ rawDamage: 100, stats, rng: () => 0.99 });
  assert.equal(result.evaded, false);
  assert.equal(result.finalDamage, 50);
  assert.equal(result.thornsReflect, 30);
});

test('GDD Appendix A module pool has 111 cards and enforces gates, luck scaling, and deduplication', () => {
  assert.equal(MODULE_CARDS.length, 111);

  // Level 1: only common & refined open
  const wLv1 = computeTierWeights({
    level: 1,
    stats: BASE_PLAYER_STATS,
    acquiredModules: {},
    missesSinceAdvanced: 0,
    missesSinceElite: 0,
  });
  assert.equal(wLv1.common, 55);
  assert.equal(wLv1.refined, 28);
  assert.equal(wLv1.advanced, 0);
  assert.equal(wLv1.elite, 0);
  assert.equal(wLv1.mythic, 0);

  // Level 15 with 50% probe luck (< 60%): mythic still 0
  const wLv15LowLuck = computeTierWeights({
    level: 15,
    stats: { ...BASE_PLAYER_STATS, probeLuck: 50 },
    acquiredModules: {},
    missesSinceAdvanced: 0,
    missesSinceElite: 0,
  });
  assert.equal(wLv15LowLuck.mythic, 0);

  // Level 15 with 60% probe luck: mythic weight = 0.5 * (1 + 0.6 * 2.0) = 1.1
  const wLv15GateMet = computeTierWeights({
    level: 15,
    stats: { ...BASE_PLAYER_STATS, probeLuck: 60 },
    acquiredModules: {},
    missesSinceAdvanced: 0,
    missesSinceElite: 0,
  });
  assert.ok(Math.abs(wLv15GateMet.mythic - 1.1) < 1e-6);

  // Common core weighting (1.3 vs 1.0) & probeLuck self-decay (0.7^2 = 0.49)
  const commonDmg = MODULE_CARDS.find((c) => c.id === 'common_damageMult')!;
  const commonLuck = MODULE_CARDS.find((c) => c.id === 'common_probeLuck')!;
  const moveCard = MODULE_CARDS.find((c) => c.id === 'common_moveSpeed')!;

  const stateDecay = {
    level: 12,
    stats: BASE_PLAYER_STATS,
    acquiredModules: { common_probeLuck: 2 },
    missesSinceAdvanced: 0,
    missesSinceElite: 0,
  };
  assert.equal(getCardIntraWeight(commonDmg, stateDecay), 1.3);
  assert.ok(Math.abs(getCardIntraWeight(commonLuck, stateDecay) - 0.49) < 1e-6);
  // Late-game exit curve: Lv 10-14 => 0.5x, Lv 15 => 0
  assert.equal(getCardIntraWeight(moveCard, stateDecay), 0.5);
  assert.equal(getCardIntraWeight(moveCard, { ...stateDecay, level: 15 }), 0);

  // Roll 3 distinct cards
  let seed = 0.13;
  const deterministicRng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const rolled = rollModuleChoices(stateDecay, 3, deterministicRng);
  assert.equal(rolled.choices.length, 3);
  const uniqueIds = new Set(rolled.choices.map((c) => c.id));
  assert.equal(uniqueIds.size, 3);
});

test('GDD element pair and multi-spectrum hit damage math', () => {
  const stats = {
    ...BASE_PLAYER_STATS,
    damageMult: 2,
    critChance: 100,
    critDamage: 2.5,
    elementPairBonus: { arcConductor: 30 },
    multiSpectrumPerElPct: 5,
    bossDamagePct: 20,
  };
  // Equipped steel + wind => 2 distinct elements => +10%; arcConductor steel => +30%; boss => +20% => +60% total
  const res = computeHitDamage({
    baseDamage: 10,
    weaponElement: 'steel',
    equippedWeaponIds: ['standard_blade', 'rail_bow'],
    stats,
    isBoss: true,
    rng: () => 0.1,
  });
  assert.equal(res.isCrit, true);
  // 10 * 2 * 1.6 * 2.5 = 80
  assert.equal(res.damage, 80);
});

test('Skill tree prerequisites, pending node guard, and supply chest economy work cleanly', () => {
  const p0 = createInitialProfile();
  // Cannot unlock dmg_1 before core_hub
  assert.equal(unlockSkillNode(p0, 'dmg_1').ok, false);
  // Core hub is free
  const rHub = unlockSkillNode(p0, 'core_hub');
  assert.equal(rHub.ok, true);
  assert.equal(rHub.profile.credits, p0.credits);
  // Unlock dmg_1 (10 CR)
  const rDmg = unlockSkillNode(rHub.profile, 'dmg_1');
  assert.equal(rDmg.ok, true);
  assert.equal(rDmg.profile.credits, p0.credits - 10);
  // Pending node jmp_4 (costCR: null) cannot be purchased
  assert.equal(unlockSkillNode(rDmg.profile, 'jmp_4').ok, false);

  // Open owned common chest
  const chestRes = openSupplyChest(rDmg.profile, 'common', false, () => 0.1);
  assert.equal(chestRes.ok, true);
  assert.ok(chestRes.drop);
  assert.equal(chestRes.profile.ownedChests.common, p0.ownedChests.common - 1);

  // Region reward scales by difficulty
  const rNormal = computeRunRewards({
    regionId: 'outskirts_line',
    difficulty: 'normal',
    wavesCleared: 10,
    targetWaves: 10,
    kills: 50,
    victory: true,
  });
  const rNightmare = computeRunRewards({
    regionId: 'outskirts_line',
    difficulty: 'nightmare',
    wavesCleared: 10,
    targetWaves: 10,
    kills: 50,
    victory: true,
  });
  assert.equal(rNormal.chestsEarned.common, 5);
  assert.equal(rNightmare.chestsEarned.common, 10);
  assert.ok(rNightmare.creditsEarned > rNormal.creditsEarned);

  // Toggle equip weapon enforces minimum 1 weapon
  const oneWeapon = toggleEquipWeapon(p0, 'rail_bow');
  assert.equal(oneWeapon.equippedWeaponIds.length, 1);
  const stillOne = toggleEquipWeapon(oneWeapon, 'standard_blade');
  assert.equal(stillOne.equippedWeaponIds.length, 1);

  // Chest drop always returns valid rarity
  const drop = rollSupplyChest('mythic', () => 0.99);
  assert.equal(drop.rarity, 'worn');
});

test('Camera-relative movement maps joystick/WASD axes accurately by yaw', () => {
  // Yaw = 0: forward (az = -1) moves along -Z; right (ax = +1) moves along +X
  const fwd0 = computeCameraRelativeMove(0, -1, 0);
  assert.ok(Math.abs(fwd0.x - 0) < 1e-6);
  assert.ok(Math.abs(fwd0.z - -1) < 1e-6);

  const right0 = computeCameraRelativeMove(1, 0, 0);
  assert.ok(Math.abs(right0.x - 1) < 1e-6);
  assert.ok(Math.abs(right0.z - 0) < 1e-6);

  // Yaw = PI/2: camera is on +X looking toward -X => forward is -X, right is -Z
  const fwd90 = computeCameraRelativeMove(0, -1, Math.PI / 2);
  assert.ok(Math.abs(fwd90.x - -1) < 1e-6);
  assert.ok(Math.abs(fwd90.z - 0) < 1e-6);

  const right90 = computeCameraRelativeMove(1, 0, Math.PI / 2);
  assert.ok(Math.abs(right90.x - 0) < 1e-6);
  assert.ok(Math.abs(right90.z - -1) < 1e-6);
});

test('Anti-clipping resolves circle-vs-AABB, pairwise body separation, player contact, and safe spawns', () => {
  const obstacles = [{ x: 0, z: 0, halfW: 2, halfD: 2 }];

  // Entity dead-center inside an obstacle is pushed completely outside
  const pushed = resolveCircleObstacles(0, 0, 0.7, obstacles);
  assert.equal(pushed.collided, true);
  assert.ok(Math.abs(pushed.x) >= 2.7 || Math.abs(pushed.z) >= 2.7);

  // Pairwise enemy separation enforces non-overlapping distance and respects boss mass
  const bodies = [
    { x: 0, z: 0, radius: 0.6, mass: 1 },
    { x: 0.2, z: 0, radius: 1.2, mass: 20 },
  ];
  separateCircleBodies(bodies, 2);
  const dist = Math.hypot(bodies[1].x - bodies[0].x, bodies[1].z - bodies[0].z);
  assert.ok(dist >= 1.8);
  // Heavy boss barely moved compared to light swarmer
  assert.ok(Math.abs(bodies[1].x - 0.2) < Math.abs(bodies[0].x - 0));

  // Enemy-player separation prevents ground overlap but allows jumping over
  const groundSep = resolveEnemyPlayerSeparation(0.3, 0, 0.6, 0, 0, 0.55, 0);
  assert.ok(Math.hypot(groundSep.x, groundSep.z) >= 1.14);

  const airPass = resolveEnemyPlayerSeparation(0.3, 0, 0.6, 0, 0, 0.55, 1.6);
  assert.equal(airPass.x, 0.3);

  // Safe spawn never lands inside an obstacle
  const safe = findSafeSpawnPoint(0.1, -0.1, 0.7, obstacles, 20, 20);
  assert.ok(Math.abs(safe.x) >= 2.7 || Math.abs(safe.z) >= 2.7);
});

test('Spatial skill tree graph maps all 71 nodes + 4 pending subtrees with zero overlap and valid edges', () => {
  const graph = buildSkillTreeGraph();
  assert.equal(graph.nodes.length, SKILL_TREE_NODES.length + PENDING_SKILL_SUBTREES.length);
  assert.equal(graph.nodes.length, 75);

  const hub = graph.nodeMap.core_hub;
  assert.ok(hub);
  assert.equal(hub.x, 0);
  assert.equal(hub.y, 0);

  // Verify GDD four-direction spatial orientation
  assert.ok(graph.nodeMap.dmg_1.x > 0 && graph.nodeMap.dmg_10.x > graph.nodeMap.dmg_1.x);
  assert.ok(graph.nodeMap.hp_1.x < 0 && graph.nodeMap.hp_8.x < graph.nodeMap.hp_1.x);
  assert.ok(graph.nodeMap.spd_1.y > 0 && graph.nodeMap.jmp_4.y > graph.nodeMap.spd_1.y);
  assert.ok(graph.nodeMap.luck_1.y < 0 && graph.nodeMap.sys_sandbox.y < 0);

  // Verify zero pairwise node overlap (min distance >= 90px)
  let minDist = Infinity;
  for (let i = 0; i < graph.nodes.length; i++) {
    for (let j = i + 1; j < graph.nodes.length; j++) {
      const d = Math.hypot(graph.nodes[i].x - graph.nodes[j].x, graph.nodes[i].y - graph.nodes[j].y);
      if (d < minDist) minDist = d;
    }
  }
  assert.ok(minDist >= 90, `Expected min pairwise distance >= 90px, got ${minDist.toFixed(1)}px`);

  // Every edge must connect two valid nodes
  assert.ok(graph.edges.length >= 74);
  for (const edge of graph.edges) {
    assert.ok(graph.nodeMap[edge.fromId], `Missing edge source ${edge.fromId}`);
    assert.ok(graph.nodeMap[edge.toId], `Missing edge target ${edge.toId}`);
  }
});

test('Skyscraper urban vista appears strictly in surface city regions and never in underground biomes', () => {
  const urbanIds = REGIONS.filter((r) => isUrbanCityRegion(r)).map((r) => r.id);
  const undergroundIds = REGIONS.filter((r) => !isUrbanCityRegion(r)).map((r) => r.id);

  assert.deepEqual(urbanIds, ['outskirts_line', 'overpass_ruins', 'quarantine_district']);
  assert.deepEqual(undergroundIds, [
    'fallen_sewer',
    'underground_garage',
    'geothermal_shaft',
    'flooded_metro',
    'crystal_nest',
  ]);
});



test('GDD 10.1-10.3 armor and accessory upgrades enforce CR, copies, and max level caps', () => {
  const p0 = createInitialProfile();
  // rusted_chest starts at Lv.1 with 1 copy; needs 2 copies and 0 CR for Lv.2
  assert.equal(upgradeArmorLevel(p0, 'rusted_chest').ok, false);

  const pWithCopies = {
    ...p0,
    credits: 100,
    ownedArmors: { rusted_chest: { level: 1, copies: 2 } },
    ownedAccessories: { rusted_amulet: { level: 1, copies: 2 } },
  };

  const armRes = upgradeArmorLevel(pWithCopies, 'rusted_chest');
  assert.equal(armRes.ok, true);
  assert.equal(armRes.profile.ownedArmors.rusted_chest.level, 2);
  assert.equal(armRes.profile.ownedArmors.rusted_chest.copies, 0);
  assert.equal(armRes.profile.credits, 100); // rusted_chest Lv.1->2 upgradeCR is 0

  const accRes = upgradeAccessoryLevel(armRes.profile, 'rusted_amulet');
  assert.equal(accRes.ok, true);
  assert.equal(accRes.profile.ownedAccessories.rusted_amulet.level, 2);
  assert.equal(accRes.profile.ownedAccessories.rusted_amulet.copies, 0);
  assert.equal(accRes.profile.credits, 90); // rusted_amulet Lv.1->2 upgradeCR is 10

  // Max level guard
  const maxArmorProfile = {
    ...p0,
    credits: 99999,
    ownedArmors: { rusted_chest: { level: 6, copies: 99 } },
  };
  assert.equal(upgradeArmorLevel(maxArmorProfile, 'rusted_chest').ok, false);
});

test('96 tactical milestones have unique IDs, accurate evaluation, and prevent double claiming', () => {
  assert.equal(MILESTONES.length, 96);
  const uniqueIds = new Set(MILESTONES.map((m) => m.id));
  assert.equal(uniqueIds.size, 96);

  const p0 = createInitialProfile();
  const progressed = {
    ...p0,
    lifetimeStats: {
      ...p0.lifetimeStats,
      runs: 1,
      totalKills: 55,
      elitesKilled: 2,
    },
  };
  const evaluated = evaluateMilestones(progressed);
  const k10 = evaluated.find((m) => m.id === 'c_kills_10')!;
  const k50 = evaluated.find((m) => m.id === 'c_kills_50')!;
  const k150 = evaluated.find((m) => m.id === 'c_kills_150')!;
  assert.equal(k10.claimable, true);
  assert.equal(k50.claimable, true);
  assert.equal(k150.claimable, false);

  const claimOne = claimMilestone(progressed, 'c_kills_10');
  assert.equal(claimOne.ok, true);
  assert.equal(claimOne.profile.credits, progressed.credits + k10.rewardCR);
  // Cannot claim same milestone twice
  assert.equal(claimMilestone(claimOne.profile, 'c_kills_10').ok, false);

  // Claim all remaining claimable milestones
  const claimAll = claimAllMilestones(claimOne.profile);
  assert.equal(claimAll.ok, true);
  assert.ok(claimAll.count >= 3);
  assert.equal(claimAllMilestones(claimAll.profile).ok, false);
});

test('Profile JSON export/import round-trips cleanly and rejects corrupted payloads', () => {
  const p0 = createInitialProfile();
  const mutated = {
    ...p0,
    credits: 1234,
    clearedRegions: ['outskirts_line'],
  };
  const raw = exportProfileJson(mutated);
  const imported = importProfileJson(raw);
  assert.equal(imported.ok, true);
  assert.equal(imported.profile?.credits, 1234);
  assert.deepEqual(imported.profile?.clearedRegions, ['outskirts_line']);

  // Reject malformed JSON and missing required fields
  assert.equal(importProfileJson('{invalid json').ok, false);
  assert.equal(importProfileJson('{"foo":"bar"}').ok, false);
});

test('Corrupted save fields fall back to typed defaults and known-id whitelists', () => {
  const raw = JSON.stringify({
    credits: 50,
    ownedWeapons: { standard_blade: { level: 1, copies: 1 } },
    unlockedSkillIds: null,
    equippedWeaponIds: 'not-an-array',
    equippedArmor: null,
    unlockedClasses: null,
    activeClassId: 'ghost_class',
    equippedAmuletId: 'missing_acc',
    equippedRingId: null,
    regionBestWave: { outskirts_line: 'NaN', unknown_region: 3 },
    dailyContracts: { dateKey: '1970-01-01', progress: 'oops', claimedIds: null },
  });
  const imported = importProfileJson(raw);
  assert.equal(imported.ok, true);
  const p = imported.profile;
  assert.ok(p);
  assert.deepEqual(p.unlockedSkillIds, []);
  assert.deepEqual(p.unlockedClasses, ['scavenger']);
  assert.equal(p.activeClassId, 'scavenger');
  assert.deepEqual(p.equippedArmor, {});
  assert.equal(p.equippedAmuletId, null);
  assert.equal(p.equippedRingId, null);
  assert.equal(p.regionBestWave.unknown_region, undefined);
  assert.ok(Number.isFinite(p.regionBestWave.outskirts_line));
  assert.deepEqual(p.dailyContracts.progress, {});
  // 失效武器槽位回退到首把持有武器
  assert.deepEqual(p.equippedWeaponIds, ['standard_blade']);
});

test('Batch supply chest opening consumes exact stock and records chestsOpened', () => {
  const p0 = createInitialProfile();
  const pWith5 = {
    ...p0,
    ownedChests: { ...p0.ownedChests, common: 5 },
  };
  const res = openSupplyChestsBatch(pWith5, 'common', 3, () => 0.2);
  assert.equal(res.ok, true);
  assert.equal(res.drops.length, 3);
  assert.equal(res.profile.ownedChests.common, 2);
  assert.equal(res.profile.lifetimeStats.chestsOpened, p0.lifetimeStats.chestsOpened + 3);
});

test('Loadout grading advisor evaluates starter vs upgraded gear accurately', () => {
  const p0 = createInitialProfile();
  const baseEval = evaluateLoadout(p0);
  assert.ok(baseEval.score >= 0 && baseEval.score <= 100);
  assert.ok(baseEval.suggestions.length >= 1);

  const upgraded = {
    ...p0,
    unlockedSkillIds: ['core_hub', 'dmg_1', 'dmg_2', 'slot_3', 'sys_grading', 'sys_sandbox'],
    ownedWeapons: {
      ...p0.ownedWeapons,
      standard_blade: { level: 8, copies: 1 },
      rail_bow: { level: 8, copies: 1 },
      pyro_staff: { level: 8, copies: 1 },
    },
    equippedWeaponIds: ['standard_blade', 'rail_bow', 'pyro_staff'],
  };
  const upEval = evaluateLoadout(upgraded);
  assert.ok(upEval.score > baseEval.score);
  assert.ok(upEval.offenseScore >= baseEval.offenseScore);
});

test('Loadout advisor detects resonance pairs and classifies build archetype', () => {
  const base = createInitialProfile();

  const solo = evaluateLoadout({ ...base, equippedWeaponIds: ['standard_blade'] });
  assert.equal(solo.archetype, 'solo');
  assert.equal(solo.resonancePairs.length, 0);

  const sameElement = evaluateLoadout({
    ...base,
    ownedWeapons: {
      ...base.ownedWeapons,
      pyro_staff: { level: 1, copies: 1 },
      seeker_missile: { level: 1, copies: 1 },
    },
    equippedWeaponIds: ['pyro_staff', 'seeker_missile'],
  });
  assert.equal(sameElement.archetype, 'single_source');
  assert.equal(sameElement.resonancePairs.length, 0);

  const paired = evaluateLoadout({
    ...base,
    ownedWeapons: {
      ...base.ownedWeapons,
      pyro_staff: { level: 1, copies: 1 },
      rail_bow: { level: 1, copies: 1 },
    },
    equippedWeaponIds: ['pyro_staff', 'rail_bow'],
  });
  assert.equal(paired.archetype, 'multi_spectrum');
  const pairIds = paired.resonancePairs.map((p) => p.id);
  assert.ok(pairIds.includes('thermal_gust'));
});

test('Loadout presets save and apply cleanly while respecting owned gear and weapon slot caps', () => {
  const p0 = createInitialProfile();
  const saved = saveLoadoutPreset(p0, 0, '外圍速刷');
  assert.equal(saved.loadoutPresets[0]?.name, '外圍速刷');
  assert.deepEqual(saved.loadoutPresets[0]?.equippedWeaponIds, ['standard_blade', 'rail_bow']);

  // Mutate active loadout then restore preset 0
  const mutated = toggleEquipWeapon(saved, 'rail_bow');
  assert.deepEqual(mutated.equippedWeaponIds, ['standard_blade']);

  const restored = applyLoadoutPreset(mutated, 0);
  assert.deepEqual(restored.equippedWeaponIds, ['standard_blade', 'rail_bow']);
});

test('autoEquipBestLoadout selects highest power owned weapons, armors, and accessories within slot caps', () => {
  const p0 = createInitialProfile();
  const rich = {
    ...p0,
    ownedWeapons: {
      standard_blade: { level: 1, copies: 1 },
      rail_bow: { level: 1, copies: 1 },
      pyro_staff: { level: 5, copies: 1 },
      arc_staff: { level: 4, copies: 1 },
    },
    ownedArmors: {
      rusted_chest: { level: 1, copies: 1 },
      diamond_chest: { level: 2, copies: 1 },
      gold_helmet: { level: 1, copies: 1 },
    },
    ownedAccessories: {
      rusted_amulet: { level: 1, copies: 1 },
      diamond_amulet: { level: 1, copies: 1 },
      gold_ring: { level: 2, copies: 1 },
    },
  };
  const best = autoEquipBestLoadout(rich);
  assert.equal(best.equippedWeaponIds.length, 3);
  assert.equal(best.equippedArmor.chest, 'diamond_chest');
  assert.equal(best.equippedArmor.helmet, 'gold_helmet');
  assert.equal(best.equippedAmuletId, 'diamond_amulet');
  assert.equal(best.equippedRingId, 'gold_ring');
});

test('Banished module cards are permanently excluded from Appendix A module rolls', () => {
  const banished = new Set(['common_damageMult', 'common_armor']);
  const state = {
    level: 5,
    stats: BASE_PLAYER_STATS,
    acquiredModules: {},
    disabledCardIds: banished,
    missesSinceAdvanced: 0,
    missesSinceElite: 0,
  };
  for (let i = 0; i < 20; i++) {
    const rolled = rollModuleChoices(state, 3, () => ((i * 37 + 13) % 100) / 100);
    for (const c of rolled.choices) {
      assert.equal(banished.has(c.id), false);
    }
  }
});

test('SpatialHashGrid returns all entities within radius accurately across cell boundaries', () => {
  const grid = new SpatialHashGrid<{ id: number; x: number; z: number; radius: number }>(4.0);
  const pts = [
    { id: 1, x: 0.2, z: 0.3, radius: 0.7 },
    { id: 2, x: 3.9, z: 0.1, radius: 0.7 },
    { id: 3, x: 4.1, z: 0.2, radius: 0.7 },
    { id: 4, x: 18.0, z: -15.0, radius: 1.0 },
  ];
  for (const p of pts) grid.insert(p);
  const out: typeof pts = [];
  grid.queryRadius(2.0, 0.2, 2.5, out);
  const ids = new Set(out.map((p) => p.id));
  assert.equal(ids.has(1), true);
  assert.equal(ids.has(2), true);
  assert.equal(ids.has(3), true);
  assert.equal(ids.has(4), false);
});

test('Daily contracts generate deterministically and recordRunMasteryAndContracts updates mastery + claims cleanly', () => {
  const day = '2026-12-05';
  const cA = generateDailyContracts(day);
  const cB = generateDailyContracts(day);
  assert.equal(cA.length, 3);
  assert.deepEqual(cA.map((c) => c.id), cB.map((c) => c.id));
  assert.equal(new Set(cA.map((c) => c.id)).size, 3);

  const p0 = createInitialProfile();
  const updated = recordRunMasteryAndContracts(
    p0,
    {
      kills: 400,
      elitesKilled: 10,
      bossesKilled: 2,
      maxKillStreak: 35,
      damageDealt: 50000,
      victory: true,
      weaponTelemetry: [{ weaponId: 'standard_blade', damage: 30000, kills: 250 }],
      playTimeSec: 3000,
    },
    day,
  );
  assert.equal(updated.weaponMastery.standard_blade.totalDamage, 30000);
  assert.equal(updated.weaponMastery.standard_blade.totalKills, 250);

  const firstId = cA[0].id;
  const claimed = claimDailyContract(updated, firstId, day);
  assert.equal(claimed.ok, true);
  assert.equal(claimed.profile.credits, updated.credits + cA[0].rewardCR);
  // Prevent double claim
  assert.equal(claimDailyContract(claimed.profile, firstId, day).ok, false);
});

test('upgradeAllAffordableGear upgrades all eligible armors and accessories within CR and copies', () => {
  const p0 = createInitialProfile();
  const ready = {
    ...p0,
    credits: 100,
    ownedArmors: { rusted_chest: { level: 1, copies: 6 } }, // Lv1->2 (0 CR, 2 copies), Lv2->3 (10 CR, 4 copies)
    ownedAccessories: { rusted_amulet: { level: 1, copies: 2 } }, // Lv1->2 (10 CR, 2 copies)
  };
  const res = upgradeAllAffordableGear(ready);
  assert.equal(res.ok, true);
  assert.equal(res.upgradedCount, 3);
  assert.equal(res.totalSpentCR, 20);
  assert.equal(res.profile.ownedArmors.rusted_chest.level, 3);
  assert.equal(res.profile.ownedAccessories.rusted_amulet.level, 2);
  assert.equal(res.profile.credits, 80);
});

test('importProfileJson sanitizes malformed imported save data', () => {
  const raw = JSON.stringify({
    schema: 'tide_erosion_protocol_save',
    profile: {
      credits: 500,
      selectedDifficulty: 'bogus',
      selectedRegionId: 'nope',
      ownedWeapons: {
        standard_blade: { level: 99, copies: -3 },
        hacked: { level: 'x', copies: 2 },
      },
      ownedArmors: {},
      ownedAccessories: {},
      equippedWeaponIds: ['standard_blade'],
      recentRuns: [
        { regionId: 'x', difficulty: '??', wave: 'abc', kills: NaN, damageDealt: NaN, elapsedSec: 5, victory: 1, timestamp: 't' },
        null,
      ],
      weaponMastery: { standard_blade: { totalDamage: 'bad', totalKills: null, runsUsed: 2 } },
      ownedChests: { common: '12' },
    },
  });
  const res = importProfileJson(raw);
  assert.equal(res.ok, true);
  const p = res.profile!;
  assert.equal(p.selectedDifficulty, 'normal');
  assert.ok(Boolean(REGION_MAP[p.selectedRegionId]));
  assert.ok(Number.isFinite(p.credits) && p.credits >= 0);
  assert.ok(p.ownedWeapons.standard_blade.level >= 1 && p.ownedWeapons.standard_blade.level <= 11);
  assert.equal(p.ownedWeapons.standard_blade.copies, 0);
  assert.equal(p.ownedWeapons.hacked, undefined);
  assert.equal(p.recentRuns.length, 1);
  assert.ok(Number.isFinite(p.recentRuns[0].kills));
  assert.ok(Number.isFinite(p.weaponMastery.standard_blade.totalDamage));
  assert.equal(p.ownedChests.common, 12);
});

test('getWeaponLevelStats tolerates NaN and out-of-range level', () => {
  const row = getWeaponLevelStats('standard_blade', NaN);
  assert.ok(Number.isFinite(row.damage));
  assert.equal(row.level, 1);
  const high = getWeaponLevelStats('standard_blade', 9999);
  assert.equal(high.level, 11);
});

test('applyLoadoutPreset ignores malformed preset without crashing', () => {
  const p0 = createInitialProfile();
  const broken = {
    ...p0,
    loadoutPresets: [
      {
        name: 'x',
        equippedWeaponIds: 'not-array',
        equippedArmor: null,
      },
    ],
  } as unknown as typeof p0;
  const out = applyLoadoutPreset(broken, 0);
  assert.deepEqual(out.equippedWeaponIds, p0.equippedWeaponIds);
});

test('rollSupplyChest returns a valid catalog entry for every tier', () => {
  for (const tier of CHEST_ORDER) {
    const drop = rollSupplyChest(tier, () => 0.5);
    const inMap =
      drop.kind === 'weapon'
        ? WEAPON_MAP[drop.id]
        : drop.kind === 'armor'
          ? ARMOR_MAP[drop.id]
          : ACCESSORY_MAP[drop.id];
    assert.ok(inMap, `${tier} ${drop.id}`);
  }
});

test('Round13: unknown chest tier falls back to catalog without throwing', () => {
  const drop = rollSupplyChest('__nonexistent_tier__' as ChestTier, () => 0.5);
  const inMap =
    drop.kind === 'weapon'
      ? WEAPON_MAP[drop.id]
      : drop.kind === 'armor'
        ? ARMOR_MAP[drop.id]
        : ACCESSORY_MAP[drop.id];
  assert.ok(inMap, `${drop.kind} ${drop.id}`);
});

test('Round3: full-tree milestone target matches open node catalog and advisor denominator', () => {
  assert.equal(SKILL_TREE_NODES.length, 71);
  const fullTree = MILESTONE_MAP['s_node_70'];
  assert.ok(fullTree);
  assert.equal(fullTree.target, SKILL_TREE_NODES.length);

  const p = { ...createInitialProfile(), unlockedSkillIds: SKILL_TREE_NODES.map((n) => n.id) };
  const rated = evaluateLoadout(p);
  assert.ok(rated.score >= 0 && rated.score <= 100);
});

test('Round3: corrupted milestone/region/contract ids and metric keys are whitelisted away', () => {
  const raw = JSON.stringify({
    schema: 'tide_erosion_protocol_save',
    profile: {
      credits: 100,
      ownedWeapons: { standard_blade: { level: 1, copies: 1 } },
      claimedMilestoneIds: ['bogus_milestone', 'c_kills_10'],
      clearedRegions: ['bogus_region', 'outskirts_line'],
      lifetimeStats: { clearedNightmareRegions: ['bogus_region'] },
      dailyContracts: {
        dateKey: getTodayDateKey(),
        progress: { bogusMetric: 99, kills: 5 },
        claimedIds: ['stale-claim'],
      },
    },
  });
  const res = importProfileJson(raw);
  assert.equal(res.ok, true);
  const p = res.profile!;
  assert.deepEqual(p.claimedMilestoneIds, ['c_kills_10']);
  assert.deepEqual(p.clearedRegions, ['outskirts_line']);
  assert.deepEqual(p.lifetimeStats.clearedNightmareRegions, []);
  assert.deepEqual(p.dailyContracts.progress, { kills: 5 });
  assert.deepEqual(p.dailyContracts.claimedIds, []);
});

test('Round3: auto-equip tolerates level-0 gear index without undefined row crash', () => {
  const p0 = createInitialProfile();
  const broken = {
    ...p0,
    ownedArmors: { rusted_chest: { level: 0, copies: 3 } },
    ownedAccessories: { rusted_amulet: { level: 0, copies: 3 } },
  };
  const out = autoEquipBestLoadout(broken);
  assert.ok(out);
});

test('Round3: module preview mirrors additive stats and hard caps across mirrored fields', () => {
  const card: ModuleCardDef = {
    id: 'preview_probe',
    key: 'thorns',
    name: '預覽探針',
    codeName: 'PREVIEW',
    rarity: 'advanced',
    description: '',
    valueLabel: '',
    stackable: true,
    delta: {
      thorns: 400,
      knockbackResist: 100,
      lifesteal: 5,
      probeLuck: 200,
      critDamage: 1,
      pierce: 1,
      ricochet: 1,
      bonusProjectiles: 1,
      extraJumps: 1,
      bossDamagePct: 10,
      cacheRecoveryPct: 12,
      arcChainChance: 20,
      arcChainTargets: 1,
      igniteChance: 15,
      igniteDamagePct: 20,
      freezeChance: 10,
      projectileSpeedMult: 0.25,
      regenPct: 3,
      payloadSize: -0.5,
      evasion: 30,
    },
  };
  const after = previewStatsWithCard(BASE_PLAYER_STATS, card);
  assert.equal(after.thorns, STAT_CAPS.thorns);
  assert.equal(after.knockbackResist, STAT_CAPS.knockbackResist);
  assert.equal(after.probeLuck, STAT_CAPS.probeLuck);
  assert.equal(after.evasion, 30);
  assert.equal(after.lifesteal, 5);
  assert.equal(after.critDamage, 3);
  assert.equal(after.pierceBonus, 1);
  assert.equal(after.ricochetBonus, 1);
  assert.equal(after.bonusProjectiles, 1);
  assert.equal(after.extraJumps, 1);
  assert.equal(after.bossDamagePct, 10);
  assert.equal(after.cacheRecoveryPct, 12);
  assert.equal(after.arcChainChance, 20);
  assert.equal(after.arcChainTargets, 1);
  assert.equal(after.igniteChance, 15);
  assert.equal(after.igniteDamagePct, 20);
  assert.equal(after.freezeChance, 10);
  assert.equal(after.projectileSpeedMult, 1.25);
  assert.equal(after.healthRegenPct, 3);
  assert.equal(after.payloadSize, 1.5);
  // Null card returns base untouched
  assert.deepEqual(previewStatsWithCard(BASE_PLAYER_STATS, null), BASE_PLAYER_STATS);
});

test('Round4: continuation completion with countsAsRun=false does not double-count run counters', () => {
  const p0 = createInitialProfile();
  const seeded = {
    ...p0,
    weaponMastery: { standard_blade: { totalDamage: 100, totalKills: 10, runsUsed: 2 } },
  };
  const telemetry = [{ weaponId: 'standard_blade', damage: 0, kills: 0 }];
  const baseParams = {
    kills: 0,
    elitesKilled: 0,
    bossesKilled: 0,
    maxKillStreak: 0,
    damageDealt: 0,
    victory: false,
    weaponTelemetry: telemetry,
  };

  const continued = recordRunMasteryAndContracts(seeded, { ...baseParams, countsAsRun: false });
  assert.equal(continued.weaponMastery.standard_blade.runsUsed, 2);
  assert.equal(continued.dailyContracts.progress.runs, 0);

  const normal = recordRunMasteryAndContracts(seeded, { ...baseParams, countsAsRun: true });
  assert.equal(normal.weaponMastery.standard_blade.runsUsed, 3);
  assert.equal(normal.dailyContracts.progress.runs, 1);
});

test('Round4: module elementPair keys stay within the ElementPairKey union', () => {
  const valid: ElementPairKey[] = ['thermalGust', 'cryoAqua', 'geoTerra', 'arcConductor', 'nullToxin'];
  for (const card of MODULE_CARDS) {
    if (card.delta.elementPair) {
      assert.ok(valid.includes(card.delta.elementPair.pair), `${card.id} bad pair`);
    }
  }
});

test('Round4: advisor resonance pair labels match GDD module card naming', () => {
  const base = createInitialProfile();
  const paired = evaluateLoadout({
    ...base,
    ownedWeapons: {
      ...base.ownedWeapons,
      pyro_staff: { level: 1, copies: 1 },
      rail_bow: { level: 1, copies: 1 },
    },
    equippedWeaponIds: ['pyro_staff', 'rail_bow'],
  });
  assert.deepEqual(paired.resonancePairs.map((p) => p.name), ['炙風']);
});

test('Round4: terminal support costs share a single-source constant', () => {
  assert.deepEqual(TERMINAL_COSTS, { heal: 18, reroll: 22, banish: 20, shield: 16 });
});

test('Round5: module preview mirrors pair / multi-spectrum / single-source deltas', () => {
  const pairCard = MODULE_CARDS.find((c) => c.key === 'thermalGust' && c.rarity === 'refined')!;
  const multiCard = MODULE_CARDS.find((c) => c.key === 'multiSpectrum')!;
  const singleCard = MODULE_CARDS.find((c) => c.key === 'singleSource')!;
  const plainCard = MODULE_CARDS.find((c) => c.key === 'armor' && c.rarity === 'common')!;
  const base = { ...BASE_PLAYER_STATS, elementPairBonus: {}, multiSpectrumPerElPct: 0, singleSourceBonusPct: 0 };

  const afterPair = previewStatsWithCard(base, pairCard);
  assert.equal(afterPair.elementPairBonus.thermalGust, 18);
  assert.equal(previewStatsWithCard(base, multiCard).multiSpectrumPerElPct, 3);
  assert.equal(previewStatsWithCard(base, singleCard).singleSourceBonusPct, 22);

  const afterPlain = previewStatsWithCard(base, plainCard);
  assert.deepEqual(afterPlain.elementPairBonus, {});
  assert.equal(afterPlain.multiSpectrumPerElPct, 0);
  assert.equal(afterPlain.singleSourceBonusPct, 0);
});

test('Round5: corrupted save whitelists region, chest tiers, normalizes presets and boolean prefs', () => {
  const raw = JSON.stringify({
    credits: 50,
    ownedWeapons: { standard_blade: { level: 1, copies: 1 } },
    recentRuns: [
      { regionId: 'unknown_region', difficulty: 'normal', victory: false },
      { regionId: 'outskirts_line' },
    ],
    ownedChests: { common: 3, bogus: 99, elite: -4 },
    loadoutPresets: [
      { equippedWeaponIds: 'oops', equippedArmor: { helmet: 1 }, equippedAmuletId: 7 },
      null,
      { name: 123, activeClassId: null },
    ],
    highDetailVista: 'yes',
    showDamageNumbers: 0,
    showRadar: 1,
  });
  const imported = importProfileJson(raw);
  assert.equal(imported.ok, true);
  const p = imported.profile;
  assert.ok(p);
  assert.equal(p.recentRuns[0].regionId, 'outskirts_line');
  assert.equal(p.recentRuns[1].regionId, 'outskirts_line');
  assert.equal('bogus' in p.ownedChests, false);
  assert.equal(p.ownedChests.common, 3);
  assert.equal(p.ownedChests.elite, 0);
  assert.deepEqual(p.loadoutPresets[0]?.equippedWeaponIds, []);
  assert.equal(p.loadoutPresets[0]?.equippedAmuletId, null);
  assert.equal(p.loadoutPresets[2]?.activeClassId, 'scavenger');
  assert.equal(p.highDetailVista, true);
  assert.equal(p.showDamageNumbers, false);
  assert.equal(p.showRadar, true);
});

test('Round6: weapon mastery archive keys are filtered against WEAPON_MAP whitelist', () => {
  const raw = JSON.stringify({
    credits: 50,
    ownedWeapons: { standard_blade: { level: 1, copies: 1 } },
    weaponMastery: {
      standard_blade: { totalDamage: 100, totalKills: 10, runsUsed: 2 },
      hacked_weapon: { totalDamage: 999, totalKills: 99, runsUsed: 1 },
    },
  });
  const res = importProfileJson(raw);
  assert.equal(res.ok, true);
  const p = res.profile!;
  assert.equal(p.weaponMastery.standard_blade.totalKills, 10);
  assert.equal(p.weaponMastery.hacked_weapon, undefined);
});

test('Round7: run rewards fall back to zero on unknown region or difficulty', () => {
  const badRegion = computeRunRewards({
    regionId: 'nonexistent_region',
    difficulty: 'normal',
    wavesCleared: 5,
    targetWaves: 10,
    kills: 20,
    victory: false,
  });
  assert.equal(badRegion.creditsEarned, 0);
  assert.deepEqual(badRegion.chestsEarned, {});

  const badDifficulty = computeRunRewards({
    regionId: 'outskirts_line',
    difficulty: 'bogus' as DifficultyId,
    wavesCleared: 5,
    targetWaves: 10,
    kills: 20,
    victory: false,
  });
  assert.equal(badDifficulty.creditsEarned, 0);
  assert.deepEqual(badDifficulty.chestsEarned, {});
});

test('Round7: defeated progress ratio clamps to [0.1, 0.85] and targetWaves 0 avoids division by zero', () => {
  // wavesCleared 0 -> ratio floor 0.1; targetWaves 0 guarded by Math.max(1, ...)
  const zeroWaves = computeRunRewards({
    regionId: 'outskirts_line',
    difficulty: 'normal',
    wavesCleared: 0,
    targetWaves: 0,
    kills: 0,
    victory: false,
  });
  assert.ok(Number.isFinite(zeroWaves.creditsEarned));
  assert.ok(zeroWaves.creditsEarned >= 0);

  const clearedAll = computeRunRewards({
    regionId: 'outskirts_line',
    difficulty: 'normal',
    wavesCleared: 20,
    targetWaves: 10,
    kills: 0,
    victory: false,
  });
  assert.ok(Number.isFinite(clearedAll.creditsEarned));
  // ratio clamps to 0.85, so a deep defeat still yields more than the 0.1 floor
  assert.ok(clearedAll.creditsEarned >= zeroWaves.creditsEarned);
});

test('Round7: incoming damage evasion branch, armor cap, minimum damage and zero thorns', () => {
  const evaded = computeIncomingDamage({
    rawDamage: 80,
    stats: { ...BASE_PLAYER_STATS, evasion: 50 },
    rng: () => 0.1,
  });
  assert.equal(evaded.evaded, true);
  assert.equal(evaded.finalDamage, 0);
  assert.equal(evaded.thornsReflect, 0);

  const notEvaded = computeIncomingDamage({
    rawDamage: 80,
    stats: { ...BASE_PLAYER_STATS, evasion: 50 },
    rng: () => 0.9,
  });
  assert.equal(notEvaded.evaded, false);

  // Armor beyond STAT_CAPS.armor still applies the cap reduction
  const overArmor = computeIncomingDamage({
    rawDamage: 100,
    stats: { ...BASE_PLAYER_STATS, armor: 80 },
    rng: () => 0.99,
  });
  const capReduction = STAT_CAPS.armor / 100;
  assert.equal(overArmor.finalDamage, Math.max(1, Math.round(100 * (1 - capReduction))));

  // Minimum damage is 1; zero thorns reflects nothing
  const chip = computeIncomingDamage({
    rawDamage: 1,
    stats: { ...BASE_PLAYER_STATS, thorns: 0 },
    rng: () => 0.99,
  });
  assert.equal(chip.finalDamage, 1);
  assert.equal(chip.thornsReflect, 0);
});

test('Round7: unknown weapon id falls back to the first weapon level stats', () => {
  const fallback = getWeaponLevelStats('nonexistent_weapon', 1);
  assert.ok(fallback && fallback.damage > 0);
});

test('Round7: probeLuck clamps to [0, STAT_CAPS.probeLuck] before tier weight scaling', () => {
  const baseState = (probeLuck: number) => ({
    level: 15,
    stats: { ...BASE_PLAYER_STATS, probeLuck },
    acquiredModules: {},
    missesSinceAdvanced: 0,
    missesSinceElite: 0,
  });
  const wZero = computeTierWeights(baseState(0));
  const wNegative = computeTierWeights(baseState(-10));
  const wCap = computeTierWeights(baseState(STAT_CAPS.probeLuck));
  const wOver = computeTierWeights(baseState(200));

  for (const tier of ['common', 'refined', 'advanced', 'elite', 'mythic'] as const) {
    assert.ok(Math.abs(wNegative[tier] - wZero[tier]) < 1e-6);
    assert.ok(Math.abs(wOver[tier] - wCap[tier]) < 1e-6);
  }
});

test('Round13: module pool tolerates partial stats without NaN weights', () => {
  const partial = { ...BASE_PLAYER_STATS } as Partial<typeof BASE_PLAYER_STATS>;
  delete partial.probeLuck;
  delete partial.armor;
  const state = {
    level: 15,
    stats: partial,
    acquiredModules: {},
    missesSinceAdvanced: 0,
    missesSinceElite: 0,
  } as unknown as ModulePoolState;
  const w = computeTierWeights(state);
  for (const tier of ['common', 'refined', 'advanced', 'elite', 'mythic'] as const) {
    assert.ok(Number.isFinite(w[tier]), `${tier} weight must be finite`);
  }
  const armorCard = MODULE_CARDS.find((c) => c.id === 'common_armor')!;
  assert.ok(Number.isFinite(getCardIntraWeight(armorCard, state)));
});

test('Round7: max weapon slots start from base and stack with slot skill nodes', () => {
  assert.equal(getMaxWeaponSlots([]), BASE_PLAYER_STATS.weaponSlots);
  assert.equal(getMaxWeaponSlots(['slot_1']), 4);
  assert.equal(getMaxWeaponSlots(['slot_3']), 6);
  assert.equal(getMaxWeaponSlots(['dmg_2']), BASE_PLAYER_STATS.weaponSlots);
});

test('Round7: daily contracts pick three distinct ids and tolerate empty seed', () => {
  for (const dateKey of ['', '2026-12-08', '2026-07-01', '2025-01-31']) {
    const contracts = generateDailyContracts(dateKey);
    assert.equal(contracts.length, 3);
    const ids = new Set(contracts.map((c) => c.id));
    assert.equal(ids.size, 3);
  }
});

test('Round8: tier pity stacking only applies when the tier gate is open', () => {
  const baseState = (level: number, missesAdvanced: number, missesElite: number) => ({
    level,
    stats: { ...BASE_PLAYER_STATS, probeLuck: 0 },
    acquiredModules: {},
    missesSinceAdvanced: missesAdvanced,
    missesSinceElite: missesElite,
  });
  // Lv.5: advanced open, misses=5 => advanced weight = base 12 + pity 12
  const wAdv = computeTierWeights(baseState(5, 5, 0));
  assert.equal(wAdv.advanced, BASE_TIER_WEIGHTS.advanced * 2);
  // Lv.1: advanced/elite closed, pity must not stack
  const wClosed = computeTierWeights(baseState(1, 5, 8));
  assert.equal(wClosed.advanced, 0);
  assert.equal(wClosed.elite, 0);
  // Lv.10: elite open, misses=8 => elite weight = base 4.5 + pity 4.5
  const wElite = computeTierWeights(baseState(10, 0, 8));
  assert.equal(wElite.elite, BASE_TIER_WEIGHTS.elite * 2);
});

test('Round8: unstackable owned same-key and capped stats exit the card pool', () => {
  const state: ModulePoolState = {
    level: 12,
    stats: { ...BASE_PLAYER_STATS },
    acquiredModules: {},
    missesSinceAdvanced: 0,
    missesSinceElite: 0,
  };
  const armorCard = MODULE_CARDS.find((c) => c.id === 'common_armor')!;
  // Below cap: armor card still weighted
  assert.ok(getCardIntraWeight(armorCard, state) > 0);
  // At cap: armor card exits
  const capped = { ...state, stats: { ...state.stats, armor: STAT_CAPS.armor } };
  assert.equal(getCardIntraWeight(armorCard, capped), 0);

  const heavyFrame = MODULE_CARDS.find((c) => c.id === 'advanced_heavyFrame')!;
  assert.equal(heavyFrame.stackable, false);
  const owned = { ...state, acquiredModules: { advanced_heavyFrame: 1 } };
  assert.equal(getCardIntraWeight(heavyFrame, owned), 0);
});

test('Round8: hit damage skips unknown weapon ids, honors single source, non-crit branch, and floor damage', () => {
  const stats = {
    ...BASE_PLAYER_STATS,
    damageMult: 1,
    critChance: 1,
    critDamage: 2,
    singleSourceBonusPct: 20,
  };
  // Two steel weapons => same count >=2 => single-source bonus applies
  const twoSteel = computeHitDamage({
    baseDamage: 10,
    weaponElement: 'steel',
    equippedWeaponIds: ['standard_blade', 'shard_knife'],
    stats,
    isBoss: false,
    rng: () => 0.999,
  });
  assert.equal(twoSteel.isCrit, false);
  // One steel weapon => no single-source bonus, lower damage
  const oneSteel = computeHitDamage({
    baseDamage: 10,
    weaponElement: 'steel',
    equippedWeaponIds: ['standard_blade'],
    stats,
    isBoss: false,
    rng: () => 0.999,
  });
  assert.ok(twoSteel.damage > oneSteel.damage);

  // Unknown id mixed in does not corrupt element counting
  const withGhost = computeHitDamage({
    baseDamage: 10,
    weaponElement: 'steel',
    equippedWeaponIds: ['standard_blade', 'ghost_weapon'],
    stats,
    isBoss: false,
    rng: () => 0.999,
  });
  assert.equal(withGhost.damage, oneSteel.damage);

  // Floor damage is at least 1 even for a tiny raw hit
  const chip = computeHitDamage({
    baseDamage: 0.01,
    weaponElement: 'steel',
    equippedWeaponIds: ['standard_blade'],
    stats: { ...stats, damageMult: 1 },
    isBoss: false,
    rng: () => 0.999,
  });
  assert.ok(chip.damage >= 1);
});

test('Round8: weapon upgrade guards unknown id, insufficient CR, and charges the level formula', () => {
  const p0 = createInitialProfile();
  // Unknown / not owned id
  const ghost = upgradeWeaponLevel(p0, 'ghost_weapon');
  assert.equal(ghost.ok, false);
  assert.equal(ghost.cost, 0);
  assert.equal(ghost.profile, p0);

  // CR insufficient
  const broke = { ...p0, credits: 0 };
  const poor = upgradeWeaponLevel(broke, 'standard_blade');
  assert.equal(poor.ok, false);
  assert.equal(poor.profile, broke);

  // Success: common factor 1, lv1 cost = round(20 * 1^2 * 1) = 20
  const success = upgradeWeaponLevel(p0, 'standard_blade');
  assert.equal(success.ok, true);
  assert.equal(success.cost, 20);
  assert.equal(success.profile.ownedWeapons.standard_blade.level, 2);
  assert.equal(success.profile.credits, p0.credits - 20);
});

test('Round8: class selection guards unknown id, insufficient CR, and unlocks into roster', () => {
  const p0 = createInitialProfile();
  const ghost = selectOrUnlockClass(p0, 'ghost_class');
  assert.equal(ghost.ok, false);

  // Locked class with insufficient CR does not add to roster
  const poor = selectOrUnlockClass(p0, 'shade_runner');
  assert.equal(poor.ok, false);
  assert.deepEqual(poor.profile.unlockedClasses, p0.unlockedClasses);

  // Enough CR: unlock and activate, deduct costCR
  const rich = { ...p0, credits: 1000 };
  const unlocked = selectOrUnlockClass(rich, 'shade_runner');
  assert.equal(unlocked.ok, true);
  assert.equal(unlocked.profile.activeClassId, 'shade_runner');
  assert.ok(unlocked.profile.unlockedClasses.includes('shade_runner'));
  assert.equal(unlocked.profile.credits, rich.credits - 1000);

  // Switching an already unlocked class costs no CR
  const switchBack = selectOrUnlockClass(unlocked.profile, 'scavenger');
  assert.equal(switchBack.ok, true);
  assert.equal(switchBack.profile.activeClassId, 'scavenger');
  assert.equal(switchBack.profile.credits, unlocked.profile.credits);
});

test('Round8: claim-all milestones returns zero on an empty claimable set', () => {
  const p0 = createInitialProfile();
  const res = claimAllMilestones(p0);
  assert.equal(res.ok, false);
  assert.equal(res.count, 0);
  assert.equal(res.totalCR, 0);
  assert.deepEqual(res.profile, p0);
});

test('Round8: profileToLoadout filters unowned equipped references', () => {
  const p0 = createInitialProfile();
  const tainted: MetaProfile = {
    ...p0,
    equippedWeaponIds: [...p0.equippedWeaponIds, 'ghost_weapon'],
    equippedAmuletId: 'ghost_amulet',
    equippedRingId: null,
  };
  const loadout = profileToLoadout(tainted);
  assert.equal(loadout.weaponIds.includes('ghost_weapon'), false);
  assert.equal(loadout.amulet, undefined);
  assert.deepEqual(Object.keys(loadout.weaponLevels).sort(), Object.keys(tainted.ownedWeapons).sort());
});

test('Round8: supply chest RNG boundaries always resolve to a valid catalog entry', () => {
  for (const tier of ['common', 'refined', 'advanced', 'elite', 'mythic'] as const) {
    for (const rng of [() => 0, () => 0.999999]) {
      const drop = rollSupplyChest(tier, rng);
      let inCatalog = false;
      if (drop.kind === 'weapon') inCatalog = Boolean(WEAPON_MAP[drop.id]);
      else if (drop.kind === 'armor') inCatalog = Boolean(ARMOR_MAP[drop.id]);
      else inCatalog = Boolean(ACCESSORY_MAP[drop.id]);
      assert.equal(inCatalog, true);
    }
  }
});

test('Round11: amulet/ring slots reject mismatched accessory kind on import', () => {
  const raw = JSON.stringify({
    credits: 50,
    ownedWeapons: { standard_blade: { level: 1, copies: 1 } },
    ownedAccessories: {
      rusted_ring: { level: 1, copies: 1 },
      rusted_amulet: { level: 1, copies: 1 },
    },
    equippedAmuletId: 'rusted_ring',
    equippedRingId: 'rusted_amulet',
  });
  const imported = importProfileJson(raw);
  assert.equal(imported.ok, true);
  assert.ok(imported.profile);
  assert.equal(imported.profile.equippedAmuletId, null);
  assert.equal(imported.profile.equippedRingId, null);
});

test('Round11: loadout advisor tolerates out-of-range owned gear levels without throwing', () => {
  const p0 = createInitialProfile();
  const tainted: MetaProfile = {
    ...p0,
    ownedArmors: { rusted_chest: { level: 99, copies: 99 } },
    ownedAccessories: { rusted_amulet: { level: 0, copies: 0 } },
  };
  const evalResult = evaluateLoadout(tainted);
  assert.ok(evalResult.score >= 0 && evalResult.score <= 100);
  assert.ok(Array.isArray(evalResult.suggestions));
});

test('Round11: probeLuck decay matches by card key; unknown acquired id does not count', () => {
  const commonLuck = MODULE_CARDS.find((c) => c.id === 'common_probeLuck')!;
  const state: ModulePoolState = {
    level: 12,
    stats: BASE_PLAYER_STATS,
    acquiredModules: { unknown_probeLuck: 2 },
    missesSinceAdvanced: 0,
    missesSinceElite: 0,
  };
  // 舊後綴比對會誤減為 0.7^2=0.49；按 card.key 匹配時未知卡不計入，權重維持基準 1.0
  assert.equal(getCardIntraWeight(commonLuck, state), 1.0);
});

test('Round12: load path falls back to a starter weapon when owned weapons are all filtered out', () => {
  const raw = JSON.stringify({
    credits: 50,
    ownedWeapons: { ghost_weapon: { level: 1, copies: 1 } },
    equippedWeaponIds: ['ghost_weapon'],
  });
  const imported = importProfileJson(raw);
  assert.equal(imported.ok, true);
  const p = imported.profile!;
  assert.ok(p.ownedWeapons['standard_blade']);
  assert.deepEqual(p.equippedWeaponIds, ['standard_blade']);
});

test('Round12: preset sanitize whitelists armor ids and matches amulet/ring kind', () => {
  const raw = JSON.stringify({
    credits: 50,
    ownedWeapons: { standard_blade: { level: 1, copies: 1 } },
    ownedArmors: { ghost_chest: { level: 1, copies: 1 } },
    ownedAccessories: {
      rusted_ring: { level: 1, copies: 1 },
      rusted_amulet: { level: 1, copies: 1 },
    },
    loadoutPresets: [
      {
        equippedArmor: { helmet: 'ghost_chest' },
        equippedAmuletId: 'rusted_ring',
        equippedRingId: 'rusted_amulet',
      },
    ],
  });
  const imported = importProfileJson(raw);
  assert.equal(imported.ok, true);
  const preset = imported.profile!.loadoutPresets[0]!;
  assert.equal(preset.equippedArmor.helmet, undefined);
  assert.equal(preset.equippedAmuletId, null);
  assert.equal(preset.equippedRingId, null);
});

test('Round12: openSupplyChest guards unknown chest tier', () => {
  const p0 = createInitialProfile();
  const res = openSupplyChest(p0, 'bogus_tier' as ChestTier, false, () => 0.1);
  assert.equal(res.ok, false);
});

test('Round12: non-object lifetimeStats input falls back to defaults without leaking keys', () => {
  const raw = JSON.stringify({
    credits: 50,
    ownedWeapons: { standard_blade: { level: 1, copies: 1 } },
    lifetimeStats: 'oops-not-an-object',
  });
  const imported = importProfileJson(raw);
  assert.equal(imported.ok, true);
  const p = imported.profile!;
  assert.equal(typeof p.lifetimeStats.runs, 'number');
  assert.equal(typeof p.lifetimeStats.totalKills, 'number');
});

test('Round17: loaded equipped weapons clamp to unlocked weapon slots', () => {
  const ids = Object.keys(WEAPON_MAP).slice(0, 6);
  const owned: Record<string, { level: number; copies: number }> = {};
  for (const id of ids) owned[id] = { level: 1, copies: 1 };
  const imported = importProfileJson(
    JSON.stringify({ credits: 100, ownedWeapons: owned, equippedWeaponIds: ids }),
  );
  assert.equal(imported.ok, true);
  const p = imported.profile!;
  assert.equal(p.equippedWeaponIds.length, 3);
  assert.ok(p.equippedWeaponIds.every((id) => Boolean(owned[id])));
});

test('Round17: loaded equipped armor must reference an owned armor piece', () => {
  const armorIds = Object.keys(ARMOR_MAP);
  const ownedId = armorIds[0];
  const unownedHelmet = armorIds.find((id) => ARMOR_MAP[id].slot === 'helmet' && id !== ownedId)!;
  const ownedChest = armorIds.find((id) => ARMOR_MAP[id].slot === 'chest')!;
  const imported = importProfileJson(
    JSON.stringify({
      credits: 100,
      ownedWeapons: { standard_blade: { level: 1, copies: 1 } },
      ownedArmors: { [ownedChest]: { level: 1, copies: 1 } },
      equippedArmor: { helmet: unownedHelmet, chest: ownedChest },
    }),
  );
  assert.equal(imported.ok, true);
  const p = imported.profile!;
  assert.equal(p.equippedArmor.helmet, undefined);
  assert.equal(p.equippedArmor.chest, ownedChest);
});

test('Round17: preset sanitize drops unknown weapon ids at normalization time', () => {
  const imported = importProfileJson(
    JSON.stringify({
      credits: 100,
      ownedWeapons: { standard_blade: { level: 1, copies: 1 } },
      loadoutPresets: [
        {
          name: '測試方案',
          activeClassId: 'scavenger',
          equippedWeaponIds: ['standard_blade', 'not_a_real_weapon'],
          equippedArmor: {},
          equippedAmuletId: null,
          equippedRingId: null,
        },
        null,
        null,
      ],
    }),
  );
  assert.equal(imported.ok, true);
  const preset = imported.profile!.loadoutPresets[0]!;
  assert.deepEqual(preset.equippedWeaponIds, ['standard_blade']);
});

test('Round17: duplicate telemetry rows merge damage/kills and count one run per weapon', () => {
  const p0 = createInitialProfile();
  const next = recordRunMasteryAndContracts(p0, {
    kills: 10,
    elitesKilled: 0,
    bossesKilled: 0,
    maxKillStreak: 3,
    damageDealt: 500,
    victory: true,
    weaponTelemetry: [
      { weaponId: 'standard_blade', damage: 200, kills: 4 },
      { weaponId: 'standard_blade', damage: 300, kills: 6 },
    ],
  });
  const m = next.weaponMastery.standard_blade!;
  assert.equal(m.totalDamage, 500);
  assert.equal(m.totalKills, 10);
  assert.equal(m.runsUsed, 1);
});

test('Round17: lifetime stats sanitize new fields and accumulate run deltas', () => {
  const legacy = importProfileJson(
    JSON.stringify({ credits: 100, ownedWeapons: { standard_blade: { level: 1, copies: 1 } } }),
  );
  assert.equal(legacy.ok, true);
  const base = legacy.profile!.lifetimeStats;
  assert.equal(base.playTimeSec, 0);
  assert.equal(base.totalDamageTaken, 0);
  assert.equal(base.deaths, 0);
  assert.equal(base.totalWaves, 0);

  const next = accumulateLifetimeStats(base, {
    playTimeSec: 125,
    damageTaken: 88,
    wavesCleared: 4,
    died: true,
  });
  assert.equal(next.playTimeSec, 125);
  assert.equal(next.totalDamageTaken, 88);
  assert.equal(next.deaths, 1);
  assert.equal(next.totalWaves, 4);
  // 不覆寫既有欄位
  assert.equal(next.totalKills, base.totalKills);
  // 負值／缺省安全
  const safe = accumulateLifetimeStats(next, { playTimeSec: -10, damageTaken: NaN, wavesCleared: 0 });
  assert.equal(safe.playTimeSec, 125);
  assert.equal(safe.totalDamageTaken, 88);
  assert.equal(safe.deaths, 1);
});

test('Round17: daily streak advances only after all three contracts are claimed and resets on gap', () => {
  const day1 = '2026-12-20';
  let profile = createInitialProfile();
  const contracts1 = generateDailyContracts(day1);
  profile = {
    ...profile,
    dailyContracts: {
      dateKey: day1,
      progress: { kills: 999, elites: 99, bosses: 9, victories: 9, streak: 99, damage: 99999, runs: 9 },
      claimedIds: [],
    },
  };
  let res = claimDailyContract(profile, contracts1[0].id, day1);
  assert.equal(res.ok, true);
  profile = res.profile;
  assert.equal(profile.dailyStreak.days, 0);
  res = claimDailyContract(profile, contracts1[1].id, day1);
  profile = res.profile;
  assert.equal(profile.dailyStreak.days, 0);
  res = claimDailyContract(profile, contracts1[2].id, day1);
  profile = res.profile;
  assert.equal(profile.dailyStreak.days, 1);
  assert.equal(profile.dailyStreak.bestDays, 1);
  assert.equal(profile.dailyStreak.lastDate, day1);

  // 次日續簽
  const day2 = '2026-12-21';
  const contracts2 = generateDailyContracts(day2);
  profile = {
    ...profile,
    dailyContracts: {
      dateKey: day2,
      progress: { kills: 999, elites: 99, bosses: 9, victories: 9, streak: 99, damage: 99999, runs: 9 },
      claimedIds: [],
    },
  };
  for (const c of contracts2) {
    const r = claimDailyContract(profile, c.id, day2);
    assert.equal(r.ok, true);
    profile = r.profile;
  }
  assert.equal(profile.dailyStreak.days, 2);
  assert.equal(profile.dailyStreak.bestDays, 2);

  // 斷簽兩日後重新開始：歸 1，最佳保留
  const day5 = '2026-12-24';
  const contracts5 = generateDailyContracts(day5);
  profile = {
    ...profile,
    dailyContracts: {
      dateKey: day5,
      progress: { kills: 999, elites: 99, bosses: 9, victories: 9, streak: 99, damage: 99999, runs: 9 },
      claimedIds: [],
    },
  };
  for (const c of contracts5) {
    const r = claimDailyContract(profile, c.id, day5);
    assert.equal(r.ok, true);
    profile = r.profile;
  }
  assert.equal(profile.dailyStreak.days, 1);
  assert.equal(profile.dailyStreak.bestDays, 2);
  assert.equal(profile.dailyStreak.lastDate, day5);
});

test('Round17: streak helper handles tiers, same-day replay and consecutive date keys', () => {
  assert.equal(getNextStreakTier(0), 1);
  assert.equal(getNextStreakTier(1), 3);
  assert.equal(getNextStreakTier(7), 10);
  assert.equal(getNextStreakTier(30), null);
  assert.equal(isPreviousDateKey('2026-12-31', '2027-01-01'), true);
  assert.equal(isPreviousDateKey('2026-12-30', '2027-01-01'), false);
  assert.equal(isPreviousDateKey('', '2027-01-01'), false);

  const first = advanceDailyStreak(undefined, '2026-12-20', true);
  assert.deepEqual(first, { days: 1, bestDays: 1, lastDate: '2026-12-20' });
  const replay = advanceDailyStreak(first, '2026-12-20', true);
  assert.equal(replay.days, 1);
  const notAll = advanceDailyStreak(first, '2026-12-21', false);
  assert.equal(notAll.days, 1);
  assert.equal(notAll.lastDate, '2026-12-20');
});


test('Round17: challenge availability binds negative modifier to its region', () => {
  const other = getAvailableChallenges('outskirts_line').map((c) => c.id);
  assert.equal(other.includes('disable_rocks'), false);
  assert.equal(other.includes('dizzy_swarm'), true);
  const geothermal = getAvailableChallenges('geothermal_shaft').map((c) => c.id);
  assert.equal(geothermal.includes('disable_rocks'), true);
});

test('Round17: challenge multiplier stacks positive modifiers and ignores out-of-region entries', () => {
  assert.equal(computeChallengeMultiplier([], 'outskirts_line'), 1);
  const m = computeChallengeMultiplier(['dizzy_swarm', 'made_of_glass'], 'outskirts_line');
  assert.ok(Math.abs(m - 1.1 * 1.4) < 1e-9);
  // 禁用落石僅地熱深井生效
  const other = computeChallengeMultiplier(['disable_rocks'], 'outskirts_line');
  assert.equal(other, 1);
  const geo = computeChallengeMultiplier(['disable_rocks'], 'geothermal_shaft');
  assert.ok(Math.abs(geo - 0.5) < 1e-9);
  // 未知 id / 重複 id 防禦
  const dedup = getActiveChallenges(['dizzy_swarm', 'dizzy_swarm', 'bogus'], 'outskirts_line');
  assert.equal(dedup.length, 1);
  assert.equal(hasChallengeEffect(['barebones'], 'outskirts_line', 'barebones'), true);
  assert.equal(hasChallengeEffect(['barebones'], 'outskirts_line', 'reverse_controls'), false);
});

test('Round17: toggleChallengeId only accepts region-available ids and drops cross-region residue', () => {
  const a = toggleChallengeId([], 'double_trouble', 'outskirts_line');
  assert.deepEqual(a, ['double_trouble']);
  const b = toggleChallengeId(['double_trouble', 'disable_rocks'], 'double_trouble', 'outskirts_line');
  assert.deepEqual(b, []);
  // 非本地圖可選項目不能被憑空加入
  const c = toggleChallengeId([], 'disable_rocks', 'outskirts_line');
  assert.deepEqual(c, []);
  const d = toggleChallengeId([], 'disable_rocks', 'geothermal_shaft');
  assert.deepEqual(d, ['disable_rocks']);
});

test('Round17: challenge reward multiplier scales credits and probabilistic chest rounding', () => {
  const base = { creditsEarned: 100, chestsEarned: { common: 1, refined: 2 } };
  const one = applyChallengeRewardMultiplier(base, 1);
  assert.deepEqual(one, base);
  const upLow = applyChallengeRewardMultiplier(base, 1.35, () => 0.99);
  assert.equal(upLow.creditsEarned, 135);
  assert.equal(upLow.chestsEarned.common, 1);
  assert.equal(upLow.chestsEarned.refined, 2);
  const upHigh = applyChallengeRewardMultiplier(base, 1.35, () => 0.01);
  assert.equal(upHigh.chestsEarned.common, 2);
  assert.equal(upHigh.chestsEarned.refined, 3);
  // 負向 0.5：1 箱按 50% 機率保留 1
  const downHigh = applyChallengeRewardMultiplier(base, 0.5, () => 0.01);
  assert.equal(downHigh.creditsEarned, 50);
  assert.equal(downHigh.chestsEarned.common, 1);
  assert.equal(downHigh.chestsEarned.refined, 1);
  const downLow = applyChallengeRewardMultiplier(base, 0.5, () => 0.99);
  assert.equal(downLow.chestsEarned.common, undefined);
  assert.equal(downLow.chestsEarned.refined, 1);
});

test('Round17: profile sanitize keeps only known active challenge ids', () => {
  const imported = importProfileJson(
    JSON.stringify({
      credits: 100,
      ownedWeapons: { standard_blade: { level: 1, copies: 1 } },
      activeChallengeIds: ['dizzy_swarm', 'bogus', 'dizzy_swarm', 123],
    }),
  );
  assert.equal(imported.ok, true);
  assert.deepEqual(imported.profile!.activeChallengeIds, ['dizzy_swarm']);
  assert.ok(Boolean(CHALLENGE_MAP.dizzy_swarm));
});

test('Round17: seenFieldTips defaults false for legacy saves and persists when true', () => {
  const legacy = importProfileJson(
    JSON.stringify({ credits: 100, ownedWeapons: { standard_blade: { level: 1, copies: 1 } } }),
  );
  assert.equal(legacy.ok, true);
  assert.equal(legacy.profile!.seenFieldTips, false);
  const seen = importProfileJson(
    JSON.stringify({
      credits: 100,
      ownedWeapons: { standard_blade: { level: 1, copies: 1 } },
      seenFieldTips: true,
    }),
  );
  assert.equal(seen.ok, true);
  assert.equal(seen.profile!.seenFieldTips, true);
});


test('Round17: module pool filter respects GDD 11.8.2 minimums per rarity', () => {
  assert.deepEqual(MODULE_POOL_MIN, { common: 8, refined: 15, advanced: 12, elite: 10, mythic: 10 });
  const status = getModulePoolStatus([]);
  assert.equal(status.common.total, 11);
  assert.equal(status.refined.total, 29);
  assert.equal(status.advanced.total, 26);
  assert.equal(status.elite.total, 24);
  assert.equal(status.mythic.total, 21);
  assert.equal(status.common.available, 11);

  const commonIds = MODULE_CARDS.filter((c) => c.rarity === 'common').map((c) => c.id);
  let ids: string[] = [];
  // 制式最低 8：11 張最多排除 3 張
  for (let i = 0; i < 3; i++) {
    const res = toggleDisabledModuleId(ids, commonIds[i]);
    assert.equal(res.ok, true);
    ids = res.ids;
  }
  assert.equal(ids.length, 3);
  const blocked = toggleDisabledModuleId(ids, commonIds[3]);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.ids.length, 3);
  // 恢復一張後可再排除另一張
  const restored = toggleDisabledModuleId(ids, commonIds[0]);
  assert.equal(restored.ok, true);
  assert.equal(restored.ids.length, 2);
  const again = toggleDisabledModuleId(restored.ids, commonIds[3]);
  assert.equal(again.ok, true);
  assert.equal(again.ids.length, 3);
  // 制式已滿不影響其他稀有度
  const refinedToggle = toggleDisabledModuleId(again.ids, MODULE_CARDS.find((c) => c.rarity === 'refined')!.id);
  assert.equal(refinedToggle.ok, true);

  // 正規化：未知 id 過濾、超過上限者截斷
  const clean = sanitizeDisabledModuleIds(['bogus', ...commonIds, commonIds[0]]);
  assert.equal(clean.length, 3);
  assert.ok(clean.every((id) => commonIds.includes(id)));
});

test('Round17: profile sanitize keeps module pool exclusions within limits', () => {
  const commonIds = MODULE_CARDS.filter((c) => c.rarity === 'common').map((c) => c.id);
  const imported = importProfileJson(
    JSON.stringify({
      credits: 100,
      ownedWeapons: { standard_blade: { level: 1, copies: 1 } },
      disabledModuleIds: [...commonIds, 'not_real_module'],
    }),
  );
  assert.equal(imported.ok, true);
  assert.equal(imported.profile!.disabledModuleIds.length, 3);
  assert.ok(imported.profile!.disabledModuleIds.every((id) => commonIds.includes(id)));
});


// ==================== Round 18 (v1.8.9) ====================

test('Round18: POV You and Half Strength challenges carry GDD 11.5 multipliers', () => {
  const pov = CHALLENGE_MAP.pov_you;
  const half = CHALLENGE_MAP.half_strength;
  assert.ok(pov && half);
  assert.equal(pov.effect, 'pov_camera');
  assert.equal(pov.multiplier, 1.1);
  assert.equal(half.effect, 'half_strength');
  assert.equal(half.multiplier, 1.25);
  // 兩者皆為正向、不限區域
  assert.equal(pov.negative, undefined);
  assert.equal(half.negative, undefined);
  assert.ok(getAvailableChallenges('outskirts_line').some((c) => c.id === 'pov_you'));
  assert.ok(getAvailableChallenges('flooded_subway').some((c) => c.id === 'half_strength'));
  assert.ok(Math.abs(computeChallengeMultiplier(['pov_you', 'half_strength'], 'outskirts_line') - 1.375) < 1e-9);
  assert.equal(hasChallengeEffect(['pov_you'], 'outskirts_line', 'pov_camera'), true);
  assert.equal(hasChallengeEffect(['half_strength'], 'outskirts_line', 'half_strength'), true);
});

test('Round18: applyHalfStrengthStats halves damage/size/speed/attackSpeed/luck/experience channels', () => {
  const base = { ...BASE_PLAYER_STATS, damageMult: 2, payloadSize: 4, moveSpeedMult: 1.6, attackSpeedPct: 140, probeLuck: 80, dropLuck: 5 };
  const half = applyHalfStrengthStats(base);
  assert.equal(half.damageMult, 1);
  assert.equal(half.payloadSize, 2);
  assert.equal(half.moveSpeedMult, 0.8);
  assert.equal(half.attackSpeedPct, 70);
  assert.equal(half.probeLuck, 40);
  assert.equal(half.dropLuck, 2.5);
  // 不應改動輸入 stats（純函數）
  assert.equal(base.damageMult, 2);
  assert.equal(base.attackSpeedPct, 140);
});

test('Round18: weapon pool filter enforces GDD 11.8.1 minimum of 15 weapons', () => {
  assert.equal(WEAPON_POOL_MIN, 15);
  assert.equal(WEAPONS.length, 19);
  assert.equal(getWeaponPoolStatus([]).available, 19);

  // 未知 id 與重複會被過濾；上限為 19 − 15 = 4
  const allIds = WEAPONS.map((w) => w.id);
  const cleaned = sanitizeDisabledWeaponIds(['unknown', ...allIds, ...allIds]);
  assert.equal(cleaned.length, 4);
  assert.equal(getWeaponPoolStatus(cleaned).available, 15);

  // 逐一停用非鎖定武器，到第 5 把應被拒絕
  const locked = ['standard_blade', 'rail_bow'];
  let ids: string[] = [];
  let accepted = 0;
  let rejected = 0;
  for (const w of WEAPONS) {
    const res = toggleDisabledWeaponId(ids, w.id, locked);
    if (res.ok) {
      ids = res.ids;
      accepted += 1;
    } else {
      rejected += 1;
    }
  }
  assert.equal(accepted, 4);
  assert.ok(rejected > 0);
  assert.equal(getWeaponPoolStatus(ids).available, 15);
  // 已停用可恢復
  const back = toggleDisabledWeaponId(ids, ids[0], locked);
  assert.equal(back.ok, true);
  assert.equal(back.ids.includes(ids[0]), false);
});

test('Round18: weapon pool rejects disabling an equipped weapon and restores it when re-equipped', () => {
  const profile = createInitialProfile();
  // 出戰中武器（standard_blade）不可停用
  const lockedRes = toggleWeaponPoolId(profile, 'standard_blade');
  assert.equal(lockedRes.ok, false);
  assert.deepEqual(lockedRes.profile.disabledWeaponIds, []);

  // 未出戰但已持有的武器可停用
  const ownedProfile = { ...profile, ownedWeapons: { ...profile.ownedWeapons, shard_knife: { level: 1, copies: 1 } } };
  const disabledRes = toggleWeaponPoolId(ownedProfile, 'shard_knife');
  assert.equal(disabledRes.ok, true);
  assert.deepEqual(disabledRes.profile.disabledWeaponIds, ['shard_knife']);

  // 裝備該武器會自動從停用清單移除
  const equipped = toggleEquipWeapon(disabledRes.profile, 'shard_knife');
  assert.deepEqual(equipped.equippedWeaponIds, ['standard_blade', 'rail_bow', 'shard_knife']);
  assert.deepEqual(equipped.disabledWeaponIds, []);
});

test('Round18: profile sanitize clamps weapon pool exclusions and new preference fields', () => {
  const base = createInitialProfile();
  const raw = JSON.stringify({
    ...base,
    disabledWeaponIds: ['standard_blade', ...WEAPONS.map((w) => w.id), 'nope'],
    touchControls: true,
    fieldOfView: 300,
  });
  const parsed = importProfileJson(raw);
  assert.equal(parsed.ok, true);
  assert.ok(parsed.profile);
  const p = parsed.profile!;
  // 出戰鎖武器被排除，且總停用數不超過 4
  assert.equal(p.disabledWeaponIds.includes('standard_blade'), false);
  assert.ok(p.disabledWeaponIds.length <= 4);
  assert.equal(p.touchControls, true);
  assert.equal(p.fieldOfView, 110);

  const low = importProfileJson(JSON.stringify({ ...base, touchControls: null, fieldOfView: 10 }));
  assert.equal(low.ok, true);
  assert.equal(low.profile!.touchControls, null);
  assert.equal(low.profile!.fieldOfView, 50);
});

test('Round18: disabled weapons never drop from supply chests', () => {
  // 停用全部 4 把制式武器：即使 rng 決定制式稀有度，武器桶也為空，只能開出其他部位
  const commonIds = WEAPONS.filter((w) => w.rarity === 'common').map((w) => w.id);
  assert.equal(commonIds.length, 4);
  assert.equal(getEnabledWeapons(commonIds).some((w) => w.rarity === 'common'), false);
  for (let i = 0; i < 40; i++) {
    const drop = rollSupplyChest('common', () => 0, commonIds);
    assert.equal(commonIds.includes(drop.id), false);
    assert.notEqual(drop.kind, 'weapon');
  }
  // openSupplyChest 走同一過濾鏈路
  const profile = { ...createInitialProfile(), ownedChests: { ...createInitialProfile().ownedChests, common: 1 }, disabledWeaponIds: commonIds };
  const res = openSupplyChest(profile, 'common', false, () => 0);
  assert.equal(res.ok, true);
  assert.ok(res.drop);
  assert.equal(commonIds.includes(res.drop!.id), false);
  assert.notEqual(res.drop!.kind, 'weapon');
});

test('Round18: streak date continuity is DST-safe across month/year boundaries', () => {
  assert.equal(isPreviousDateKey('2026-03-08', '2026-03-09'), true);
  assert.equal(isPreviousDateKey('2026-10-31', '2026-11-01'), true);
  assert.equal(isPreviousDateKey('2026-12-31', '2027-01-01'), true);
  assert.equal(isPreviousDateKey('2024-02-28', '2024-02-29'), true);
  assert.equal(isPreviousDateKey('2024-02-29', '2024-03-01'), true);
  assert.equal(isPreviousDateKey('2026-02-30', '2026-03-01'), false);
  assert.equal(isPreviousDateKey('2026-03-09', '2026-03-08'), false);
  assert.equal(isPreviousDateKey('2026-03-07', '2026-03-09'), false);
  assert.equal(isPreviousDateKey('bad', '2026-03-09'), false);
});


// ==================== Round 18B (v1.9.0) ====================

test('Round18B: daily playtime contract tracks playTimeSec and is claimable at 45 minutes', () => {
  // 找出今日合約包含時長型合約的日期鍵（確定性生成，往前掃描）
  let dateKey = '2026-01-01';
  let found = false;
  for (let i = 0; i < 400; i++) {
    const d = new Date(Date.UTC(2026, 0, 1 + i));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    if (generateDailyContracts(key).some((c) => c.id === 'dc_playtime_45m')) {
      dateKey = key;
      found = true;
      break;
    }
  }
  assert.equal(found, true);
  const def = generateDailyContracts(dateKey).find((c) => c.id === 'dc_playtime_45m');
  assert.ok(def);
  assert.equal(def!.metric, 'playtime');
  assert.equal(def!.target, 2700);

  const base = createInitialProfile();
  let p = recordRunMasteryAndContracts(
    { ...base, dailyContracts: { dateKey, progress: {}, claimedIds: [] } },
    {
      kills: 1,
      elitesKilled: 0,
      bossesKilled: 0,
      maxKillStreak: 1,
      damageDealt: 100,
      victory: false,
      weaponTelemetry: [],
      playTimeSec: 1800,
      countsAsRun: true,
    },
    dateKey,
  );
  assert.equal(p.dailyContracts.progress.playtime, 1800);
  // 未達 2700 不能領
  assert.equal(claimDailyContract({ ...p, credits: 100 }, 'dc_playtime_45m', dateKey).ok, false);

  // 續戰二次結算（countsAsRun=false）仍累加遊玩時長
  p = recordRunMasteryAndContracts(p, {
    kills: 0,
    elitesKilled: 0,
    bossesKilled: 0,
    maxKillStreak: 0,
    damageDealt: 0,
    victory: false,
    weaponTelemetry: [],
    playTimeSec: 900,
    countsAsRun: false,
  }, dateKey);
  assert.equal(p.dailyContracts.progress.playtime, 2700);
  const claimed = claimDailyContract(p, 'dc_playtime_45m', dateKey);
  assert.equal(claimed.ok, true);
  assert.equal(claimed.profile.credits, p.credits + def!.rewardCR);
  assert.ok(claimed.profile.dailyContracts.claimedIds.includes('dc_playtime_45m'));
});

test('Round18B: local leaderboard aggregates region clears, fastest time and weapon kill board', () => {
  const base = createInitialProfile();
  const profile: MetaProfile = {
    ...base,
    clearedRegions: ['outskirts_line', 'overpass_ruins'],
    regionBestWave: { outskirts_line: 12, overpass_ruins: 8, unknown_zone: 99 },
    regionBestClearSec: { outskirts_line: 392, overpass_ruins: 125, unknown_zone: 5 },
    weaponMastery: {
      standard_blade: { totalDamage: 1000, totalKills: 30, runsUsed: 3 },
      rail_bow: { totalDamage: 5000, totalKills: 50, runsUsed: 2 },
      shard_knife: { totalDamage: 5000, totalKills: 50, runsUsed: 1 },
      unknown_weapon: { totalDamage: 99999, totalKills: 9999, runsUsed: 9 },
    },
  };
  const regions = buildRegionRecords(profile);
  assert.equal(regions.length, REGIONS.length);
  assert.equal(regions[0].regionId, REGIONS[0].id);
  const outskirts = regions.find((r) => r.regionId === 'outskirts_line')!;
  assert.equal(outskirts.cleared, true);
  assert.equal(outskirts.bestWave, 12);
  assert.equal(outskirts.bestClearSec, 392);
  // 未通關且無最快時間
  const untouched = regions.find((r) => !['outskirts_line', 'overpass_ruins'].includes(r.regionId))!;
  assert.equal(untouched.cleared, false);
  assert.equal(untouched.bestClearSec, null);

  const fastest = getFastestClear(profile);
  assert.ok(fastest);
  assert.equal(fastest!.regionId, 'overpass_ruins');
  assert.equal(fastest!.seconds, 125);
  assert.equal(formatRecordDuration(125), '2:05');
  assert.equal(formatRecordDuration(3725), '1:02:05');
  assert.equal(formatRecordDuration(-3), '0:00');

  const board = buildWeaponKillBoard(profile, 3);
  assert.equal(board.length, 3);
  assert.equal(board[0].weaponId, 'rail_bow'); // 50 殺、5000 傷害，同分依 weaponId 原順序 rail_bow 在前
  assert.equal(board.some((w) => w.weaponId === 'unknown_weapon'), false);
  assert.equal(buildWeaponKillBoard(profile, 0).length, 0);

  // 空存檔友善
  assert.equal(getFastestClear(base), null);
  assert.deepEqual(buildWeaponKillBoard(base), []);
});

test('Round18B: guide tiers mirror GDD 4.7.2 counts and flag pending values', () => {
  const byId = Object.fromEntries(UPGRADE_GUIDE_TIERS.map((t) => [t.id, t]));
  assert.equal(byId.S.entries.length, 11);
  assert.equal(byId.A.entries.length, 4);
  assert.equal(byId.B.entries.length, 4);
  assert.equal(byId.C.entries.length, 10);
  assert.equal(byId.A.entries.filter((e) => e.pending).length, 1);
  assert.match(byId.A.entries.find((e) => e.pending)!.name, /風險狂熱/);
  assert.equal(RECOMMENDED_SKILL_TREE_ORDER.length, 6);
  assert.match(RECOMMENDED_SKILL_TREE_ORDER[0], /Damage/);
  assert.match(GUIDE_SOURCE_NOTE, /待補/);
});

test('Round18B: sandbox wave clamps to GDD 11.9.1 range 1-500', () => {
  assert.equal(SANDBOX_WAVE_MIN, 1);
  assert.equal(SANDBOX_WAVE_MAX, 500);
  assert.equal(clampSandboxWave(0), 1);
  assert.equal(clampSandboxWave(-20), 1);
  assert.equal(clampSandboxWave(501), 500);
  assert.equal(clampSandboxWave(250.9), 250);
  assert.equal(clampSandboxWave('123'), 123);
  assert.equal(clampSandboxWave('abc'), 1);
  assert.equal(clampSandboxWave(Number.NaN), 1);
});

test('Round18B: profile sanitize handles master volume and best clear records', () => {
  const base = createInitialProfile();
  const hi = importProfileJson(
    JSON.stringify({ ...base, masterVolume: 7, regionBestClearSec: { outskirts_line: 180, bogus_region: 50 } }),
  );
  assert.equal(hi.ok, true);
  assert.equal(hi.profile!.masterVolume, 1);
  assert.deepEqual(hi.profile!.regionBestClearSec, { outskirts_line: 180 });

  const lo = importProfileJson(JSON.stringify({ ...base, masterVolume: -2 }));
  assert.equal(lo.ok, true);
  assert.equal(lo.profile!.masterVolume, 0);

  const normal = importProfileJson(JSON.stringify({ ...base, masterVolume: 0.35 }));
  assert.equal(normal.ok, true);
  assert.equal(normal.profile!.masterVolume, 0.35);

  const missing = importProfileJson(JSON.stringify({ ...base, masterVolume: 'oops' }));
  assert.equal(missing.ok, true);
  assert.equal(missing.profile!.masterVolume, 1);
});
