// UI-002 앱 설치의 입구(Facade): 신호(browser·updates) → 상태(status) → 안내(guide)를 잇는다.
import { t } from '@bitten/ui';
import { computed } from 'vue';
import { usePersisted } from '../persisted';
import { notify } from '../toast';
import { useInstallSignals } from './browser';
import { createGuide } from './guide';
import { statusOf } from './status';
import { useUpdates } from './updates';

const signals = useInstallSignals();
const updates = useUpdates();

export const installStatus = computed(() =>
  statusOf({ ...signals.env, update: Boolean(updates.waiting.value), prompt: Boolean(signals.prompt.value) }),
);
export const guide = createGuide({
  auto: computed(() => signals.capable.value && ['ready', 'manual'].includes(installStatus.value)),
  rest: usePersisted('bitten-install-guide', ''),
  onDismiss: () => notify({ message: t('settings.install.againNote') }),
});
export const update = updates.apply;

export function install() {
  guide.close();
  return signals.ask();
}
export function startInstall() {
  signals.start(guide.close);
  void updates.start();
}
