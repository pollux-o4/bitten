// SHARE-003 역할별 화면 조립 정본(SSoT): 탭·칸·권한을 이 표 하나가 정하고, 방장 앱·참가자 앱·Storybook이 여기서 읽는다.
// 사례 정본은 features/SHARE-003.feature. 칸을 더하면 표에 한 줄, 화면은 칸 부품만 꽂는다(CDD).

import { type NavItem, t } from '@bitten/ui';

export type Role = 'owner' | 'member';
export type Tab = 'home' | 'gallery' | 'workflow' | 'settings';
/** 칸: 개인(내 것) · 공유(방 전체) · 개인 암호(방장 비밀 폴더). 참여자 개인 칸은 늘 봉인(SHARE-008)이라 개인 암호가 없다. */
type Section = 'personal' | 'shared' | 'vault';
/** 손대는 정도: 내 것은 고침(edit), 남이 공유한 것은 씀(use), 방 규칙은 봄(view). */
type Access = 'edit' | 'use' | 'view';

export interface SectionRule {
  section: Section;
  access: Access;
  /** 이 역할에서 지금 계약(API)이 있는지. false면 화면에 그리지 않는다. */
  ready: boolean;
}

export const TABS: readonly Tab[] = ['home', 'gallery', 'workflow', 'settings'];

const r = (section: Section, access: Access, ready = true): SectionRule => ({ section, access, ready });

/** 역할 × 탭 → 칸 목록(순서 = 화면 순서). 자원(엔진·초대·방 규칙)은 방장만 고친다(ADR-0022). */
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

/** 화면에 그릴 칸(준비된 것만). O(칸 수). */
export const sectionsOf = (role: Role, tab: Tab): SectionRule[] => SURFACES[role][tab].filter((s) => s.ready);

/** 그릴 칸이 하나라도 있는 탭만 보인다. */
export const tabsOf = (role: Role): Tab[] => TABS.filter((t) => sectionsOf(role, t).length > 0);

/** 탭 바·사이드바 모양(아이콘·문구 키). 문구 키는 그대로 적어 사용 검사(UI-005)가 찾게 한다. */
const LOOK = {
  home: { icon: 'home', label: 'nav.home.label' },
  gallery: { icon: 'photos', label: 'nav.gallery.label' },
  workflow: { icon: 'workflow', label: 'nav.workflow.label' },
  settings: { icon: 'settings', label: 'nav.settings.label' },
} as const satisfies Record<Tab, { icon: NonNullable<NavItem['icon']>; label: string }>;

/** 탭 바·사이드바 항목(역할별). */
export const navOf = (role: Role): (NavItem & { id: Tab })[] =>
  tabsOf(role).map((id) => ({ id, label: t(LOOK[id].label), icon: LOOK[id].icon }));
