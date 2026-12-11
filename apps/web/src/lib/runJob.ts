import type { JobDto } from '@bitten/contracts';
import { computed, type Ref, ref, watch } from 'vue';

const LIVE = new Set<JobDto['status']>(['queued', 'running']);

/** 이 워크플로에서 지금 보일 작업: 도는 것 → 기다리는 것 중 먼저 넣은 것 → 이 화면에서 지켜본 마지막 작업의 결과. O(n). */
export function jobToShow(jobs: readonly JobDto[], workflow: string, seen: string): JobDto | undefined {
  const mine = jobs.filter((j) => j.workflow === workflow && !j.custom);
  const queued = mine.filter((j) => j.status === 'queued');
  return (
    mine.find((j) => j.status === 'running') ??
    queued.reduce<JobDto | undefined>((a, b) => (a && a.createdAt <= b.createdAt ? a : b), undefined) ??
    mine.find((j) => j.id === seen && j.status !== 'canceled')
  );
}

/** WF-002 실행 상태: 화면을 새로 열어도 도는 작업이 보이고, 지켜본 작업만 끝난 결과를 남긴다(지난 결과는 갤러리에 있다). */
export function useRunJob(jobs: () => readonly JobDto[], workflow: Ref<string>) {
  const seen = ref('');
  const job = computed(() => jobToShow(jobs(), workflow.value, seen.value));
  watch(
    job,
    (j) => {
      if (j && LIVE.has(j.status)) seen.value = j.id;
    },
    { immediate: true },
  );
  /** 막 넣은 작업을 지켜본다(첫 소식이 오기 전에 끝나도 결과가 보인다). */
  const follow = (added: readonly JobDto[] | undefined) => {
    if (added?.[0]) seen.value = added[0].id;
  };
  return { job, follow };
}
