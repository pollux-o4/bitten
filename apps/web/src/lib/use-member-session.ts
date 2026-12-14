// SHARE-001 참여자 세션: 화면 갈래(member-session)에 host 호출·기억·폴링을 붙인다. 화면(MemberApp)은 그리기만.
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
import { accountBody, type LeaveChoice, leaveWithPassword, signInWithPassword } from './member-account';
import { deviceKey } from './member-keys';
import { addPasskey, signInWithPasskey } from './member-passkey';
import { afterError, inlineRunError, type MemberStep, startPhase } from './member-session';
import { inviteCode, inviteCodeFrom, joinedBefore, markJoined, memberApi, roomName, WELCOME_HASH } from './share-api';

const POLL_MS = 2_000;

export function useMemberSession(hash = location.hash) {
  let code = inviteCode(hash);
  const step = ref<MemberStep>({ phase: startPhase(hash, joinedBefore()) });
  const busy = ref(false);
  const name = ref('');
  /** 방장이 정한 방 이름(SSoT). 들어오기 전엔 매니페스트, 들어온 뒤엔 me.room. */
  const room = ref('');
  const workflows = ref<MemberWorkflowDto[]>([]);
  const jobs = ref<JobDto[]>([]);
  /** HOST-001 · SHARE-008: 쓸 수 있는 엔진(고르기는 GenPort가 방장과 같은 규칙으로). */
  const engines = ref<EngineDto[]>([]);
  const setEngines = (list: EngineDto[]) => {
    engines.value = list;
  };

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
  /** SHARE-001 4a: 로그인 화면에서 처음 온 사람의 길로 돌아간다. */
  const toWelcome = () => {
    history.replaceState(null, '', WELCOME_HASH);
    step.value = { phase: 'welcome' };
  };
  /** 4a: 붙여넣은 초대 링크로 계정 만들기. 코드를 못 찾으면 false(화면이 그 자리에 알린다). */
  const usePasted = (text: string): boolean => {
    const found = inviteCodeFrom(text);
    if (!found) return false;
    code = found;
    step.value = { phase: 'invite' };
    return true;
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
  /** 만들기 자리의 오류 한 줄(입력·워크플로 문제). 화면 전체를 오프라인으로 바꾸지 않는다. */
  const runError = ref('');
  /** 홈 CustomRun(방장과 같은 칸)이 부르는 실행: 값·개수·엔진 모두 그 칸이 정한다. */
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
      // 기다리는 그림이 있을 때만 작업을, 엔진 상태(대기열·VRAM)는 늘 본다(방장 홈과 같은 주기).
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
    usePasted,
    signout,
    leave,
    runWith,
    runError,
    retry,
    passkey,
    link,
  };
}
