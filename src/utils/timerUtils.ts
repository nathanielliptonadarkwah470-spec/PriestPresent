import type { StageTimerState } from '../types/presentation';

export function computeRemainingSeconds(
  timer: StageTimerState,
  nowMs: number = Date.now()
): number {
  if (!timer.running || timer.startedAt === null) {
    return Math.max(0, timer.remainingAtPause);
  }
  const elapsed = Math.floor((nowMs - timer.startedAt) / 1000);
  return Math.max(0, timer.remainingAtPause - elapsed);
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(
      secs
    ).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
