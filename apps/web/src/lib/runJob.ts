import { isActive, type JobDto } from '@bitten/contracts';
import { computed, ref, watch } from 'vue';
import { useBusy } from './busy';
import { useBitten } from './store';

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

/**
 * WF-002 워크플로 한 번 실행: 넣기 → 지켜보기 → 결과. 화면을 새로 열어도 도는 작업이 보이고,
 * 지켜본 작업만 끝난 결과를 남긴다(지난 결과는 갤러리에 있다).
 */
export function useWorkflowRun(workflow: () => { id: string; engine: string }, values: () => Record<string, unknown>) {
  const bitten = useBitten();
  const busy = useBusy<'run'>();
  const seen = ref('');
  const job = computed(() => jobToShow(bitten.state.jobs, workflow().id, seen.value));
  watch(
    job,
    (j) => {
      if (j && isActive(j)) seen.value = j.id;
    },
    { immediate: true },
  );
  return {
    job,
    running: computed(() => busy.is('run')),
    engine: computed(() => bitten.engineLabel(workflow().engine)),
    cancel: bitten.cancel,
    run: () =>
      busy.during('run', async () => {
        const added = await bitten.runWorkflow(workflow().id, { values: values() });
        // 첫 소식이 오기 전에 끝나도 결과가 보이도록 막 넣은 작업을 지켜본다.
        if (added?.[0]) seen.value = added[0].id;
      }),
  };
}
