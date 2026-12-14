import { describe, expect, it } from 'vitest';
import { SETTINGS_MAP, settingsPage, visibleMap } from './settings-pages';

describe('ui_002_settings_map', () => {
  it('ui_002_settings_groups_fit: 묶음마다 행 5개 이하, 같은 상세는 한 번만', () => {
    const ids = SETTINGS_MAP.flatMap((g) => g.rows.map((r) => r.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of SETTINGS_MAP) expect(g.rows.length).toBeLessThanOrEqual(5);
  });
  it('ui_002_settings_deeplink: 아는 상세만 열고, 연결 끊기면 host 상세는 목록으로', () => {
    expect(settingsPage('mcp', false)).toBe('mcp');
    expect(settingsPage('nope', false)).toBeUndefined();
    expect(settingsPage('mcp', true)).toBeUndefined();
    expect(settingsPage('look', true)).toBe('look');
  });
  it('ui_002_settings_offline_rows: 끊긴 동안 목록은 화면·기기만', () => {
    expect(visibleMap(true).flatMap((g) => g.rows.map((r) => r.id))).toEqual(['device', 'look']);
  });
});
