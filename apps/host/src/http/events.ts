// JOB-002: 작업 목록·자산 변경을 SSE로 보낸다. 연결 즉시 jobs를 한 번, 이후 바뀔 때마다.
import type { ServerResponse } from 'node:http';
import type { AssetService } from '../assets.ts';
import { jobsFor } from '../jobs/view.ts';
import type { Store } from '../store.ts';

const PING_MS = 25_000;

/** 한 틱 안의 여러 알림을 한 번으로 묶는다(다음 setImmediate에 한 번). */
function coalesce(fn: () => void): () => void {
  let pending = false;
  return () => {
    if (pending) return;
    pending = true;
    setImmediate(() => {
      pending = false;
      fn();
    });
  };
}

export function streamEvents(store: Store, assets: AssetService, res: ServerResponse): void {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
  const send = () =>
    res.write(`event: jobs\ndata: ${JSON.stringify(jobsFor(store.listJobs(), { kind: 'owner' }))}\n\n`);
  const off = store.subscribe(coalesce(send));
  const offAssets = assets.subscribe(coalesce(() => res.write('event: assets\ndata: \n\n')));
  // 프록시가 유휴 연결을 끊지 않도록 주석 줄로 깨운다.
  const ping = setInterval(() => res.write(': ping\n\n'), PING_MS);
  res.on('close', () => {
    off();
    offAssets();
    clearInterval(ping);
  });
  send();
}
