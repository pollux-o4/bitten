import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { isRoomToken } from '../../../packages/contracts/src/e2e.ts';
import { RELAY_URL_DEFAULT, relaySettings } from './relay-identity.ts';

const file = () => `${mkdtempSync(`${tmpdir()}/relay-tok-`)}/relay-token`;

describe('RELAY-001 11 호스터 설치 없는 제품 중계', () => {
  it('relay_001_default_relay_with_self_made_token', () => {
    const f = file();
    const first = relaySettings({}, f);
    expect(first?.url).toBe(RELAY_URL_DEFAULT);
    expect(isRoomToken(first?.token ?? '')).toBe(true);
    expect(statSync(f).mode & 0o777).toBe(0o600);
    expect(relaySettings({}, f)?.token).toBe(first?.token);
  });
  it('relay_001_off_and_fake_mode_open_no_tunnel', () => {
    expect(relaySettings({ BITTEN_RELAY_URL: 'off' }, file())).toBeUndefined();
    expect(relaySettings({ BITTEN_FAKE: '1' }, file())).toBeUndefined();
  });
  it('relay_001_room_token_shape', () => {
    expect(isRoomToken('a'.repeat(31))).toBe(false);
    expect(isRoomToken('a'.repeat(32))).toBe(true);
    expect(isRoomToken('wrong')).toBe(false);
  });
});
