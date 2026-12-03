import { useEffect, useRef, useState } from 'react';
import { CoreEngine } from './game/engine/GameEngine';
import type { CoreSettings, EngineSnapshot } from './game/types';

const DEFAULT_SETTINGS: CoreSettings = {
  cameraShake: 60,
  muted: false,
  masterVolume: 80,
  damageNumbers: 'all',
};

export default function App() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CoreEngine | null>(null);
  const [snapshot, setSnapshot] = useState<EngineSnapshot | null>(null);

  useEffect(() => {
    if (!hostRef.current) return;
    const engine = new CoreEngine(hostRef.current, {
      onSnapshot: (snap) => setSnapshot(snap),
    }, DEFAULT_SETTINGS);
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#101318] text-[#ece6dc]">
      <div ref={hostRef} className="absolute inset-0" />
      {/* 占位调试信息：正式 UI 重做时替换 */}
      <div className="pointer-events-none absolute left-4 top-4 font-mono text-xs leading-relaxed text-white/70">
        <div>潮蚀协议 · 原型底座</div>
        {snapshot && (
          <div>
            X {snapshot.playerX.toFixed(1)} · Z {snapshot.playerZ.toFixed(1)} · 存活{' '}
            {Math.floor(snapshot.runTimeSec)}s
          </div>
        )}
      </div>
    </div>
  );
}
