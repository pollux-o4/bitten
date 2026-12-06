import { createApp } from './app.ts';

// tailnet 노출은 `tailscale serve`가 맡는다. 데몬 자체는 루프백에만 바인딩한다.
// shortcut: 엔진 상태를 'down'으로 고정, ComfyUI 어댑터 연결은 goal-comfy-shell/m1에서 교체
const port = Number(process.env.BITTEN_PORT ?? 7860);
createApp({ engineState: () => 'down' }).listen(port, '127.0.0.1', () =>
  console.log(`bitten host http://127.0.0.1:${port}`),
);
