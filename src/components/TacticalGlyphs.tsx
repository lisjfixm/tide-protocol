/**
 * 《潮蝕協議》專業戰術內嵌 SVG 圖解庫（武器藍圖、護甲/飾品、職業徽章、補給箱、改造模組與精密角標）
 * 嚴守零 Emoji、純內嵌 SVG、可縮放清晰線條之設計規範
 */
import React from 'react';
import type {
  ArmorSlot,
  ChestTier,
  ModuleEffectKey,
  WeaponArchetype,
} from '../game/data/types';

/** 精密機甲卡片四角定位線（不遮擋內容，強化硬派工業質感） */
export const CornerBrackets: React.FC<{ color?: string; className?: string }> = ({
  color = 'rgba(148,163,184,0.38)',
  className = '',
}) => (
  <svg
    viewBox="0 0 100 100"
    preserveAspectRatio="none"
    fill="none"
    className={`pointer-events-none absolute inset-0 w-full h-full ${className}`}
    aria-hidden="true"
  >
    <path d="M1 8V1H8" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    <path d="M92 1H99V8" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    <path d="M1 92V99H8" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    <path d="M92 99H99V92" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
  </svg>
);

/** 武器戰術藍圖 SVG（依武器原型繪製高辨識度輪廓） */
export const WeaponSchematicSvg: React.FC<{
  archetype: WeaponArchetype;
  color: string;
  className?: string;
}> = ({ archetype, color, className = 'w-10 h-10' }) => {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* 淡網格準星底紋 */}
      <line x1="24" y1="4" x2="24" y2="9" stroke={color} strokeOpacity="0.28" strokeWidth="1" />
      <line x1="24" y1="39" x2="24" y2="44" stroke={color} strokeOpacity="0.28" strokeWidth="1" />
      <line x1="4" y1="24" x2="9" y2="24" stroke={color} strokeOpacity="0.28" strokeWidth="1" />
      <line x1="39" y1="24" x2="44" y2="24" stroke={color} strokeOpacity="0.28" strokeWidth="1" />

      {archetype === 'melee_orbit' && (
        <g stroke={color} strokeWidth="2" strokeLinecap="square" strokeLinejoin="miter">
          <path d="M36 9L17 28L13 24L32 5H36V9Z" fill={color} fillOpacity="0.16" />
          <line x1="22" y1="19" x2="31" y2="10" strokeWidth="1.2" strokeOpacity="0.6" />
          <path d="M11 22L22 33" strokeWidth="2.4" />
          <path d="M14 29L8 35L11 38L17 32" fill={color} fillOpacity="0.25" />
          <circle cx="24" cy="24" r="18" strokeDasharray="3 4" strokeWidth="1" strokeOpacity="0.35" />
        </g>
      )}

      {archetype === 'pierce_projectile' && (
        <g stroke={color} strokeWidth="2" strokeLinecap="square">
          <path d="M15 9C27 11 33 17 33 24C33 31 27 37 15 39" fill="none" />
          <line x1="15" y1="9" x2="15" y2="39" strokeWidth="1.2" strokeOpacity="0.5" />
          <line x1="8" y1="24" x2="39" y2="24" strokeWidth="2.2" />
          <polygon points="41,24 34,20 36,24 34,28" fill={color} />
          <path d="M10 21L13 24L10 27" strokeWidth="1.4" />
        </g>
      )}

      {archetype === 'cone_throw' && (
        <g stroke={color} strokeWidth="1.8" strokeLinecap="square">
          <polygon points="38,11 26,18 29,21" fill={color} fillOpacity="0.24" />
          <polygon points="41,24 27,22 27,26" fill={color} fillOpacity="0.24" />
          <polygon points="38,37 29,27 26,30" fill={color} fillOpacity="0.24" />
          <line x1="11" y1="24" x2="22" y2="24" strokeOpacity="0.55" strokeDasharray="2 2" />
          <line x1="13" y1="19" x2="23" y2="16" strokeOpacity="0.45" />
          <line x1="13" y1="29" x2="23" y2="32" strokeOpacity="0.45" />
        </g>
      )}

      {(archetype === 'scatter_shot' || archetype === 'multi_shot') && (
        <g stroke={color} strokeWidth="2" strokeLinecap="square">
          <rect x="8" y="19" width="22" height="7" fill={color} fillOpacity="0.16" />
          <rect x="13" y="26" width="6" height="9" fill={color} fillOpacity="0.22" />
          <line x1="30" y1="21" x2="39" y2="21" strokeWidth="2.2" />
          <line x1="30" y1="24" x2="36" y2="24" strokeWidth="1.5" />
          <circle cx="41" cy="16" r="1.5" fill={color} stroke="none" />
          <circle cx="43" cy="22" r="1.5" fill={color} stroke="none" />
          <circle cx="41" cy="28" r="1.5" fill={color} stroke="none" />
        </g>
      )}

      {(archetype === 'ricochet' || archetype === 'boomerang') && (
        <g stroke={color} strokeWidth="2" strokeLinecap="square">
          <path d="M11 33L23 11L37 23L29 27L23 19L17 34Z" fill={color} fillOpacity="0.18" />
          <path d="M13 13C24 6 38 14 38 26C38 34 32 40 24 41" strokeDasharray="3 3" strokeWidth="1.3" strokeOpacity="0.55" />
        </g>
      )}

      {(archetype === 'trail_frost' || archetype === 'poison_pool' || archetype === 'aura_field') && (
        <g stroke={color} strokeWidth="1.9" strokeLinecap="square">
          <polygon points="24,8 37,16 37,32 24,40 11,32 11,16" fill={color} fillOpacity="0.12" />
          <polygon points="24,14 32,19 32,29 24,34 16,29 16,19" fill={color} fillOpacity="0.22" />
          <circle cx="24" cy="24" r="3" fill={color} />
        </g>
      )}

      {(archetype === 'orbit_drone' || archetype === 'homing_missile') && (
        <g stroke={color} strokeWidth="2" strokeLinecap="square">
          <polygon points="24,9 33,24 24,39 15,24" fill={color} fillOpacity="0.18" />
          <circle cx="24" cy="24" r="4" fill={color} fillOpacity="0.4" />
          <line x1="9" y1="15" x2="15" y2="19" />
          <line x1="39" y1="15" x2="33" y2="19" />
          <line x1="9" y1="33" x2="15" y2="29" />
          <line x1="39" y1="33" x2="33" y2="29" />
        </g>
      )}

      {(archetype === 'axe_splash' || archetype === 'hammer_slam') && (
        <g stroke={color} strokeWidth="2" strokeLinecap="square">
          <line x1="12" y1="36" x2="33" y2="15" strokeWidth="2.6" />
          <path d="M22 10L38 10L38 26L28 20L22 10Z" fill={color} fillOpacity="0.22" />
          <path d="M18 39C25 41 34 38 39 32" strokeDasharray="3 3" strokeWidth="1.4" strokeOpacity="0.55" />
        </g>
      )}

      {(archetype === 'fireball_aoe' || archetype === 'chain_lightning' || archetype === 'wave_summon' || archetype === 'mine_trap') && (
        <g stroke={color} strokeWidth="2" strokeLinecap="square">
          <polygon points="27,7 14,25 23,25 20,41 34,22 25,22" fill={color} fillOpacity="0.22" />
          <circle cx="24" cy="24" r="17" strokeDasharray="4 4" strokeWidth="1.2" strokeOpacity="0.4" />
        </g>
      )}
    </svg>
  );
};

