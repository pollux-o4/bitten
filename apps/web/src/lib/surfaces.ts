// SHARE-003

import { type NavItem, t } from '@bitten/ui';

export type Role = 'owner' | 'member';
export type Tab = 'home' | 'gallery' | 'workflow' | 'settings';
// 참여자 개인 칸은 늘 봉인(SHARE-008)이라 vault가 없다.
type Section = 'personal' | 'shared' | 'vault';
type Access = 'edit' | 'use' | 'view';

export interface SectionRule {
  section: Section;
  access: Access;
  ready: boolean;
}

export const TABS: readonly Tab[] = ['home', 'gallery', 'workflow', 'settings'];

const r = (section: Section, access: Access, ready = true): SectionRule => ({ section, access, ready });

// ADR-0022
const SURFACES: Record<Role, Record<Tab, readonly SectionRule[]>> = {
  owner: {
    home: [r('personal', 'edit')],
    gallery: [r('personal', 'edit'), r('shared', 'edit', false), r('vault', 'edit')],
    workflow: [r('personal', 'edit'), r('shared', 'edit')],
    settings: [r('personal', 'edit'), r('shared', 'edit')],
  },
  member: {
    home: [r('personal', 'edit')],
    gallery: [r('personal', 'edit'), r('shared', 'use', false)],
    workflow: [r('personal', 'edit', false), r('shared', 'use')],
    settings: [r('personal', 'edit'), r('shared', 'view', false)],
  },
};

export const sectionsOf = (role: Role, tab: Tab): SectionRule[] => SURFACES[role][tab].filter((s) => s.ready);

export const tabsOf = (role: Role): Tab[] => TABS.filter((t) => sectionsOf(role, t).length > 0);

// 문구 키는 UI-005 사용 검사용 리터럴.
const LOOK = {
  home: { icon: 'home', label: 'nav.home.label' },
  gallery: { icon: 'photos', label: 'nav.gallery.label' },
  workflow: { icon: 'workflow', label: 'nav.workflow.label' },
  settings: { icon: 'settings', label: 'nav.settings.label' },
} as const satisfies Record<Tab, { icon: NonNullable<NavItem['icon']>; label: string }>;

export const navOf = (role: Role): (NavItem & { id: Tab })[] =>
  tabsOf(role).map((id) => ({ id, label: t(LOOK[id].label), icon: LOOK[id].icon }));
