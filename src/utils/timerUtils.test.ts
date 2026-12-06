import test from 'node:test';
import assert from 'node:assert/strict';
import { computeRemainingSeconds, formatCountdown } from './timerUtils.ts';
import type { StageTimerState } from '../types/presentation.ts';

test('computeRemainingSeconds returns remainingAtPause when paused', () => {
  const timer: StageTimerState = {
    label: 'Worship Countdown',
    durationSeconds: 300,
    remainingAtPause: 245,
    startedAt: 1000000,
    running: false,
    showOnOutput: false,
  };
  assert.equal(computeRemainingSeconds(timer, 1500000), 245);
});

test('computeRemainingSeconds subtracts elapsed seconds when running and clamps at zero', () => {
  const timer: StageTimerState = {
    label: 'Countdown',
    durationSeconds: 300,
    remainingAtPause: 120,
    startedAt: 100_000,
    running: true,
    showOnOutput: true,
  };
  assert.equal(computeRemainingSeconds(timer, 130_000), 90);
  assert.equal(computeRemainingSeconds(timer, 300_000), 0);
});

test('formatCountdown formats MM:SS and HH:MM:SS cleanly', () => {
  assert.equal(formatCountdown(0), '00:00');
  assert.equal(formatCountdown(65), '01:05');
  assert.equal(formatCountdown(3661), '01:01:01');
  assert.equal(formatCountdown(-12), '00:00');
});
