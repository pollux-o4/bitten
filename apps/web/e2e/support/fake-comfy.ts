// e2e용 최소 ComfyUI(HOST-004 연결 확인이 보는 /system_stats·/queue만). 뷰포트 프로젝트마다 포트를 따로 쓴다.
import { createServer } from 'node:http';

const ports = (process.argv[2] ?? '').split(',').map(Number).filter(Boolean);
for (const port of ports) {
  createServer((req, res) => {
    const body =
      req.url === '/queue'
        ? { queue_running: [], queue_pending: [] }
        : { devices: [{ name: 'cuda:0 Example GPU : native', vram_total: 8e9, vram_free: 6e9 }] };
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  }).listen(port, '127.0.0.1');
}