/** 護甲槽位戰術圖解（頭盔 / 胸甲 / 護腿） */
export const ArmorSchematicSvg: React.FC<{
  slot: ArmorSlot;
  color: string;
  className?: string;
}> = ({ slot, color, className = 'w-9 h-9' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    {slot === 'helmet' && (
      <g stroke={color} strokeWidth="1.8" strokeLinecap="square">
        <path d="M10 22V17C10 11.5 14.5 8 20 8C25.5 8 30 11.5 30 17V22L27 31H13L10 22Z" fill={color} fillOpacity="0.16" />
        <polygon points="13,19 27,19 25,24 15,24" fill={color} fillOpacity="0.4" />
        <line x1="20" y1="8" x2="20" y2="15" strokeWidth="1.4" />
      </g>
    )}
    {slot === 'chest' && (
      <g stroke={color} strokeWidth="1.8" strokeLinecap="square">
        <path d="M12 9L16 12H24L28 9L33 14L30 20V32H10V20L7 14L12 9Z" fill={color} fillOpacity="0.16" />
        <polygon points="16,17 24,17 22,25 18,25" fill={color} fillOpacity="0.32" />
        <line x1="12" y1="28" x2="28" y2="28" strokeWidth="1.2" strokeOpacity="0.6" />
      </g>
    )}
    {slot === 'legs' && (
      <g stroke={color} strokeWidth="1.8" strokeLinecap="square">
        <path d="M11 8H29L27 32H21L20 18L19 32H13L11 8Z" fill={color} fillOpacity="0.16" />
        <line x1="12" y1="14" x2="28" y2="14" strokeWidth="1.3" />
        <rect x="13" y="21" width="5" height="4" fill={color} fillOpacity="0.3" />
        <rect x="22" y="21" width="5" height="4" fill={color} fillOpacity="0.3" />
      </g>
    )}
  </svg>
);

/** 飾品戰術圖解（護符 / 戒指） */
export const AccessorySchematicSvg: React.FC<{
  kind: 'amulet' | 'ring';
  color: string;
  className?: string;
}> = ({ kind, color, className = 'w-9 h-9' }) => (
  <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
    {kind === 'amulet' ? (
      <g stroke={color} strokeWidth="1.8" strokeLinecap="square">
        <path d="M13 7L20 15L27 7" strokeOpacity="0.65" />
        <polygon points="20,13 30,22 20,34 10,22" fill={color} fillOpacity="0.18" />
        <polygon points="20,18 25,22 20,28 15,22" fill={color} fillOpacity="0.45" />
      </g>
    ) : (
      <g stroke={color} strokeWidth="1.8" strokeLinecap="square">
        <circle cx="20" cy="23" r="10" fill={color} fillOpacity="0.12" />
        <circle cx="20" cy="23" r="6" />
        <polygon points="20,7 25,13 20,17 15,13" fill={color} fillOpacity="0.45" />
      </g>
    )}
  </svg>
);

/** 職業戰術徽章 SVG（六大職業專屬幾何識別） */
export const ClassEmblemSvg: React.FC<{
  classId: string;
  color: string;
  className?: string;
}> = ({ classId, color, className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
    <polygon
      points="22,3 39,12.5 39,31.5 22,41 5,31.5 5,12.5"
      fill={color}
      fillOpacity="0.1"
      stroke={color}
      strokeWidth="1.5"
    />
    {classId === 'scavenger' && (
      <g stroke={color} strokeWidth="2" strokeLinecap="square">
        <path d="M15 29L29 15" />
        <path d="M19 15H29V25" />
        <circle cx="15" cy="29" r="2.5" fill={color} />
      </g>
    )}
    {classId === 'shade_runner' && (
      <g stroke={color} strokeWidth="2" strokeLinecap="square">
        <polyline points="13,28 22,14 25,22 32,16" />
        <line x1="12" y1="31" x2="31" y2="31" strokeOpacity="0.6" />
      </g>
    )}
    {classId === 'wanderer_gunner' && (
      <g stroke={color} strokeWidth="1.8" strokeLinecap="square">
        <circle cx="22" cy="22" r="8" />
        <line x1="22" y1="10" x2="22" y2="17" />
        <line x1="22" y1="27" x2="22" y2="34" />
        <line x1="10" y1="22" x2="17" y2="22" />
        <line x1="27" y1="22" x2="34" y2="22" />
        <circle cx="22" cy="22" r="2" fill={color} />
      </g>
    )}
    {classId === 'resonance_adept' && (
      <g stroke={color} strokeWidth="1.8">
        <circle cx="22" cy="22" r="10" strokeDasharray="4 3" />
        <circle cx="22" cy="22" r="5" fill={color} fillOpacity="0.28" />
        <line x1="22" y1="12" x2="22" y2="22" />
        <line x1="22" y1="22" x2="29" y2="25" />
      </g>
    )}
    {classId === 'frame_operator' && (
      <g stroke={color} strokeWidth="1.9" strokeLinecap="square">
        <rect x="14" y="16" width="16" height="10" fill={color} fillOpacity="0.2" />
        <line x1="22" y1="11" x2="22" y2="16" />
        <line x1="16" y1="26" x2="13" y2="33" />
        <line x1="28" y1="26" x2="31" y2="33" />
        <line x1="22" y1="26" x2="22" y2="33" />
      </g>
    )}
    {classId === 'arbiter_support' && (
      <g stroke={color} strokeWidth="1.9" strokeLinecap="square">
        <path d="M22 11L31 15V23C31 28 27 31.5 22 33C17 31.5 13 28 13 23V15L22 11Z" fill={color} fillOpacity="0.2" />
        <line x1="22" y1="17" x2="22" y2="27" />
        <line x1="17" y1="22" x2="27" y2="22" />
      </g>
    )}
  </svg>
);

/** 五階重裝補給箱精密 SVG（含上蓋開合、安全鎖扣與稀有度能量槽） */
export const SupplyCrateSvg: React.FC<{
  tier: ChestTier;
  color: string;
  opening?: boolean;
  className?: string;
}> = ({ tier, color, opening = false, className = 'w-28 h-24' }) => {
  const tierRank =
    tier === 'common' ? 1 : tier === 'refined' ? 2 : tier === 'advanced' ? 3 : tier === 'elite' ? 4 : 5;

  return (
    <svg viewBox="0 0 140 116" fill="none" className={className} aria-hidden="true">
      {/* 底部陰影底座 */}
      <polygon points="16,104 124,104 132,112 8,112" fill="#06080c" fillOpacity="0.7" />

      {/* 箱體下半部 */}
      <polygon
        points="16,52 124,52 120,102 20,102"
        fill="#151b24"
        stroke="#334155"
        strokeWidth="2"
      />
      {/* 左右裝甲護板 */}
      <polygon points="16,52 34,52 32,102 20,102" fill="#1d2633" stroke="#334155" strokeWidth="1.5" />
      <polygon points="106,52 124,52 120,102 108,102" fill="#1d2633" stroke="#334155" strokeWidth="1.5" />

      {/* 中央稀有度能量核心視窗 */}
      <rect x="44" y="64" width="52" height="24" fill="#0b0f14" stroke={color} strokeWidth="1.6" />
      <rect
        x="48"
        y="68"
        width="44"
        height="16"
        fill={color}
        fillOpacity={opening ? '0.68' : '0.24'}
      />
      {/* 階級刻度格 */}
      {Array.from({ length: 5 }).map((_, i) => (
        <rect
          key={i}
          x={50 + i * 8.4}
          y="72"
          width="6"
          height="8"
          fill={i < tierRank ? color : '#1e293b'}
        />
      ))}

      {/* 上蓋（開啟時微微上浮並露出能量光縫） */}
      <g
        style={{
          transform: opening ? 'translateY(-10px)' : 'translateY(0px)',
          transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* 光縫 */}
        {opening && (
          <rect x="20" y="48" width="100" height="8" fill={color} fillOpacity="0.75" />
        )}
        <polygon
          points="24,18 116,18 128,48 12,48"
          fill="#1b232e"
          stroke={color}
          strokeWidth="2"
        />
        <polygon
          points="32,22 108,22 114,34 26,34"
          fill="#111720"
          stroke="#334155"
          strokeWidth="1.2"
        />
        {/* 頂部提把與加強肋 */}
        <rect x="52" y="11" width="36" height="7" fill="#243040" stroke="#475569" strokeWidth="1.5" />
        <line x1="40" y1="18" x2="36" y2="48" stroke="#334155" strokeWidth="2" />
        <line x1="100" y1="18" x2="104" y2="48" stroke="#334155" strokeWidth="2" />
        {/* 中央鎖扣 */}
        <rect x="61" y="41" width="18" height="14" fill="#0f141c" stroke={color} strokeWidth="2" />
        <rect x="66" y="45" width="8" height="6" fill={color} />
      </g>

      {/* 四角鉚釘 */}
      <circle cx="24" cy="59" r="2" fill="#475569" />
      <circle cx="116" cy="59" r="2" fill="#475569" />
      <circle cx="26" cy="95" r="2" fill="#475569" />
      <circle cx="114" cy="95" r="2" fill="#475569" />
    </svg>
  );
};

/** 局內改造模組電路圖解 SVG */
export const ModuleSchematicSvg: React.FC<{
  effectKey: ModuleEffectKey;
  color: string;
  className?: string;
}> = ({ effectKey, color, className = 'w-11 h-11' }) => {
  const isDefense =
    effectKey === 'armor' ||
    effectKey === 'maxHealthMult' ||
    effectKey === 'knockbackResist' ||
    effectKey === 'regenPct' ||
    effectKey === 'thorns' ||
    effectKey === 'heavyFrame' ||
    effectKey === 'anchorStance' ||
    effectKey === 'backupCore';
  const isCritOrPrecision =
    effectKey === 'critChance' ||
    effectKey === 'critDamage' ||
    effectKey === 'bossDamage' ||
    effectKey === 'markslayer';
  const isMobility =
    effectKey === 'moveSpeed' ||
    effectKey === 'swiftCore' ||
    effectKey === 'windSheer' ||
    effectKey === 'extraJump';
  const isProjectile =
    effectKey === 'bonusProjectiles' ||
    effectKey === 'pierce' ||
    effectKey === 'ricochet' ||
    effectKey === 'projectileSpeed' ||
    effectKey === 'payloadSize' ||
    effectKey === 'splitVolley';
  const isElemental =
    effectKey === 'ignite' ||
    effectKey === 'freeze' ||
    effectKey === 'arcChain' ||
    effectKey === 'thermalGust' ||
    effectKey === 'cryoAqua' ||
    effectKey === 'geoTerra' ||
    effectKey === 'arcConductor' ||
    effectKey === 'nullToxin' ||
    effectKey === 'multiSpectrum' ||
    effectKey === 'singleSource';

  return (
    <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
      {/* 晶片外框與針腳 */}
      <rect x="8" y="8" width="32" height="32" fill={color} fillOpacity="0.08" stroke={color} strokeWidth="1.5" />
      <line x1="16" y1="3" x2="16" y2="8" stroke={color} strokeOpacity="0.6" strokeWidth="1.5" />
      <line x1="24" y1="3" x2="24" y2="8" stroke={color} strokeOpacity="0.6" strokeWidth="1.5" />
      <line x1="32" y1="3" x2="32" y2="8" stroke={color} strokeOpacity="0.6" strokeWidth="1.5" />
      <line x1="16" y1="40" x2="16" y2="45" stroke={color} strokeOpacity="0.6" strokeWidth="1.5" />
      <line x1="24" y1="40" x2="24" y2="45" stroke={color} strokeOpacity="0.6" strokeWidth="1.5" />
      <line x1="32" y1="40" x2="32" y2="45" stroke={color} strokeOpacity="0.6" strokeWidth="1.5" />

      {isDefense ? (
        <path
          d="M24 14L33 18V25C33 30 29 33.5 24 35C19 33.5 15 30 15 25V18L24 14Z"
          fill={color}
          fillOpacity="0.22"
          stroke={color}
          strokeWidth="2"
        />
      ) : isCritOrPrecision ? (
        <g stroke={color} strokeWidth="1.9">
          <circle cx="24" cy="24" r="8" />
          <line x1="24" y1="12" x2="24" y2="18" />
          <line x1="24" y1="30" x2="24" y2="36" />
          <line x1="12" y1="24" x2="18" y2="24" />
          <line x1="30" y1="24" x2="36" y2="24" />
          <circle cx="24" cy="24" r="2.2" fill={color} />
        </g>
      ) : isMobility ? (
        <g stroke={color} strokeWidth="2.1" strokeLinecap="square">
          <polyline points="15,28 22,18 29,28" />
          <polyline points="15,34 22,24 29,34" strokeOpacity="0.55" />
          <line x1="33" y1="15" x2="33" y2="33" strokeOpacity="0.45" />
        </g>
      ) : isProjectile ? (
        <g stroke={color} strokeWidth="2" strokeLinecap="square">
          <line x1="13" y1="24" x2="34" y2="24" />
          <polyline points="27,17 34,24 27,31" />
          <line x1="15" y1="16" x2="25" y2="16" strokeOpacity="0.55" />
          <line x1="15" y1="32" x2="25" y2="32" strokeOpacity="0.55" />
        </g>
      ) : isElemental ? (
        <g stroke={color} strokeWidth="1.9" strokeLinecap="square">
          <polygon points="24,13 33,24 24,35 15,24" fill={color} fillOpacity="0.24" />
          <circle cx="24" cy="24" r="3" fill={color} />
        </g>
      ) : (
        <g stroke={color} strokeWidth="2" strokeLinecap="square">
          <polygon points="26,13 17,25 24,25 22,35 31,23 24,23" fill={color} fillOpacity="0.24" />
        </g>
      )}
    </svg>
  );
};
