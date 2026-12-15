import McpGuide from '../views/McpGuide.vue';
import ProLock from '../views/settings/ProLock.vue';

// 검수용(App): MCP 안내 칸(MCP-001 안내 화면). 주소·상태는 McpSettings가 host에서 받아 넘기는 그대로.
export default {
  title: 'App/방장/설정/MCP',
  component: McpGuide,
  tags: ['review'],
  parameters: { layout: 'padded', spec: 'MCP-001' },
};
const NOW = 1_765_000_000_000;
const both = { local: 'http://127.0.0.1:5174/mcp', remote: 'https://bitten.example.ts.net/mcp' };
export const Connected = {
  name: '연결됨',
  args: {
    addresses: both,
    now: NOW,
    status: { tokenSet: true, lastClient: { name: 'Claude Desktop', at: NOW - 180_000 } },
  },
};
export const Never = { name: '아직 연결 없음', args: { addresses: both, now: NOW, status: { tokenSet: false } } };
export const NoRemote = {
  name: '원격 없음 · 상태 실패',
  args: { addresses: { local: undefined, remote: undefined }, failed: true },
};
export const Locked = {
  name: '잠김',
  render: () => ({ components: { ProLock }, template: '<ProLock style="max-width:720px" />' }),
};
