// UI-002
import { type IconName, t } from '@bitten/ui';
import type { Searchable } from './settings-search';

export type SettingsPage =
  | 'engine'
  | 'assist'
  | 'share'
  | 'link'
  | 'mcp'
  | 'device'
  | 'notify'
  | 'look'
  | 'plan'
  | 'privacy';
type Row = { id: SettingsPage; icon: IconName; online: boolean };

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
      { id: 'link', icon: 'swap', online: true },
      { id: 'mcp', icon: 'workflow', online: true },
      { id: 'device', icon: 'phone', online: false },
      { id: 'notify', icon: 'bell', online: true },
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

export function settingsPage(item: string, offline: boolean): SettingsPage | undefined {
  if (!PAGES.has(item)) return undefined;
  const row = SETTINGS_MAP.flatMap((g) => g.rows).find((r) => r.id === item);
  return offline && row?.online ? undefined : (item as SettingsPage);
}

export const visibleMap = (offline: boolean) =>
  SETTINGS_MAP.map((g) => ({ ...g, rows: g.rows.filter((r) => !(offline && r.online)) })).filter((g) => g.rows.length);

// 문구 키는 글자 그대로 둔다(쓰이지 않는 키 검사가 원문에서 찾는다).
type Group = (typeof SETTINGS_MAP)[number]['group'];
export const pageTitle = (id: SettingsPage): string =>
  ({
    engine: t('settings.section.engine'),
    assist: t('settings.section.assist'),
    share: t('settings.section.share'),
    link: t('settings.section.link'),
    mcp: t('settings.section.mcp'),
    device: t('settings.section.device'),
    notify: t('settings.section.notify'),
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
    link: t('settings.keywords.link'),
    mcp: t('settings.keywords.mcp'),
    device: t('settings.keywords.device'),
    notify: t('settings.keywords.notify'),
    look: t('settings.keywords.look'),
    plan: t('settings.keywords.plan'),
    privacy: t('settings.keywords.privacy'),
  })[id];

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
