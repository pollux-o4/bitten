import { type PatchPlanDto, PlanDto } from '@bitten/contracts';
import { type CopyKey, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { api } from './api';

/**
 * LIC-001·LIC-002 표시 정본: 등급 제목·설명·유예·Pro 포함 목록은 모두 PlanDto 하나에서 `planView`로 파생한다.
 * 설정 칸과 앱 위 유예 배너가 같은 상태(`usePlan`)를 본다 — 화면마다 따로 계산하지 않는다.
 */
const DAY_MS = 86_400_000;
/** Pro 기능 목록: contracts `locked` picklist(= domain PRO_FEATURES의 계약 사본)에서 생성. web은 domain을 직접 쓰지 않는다. */
export const PRO_FEATURES = PlanDto.entries.locked.item.options;
export type ProFeature = (typeof PRO_FEATURES)[number];

/** 문구 키 표(키 검사가 문구 사용처를 찾게 리터럴로). 기능이 늘면 Record가 타입 오류로 알린다. */
const TIER_TITLE = { free: 'plan.tier.free', pro: 'plan.tier.pro' } as const satisfies Record<string, CopyKey>;
const TIER_NOTE = { free: 'plan.note.free', trial: 'plan.note.trial', pro: 'plan.note.pro' } as const satisfies Record<
  PlanDto['tier'],
  CopyKey
>;
const FEATURE_LABEL = {
  multiEngine: 'plan.feature.multiEngine',
  mcp: 'plan.feature.mcp',
  share: 'plan.feature.share',
} as const satisfies Record<ProFeature, CopyKey>;

const daysLeft = (until: number, now: number) => Math.max(1, Math.ceil((until - now) / DAY_MS));

export type PlanView = {
  title: string;
  note: string;
  /** LIC-001 8: 유예 중일 때만 남은 날. 작업은 막지 않는다(UI-012 4). */
  graceDays: number | undefined;
  features: { id: ProFeature; label: string; locked: boolean }[];
};

export const planView = (p: PlanDto, now = Date.now()): PlanView => {
  const graceDays = p.graceEndsAt === undefined ? undefined : daysLeft(p.graceEndsAt, now);
  const title =
    p.tier === 'trial'
      ? t('plan.tier.trial', { days: daysLeft(p.trialEndsAt ?? now, now) })
      : t(graceDays ? 'plan.tier.grace' : TIER_TITLE[p.tier]);
  const locked = new Set(p.locked);
  return {
    title,
    note: graceDays ? t('plan.note.grace', { days: graceDays }) : t(TIER_NOTE[p.tier]),
    graceDays,
    features: PRO_FEATURES.map((id) => ({ id, label: t(FEATURE_LABEL[id]), locked: locked.has(id) })),
  };
};

const plan = ref<PlanDto>();
let _loading: Promise<void> | undefined;
/** 앱 전체가 공유하는 이용 등급 상태(처음 쓰는 곳이 한 번 불러온다). 바꾸면 응답으로 덮어 모든 표시가 함께 바뀐다. */
export const usePlan = () => {
  _loading ??= api
    .plan()
    .then((p) => {
      plan.value = p;
    })
    .catch(() => {
      _loading = undefined; // 실패하면 다음 사용처가 다시 불러온다
    });
  const patch = async (req: PatchPlanDto) => {
    plan.value = await api.patchPlan(req);
  };
  return { plan, patch };
};

/** UI-012 4: 이 기능이 지금 잠겼는가(불러오기 전에는 잠기지 않은 것으로 본다 — 깜빡임 대신 host 402가 막는다). */
export const useProLock = (feature: ProFeature | undefined) => {
  const { plan } = usePlan();
  return computed(() => !!feature && !!plan.value?.locked.includes(feature));
};
/** 「Pro 켜기」·유예 배너가 데려갈 설정 상세(#settings/plan). */
export const PLAN_PAGE = 'plan';
