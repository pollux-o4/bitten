// NOTI-002: 알림 켜기·끄기·묻기의 한 곳. 화면은 이 상태만 그리고, 기기·host는 포트(push.ts)로 바꿔 끼운다.
import { NOTIFY_DEFAULT_KINDS, NOTIFY_KINDS, type NotifyKind } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { ref } from 'vue';
import {
  type AskAnswer,
  type AskEntry,
  type AskLog,
  answered,
  type NotifyState,
  parseLog,
  shouldAsk,
  stateOf,
} from './permission';
import { type PushApi, type PushDevice, subscriptionOf } from './push';

export type { AskEntry, NotifyState } from './permission';

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;
const LOG_KEY = 'bitten-notify-ask';
const KINDS_KEY = 'bitten-notify-kinds';
const SUB_KEY = 'bitten-notify-sub';

export interface NotifyDeps {
  device: PushDevice;
  api: PushApi;
  storage: Storage;
  now: () => number;
}

const readKinds = (raw: string | null): NotifyKind[] => {
  if (raw === null) return [...NOTIFY_DEFAULT_KINDS];
  const set = new Set(raw.split(','));
  return NOTIFY_KINDS.filter((k) => set.has(k));
};

export function createNotify(d: NotifyDeps) {
  const state = ref<NotifyState>('off');
  const kinds = ref<NotifyKind[]>(readKinds(d.storage.getItem(KINDS_KEY)));
  const prompt = ref<AskEntry>();
  const busy = ref(false);
  const error = ref('');
  const log = (): AskLog => parseLog(d.storage.getItem(LOG_KEY));
  const remember = (entry: AskEntry, a: AskAnswer) =>
    d.storage.setItem(LOG_KEY, JSON.stringify(answered(log(), entry, a, d.now())));

  async function refresh(): Promise<NotifyState> {
    const subscribed = !!d.storage.getItem(SUB_KEY) && (await d.device.hasSubscription());
    state.value = stateOf(await d.device.env(subscribed));
    return state.value;
  }

  /** 같은 endpoint면 host가 덮어쓴다: 켜기·종류 바꾸기·다시 맞추기가 모두 이 한 번. */
  async function register(key?: string): Promise<void> {
    const sub = await d.device.subscribe(key ?? (await d.api.key()).key);
    const saved = await d.api.save(subscriptionOf(sub, kinds.value));
    d.storage.setItem(SUB_KEY, saved.id);
  }

  async function enable(): Promise<void> {
    busy.value = true;
    error.value = '';
    try {
      // 첫 await가 권한 창이어야 손짓(사용자 활성화)이 이어진다.
      if ((await d.device.request()) !== 'granted') return void (await refresh());
      await register();
      state.value = 'on';
    } catch {
      error.value = t('notify.error.enable');
      await refresh();
    } finally {
      busy.value = false;
    }
  }

  async function disable(): Promise<void> {
    busy.value = true;
    const id = d.storage.getItem(SUB_KEY);
    d.storage.removeItem(SUB_KEY);
    try {
      if (id) await d.api.remove(id).catch(() => undefined);
      await d.device.unsubscribe();
    } finally {
      busy.value = false;
      await refresh();
    }
  }

  return {
    state,
    kinds,
    prompt,
    busy,
    error,
    refresh,
    enable,
    disable,
    async ask(entry: AskEntry): Promise<boolean> {
      if (prompt.value) return false;
      const now = await refresh();
      if (!shouldAsk(entry, now, log(), d.now())) return false;
      prompt.value = entry;
      return true;
    },
    /** 질문 카드의 「알림 받기」: 손짓 안에서 바로 권한 창으로. */
    accept(): Promise<void> {
      const entry = prompt.value;
      prompt.value = undefined;
      if (entry) remember(entry, 'yes');
      return enable();
    },
    later(): void {
      if (prompt.value) remember(prompt.value, 'later');
      prompt.value = undefined;
    },
    async setKind(kind: NotifyKind, on: boolean): Promise<void> {
      const set = new Set(kinds.value);
      if (on) set.add(kind);
      else set.delete(kind);
      kinds.value = NOTIFY_KINDS.filter((k) => set.has(k));
      d.storage.setItem(KINDS_KEY, kinds.value.join(','));
      if (state.value === 'on') await register().catch(() => (error.value = t('notify.error.enable')));
    },
    /** 앱을 열 때: 켜져 있으면 host와 다시 맞춘다(host DB를 새로 만든 경우 등). */
    async resync(): Promise<void> {
      if ((await refresh()) === 'on') await register().catch(() => undefined);
    },
  };
}

export type Notify = ReturnType<typeof createNotify>;
