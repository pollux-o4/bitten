// SHARE-001: 함께 쓰기 저장 기록 모양. 정책(share.ts)과 저장소(store.ts)가 함께 쓰며 어느 쪽도 import하지 않는다.
export interface InviteRecord {
  id: string; // 코드의 sha256(평문은 어디에도 남기지 않는다)
  createdAt: number;
  expiresAt: number;
  usedBy?: string;
  revoked?: boolean;
}
export interface MemberRecord {
  id: string;
  createdAt: number;
  name: string;
  /** 세션 토큰의 sha256. */
  session: string;
  revoked?: boolean;
  /** 9: 잠시 멈춤(새 요청 503). */
  paused?: boolean;
  jobs: string[];
}
/** 10: 누가 무엇을 했는지만. 프롬프트 원문·값·코드는 넣지 않는다. */
export interface AuditRecord {
  id: string;
  createdAt: number;
  kind: 'enable' | 'tag' | 'invite' | 'join' | 'run' | 'kick' | 'pause' | 'publish';
  member?: string;
  ref?: string;
}
export interface ShareConfig {
  id: 'config';
  createdAt: number;
  enabled: boolean;
  /** 12: 방 이름표. 처음 켤 때 무작위로 정한다. */
  tag?: string;
  published: string[];
}
