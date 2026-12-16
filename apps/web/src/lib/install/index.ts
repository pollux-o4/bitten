// UI-002·UI-008 방장용 앱 설치 입구(Facade): core에 원격 조회(api.remote)를 주입한다.
import { api } from '../api';
import { createInstall } from './core';

export const {
  installStatus,
  guide,
  here,
  steps,
  install,
  run,
  copyText,
  startInstall,
  checkUpdate,
  updateChecking,
  updateNotice,
  update,
} = createInstall({
  fetchRemote: () => api.remote().catch(() => undefined),
});
