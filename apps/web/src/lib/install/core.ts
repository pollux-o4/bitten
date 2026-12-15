// UI-002·UI-008 앱 설치의 입구(Facade): 신호(browser·updates) → 상태(status) → 알림(guide)·단계(steps)를 잇는다.
import type { RemoteDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { computed, ref, shallowRef } from 'vue';
import { backTo, drillInto } from '../nav';
import { usePersisted } from '../persisted';
import { notify } from '../toast';
import { type Here, type Role, useInstallSignals } from './browser';
import { createGuide } from './guide';
import { type InstallAct, statusOf, worthGuiding } from './status';
import { type StepId, stepsFor } from './steps';
import { useUpdates } from './updates';

export function createInstall(opts?: { fetchRemote?: () => Promise<RemoteDto | undefined>; role?: Role }) {
  const signals = useInstallSignals();
  const updates = useUpdates();
  const role = computed<Role>(() => opts?.role ?? signals.role.value);

  const installStatus = computed(() =>
    statusOf({ ...signals.env, update: Boolean(updates.waiting.value), prompt: Boolean(signals.prompt.value) }),
  );
  const guide = createGuide({
    // 단계를 끝까지 마친 기기에는 다시 띄우지 않는다(마지막 단계가 끝남 = 할 일 없음).
    auto: computed(() => worthGuiding(installStatus.value) && installSteps.value.at(-1)?.state !== 'done'),
    rest: usePersisted('bitten-install-guide', ''),
    onDismiss: () => notify({ message: t('settings.install.againNote') }),
  });
  /** 이 기기(역할·배치). */
  const here = computed<Here>(() => ({ role: role.value, device: signals.device.value }));
  const update = updates.apply;

  // UI-008 단계 안내: 사람이 끝낸 단계(기기에 저장) + host가 아는 이 PC 상태.
  const confirmedRaw = usePersisted('bitten-install-steps', '');
  const confirmed = computed(() => new Set(confirmedRaw.value.split(',').filter(Boolean) as StepId[]));
  const remote = shallowRef<RemoteDto>();
  const checking = ref(false);
  const port = () => location.port || (location.protocol === 'https:' ? '443' : '80');
  const installSteps = computed(() =>
    stepsFor(
      {
        role: role.value,
        status: installStatus.value,
        onTailnet: signals.shareable.value,
        port: port(),
        ...(remote.value ? { remote: remote.value } : {}),
      },
      confirmed.value,
    ),
  );
  async function recheck() {
    if (!opts?.fetchRemote) return;
    checking.value = true;
    try {
      remote.value = await opts.fetchRemote(); // 답이 없으면 사람 확인으로 대신한다
    } finally {
      checking.value = false;
    }
  }
  const foldRaw = usePersisted('bitten-install-fold', 'fold');
  const steps = {
    list: installSteps,
    /** 끝난 단계 수 / 전체. */
    progress: computed(() => ({
      done: installSteps.value.filter((s) => s.state === 'done').length,
      total: installSteps.value.length,
    })),
    /** 설정의 앱 설치 칸을 접어 둘지(모두 끝났을 때만 쓰임). 기본은 접힘. */
    folded: computed(() => foldRaw.value !== 'open'),
    fold(folded: boolean) {
      foldRaw.value = folded ? 'fold' : 'open';
    },
    checking,
    /** 전용 화면으로 들어간다(설정 아래 단계). 화면이 열리면 recheck한다. */
    show() {
      guide.close();
      drillInto('install');
    },
    back: () => backTo('settings'),
    recheck,
    confirm(id: StepId) {
      confirmedRaw.value = [...new Set([...confirmed.value, id])].join(',');
    },
  };

  function install() {
    guide.close();
    return signals.ask();
  }
  /** 할 일 이름 → 실행(Command 표): 화면은 이름만 내보낸다. */
  const ACTS: Record<InstallAct, () => unknown> = { install, update: () => update(), steps: () => steps.show() };
  const run = (act: InstallAct) => void ACTS[act]();
  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      notify({ message: t('settings.install.copied') });
    } catch {
      notify({ message: t('settings.install.copyFailed') });
    }
  }
  let started = false;
  function startInstall() {
    if (started) return;
    started = true;
    signals.start(guide.close);
    void updates.start();
  }

  return { installStatus, guide, here, steps, install, run, copyText, startInstall };
}

export const guestInstall = createInstall({ role: 'remote' });
