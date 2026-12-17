import { API } from '@bitten/contracts';
import App from '../App.vue';
import { scenario } from './scenario';

const ENGINE = 'engine';

function wrapInstallFetch() {
  let polls = 0;
  const orig = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
    if (url.endsWith(API.engineInstallPlan)) {
      return new Response(
        JSON.stringify({
          gpu: { vendor: 'nvidia', vramGiB: 12, route: 'win-nvidia-portable' }, // cfg-001-ok
          source: { url: 'https://example.invalid/comfy.zip', sha256: 'abc', bytes: 1000, license: 'GPL-3.0' },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (url.endsWith(API.engineInstalls) && init?.method === 'POST') {
      polls = 0;
      return new Response(JSON.stringify({ state: 'running', step: 'download' }), {
        status: 202,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (url.endsWith(API.engineInstalls)) {
      polls += 1;
      const body =
        polls < 2 ? { state: 'running', step: 'verify' } : { state: 'done', step: 'done', result: { ok: true } };
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return orig(input, init);
  }) as typeof fetch;
}

// 검수용(App): 입문자가 처음 보는 연결 화면(HOST-004). 엔진 수 0·찾음·1대와 홈 안내.
export default {
  title: 'App/방장/홈/엔진 연결',
  tags: ['review'],
  parameters: { layout: 'fullscreen', spec: 'HOST-004' },
  render: () => ({ components: { App }, template: '<App />' }),
};
export const Home = { name: '홈 · 엔진 없음', loaders: [scenario('engines-none', 'home')] };
export const None = { name: '설정 · 엔진 없음', loaders: [scenario('engines-none', 'settings', ENGINE)] };
export const AutoInstall = {
  name: '설정 · 엔진 없음 → 자동 설치',
  loaders: [
    async () => {
      await scenario('engines-none', 'settings', ENGINE)();
      wrapInstallFetch();
      return {};
    },
  ],
};
export const Found = { name: '설정 · 이 PC에서 찾음', loaders: [scenario('engines-found', 'settings', ENGINE)] };
export const One = { name: '설정 · 엔진 1대', loaders: [scenario('engines-one', 'settings', ENGINE)] };
