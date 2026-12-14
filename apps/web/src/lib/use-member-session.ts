// SHARE-001 참여자 세션: 화면 갈래(member-session)에 host 호출·기억·폴링을 붙인다. 화면(MemberApp)은 그리기만.
import { type JobDto, type MemberWorkflowDto, newRecoveryPassword } from '@bitten/contracts';
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
import { accountBody, type LeaveChoice, leaveWithPassword, signInWithPassword } from './member-account';
import { deviceKey } from './member-keys';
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
  /** 이 화면에서 방금 만든 것: 홈이 그 자리에서 진행·완료를 보여 준다(누른 뒤 아무 일 없는 화면 금지). */
  const latestId = ref<string>();
  const latest = computed(() => jobs.value.find((j) => j.id === latestId.value));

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

  /** SHARE-005 2: 기기가 만든 복구 비밀번호. 만들기 화면이 한 번 보여 준다. */
  const recovery = newRecoveryPassword();
  const signedIn = async () => {
    markJoined(true);
    await enter();
  };
  /** SHARE-005 1~3: 초대 코드 + 닉네임·비밀번호 계정. */
  const join = (who: string, password: string) =>
    act(async () => {
      if (!code) return;
      await memberApi.join(code, who, await accountBody(password, recovery));
      history.replaceState(null, '', location.pathname); // 1회용 코드를 주소에 남기지 않는다
      await signedIn();
    });
  /** SHARE-005 7: 다른 기기에서 닉네임·비밀번호로. */
  const signin = (who: string, password: string) =>
    act(async () => {
      await signInWithPassword(who, password);
      await signedIn();
    });
  const toSignin = () => {
    step.value = { phase: 'signin' };
  };
  /** 이 기기 세션만 끝낸다(다른 기기는 그대로). */
  const signout = () =>
    act(async () => {
      await memberApi.signout();
      await deviceKey.forget();
      markJoined(false);
      step.value = { phase: 'signin' };
    });
  /** SHARE-007: 나가면 이 기기의 기억도 지운다. 틀린 비밀번호는 화면을 그대로 두고 알린다(afterError). */
  const leave = (password: string, choice: LeaveChoice) =>
    act(async () => {
      await leaveWithPassword(name.value, password, choice);
      markJoined(false);
      step.value = { phase: 'expired', notice: 'share.leave.done' };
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
      await signedIn();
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
      const before = new Set(jobs.value.map((j) => j.id));
      await memberApi.run({ workflowId: w.id, values: { ...values[w.id] } });
      jobs.value = await memberApi.jobs();
      latestId.value = jobs.value.find((j) => !before.has(j.id))?.id;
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

  return {
    step,
    busy,
    name,
    workflows,
    values,
    jobs,
    latest,
    linked,
    recovery,
    join,
    signin,
    toSignin,
    signout,
    leave,
    make,
    retry,
    passkey,
    link,
  };
}
