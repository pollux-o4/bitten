// 브라우저의 설치 신호를 반응형 값으로 옮긴다(Adapter). 정책은 모른다.
import { reactive, ref, shallowRef } from 'vue';
import { usePersisted } from '../persisted';

type InstallPrompt = Event & { prompt(): Promise<unknown>; userChoice: Promise<{ outcome: string }> };

/** iPadOS는 Mac으로 알린다: 터치되는 Mac은 iPad다. */
export const isIos = (n: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>) =>
  /iPhone|iPad|iPod/.test(n.userAgent) || (/Macintosh/.test(n.userAgent) && n.maxTouchPoints > 1);

export type Device = 'phone' | 'desktop';
/** 폭이 아니라 손가락이 주 입력인지로 가른다: 가로로 든 휴대폰도 휴대폰이다. */
const deviceOf = (): Device => (matchMedia('(hover: none) and (pointer: coarse)').matches ? 'phone' : 'desktop');
const LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|.+\.localhost)$/;
/** 다른 기기에서도 열고 설치할 수 있는 주소인가. */
export const isShareable = (l: Pick<Location, 'protocol' | 'hostname'>) =>
  l.protocol === 'https:' && !LOCAL.test(l.hostname);

const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

export function useInstallSignals() {
  /** 설치를 마친 기기를 기억한다: 브라우저 탭으로 다시 와도 권하지 않는다. */
  const done = usePersisted('bitten-installed', '');
  const env = reactive({ installed: false, secure: true, ios: false });
  const device = ref<Device>('desktop');
  const shareable = ref(false);
  /** 설치 창을 지원하는 브라우저(Chromium 계열). */
  const capable = ref(false);
  const prompt = shallowRef<InstallPrompt>();

  const setInstalled = (on: boolean) => {
    env.installed = on;
    done.value = on ? 'yes' : '';
  };
  return {
    env,
    capable,
    prompt,
    device,
    shareable,
    start(onInstalled: () => void) {
      env.secure = window.isSecureContext;
      env.ios = isIos(navigator);
      device.value = deviceOf();
      shareable.value = isShareable(location);
      capable.value = 'onbeforeinstallprompt' in window;
      setInstalled(isStandalone() || done.value === 'yes');
      addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        setInstalled(false); // 이 신호는 설치돼 있지 않을 때만 온다(지운 뒤 다시 온 경우).
        prompt.value = e as InstallPrompt;
      });
      addEventListener('appinstalled', () => {
        setInstalled(true);
        onInstalled();
      });
    },
    async ask() {
      const e = prompt.value;
      if (!e) return;
      prompt.value = undefined; // 설치 창은 신호 하나로 한 번만 열 수 있다
      await e.prompt();
      if ((await e.userChoice).outcome === 'accepted') setInstalled(true);
    },
  };
}
