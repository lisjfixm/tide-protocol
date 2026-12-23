/**
 * 《潮蝕協議》攻略公認分檔（GDD 4.7.2 與 11.11.1，來源 FallenKyuna 攻略表）
 * 僅收錄 GDD 已明文列出的分檔與推薦順序；武器 Tier List 原表數值 GDD 未列，維持〔待補〕不臆造。
 */

export type GuideTierId = 'S' | 'A' | 'B' | 'C';

export interface GuideUpgradeEntry {
  name: string;
  sourceName: string;
  category: string;
  reason: string;
  /** GDD 標記稀有度／數值待補 */
  pending?: boolean;
}

export interface GuideTier {
  id: GuideTierId;
  label: string;
  summary: string;
  color: string;
  entries: GuideUpgradeEntry[];
}

export const UPGRADE_GUIDE_TIERS: readonly GuideTier[] = [
  {
    id: 'S',
    label: 'S 級（必選／Best-in-Slot）',
    summary: '核心輸出與控場首選；抽到優先拿取。',
    color: '#fb7185',
    entries: [
      { name: '彈道數量', sourceName: 'Multishot', category: '武器 · 不可疊加', reason: '全遊戲最強升級；投射物數量翻倍，整體 DPS 實質加倍。' },
      { name: '固錨', sourceName: 'Stand Strong', category: '玩家 · 不可疊加', reason: '高傷害與攻速提升，適合終局站樁打法。' },
      { name: '三核同調', sourceName: 'Power Trio', category: '玩家 · 不可疊加', reason: '單次同時提供巨大進攻與生存加成（傷害、射速、結構值）。' },
      { name: '重載軀體', sourceName: "Giant's Strength", category: '玩家 · 不可疊加', reason: '傷害與結構值原始加成極高；靜態站位下副作用可忽略。' },
      { name: '彈道數量', sourceName: 'Projectile Count', category: '武器', reason: '直接增加額外彈道，對所有武器都是巨大的固定式 DPS 倍率。' },
      { name: '電弧鏈', sourceName: 'Bolt', category: '元素', reason: '頂級元素傷害；鏈閃電命中傷害高於主武器輸出，極佳於大範圍清場。' },
      { name: '弒魔', sourceName: 'Demon Slayer', category: '玩家 · 不可疊加', reason: '擊殺後快速堆疊獎勵傷害；密集尸潮中被動傷害爬坡優秀。' },
      { name: '結構值', sourceName: 'Health', category: '玩家', reason: '高尸潮終局亡潮的強力生存緩衝。' },
      { name: '輸出', sourceName: 'Damage', category: '玩家', reason: '核心進攻數值 scaling，永遠屬頂級選擇。' },
      { name: '射速', sourceName: 'Attack Speed', category: '玩家', reason: '核心射速倍率；顯著提升總 DPS，並更頻繁觸發命中特效。' },
      { name: '凍結', sourceName: 'Freeze', category: '元素', reason: '頂級控場；將湧入的尸群冰在原地，高密度尸潮提供關鍵安全。' },
    ],
  },
  {
    id: 'A',
    label: 'A 級（高價值／情境選項）',
    summary: '視構築與戰況拿取的強力備選。',
    color: '#f59e0b',
    entries: [
      { name: '風險狂熱', sourceName: 'Perilous Fervor', category: '玩家 · 不可疊加', reason: '低血量時給予獎勵傷害與攻速；裝備不足或衝極限終局亡潮等級時實用；稀有度與數值原頁未標〔待補〕。', pending: true },
      { name: '疾行核心', sourceName: 'Soul of Swiftness', category: '玩家', reason: '同時給予攻速與移速；一般攻速缺卡時的直接備選。' },
      { name: '偵測度', sourceName: 'Luck', category: '玩家', reason: '一般跑圖早期推薦，提高傳說／史詩卡機率；後期或基礎裝備屬性高後價值下降。' },
      { name: 'payload 體積', sourceName: 'Size', category: '武器', reason: '擴大攻擊半徑，每次攻擊命中更多聚集敵人；不差但也不突出。' },
    ],
  },
  {
    id: 'B',
    label: 'B 級（低影響／填充選項）',
    summary: '沒有更好選擇時的過渡或補足屬性。',
    color: '#38bdf8',
    entries: [
      { name: '抗衝擊', sourceName: 'Knockback Resistance', category: '玩家', reason: '優質 QoL 屬性，防止被推離站位；但遜於直接傷害／控場。' },
      { name: '彈道速度', sourceName: 'Projectile Speed', category: '武器', reason: '彈道飛行時間的體驗改善；理想上應經評級點滿。' },
      { name: '自癒', sourceName: 'Regen', category: '玩家', reason: '低階被動回復；被汲取／鍍層比下去，額外續航不足時可用。' },
      { name: '暴擊率', sourceName: 'Crit Chance', category: '玩家', reason: '若已透過評級詞綴大量提升，通常不必要。' },
    ],
  },
  {
    id: 'C',
    label: 'C 級（避選／最低優先）',
    summary: '通常由裝備評級或輸出與控場覆蓋，最低優先。',
    color: '#94a3b8',
    entries: [
      { name: '鍍層', sourceName: 'Armor', category: '玩家', reason: '滿檔後無用：基礎鍍層已透過評級封頂時絕不選；未滿檔時為 B 級。' },
      { name: '汲取', sourceName: 'Lifesteal', category: '玩家', reason: '應透過裝備評級詞綴完整補足。' },
      { name: '反蝕', sourceName: 'Thorns', category: '玩家', reason: '高 DPS 與凍結讓敵人碰不到你時，反傷無效。' },
      { name: '緩存回收', sourceName: 'XP Gain', category: '玩家', reason: '後期自然數據緩存放量充沛，不必要。' },
      { name: '穿透', sourceName: 'Piercing', category: '武器', reason: '相對彈道數量與濺射，實際影響很小。' },
      { name: '彈跳', sourceName: 'Ricochet', category: '武器', reason: '反彈機制對高密度終局尸群價值可忽略。' },
      { name: '御風', sourceName: "Wind's Blessing", category: '玩家 · 不可疊加', reason: '規避與體型縮減，相對進攻選項影響微不足道。' },
      { name: '灼燒', sourceName: 'Blaze', category: '元素', reason: '燃燒 DoT 效率低於直接武器傷害與電弧鏈連鎖。' },
      { name: '機動', sourceName: 'Movement Speed', category: '玩家', reason: '終局站樁守尸潮並不必要。' },
      { name: '二段推進', sourceName: 'Extra Jump', category: '玩家', reason: '無任何戰鬥、DPS 或生存優勢。' },
    ],
  },
];

/** GDD 11.11.1 技能樹推薦順序 */
export const RECOMMENDED_SKILL_TREE_ORDER: readonly string[] = [
  'Damage（輸出）',
  'Max Health（最大結構值）',
  'Attack Range（攻擊偵測範圍）',
  'Pickup Range & Defense (Armor)（拾取範圍與鍍層防禦）',
  'Upgrade Luck & Player Speed（升級偵測度與移速）',
  '其餘子樹',
];

export const GUIDE_SOURCE_NOTE =
  '分檔為社區攻略口徑（FallenKyuna 攻略表），非數值平衡結論；常規對局與行動兩套武器 Tier List 原表數值 GDD 未列，維持〔待補〕不臆造。';
