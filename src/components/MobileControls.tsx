/**
 * 《潮蝕協議》行動端虛擬搖桿與觸控動作按鈕層
 * 採獨立 pointerId 追蹤，支援左手移動＋右手拖曳螢幕旋轉 3D 視角或點按跳躍／職業技能同時進行
 */
import React, { useEffect, useRef, useState } from 'react';
import { IconJump, IconSkill } from './Icons';

interface MobileControlsProps {
  skillName: string;
  skillCooldown: number;
  onMove: (x: number, z: number) => void;
  onJumpDown: () => void;
  onJumpUp: () => void;
  onSkill: () => void;
  floatingJoystick?: boolean;
}

const MAX_RADIUS = 44;

export const MobileControls: React.FC<MobileControlsProps> = ({
  skillName,
  skillCooldown,
  onMove,
  onJumpDown,
  onJumpUp,
  onSkill,
  floatingJoystick = false,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  // 回調以 ref 保存最新引用，避免快照刷新換引用時卸載 cleanup 反覆清零搖桿軸向
  const onMoveRef = useRef(onMove);
  onMoveRef.current = onMove;
  const onJumpDownRef = useRef(onJumpDown);
  onJumpDownRef.current = onJumpDown;
  const onJumpUpRef = useRef(onJumpUp);
  onJumpUpRef.current = onJumpUp;
  const onSkillRef = useRef(onSkill);
  onSkillRef.current = onSkill;
  const [knob, setKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const updateStick = (clientX: number, clientY: number) => {
    const dx = clientX - centerRef.current.x;
    const dy = clientY - centerRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MAX_RADIUS);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setKnob({ x: kx, y: ky, active: true });

    const norm = clamped / MAX_RADIUS;
    if (norm < 0.12) {
      onMoveRef.current(0, 0);
    } else {
      onMoveRef.current(kx / MAX_RADIUS, ky / MAX_RADIUS);
    }
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (activePointerId.current !== null) return;
    activePointerId.current = e.pointerId;
    if (floatingJoystick) {
      centerRef.current = { x: e.clientX, y: e.clientY };
    } else {
      const rect = padRef.current?.getBoundingClientRect();
      centerRef.current = rect
        ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
        : { x: e.clientX, y: e.clientY };
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 忽略模擬事件不支援 capture
    }
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    activePointerId.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onMoveRef.current(0, 0);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // 忽略未捕獲狀態
    }
  };

  // 僅組件卸載時清零一次移動軸向；引用刷新不觸發 cleanup
  useEffect(() => {
    return () => {
      onMoveRef.current(0, 0);
    };
  }, []);

  const ready = skillCooldown <= 0;

  return (
    <div
      data-testid="mobile-touch-controls"
      className="fixed inset-0 z-20 pointer-events-none select-none"
    >
      {/* 左下角：360° 類比移動虛擬搖桿 */}
      <div
        ref={padRef}
        role="application"
        aria-label="移動虛擬搖桿"
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        style={{ touchAction: 'none' }}
        className="fixed bottom-12 left-4 sm:bottom-8 sm:left-7 w-28 h-28 sm:w-32 sm:h-32 pointer-events-auto flex items-center justify-center"
      >
        {/* 外環軌道 */}
        <div
          className={`w-26 h-26 sm:w-28 sm:h-28 rounded-full border-2 flex items-center justify-center transition-colors ${
            knob.active
              ? 'border-amber-400/90 bg-[#0e1217]/75'
              : 'border-slate-500/70 bg-[#0e1217]/55'
          }`}
        >
          {/* 十字方向刻度 */}
          <div className="absolute w-14 h-px bg-slate-500/35 pointer-events-none" />
          <div className="absolute h-14 w-px bg-slate-500/35 pointer-events-none" />
          {/* 搖桿內芯 */}
          <div
            className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 transition-colors ${
              knob.active
                ? 'bg-amber-500/85 border-amber-200'
                : 'bg-slate-700/80 border-slate-400/80'
            }`}
            style={{
              transform: `translate(${knob.x}px, ${knob.y}px)`,
            }}
          />
        </div>
      </div>

      {/* 右下角：垂直弧形排列職業技能與跳躍鈕，為底部中央武器列保留 100% 暢通空間 */}
      <div className="fixed bottom-12 right-4 sm:bottom-8 sm:right-7 flex flex-col items-end gap-3 pointer-events-auto">
        <button
          type="button"
          aria-label={`職業技能 ${skillName}`}
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            onSkillRef.current();
          }}
          className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
            ready
              ? 'bg-[#161c24]/92 active:bg-amber-600 border-amber-400 text-amber-300'
              : 'bg-[#0e1217]/82 border-slate-600 text-slate-400'
          }`}
        >
          <IconSkill className="w-5 h-5" />
          <span className="font-mono tabular-nums text-[10px] font-bold leading-none">
            {ready ? '技能' : `${skillCooldown.toFixed(1)}s`}
          </span>
        </button>

        <button
          type="button"
          aria-label="跳躍"
          style={{ touchAction: 'none' }}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // 忽略模擬事件不支援 capture
            }
            onJumpDownRef.current();
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
              // 忽略未捕獲狀態
            }
            onJumpUpRef.current();
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
              // 忽略未捕獲狀態
            }
            onJumpUpRef.current();
          }}
          className="w-[74px] h-[74px] sm:w-20 sm:h-20 rounded-full border-2 border-sky-400/90 bg-[#141c26]/92 active:bg-sky-500 active:text-slate-950 text-sky-200 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors shadow-lg"
        >
          <IconJump className="w-6 h-6" />
          <span className="text-[11px] font-bold tracking-wider leading-none">跳躍</span>
        </button>
      </div>
    </div>
  );
};
