// WF-002: 엔진별 모델 연결 표의 읽기·쓰기(정본은 store.modelLinks). 판정·치환 규칙은 domain/model-link.
import type { ModelLinks } from '@bitten/domain';
import type { Store } from './store.ts';

export const linksOf = (store: Pick<Store, 'modelLinks'>, engineId: string): ModelLinks =>
  store.modelLinks.get(engineId)?.links ?? {};

/** 원본 이름을 내 파일에 잇는다. file=null이면 연결을 뗀다. 원본과 같은 이름은 연결할 필요가 없어 뗀 것으로 친다. */
export function setLink(store: Pick<Store, 'modelLinks'>, engineId: string, name: string, file: string | null): void {
  const { [name]: _, ...rest } = linksOf(store, engineId);
  const links = file === null || file === name ? rest : { ...rest, [name]: file };
  store.modelLinks.save({ id: engineId, createdAt: Date.now(), links });
}
