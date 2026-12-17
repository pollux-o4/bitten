// SHARE-001
import {
  type EngineDto,
  isActive,
  type JobDto,
  type MemberRunDto,
  type MemberWorkflowDto,
  newRecoveryPassword,
  type RunDto,
} from '@bitten/contracts';
import { onMounted, onUnmounted, ref } from 'vue';
import { forgetKept } from './kept-bytes';
import { accountBody, type LeaveChoice, leaveWithPassword, signInWithPassword } from './member-account';
import { deviceKey } from './member-keys';
import { addPasskey, signInWithPasskey } from './member-passkey';
import { afterError, inlineRunError, type MemberStep, startPhase } from './member-session';
import { inviteCode, joinedBefore, markJoined, memberApi, roomName, WELCOME_HASH } from './share-api';

const POLL_MS = 2_000;

export function useMemberSession(hash = location.hash) {
  let code = inviteCode(hash);
  const step = ref<MemberStep>({ phase: startPhase(hash, joinedBefore()) });
  const busy = ref(false);
  const name = ref('');
  const room = ref('');
  const workflows = ref<MemberWorkflowDto[]>([]);
  const jobs = ref<JobDto[]>([]);
  const engines = ref<EngineDto[]>([]);
  const setEngines = (list: EngineDto[]) => {
    engines.value = list;
  };

  const fail = (err: unknown) => {
    const next = afterError(step.value.phase, err);
    if (next.forget) markJoined(false);
    step.value = next;
  };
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
    const [me, list, mine, eng] = await Promise.all([
      memberApi.me(),
      memberApi.workflows(),
      memberApi.jobs(),
      memberApi.engines(),
    ]);
    setEngines(eng);
    name.value = me.name;
    room.value = me.room;
    workflows.value = list;
    jobs.value = mine;
    step.value = { phase: 'in' };
  }

  const recovery = newRecoveryPassword();
  const signedIn = async () => {
    markJoined(true);
    await enter();
  };
  const join = (who: string, password: string) =>
    act(async () => {
      if (!code) return;
      await memberApi.join(code, who, await accountBody(password, recovery));
      history.replaceState(null, '', location.pathname); // 1회용 코드를 주소에 남기지 않음
      await signedIn();
    });
  const signin = (who: string, password: string) =>
    act(async () => {
      await signInWithPassword(who, password);
      await signedIn();
    });
  const toSignin = () => {
    step.value = { phase: 'signin' };
  };
  const toWelcome = () => {
    history.replaceState(null, '', WELCOME_HASH);
    step.value = { phase: 'welcome' };
  };
  const acceptInvite = (found: string) => {
    code = found;
    step.value = { phase: 'invite' };
  };
  const signout = () =>
    act(async () => {
      await memberApi.signout();
      await Promise.all([deviceKey.forget(), forgetKept()]);
      markJoined(false);
      step.value = { phase: 'signin' };
    });
  const leave = (password: string, choice: LeaveChoice) =>
    act(async () => {
      await leaveWithPassword(name.value, password, choice);
      await Promise.all([deviceKey.forget(), forgetKept()]);
      markJoined(false);
      step.value = { phase: 'expired', notice: 'share.leave.done' };
    });
  // SHARE-004: 기기 확인 실패·취소는 화면을 유지하고 알림만 표시.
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
  const passkey = () =>
    withDevice(async () => {
      await signInWithPasskey();
      await signedIn();
    });
  const linked = ref(false);
  const link = () =>
    withDevice(async () => {
      await addPasskey();
      linked.value = true;
    });
  const runError = ref('');
  const runWith = (workflowId: string, req: RunDto) =>
    act(async () => {
      step.value = { phase: 'in' };
      runError.value = '';
      try {
        await memberApi.run({
          workflowId,
          values: req.values as MemberRunDto['values'],
          ...(req.count ? { count: req.count } : {}),
          ...(req.engine ? { engine: req.engine } : {}),
        });
      } catch (err) {
        const inline = inlineRunError(err);
        if (inline === undefined) throw err;
        runError.value = inline;
        return;
      }
      jobs.value = await memberApi.jobs();
    });
  async function retry(): Promise<void> {
    if (code) step.value = { phase: 'invite' };
    else await act(enter);
  }

  let timer: ReturnType<typeof setInterval> | undefined;
  onMounted(() => {
    roomName().then(
      (r) => (room.value ||= r),
      () => undefined,
    );
    if (step.value.phase === 'loading') void act(enter);
    timer = setInterval(() => {
      if (step.value.phase !== 'in') return;
      // 기다리는 그림이 있을 때만 작업 폴링, 엔진 상태는 상시 폴링.
      if (jobs.value.some(isActive)) memberApi.jobs().then((list) => (jobs.value = list), fail);
      memberApi.engines().then(setEngines, () => undefined);
    }, POLL_MS);
  });
  onUnmounted(() => clearInterval(timer));

  return {
    step,
    busy,
    name,
    room,
    workflows,
    jobs,
    engines,
    linked,
    recovery,
    join,
    signin,
    toSignin,
    toWelcome,
    acceptInvite,
    signout,
    leave,
    runWith,
    runError,
    retry,
    passkey,
    link,
  };
}
