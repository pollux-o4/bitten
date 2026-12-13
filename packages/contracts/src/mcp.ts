// MCP-001 4: 안내 화면의 연결 확인. host는 마지막 initialize의 클라이언트 이름과 시각만 메모리에 둔다.
export interface McpStatusDto {
  tokenSet: boolean;
  lastClient?: { name: string; at: number };
}
