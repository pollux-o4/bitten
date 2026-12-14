// UI-002 설정 지도: 첫 화면은 묶음별 행 목록, 행을 누르면 #settings/<id> 상세로 들어간다(iOS 설정 관례).
import { type IconName, t } from '@bitten/ui';
import type { Searchable } from './settings-search';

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

// 문구 키는 글자 그대로 둔다(쓰이지 않는 키 검사가 원문에서 찾는다). 언어는 바뀌면 화면을 다시 여니 그릴 때 읽는다.
type Group = (typeof SETTINGS_MAP)[number]['group'];
export const pageTitle = (id: SettingsPage): string =>
  ({
    engine: t('settings.section.engine'),
    assist: t('settings.section.assist'),
    share: t('settings.section.share'),
    mcp: t('settings.section.mcp'),
    device: t('settings.section.device'),
    look: t('settings.section.look'),
    plan: t('settings.section.plan'),
    privacy: t('settings.section.privacy'),
  })[id];
export const groupTitle = (g: Group): string =>
  ({ make: t('settings.group.make'), connect: t('settings.group.connect'), general: t('settings.group.general') })[g];
const keywords = (id: SettingsPage): string =>
  ({
    engine: t('settings.keywords.engine'),
    assist: t('settings.keywords.assist'),
    share: t('settings.keywords.share'),
    mcp: t('settings.keywords.mcp'),
    device: t('settings.keywords.device'),
    look: t('settings.keywords.look'),
    plan: t('settings.keywords.plan'),
    privacy: t('settings.keywords.privacy'),
  })[id];

/** 찾기 대상: 보이는 행만. 행 끝 현재 값도 찾는다(「2대」 → 엔진). */
export const searchItems = (
  offline: boolean,
  meta: Partial<Record<SettingsPage, string>>,
): Searchable<SettingsPage>[] =>
  visibleMap(offline).flatMap((g) =>
    g.rows.map((r) => ({
      id: r.id,
      title: pageTitle(r.id),
      extra: [meta[r.id] ?? '', keywords(r.id), groupTitle(g.group)],
    })),
  );
