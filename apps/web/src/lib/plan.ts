import { type PatchPlanDto, PlanDto } from '@bitten/contracts';
import { type CopyKey, t } from '@bitten/ui';
import { computed, ref } from 'vue';
import { api } from './api';

// LIC-001 · LIC-002
const DAY_MS = 86_400_000;
/** web은 domain을 직접 쓰지 않으므로 contracts 사본에서 가져온다. */
const PRO_FEATURES = PlanDto.entries.locked.item.options;
export type ProFeature = (typeof PRO_FEATURES)[number];

/** 문구 키 검사가 사용처를 찾도록 리터럴로 둔다. */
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
  /** LIC-001 · UI-012 */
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
export const usePlan = () => {
  _loading ??= api
    .plan()
    .then((p) => {
      plan.value = p;
    })
    .catch(() => {
      _loading = undefined;
    });
  const patch = async (req: PatchPlanDto) => {
    plan.value = await api.patchPlan(req);
  };
  return { plan, patch };
};

/** UI-012: 불러오기 전에는 잠기지 않은 것으로 본다(host 402가 막는다). */
export const useProLock = (feature: ProFeature | undefined) => {
  const { plan } = usePlan();
  return computed(() => !!feature && !!plan.value?.locked.includes(feature));
};
export const PLAN_PAGE = 'plan';
