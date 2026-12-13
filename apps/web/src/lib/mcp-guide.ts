// MCP-001 안내 화면: 주소 · 클라이언트별 설정 글 · 연결 상태 한 줄과 그 불러오기. 화면(McpGuide)은 그리기만.
import { API, type McpStatusDto, type RemoteDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { api } from './api';
import { ago } from './format';

export type McpWhere = 'local' | 'remote';
export type McpClient = 'claude-desktop' | 'claude-code' | 'cursor';
export const MCP_CLIENTS = [
  { value: 'claude-desktop', label: 'Claude Desktop' },
  { value: 'claude-code', label: 'Claude Code' },
  { value: 'cursor', label: 'Cursor' },
] as const satisfies readonly { value: McpClient; label: string }[];

/** 3: 비밀값은 그리지 않는다. 토큰이 있으면 이 자리표시만 글에 넣는다. */
export const TOKEN_SLOT = '<TOKEN>';
const NAME = 'bitten';
const LOOPBACK = /^(127\.0\.0\.1|localhost|\[::1\])$/;

/** 2: 이 PC용은 이 화면이 loopback으로 열렸을 때만 안다(포트를 지어내지 않는다). 원격은 tailnet 주소. */
export function mcpAddresses(page: Pick<Location, 'hostname' | 'port' | 'protocol'>, remote?: RemoteDto) {
  const port = page.port ? `:${page.port}` : '';
  return {
    local: LOOPBACK.test(page.hostname) ? `${page.protocol}//127.0.0.1${port}${API.mcp}` : undefined,
    remote: remote?.url ? `${remote.url.replace(/\/$/, '')}${API.mcp}` : undefined,
  } satisfies Record<McpWhere, string | undefined>;
}

const json = (server: object) => JSON.stringify({ mcpServers: { [NAME]: server } }, null, 2);

/**
 * 3: 클라이언트별 설정 글(Strategy 표). 형식은 각 앱 문서 기준 추정 — 앱이 형식을 바꾸면 이 표만 고친다.
 * Claude Desktop은 원격 HTTP 서버를 mcp-remote 다리로 잇는다.
 */
const CONFIG: Record<McpClient, (url: string, token: boolean) => string> = {
  'claude-desktop': (url, token) =>
    json({
      command: 'npx',
      args: ['-y', 'mcp-remote', url, ...(token ? ['--header', `Authorization: Bearer ${TOKEN_SLOT}`] : [])],
    }),
  'claude-code': (url, token) =>
    `claude mcp add --transport http ${NAME} ${url}${token ? ` --header "Authorization: Bearer ${TOKEN_SLOT}"` : ''}`,
  cursor: (url, token) => json({ url, ...(token ? { headers: { Authorization: `Bearer ${TOKEN_SLOT}` } } : {}) }),
};
export const mcpConfig = (client: McpClient, url: string, tokenSet: boolean): string => CONFIG[client](url, tokenSet);

/** 4: "Claude Desktop에서 3분 전 연결함" 또는 "아직 연결 없음". */
export const mcpSeen = (status: McpStatusDto, now = Date.now()): string =>
  status.lastClient
    ? t('mcp.status.last', { name: status.lastClient.name, ago: ago(status.lastClient.at, now) })
    : t('mcp.status.none');

/** host에서 상태와 원격 주소를 함께 읽는다. 원격이 없으면 이 PC 주소만, 상태 실패는 failed로(UI-012 1). */
export async function loadMcpGuide(page: Pick<Location, 'hostname' | 'port' | 'protocol'> = location) {
  const [remote, status] = await Promise.allSettled([api.remote(), api.mcpStatus()]);
  return {
    addresses: mcpAddresses(page, remote.status === 'fulfilled' ? remote.value : undefined),
    status: status.status === 'fulfilled' ? status.value : undefined,
    failed: status.status === 'rejected',
  };
}
