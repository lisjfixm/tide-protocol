import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE_PLAYER_STATS, STAT_CAPS } from '../data/types';
import { MODULE_CARDS } from '../data/modules';
import { computeIncomingDamage, computeHitDamage, computePlayerStats } from './stats';
import { computeTierWeights, getCardIntraWeight, rollModuleChoices } from './modulePool';
import { computeRunRewards, rollSupplyChest } from './chestLoot';
import { createInitialProfile, openSupplyChest, toggleEquipWeapon, unlockSkillNode } from './metaStore';
import {
  computeCameraRelativeMove,
  findSafeSpawnPoint,
  resolveCircleObstacles,
  resolveEnemyPlayerSeparation,
  separateCircleBodies,
} from './physics';
import { buildSkillTreeGraph } from './skillTreeLayout';
import { PENDING_SKILL_SUBTREES, SKILL_TREE_NODES } from '../data/skillTree';
import { REGIONS } from '../data/regions';
import { isUrbanCityRegion } from '../engine/horrorVista';

test('GDD 2.1.1.1 base stats and hard caps are strictly enforced', () => {
  const base = computePlayerStats([], { weaponIds: ['standard_blade'], weaponLevels: { standard_blade: 1 }, armor: {} }, {});
  assert.equal(base.maxHealth, 50);
  assert.equal(base.critChance, 1);
  assert.equal(base.critDamage, 2);
  assert.equal(base.attackSpeedPct, 100);
  assert.equal(base.jumpHeight, 7.2);
  assert.equal(base.payloadSize, 2);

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


