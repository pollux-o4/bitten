// SHARE-003 참여자 쪽 GenPort: 세션(작업·엔진)과 이 기기에서 푼 봉인본(GalleryPort)을 방장 홈과 같은 모양으로.
import { type EngineDto, isActive, type JobDto, type MemberWorkflowDto, type RunDto } from '@bitten/contracts';
import { computed, type Ref } from 'vue';
import { labelOf } from './engine-choice';
import type { GalleryPort } from './gallery-port';
import { engineChoice, type GenPort } from './gen-port';
import { failText } from './member-job';
import { memberApi } from './share-api';

export function memberGen(s: {
  jobs: Ref<JobDto[]>;
  engines: Ref<EngineDto[]>;
  room: Ref<string>;
  loaded: Ref<boolean>;
  workflows: Ref<MemberWorkflowDto[]>;
  runError: Ref<string>;
  run: (workflowId: string, req: RunDto) => Promise<void>;
  /** 이 기기에서 푼 내 그림: 갤러리 포트가 정본(member-gallery). */
  gallery: GalleryPort;
}): GenPort {
  const engines = computed(() => s.engines.value);
  return {
    role: 'member',
    loaded: computed(() => s.loaded.value),
    engines,
    ram: computed(() => undefined),
    jobs: computed(() => s.jobs.value),
    active: computed(() => s.jobs.value.filter(isActive)),
    // 갤러리와 같은 풀이 결과 하나(GalleryPort)에서 홈 그림으로.
    pictures: computed(() =>
      s.gallery.photos.value.map((p) => ({
        id: p.id,
        prompt: p.prompt,
        src: s.gallery.src(p.id),
        thumb: s.gallery.thumb(p.id),
        ...(p.width && p.height ? { ratio: p.width / p.height } : {}),
      })),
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
    load: async () => undefined,
    run: s.run,
    // JOB-005 8: 받은 작업만 제자리 교체(전체 다시 받기 없이).
    cancel: async (job) => {
      const next = await memberApi.cancel(job);
      s.jobs.value = s.jobs.value.map((j) => (j.id === next.id ? next : j));
    },
    pickable: engines,
    engine: engineChoice(engines),
    error: computed(() => s.runError.value),
  };
}
