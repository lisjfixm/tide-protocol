/**
 * 《潮蝕協議》純向量 SVG 戰術雷達（固定角落、不佔用中央視場，可按 N 或按鈕即時收合）
 */
import React from 'react';
import type { RadarSnapshot } from '../game/data/types';

interface TacticalRadarProps {
  radar: RadarSnapshot;
  showTouchControls: boolean;
  colorblindMode?: boolean;
}

export const TacticalRadar: React.FC<TacticalRadarProps> = React.memo(({ radar, showTouchControls, colorblindMode = false }) => {
  const size = 126;
  const pad = 10;
  const inner = size - pad * 2;
  const spanX = Math.max(12, radar.halfW * 2);
  const spanZ = Math.max(12, radar.halfD * 2);

  const mapX = (wx: number) => pad + ((wx + radar.halfW) / spanX) * inner;
  const mapY = (wz: number) => pad + ((wz + radar.halfD) / spanZ) * inner;

  const px = Math.max(pad, Math.min(size - pad, mapX(radar.px)));
  const py = Math.max(pad, Math.min(size - pad, mapY(radar.pz)));

  // 玩家朝向指示箭頭與 60° 戰術掃描扇區（FOV Cone）
  const dirX = Math.sin(radar.pYaw) * 9;
  const dirY = Math.cos(radar.pYaw) * 9;
  const coneRadius = 22;
  const coneHalfAngle = Math.PI / 6;
  // 掃描扇區對齊軌道相機偏航（螢幕可見方向）；箭頭仍表示角色面向
  const coneYaw = radar.cameraYaw;
  const coneL_X = px + Math.sin(coneYaw - coneHalfAngle) * coneRadius;
  const coneL_Y = py + Math.cos(coneYaw - coneHalfAngle) * coneRadius;
  const coneR_X = px + Math.sin(coneYaw + coneHalfAngle) * coneRadius;
  const coneR_Y = py + Math.cos(coneYaw + coneHalfAngle) * coneRadius;

  let enemyCount = 0;
  let hasBoss = false;
  let hasPod = false;
  for (const ent of radar.entities) {
    if (ent.kind === 'enemy' || ent.kind === 'elite' || ent.kind === 'boss') enemyCount += 1;
    if (ent.kind === 'boss') hasBoss = true;
    if (ent.kind === 'supply_pod') hasPod = true;
  }

  return (
    <div
      className={`fixed pointer-events-none bg-[#0a0e14]/88 border border-slate-700/80 shadow-lg ${
        showTouchControls
          ? 'hidden md:block bottom-4 right-4'
          : 'bottom-3 right-3 sm:bottom-4 sm:right-4'
      }`}
      aria-label="戰術雷達"
    >
      <div className="px-2 py-0.5 border-b border-slate-800/90 flex items-center justify-between gap-1 text-[9px] font-mono text-slate-400">
        <span className="flex items-center gap-1">
          <span>RADAR</span>
          {hasBoss && (
            <span className="radar-boss-blink px-1 bg-red-950/90 border border-red-500/70 text-red-300 font-bold">
              BOSS
            </span>
          )}
          {hasPod && (
            <span className="px-1 bg-cyan-950/90 border border-cyan-500/70 text-cyan-300 font-bold">
              POD
            </span>
          )}
        </span>
        <span className="tabular-nums text-slate-300">{enemyCount}敵 · [N]</span>
      </div>
      <div className="px-2 py-0.5 border-b border-slate-800/70 flex items-center justify-center gap-2 text-[8px] font-mono text-slate-400">
        <span className="inline-flex items-center gap-0.5"><i className="inline-block w-1.5 h-1.5 rounded-full bg-sky-400" />經驗</span>
        <span className="inline-flex items-center gap-0.5"><i className="inline-block w-1.5 h-1.5 bg-amber-400" />信用</span>
        <span className="inline-flex items-center gap-0.5"><i className="inline-block w-1.5 h-1.5 rounded-full bg-green-500 ring-1 ring-green-100" />心跳</span>
      </div>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="block"
        aria-hidden="true"
      >
        {/* 邊界警戒框 */}
        <rect
          x={pad}
          y={pad}
          width={inner}
          height={inner}
          fill="#0d121a"
          stroke="rgba(245,158,11,0.38)"
          strokeWidth="1"
          strokeDasharray="3 2"
        />
        {/* 十字校準線 */}
        <line x1={size / 2} y1={pad} x2={size / 2} y2={size - pad} stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
        <line x1={pad} y1={size / 2} x2={size - pad} y2={size / 2} stroke="rgba(148,163,184,0.12)" strokeWidth="1" />

        {/* 場內掩體 */}
        {radar.obstacles.map((ob, idx) => {
          const ox = mapX(ob.x - ob.halfW);
          const oy = mapY(ob.z - ob.halfD);
          const ow = Math.max(2, (ob.halfW * 2 / spanX) * inner);
          const oh = Math.max(2, (ob.halfD * 2 / spanZ) * inner);
          return (
            <rect
              key={idx}
              x={ox}
              y={oy}
              width={ow}
              height={oh}
              fill="rgba(100,116,139,0.45)"
            />
          );
        })}

        {/* 掉落物與感染者分級光點 */}
        {radar.entities.map((ent, idx) => {
          const ex = mapX(ent.x);
          const ey = mapY(ent.z);
          if (ex < 2 || ex > size - 2 || ey < 2 || ey > size - 2) return null;
          if (ent.kind === 'supply_pod') {
            return (
              <polygon
                key={idx}
                points={`${ex},${ey - 4} ${ex + 4},${ey} ${ex},${ey + 4} ${ex - 4},${ey}`}
                fill="#22d3ee"
                stroke="#ecfeff"
                strokeWidth="0.9"
              />
            );
          }
          if (ent.kind === 'boss') {
            return (
              <g key={idx}>
                <circle cx={ex} cy={ey} r={4.2} fill="none" stroke="#ef4444" strokeWidth="1.2" />
                <circle cx={ex} cy={ey} r={2.2} fill="#ef4444" />
              </g>
            );
          }
          if (ent.kind === 'elite') {
            return <circle key={idx} cx={ex} cy={ey} r={2.6} fill="#f59e0b" stroke="#fef08a" strokeWidth="0.7" />;
          }
          if (ent.kind === 'enemy') {
            return <circle key={idx} cx={ex} cy={ey} r={1.8} fill={colorblindMode ? '#f97316' : '#f87171'} fillOpacity="0.9" />;
          }
          if (ent.kind === 'heart') {
            return (
              <g key={idx}>
                <circle cx={ex} cy={ey} r={3.2} fill="#22c55e" fillOpacity="0.28" />
                <circle cx={ex} cy={ey} r={2.3} fill="#22c55e" stroke="#dcfce7" strokeWidth="0.8" />
              </g>
            );
          }
          if (ent.kind === 'cr') {
            return <circle key={idx} cx={ex} cy={ey} r={1.4} fill="#fbbf24" fillOpacity="0.85" />;
          }
          return <circle key={idx} cx={ex} cy={ey} r={1.1} fill="#38bdf8" fillOpacity="0.65" />;
        })}

        {/* 雷達掃描線：繞玩家位點緩慢旋轉（純裝飾，不影響任何數據） */}
        <g className="radar-sweep" style={{ transformOrigin: `${px}px ${py}px` }}>
          <line
            x1={px}
            y1={py}
            x2={px + 30}
            y2={py}
            stroke="rgba(56,189,248,0.55)"
            strokeWidth="1"
            strokeLinecap="round"
          />
          <circle cx={px + 30} cy={py} r="1.1" fill="rgba(125,211,252,0.9)" />
        </g>

        {/* 玩家朝向 60° 戰術掃描扇區與中心定位點 */}
        <path
          d={`M ${px} ${py} L ${coneL_X} ${coneL_Y} A ${coneRadius} ${coneRadius} 0 0 0 ${coneR_X} ${coneR_Y} Z`}
          fill="rgba(56,189,248,0.14)"
          stroke="rgba(56,189,248,0.32)"
          strokeWidth="0.7"
        />
        <line
          x1={px}
          y1={py}
          x2={px + dirX}
          y2={py + dirY}
          stroke="#e2e8f0"
          strokeWidth="1.4"
          strokeOpacity="0.85"
        />
        <circle cx={px} cy={py} r={2.8} fill="#38bdf8" stroke="#f8fafc" strokeWidth="1" />
      </svg>
    </div>
  );
});
TacticalRadar.displayName = 'TacticalRadar';
