import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { isRoomToken } from '../../../packages/contracts/src/e2e.ts';
import { relaySettings } from './relay-boot.ts';

describe('RELAY-001 11 끄기·토큰 형식', () => {
  it('relay_001_off_and_fake_mode_open_no_tunnel', () => {
    const f = `${mkdtempSync(`${tmpdir()}/relay-tok-`)}/relay-token`;
    expect(relaySettings({ BITTEN_RELAY_URL: 'off' }, f)).toBeUndefined();
    expect(relaySettings({ BITTEN_FAKE: '1' }, f)).toBeUndefined();
  });
  it('relay_001_room_token_shape', () => {
    expect([31, 32, 128, 129].map((n) => isRoomToken('a'.repeat(n)))).toEqual([false, true, true, false]);
    expect(isRoomToken('a'.repeat(40).replace('a', '/'))).toBe(false);
  });
});
