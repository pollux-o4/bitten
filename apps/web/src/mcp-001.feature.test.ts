import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import type { McpStatusDto, PlanDto } from '@bitten/contracts';
import { expect, vi } from 'vitest';
import { createSSRApp, h, nextTick } from 'vue';
import { renderToString } from 'vue/server-renderer';

// MCP-001 안내 화면 연결의 정본은 features/MCP-001.feature. 가짜 API → loadMcpGuide·usePlan → 칸 그리기.
const feature = await loadFeature('apps/web/features/MCP-001.feature');
const NOW = 1_765_000_000_000;
const fake = vi.hoisted(() => ({
  status: undefined as McpStatusDto | undefined,
  plan: undefined as PlanDto | undefined,
}));
vi.mock('./lib/api', () => ({
  api: {
    remote: async () => ({ tailscale: 'running', url: 'https://pc.example.ts.net' }),
    mcpStatus: async () => fake.status,
    plan: async () => fake.plan,
  },
}));
const PAGE = { hostname: '127.0.0.1', port: '5174', protocol: 'http:' };

describeFeature(feature, ({ Scenario }) => {
  let html = '';
  Scenario('mcp_001_guide_wiring Claude Desktop이 3분 전에 연결한 PC의 안내 칸', ({ Given, When, Then, And }) => {
    Given('토큰이 있고 Claude Desktop이 3분 전에 연결했다고 답하는 가짜 host', () => {
      fake.status = { tokenSet: true, lastClient: { name: 'Claude Desktop', at: NOW - 180_000 } };
    });
    When('이 PC에서 설정의 MCP 칸을 열면', async () => {
      const [{ loadMcpGuide }, { default: McpGuide }] = await Promise.all([
        import('./lib/mcp-guide'),
        import('./views/McpGuide.vue'),
      ]);
      const guide = await loadMcpGuide(PAGE);
      html = await renderToString(createSSRApp({ render: () => h(McpGuide, { ...guide, now: NOW }) }));
    });
    Then('상태 줄은 {string}이다', (_, line: string) => expect(html).toContain(line));
    And('이 PC 주소와 Claude Desktop 설정 글이 보이고 글에는 토큰 자리만 있다', () => {
      expect(html).toContain('http://127.0.0.1:5174/mcp');
      expect(html).toContain('mcp-remote');
      expect(html).toContain('Bearer &lt;TOKEN&gt;');
    });
  });

  Scenario('무료 등급이면 MCP 묶음은 잠김 표시 하나다', ({ Given, When, Then }) => {
    Given('host가 MCP가 잠긴 무료 등급을 준다', () => {
      fake.plan = { tier: 'free', reportConsent: 'denied', locked: ['mcp'] };
    });
    When('설정의 MCP 묶음을 그리면', async () => {
      const [{ default: SettingsGroup }, { usePlan }] = await Promise.all([
        import('./views/settings/SettingsGroup.vue'),
        import('./lib/plan'),
      ]);
      await vi.waitFor(() => expect(usePlan().plan.value).toBeDefined());
      await nextTick();
      const group = { render: () => h(SettingsGroup, { title: 'MCP', order: 0, pro: 'mcp' }, () => 'http://addr') };
      html = await renderToString(createSSRApp(group));
    });
    Then('{string}와 {string}만 보이고 주소는 없다', (_, why: string, act: string) => {
      expect(html).toContain(why);
      expect(html).toContain(act);
      expect(html).not.toContain('http://addr');
    });
  });
});
