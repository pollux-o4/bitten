// SHARE-003 참여자 쪽 GenPort: 세션(작업·엔진)과 이 기기에서 푼 봉인본(mineSource)을 방장 홈과 같은 모양으로.
import { type EngineDto, isActive, type JobDto, type MemberWorkflowDto, type RunDto } from '@bitten/contracts';
import { computed, type Ref, shallowRef, watch } from 'vue';
import { labelOf } from './engine-choice';
import { engineChoice, type GenPort } from './gen-port';
import { failText } from './member-job';
import { mineSource, photoPrompt, usePhotoList } from './photo-source';
import { memberApi } from './share-api';

export function memberGen(s: {
  jobs: Ref<JobDto[]>;
  engines: Ref<EngineDto[]>;
  room: Ref<string>;
  loaded: Ref<boolean>;
  workflows: Ref<MemberWorkflowDto[]>;
  runError: Ref<string>;
  run: (workflowId: string, req: RunDto) => Promise<void>;
}): GenPort {
  // 폴링마다 다시 풀지 않게: 그림이 있는 작업이 바뀔 때만 소스를 갈아 끼운다.
  const sealedKey = computed(() => s.jobs.value.flatMap((j) => j.assetIds).join());
  const source = shallowRef(mineSource([]));
  watch(sealedKey, () => (source.value = mineSource(s.jobs.value)), { immediate: true });
  const { items, srcs } = usePhotoList(source);
  const engines = computed(() => s.engines.value);
  return {
    role: 'member',
    loaded: computed(() => s.loaded.value),
    engines,
    ram: computed(() => undefined),
    jobs: computed(() => s.jobs.value),
    active: computed(() => s.jobs.value.filter(isActive)),
    pictures: computed(() =>
      items.value.flatMap((p) => {
        const src = srcs.value[p.id];
        if (!src) return [];
        const j = s.jobs.value.find((x) => x.assetIds.includes(p.id));
        return [
          {
            id: p.id,
            prompt: photoPrompt(p) ?? p.alt,
            src,
            thumb: src,
            ...(j?.width && j.height ? { ratio: j.width / j.height } : {}),
          },
        ];
      }),
    ),
    engineLabel: (id) => labelOf(s.engines.value, id),
    previewUrl: memberApi.previewUrl,
    failText: (j) => failText(j, s.room.value),
    // 공개 워크플로를 방장 커스텀과 같은 모양으로: 고정값은 host가 갖고 있어 values는 비운다.
    customs: computed(() =>
      s.workflows.value.map((w) => ({
        id: w.id,
        name: w.name,
        workflow: w.id,
        exposed: w.exposed,
        values: {},
        createdAt: 0,
      })),
    ),
    options: (id) => s.workflows.value.find((w) => w.id === id)?.options,
    // 판정은 host가(친구에게는 고정 글이 오지 않는다).
    overridden: (c) => !!s.workflows.value.find((w) => w.id === c.id)?.overridden,
    load: async () => undefined,
    run: s.run,
    pickable: engines,
    engine: engineChoice(engines),
    error: computed(() => s.runError.value),
  };
}
