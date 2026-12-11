// 할 일 이름 → 버튼 글(SSoT): 알림·설정 칸이 같은 글을 쓴다.
import type { InstallAct } from './status';

export const ACT_LABEL = {
  install: 'settings.install.action',
  update: 'settings.install.update',
  steps: 'settings.install.guide',
} as const satisfies Record<InstallAct, string>;
