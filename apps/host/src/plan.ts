// LIC-001·REP-001 · 이용 등급과 오류 보고 동의. 판정은 domain tierOf, 토큰 확인은 license.ts — 여기는 저장과 조립만.
import type { PatchPlanDto, PlanDto } from '@bitten/contracts';
import { createLicenseVerifier } from '@bitten/contracts/license-token';
import { TRIAL_MS, tierOf } from '@bitten/domain';
import { HttpError } from './errors.ts';
import type { PlanRecord, Store } from './store.ts';

const ID = 'default';

export function createPlanService({ store, now, licenseKey }: { store: Store; now: () => number; licenseKey: string }) {
  // 공개키가 없는 빌드(개발·CFG-001 기본)는 어떤 토큰도 pro로 보지 않는다.
  const verify = licenseKey ? createLicenseVerifier(licenseKey) : () => ({ rejected: 'signature' as const });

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

  const view = (r: PlanRecord): PlanDto => {
    const check = r.license ? verify(r.license) : undefined;
    const license = check && 'ok' in check ? check.ok : undefined;
    const tier = tierOf({ license, firstImageAt: r.firstImageAt, now: now() });
    return {
      tier,
      ...(tier === 'trial' && r.firstImageAt !== undefined ? { trialEndsAt: r.firstImageAt + TRIAL_MS } : {}),
      reportConsent: r.reportConsent,
    };
  };

  return {
    get: () => view(record()),
    consent: () => record().reportConsent,
    update(patch: PatchPlanDto): PlanDto {
      const r = record();
      if (patch.license !== undefined && 'rejected' in verify(patch.license))
        throw new HttpError(400, 'license token rejected', 'license.invalid');
      const next: PlanRecord = {
        ...r,
        ...(patch.license !== undefined ? { license: patch.license.trim() } : {}),
        ...(patch.reportConsent ? { reportConsent: patch.reportConsent } : {}),
      };
      store.plan.save(next);
      return view(next);
    },
  };
}
export type PlanService = ReturnType<typeof createPlanService>;
