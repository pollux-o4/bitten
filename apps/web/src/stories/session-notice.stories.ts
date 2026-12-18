import { encodeWorkerCode } from '@bitten/contracts';
import { t } from '@bitten/ui';
import SessionNotice from '../views/SessionNotice.vue';
import EngineForm from '../views/settings/EngineForm.vue';

// 검수용(App): Colab 일꾼(HOST-006) 등록 칸과 시간이 정해진 자원의 상단 알림(가장 먼저 끝나는 하나만).
const NOW = 1_800_000_000_000;
const MIN = 60_000;

export default {
  title: 'App/방장/홈/Colab 일꾼',
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'HOST-006' },
};

const notices = (list: Record<string, unknown>[]) => ({
  render: () => ({
    components: { SessionNotice },
    setup: () => ({ list }),
    template: '<div><SessionNotice v-for="(a, i) in list" :key="i" v-bind="a" /></div>',
  }),
});
const worker = (endsAt: number) => ({ id: 'w', label: 'Colab T4', role: 'worker', endsAt, state: 'up', queue: 0 });

export const HostNotice = {
  name: '알림 · 호스트 세션 곧 끝남·끝남',
  ...notices([
    { session: { kind: 'colab', endsAt: NOW + 10 * MIN }, engines: [], now: NOW },
    { session: { kind: 'colab', endsAt: NOW - 1_000 }, engines: [], now: NOW },
  ]),
};
export const WorkerNotice = {
  name: '알림 · 일꾼 곧 꺼짐·꺼짐',
  ...notices([
    { engines: [worker(NOW + 8 * MIN)], now: NOW },
    { engines: [worker(NOW - 1_000)], now: NOW },
  ]),
};

const CODE = encodeWorkerCode({ url: 'https://quiet-river-1234.trycloudflare.com', token: 'rw-demo', endsAt: NOW });
const forms = (list: Record<string, unknown>[]) => ({
  render: () => ({
    components: { EngineForm },
    setup: () => ({
      list: list.map((a) => ({ title: t('settings.engine.connectByUrl'), submit: t('settings.action.connect'), ...a })),
    }),
    template:
      '<div style="display:grid;gap:24px;max-width:520px"><EngineForm v-for="(a, i) in list" :key="i" v-bind="a" /></div>',
  }),
});
export const FormMain = { name: '추가 칸 · 내 엔진', ...forms([{}]) };
export const FormWorker = { name: '추가 칸 · 일꾼 코드 채움', ...forms([{ code: CODE }]) };
export const FormProblems = {
  name: '추가 칸 · 코드 오류·연결 실패',
  ...forms([{ code: CODE.slice(0, 14) }, { code: CODE, error: t('error.engine.unreachable') }]),
};
