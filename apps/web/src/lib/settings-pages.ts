// UI-002 설정 지도: 첫 화면은 묶음별 행 목록, 행을 누르면 #settings/<id> 상세로 들어간다(iOS 설정 관례).
import type { IconName } from '@bitten/ui';

export type SettingsPage = 'engine' | 'assist' | 'share' | 'mcp' | 'device' | 'look' | 'plan' | 'privacy';
type Row = { id: SettingsPage; icon: IconName; online: boolean };

/** 묶음 3개 × 행 2~3개(작업 기억 한계 안). online: host가 있어야 뜻이 있는 행(연결 끊기면 숨김). */
export const SETTINGS_MAP: readonly { group: 'make' | 'connect' | 'general'; rows: readonly Row[] }[] = [
  {
    group: 'make',
    rows: [
      { id: 'engine', icon: 'cube', online: true },
      { id: 'assist', icon: 'sparkles', online: true },
    ],
  },
  {
    group: 'connect',
    rows: [
      { id: 'share', icon: 'share', online: true },
      { id: 'mcp', icon: 'workflow', online: true },
      { id: 'device', icon: 'phone', online: false },
    ],
  },
  {
    group: 'general',
    rows: [
      { id: 'look', icon: 'eye', online: false },
      { id: 'plan', icon: 'star', online: true },
      { id: 'privacy', icon: 'lock', online: true },
    ],
  },
];

const PAGES = new Set<string>(SETTINGS_MAP.flatMap((g) => g.rows.map((r) => r.id)));

/** 주소의 항목 → 열 상세. 모르는 값이거나 연결이 끊겨 못 여는 상세면 목록으로. */
export function settingsPage(item: string, offline: boolean): SettingsPage | undefined {
  if (!PAGES.has(item)) return undefined;
  const row = SETTINGS_MAP.flatMap((g) => g.rows).find((r) => r.id === item);
  return offline && row?.online ? undefined : (item as SettingsPage);
}

/** 목록에 보일 묶음: 연결이 끊기면 host가 필요한 행을 빼고, 빈 묶음은 감춘다. */
export const visibleMap = (offline: boolean) =>
  SETTINGS_MAP.map((g) => ({ ...g, rows: g.rows.filter((r) => !(offline && r.online)) })).filter((g) => g.rows.length);
