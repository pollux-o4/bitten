// LIC-001·LIC-002·REP-001 · 이용 등급·Pro 잠금·오류 보고 동의. 판정은 domain(tierOf·lockedFeatures) — 여기는 저장과 조립만.
import type { PatchPlanDto, PlanDto } from '@bitten/contracts';
import { createLicenseVerifier } from '@bitten/contracts/license-token';
import {
  graceEndsAt,
  lockedFeatures,
  PAYWALL,
  type Paywall,
  type ProFeature,
  type Tier,
  TRIAL_MS,
  tierOf,
} from '@bitten/domain';
import { HttpError } from './errors.ts';
import type { PlanRecord, Store } from './store.ts';

const ID = 'default';

/** LIC-002 개발자 스위치 값. 개발 빌드에서만 쓰이고 메모리에만 둔다(재시작하면 .env 값으로). */
export interface DevPlan {
  readonly tier?: Tier | undefined;
  readonly paywall?: Paywall | undefined;
}

const TIERS = ['free', 'trial', 'pro'] as const;
/** LIC-002: .env의 개발자 값. 모르는 값은 버린다(오타로 판매 동작이 바뀌지 않게). */
export const devPlanFromEnv = (env: Record<string, string | undefined>): DevPlan => {
  const tier = TIERS.find((x) => x === env.BITTEN_DEV_TIER);
  const paywall =
    env.BITTEN_DEV_PAYWALL === 'on' || env.BITTEN_DEV_PAYWALL === 'off' ? env.BITTEN_DEV_PAYWALL : undefined;
  return { ...(tier ? { tier } : {}), ...(paywall ? { paywall } : {}) };
};

/** 개발 스위치 패치: 'auto'는 자동 판정으로 되돌리고, 빠진 값은 그대로 둔다. */
function mergeDev(dev: DevPlan, patch: NonNullable<PatchPlanDto['dev']>): DevPlan {
  const { tier, paywall } = patch;
  return { tier: tier === undefined ? dev.tier : tier === 'auto' ? undefined : tier, paywall: paywall ?? dev.paywall };
}

/** 기록 패치: 라이선스는 다듬어 담고, 동의는 값이 있을 때만 바꾼다. */
function patchRecord(r: PlanRecord, patch: PatchPlanDto): PlanRecord {
  return {
    ...r,
    ...(patch.license !== undefined ? { license: patch.license.trim() } : {}),
    ...(patch.reportConsent ? { reportConsent: patch.reportConsent } : {}),
  };
}

const HOUR_MS = 60 * 60 * 1000;

export function createPlanService({
  store,
  now,
  licenseKey,
  dev: devInit = {},
}: {
  store: Store;
  now: () => number;
  licenseKey: string;
  dev?: DevPlan;
}) {
  // 공개키가 없는 빌드(개발·CFG-001 기본)는 어떤 토큰도 pro로 보지 않는다.
  const verify = licenseKey ? createLicenseVerifier(licenseKey) : () => ({ rejected: 'signature' as const });
  // 판매 빌드(공개키 있음)는 개발자 스위치를 통째로 무시한다 — .env를 고쳐도 Pro가 되지 않는다.
  const devBuild = !licenseKey;
  let dev: DevPlan = devBuild ? devInit : {};

  /** firstImageAt을 처음 한 번만 자산에서 찾아 저장한다 — 이후 GET은 O(1). */
  const record = (): PlanRecord => {
    const r = store.plan.get(ID) ?? { id: ID, createdAt: now(), reportConsent: 'unasked' as const };
    if (r.firstImageAt !== undefined) return r;
    const first = store.assets
      .list()
      .reduce<number | undefined>((m, a) => (m === undefined || a.createdAt < m ? a.createdAt : m), undefined);
    if (first === undefined) return r;
    const next = { ...r, firstImageAt: first };
    store.plan.save(next);
    return next;
  };

  /** LIC-001 9: 본 시각을 앞으로만 기록한다. 쓰기는 한 시간에 한 번까지. */
  const seen = (r: PlanRecord): number => {
    const t = now();
    if (r.seenAt === undefined || t > r.seenAt + HOUR_MS) store.plan.save({ ...r, seenAt: Math.max(t, r.seenAt ?? t) });
    return Math.max(t, r.seenAt ?? t);
  };

  const validLicense = (token?: string) => {
    const check = token ? verify(token) : undefined;
    return check && 'ok' in check ? check.ok : undefined;
  };
  const view = (r: PlanRecord): PlanDto => {
    const license = validLicense(r.license);
    const input = { license, firstImageAt: r.firstImageAt, now: now(), seenAt: seen(r) };
    const tier = dev.tier ?? tierOf(input);
    const grace = dev.tier ? undefined : graceEndsAt(input);
    const paywall = dev.paywall ?? PAYWALL;
    return {
      tier,
      ...(tier === 'trial' && r.firstImageAt !== undefined ? { trialEndsAt: r.firstImageAt + TRIAL_MS } : {}),
      ...(grace !== undefined ? { graceEndsAt: grace } : {}),
      reportConsent: r.reportConsent,
      locked: lockedFeatures(tier, paywall),
      ...(devBuild ? { dev: { ...(dev.tier ? { tier: dev.tier } : {}), paywall } } : {}),
    };
  };

  return {
    get: () => view(record()),
    /** LIC-002: 잠긴 기능이면 402 `plan.proRequired`. 기능을 처음 쓰는 순간에 부른다. */
    require(feature: ProFeature): void {
      if (view(record()).locked.includes(feature))
        throw new HttpError(402, `pro required: ${feature}`, 'plan.proRequired');
    },
    consent: () => record().reportConsent,
    update(patch: PatchPlanDto): PlanDto {
      if (patch.dev) {
        if (!devBuild) throw new HttpError(403, 'dev switch disabled in release build', 'plan.devOnly');
        dev = mergeDev(dev, patch.dev);
      }
      const r = record();
      if (patch.license !== undefined && 'rejected' in verify(patch.license))
        throw new HttpError(400, 'license token rejected', 'license.invalid');
      const next = patchRecord(r, patch);
      store.plan.save(next);
      return view(next);
    },
  };
}
export type PlanService = ReturnType<typeof createPlanService>;
