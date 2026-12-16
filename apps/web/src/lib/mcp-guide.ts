// MCP-001

import { API, type McpStatusDto, type RemoteDto } from '@bitten/contracts';
import { t } from '@bitten/ui';
import { api } from './api';
import { ago } from './format';
import { isLoopbackHost } from './loopback';

export type McpWhere = 'local' | 'remote';
export type McpClient = 'claude-desktop' | 'claude-code' | 'cursor';
export const MCP_CLIENTS = [
  { value: 'claude-desktop', label: 'Claude Desktop' },
  { value: 'claude-code', label: 'Claude Code' },
  { value: 'cursor', label: 'Cursor' },
] as const satisfies readonly { value: McpClient; label: string }[];

export const TOKEN_SLOT = '<TOKEN>';
const NAME = 'bitten';

function mcpAddresses(page: Pick<Location, 'hostname' | 'port' | 'protocol'>, remote?: RemoteDto) {
  const port = page.port ? `:${page.port}` : '';
  return {
    local: isLoopbackHost(page.hostname) ? `${page.protocol}//127.0.0.1${port}${API.mcp}` : undefined,
    remote: remote?.url ? `${remote.url.replace(/\/$/, '')}${API.mcp}` : undefined,
  } satisfies Record<McpWhere, string | undefined>;
}

const json = (server: object) => JSON.stringify({ mcpServers: { [NAME]: server } }, null, 2);

/** Claude Desktop은 원격 HTTP 서버를 mcp-remote 다리로 잇는다. */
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

export const mcpSeen = (status: McpStatusDto, now = Date.now()): string =>
  status.lastClient
    ? t('mcp.status.last', { name: status.lastClient.name, ago: ago(status.lastClient.at, now) })
    : t('mcp.status.none');

// UI-012 1
export async function loadMcpGuide(page: Pick<Location, 'hostname' | 'port' | 'protocol'> = location) {
  const [remote, status] = await Promise.allSettled([api.remote(), api.mcpStatus()]);
  return {
    addresses: mcpAddresses(page, remote.status === 'fulfilled' ? remote.value : undefined),
    status: status.status === 'fulfilled' ? status.value : undefined,
    failed: status.status === 'rejected',
  };
}
