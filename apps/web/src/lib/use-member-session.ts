// SHARE-001 참여자 세션: 화면 갈래(member-session)에 host 호출·기억·폴링을 붙인다. 화면(MemberApp)은 그리기만.
import type { JobDto, MemberWorkflowDto } from '@bitten/contracts';
import { onMounted, onUnmounted, reactive, ref } from 'vue';
import { addPasskey, signInWithPasskey } from './member-passkey';
import { afterError, type MemberStep, startPhase } from './member-session';
import { inviteCode, joinedBefore, markJoined, memberApi } from './share-api';

const POLL_MS = 2_000;
const busyJob = (j: JobDto) => j.status === 'queued' || j.status === 'running';

export function useMemberSession(hash = location.hash) {
  const code = inviteCode(hash);
  const step = ref<MemberStep>({ phase: startPhase(hash, joinedBefore()) });
  const busy = ref(false);
  const name = ref('');
  const workflows = ref<MemberWorkflowDto[]>([]);
  /** 워크플로별 입력 값. 키는 host가 공개한 exposed 그대로. */
  const values = reactive<Record<string, Record<string, string>>>({});
  const jobs = ref<JobDto[]>([]);

  const fail = (err: unknown) => {
    const next = afterError(step.value.phase, err);
    if (next.forget) markJoined(false);
    step.value = next;
  };
  /** 바쁜 표시·실패 갈래를 한 곳에서: 모든 사용자 동작은 이 길로(Command). */
  async function act(task: () => Promise<void>): Promise<void> {
    busy.value = true;
    try {
      await task();
    } catch (err) {
      fail(err);
    } finally {
      busy.value = false;
    }
  }

  async function enter(): Promise<void> {
    const [me, list, mine] = await Promise.all([memberApi.me(), memberApi.workflows(), memberApi.jobs()]);
    name.value = me.name;
    workflows.value = list;
    for (const w of list) values[w.id] ??= Object.fromEntries(w.exposed.map((k) => [k, '']));
    jobs.value = mine;
    step.value = { phase: 'in' };
  }

  const join = (who: string) =>
    act(async () => {
      if (!code) return;
      await memberApi.join(code, who);
      markJoined(true);
      history.replaceState(null, '', location.pathname); // 1회용 코드를 주소에 남기지 않는다
      await enter();
    });
  /** SHARE-004: 기기 확인 창을 거치는 동작. 실패·취소는 화면을 그대로 두고 알리기만 한다(다시 초대받을 일이 아니다). */
  async function withDevice(task: () => Promise<void>): Promise<void> {
    busy.value = true;
    try {
      await task();
    } catch {
      step.value = { phase: step.value.phase, notice: 'error.share.passkeyFailed' };
    } finally {
      busy.value = false;
    }
  }
  /** 3: 새 기기에서 패스키로 들어가기. */
  const passkey = () =>
    withDevice(async () => {
      await signInWithPasskey();
      markJoined(true);
      await enter();
    });
  /** 1: 이 참여자에게 이 기기 패스키를 더한다. */
  const linked = ref(false);
  const link = () =>
    withDevice(async () => {
      await addPasskey();
      linked.value = true;
    });
  const make = (w: MemberWorkflowDto) =>
    act(async () => {
      step.value = { phase: 'in' };
      await memberApi.run({ workflowId: w.id, values: { ...values[w.id] } });
      jobs.value = await memberApi.jobs();
    });
  async function retry(): Promise<void> {
    if (code) step.value = { phase: 'invite' };
    else await act(enter);
  }

  let timer: ReturnType<typeof setInterval> | undefined;
  onMounted(() => {
    if (step.value.phase === 'loading') void act(enter);
    // 기다리는 그림이 있을 때만 묻는다(끝난 뒤엔 요청 없음).
    timer = setInterval(() => {
      if (step.value.phase === 'in' && jobs.value.some(busyJob))
        memberApi.jobs().then((list) => (jobs.value = list), fail);
    }, POLL_MS);
  });
  onUnmounted(() => clearInterval(timer));

  return { step, busy, name, workflows, values, jobs, join, make, retry, passkey, link, linked };
}
