// SHARE-018: 연결된 방·공개 워크플로 상태와 위임 실행(방 전환 없음).
import type { JobDto, LinkDto, LinkOwnerRunDto, LinkWorkflowDto } from '@bitten/contracts';
import { reactive } from 'vue';
import { linkApi } from '../link-api';
import { mergeById } from '../merge';
import { state } from './state';

export interface LinkedWorkflow extends LinkWorkflowDto {
  linkId: string;
  linkName: string;
}

export const linkState = reactive({
  links: [] as LinkDto[],
  workflows: [] as LinkedWorkflow[],
});

let loaded: Promise<void> | undefined;
/** 화면마다 상대 방에 서명 호출을 다시 하지 않음: 첫 호출 하나를 공유, 연결 설정이 바뀌면 force. */
export function loadLinkedWorkflows(force = false): Promise<void> {
  if (!loaded || force) loaded = fetchLinked();
  return loaded;
}

async function fetchLinked(): Promise<void> {
  const links = await linkApi.list().catch(() => [] as LinkDto[]);
  linkState.links = links;
  const active = links.filter((l) => l.status === 'active');
  const groups = await Promise.all(
    active.map((l) =>
      linkApi
        .workflows(l.id)
        .then((list) => list.map((w) => ({ ...w, linkId: l.id, linkName: l.name })))
        .catch(() => [] as LinkedWorkflow[]),
    ),
  );
  linkState.workflows = groups.flat();
}

export async function runLinkedWorkflow(linkId: string, dto: LinkOwnerRunDto): Promise<JobDto[]> {
  const added = await linkApi.run(linkId, dto);
  state.jobs = mergeById(added, state.jobs);
  return added;
}
