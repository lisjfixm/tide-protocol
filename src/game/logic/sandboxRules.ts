/** GDD 11.9.1 模擬場 Final Swarm Wave 1–500 */
export const SANDBOX_WAVE_MIN = 1;
export const SANDBOX_WAVE_MAX = 500;

/** 將任意輸入夾取到 1–500；非有限數回退 1 */
export function clampSandboxWave(input: number | string): number {
  const n = Number(input);
  if (!Number.isFinite(n)) return SANDBOX_WAVE_MIN;
  return Math.max(SANDBOX_WAVE_MIN, Math.min(SANDBOX_WAVE_MAX, Math.floor(n)));
}
