// HOST-004 · HOST-006: 엔진 추가 칸의 값과 등록 요청. 일꾼 코드 붙여넣기도 여기서 칸을 채운다(화면은 그리기만).
import { type CreateEngineDto, type EngineRole, parseWorkerCode } from '@bitten/contracts';
import { normalizeEngineUrl } from './engine-prefs';

export interface EngineDraft {
  readonly role: EngineRole;
  readonly name: string;
  readonly url: string;
  /** RemoteWorker 토큰. 등록 요청에만 싣고 화면에 다시 보이지 않는다. */
  readonly token: string;
  readonly endsAt?: number | undefined;
}

export const emptyDraft = (init: Partial<EngineDraft> = {}): EngineDraft => ({
  role: 'main',
  name: '',
  url: '',
  token: '',
  ...init,
});

/** 일꾼 코드로 주소·토큰·세션 끝을 채우고 역할을 일꾼으로. 형식이 틀리면 undefined(칸은 그대로 둔다). */
export function fillFromCode(draft: EngineDraft, raw: string, defaultName: string): EngineDraft | undefined {
  const code = parseWorkerCode(raw);
  if (!code) return undefined;
  const name = draft.name.trim() || defaultName;
  return { ...draft, role: 'worker', name, url: code.url, token: code.token, endsAt: code.endsAt }; // 앞 코드의 세션 끝을 남기지 않는다
}

export type DraftProblem =
  | 'settings.engine.nameRequired'
  | 'settings.engine.urlInvalid'
  | 'settings.engine.tokenRequired';
export type DraftResult =
  | { readonly ok: true; readonly req: CreateEngineDto }
  | { readonly ok: false; readonly problem: DraftProblem };

/** 바른 칸만 요청으로. 토큰·세션 끝은 일꾼일 때만 싣는다(내 엔진에 남은 값이 새지 않게). */
export function draftRequest(draft: EngineDraft): DraftResult {
  const label = draft.name.trim();
  const url = normalizeEngineUrl(draft.url);
  const token = draft.token.trim();
  if (!label) return { ok: false, problem: 'settings.engine.nameRequired' };
  if (!url) return { ok: false, problem: 'settings.engine.urlInvalid' };
  if (draft.role !== 'worker') return { ok: true, req: { label, url } };
  if (!token) return { ok: false, problem: 'settings.engine.tokenRequired' };
  return {
    ok: true,
    req: { label, url, role: 'worker', token, ...(draft.endsAt === undefined ? {} : { endsAt: draft.endsAt }) },
  };
}
