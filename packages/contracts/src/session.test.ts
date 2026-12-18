import { describe, expect, it } from 'vitest';
import { SESSION_WARN_MS, sessionLeft } from './session.ts';

describe('host_006_session_left', () => {
  it.each([
    [SESSION_WARN_MS + 1, 'ok', 16],
    [SESSION_WARN_MS, 'ending', 15],
    [1, 'ending', 1],
    [0, 'ended', 0],
    [-5, 'ended', 0],
  ] as const)('host_006_session_left: 남은 %ims → %s · %i분', (left, phase, minutes) => {
    expect(sessionLeft(1_000_000 + left, 1_000_000)).toMatchObject({ phase, minutes, leftMs: Math.max(0, left) });
  });
});
