// UI-002 · UI-008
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
import { busyIn, createUpdateNotice } from './update-notice';
import { useUpdates } from './updates';

const CHECK_COPY = {
  latest: 'settings.install.checkLatest',
  offline: 'settings.install.checkOffline',
} as const;

export function createInstall(opts?: { fetchRemote?: () => Promise<RemoteDto | undefined>; role?: Role }) {
  const signals = useInstallSignals();
  const updates = useUpdates();
  const role = computed<Role>(() => opts?.role ?? signals.role.value);

  const installStatus = computed(() =>
    statusOf({ ...signals.env, update: Boolean(updates.waiting.value), prompt: Boolean(signals.prompt.value) }),
  );
  const guide = createGuide({
    auto: computed(() => worthGuiding(installStatus.value) && installSteps.value.at(-1)?.state !== 'done'),
    rest: usePersisted('bitten-install-guide', ''),
    onDismiss: () => notify({ message: t('settings.install.againNote') }),
  });
  const here = computed<Here>(() => ({ role: role.value, device: signals.device.value }));
  const update = updates.apply;
  /** 「업데이트 확인」: 결과를 알림 하나로. 서비스 워커가 없으면 화면을 새로 받는다. */
  async function checkUpdate() {
    const out = await updates.check();
    if (out === 'none') return location.reload();
    if (out !== 'found') notify({ message: t(CHECK_COPY[out]) }); // 찾으면 상단 알림과 설정 칸이 맡는다
  }
  const updateNotice = createUpdateNotice({
    ready: computed(() => Boolean(updates.waiting.value)),
    busy: () => busyIn(document),
  });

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
      remote.value = await opts.fetchRemote();
    } finally {
      checking.value = false;
    }
  }
  const foldRaw = usePersisted('bitten-install-fold', 'fold');
  const steps = {
    list: installSteps,
    progress: computed(() => ({
      done: installSteps.value.filter((s) => s.state === 'done').length,
      total: installSteps.value.length,
    })),
    folded: computed(() => foldRaw.value !== 'open'),
    fold(folded: boolean) {
      foldRaw.value = folded ? 'fold' : 'open';
    },
    checking,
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

  return {
    installStatus,
    guide,
    here,
    steps,
    install,
    run,
    copyText,
    startInstall,
    checkUpdate,
    updateChecking: updates.checking,
    updateNotice,
    update,
  };
}

export const guestInstall = createInstall({ role: 'remote' });
