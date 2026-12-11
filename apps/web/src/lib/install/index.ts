// UI-002 앱 설치의 입구(Facade): 신호(browser·updates) → 상태(status) → 안내(guide)를 잇는다.
import { t } from '@bitten/ui';
import { computed } from 'vue';
import { usePersisted } from '../persisted';
import { notify } from '../toast';
import { useInstallSignals } from './browser';
import { createGuide } from './guide';
import { statusOf, worthGuiding } from './status';
import { useUpdates } from './updates';

const signals = useInstallSignals();
const updates = useUpdates();

export const installStatus = computed(() =>
  statusOf({ ...signals.env, update: Boolean(updates.waiting.value), prompt: Boolean(signals.prompt.value) }),
);
export const guide = createGuide({
  auto: computed(() => signals.capable.value && worthGuiding(installStatus.value, signals.device.value)),
  rest: usePersisted('bitten-install-guide', ''),
  onDismiss: () => notify({ message: t('settings.install.againNote') }),
});
export const { device, shareable } = signals;
export const update = updates.apply;

export function install() {
  guide.close();
  return signals.ask();
}
/** 휴대폰에서 열 주소를 복사한다. */
export async function copyAddress() {
  try {
    await navigator.clipboard.writeText(location.origin);
    notify({ message: t('settings.install.copied') });
  } catch {
    notify({ message: t('settings.install.copyFailed') });
  }
}
export function startInstall() {
  signals.start(guide.close);
  void updates.start();
}
