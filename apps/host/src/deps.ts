// host 의존성 계약: 조립(app.ts)·라우트가 함께 읽는다.

import type { DiscoveredEngineDto } from '@bitten/contracts';
import type { ComfyPort } from '@bitten/domain';
import type { LlmFactory } from './assist-llm.ts';
import type { EngineRegistry } from './engine-registry.ts';
import type { LookupFn } from './engine-url.ts';
import type { GuestLauncher } from './guest-node.ts';
import type { ModelDownloads } from './model-download.ts';
import type { TemplateSource } from './official-source.ts';
import type { DevPlan } from './plan.ts';
import type { OwnerProbe, RemoteProbe } from './remote.ts';
import type { SpaceProbe } from './space.ts';
import type { Store } from './store.ts';
import type { VaultService } from './vault.ts';

export interface HostDeps {
  /** 엔진 집합의 정본. 조정 루프와 같은 인스턴스를 넘긴다(main). 동적 엔진은 여기에 put/remove된다. */
  engines: EngineRegistry;
  store: Store;
  /** HOST-003: 엔진 id → ComfyUI models 폴더. */
  modelDirs?: Record<string, string>;
  /** GAL-005: ComfyUI `output/` 폴더들(영구 삭제·비밀 이동 시 원본 제거). */
  outputDirs?: readonly string[];
  /** HOST-001: 시스템 메모리(바이트). 테스트가 바꿔 끼운다. */
  memory?: () => { total: number; free: number };
  now?: () => number;
  random?: () => number;
  /** HOST-001: 동적 엔진 생성기. 테스트가 가짜 ComfyPort로 바꾼다. */
  createEngine?: (cfg: { id: string; label: string; url: string }) => ComfyPort;
  /** HOST-004: 같은 PC 기본 포트에서 ComfyUI 찾기. known = 이미 등록된 주소. 테스트·가짜 모드가 바꿔 끼운다. */
  discover?: (known: readonly string[]) => Promise<DiscoveredEngineDto[]>;
  /** MCP-001: 있으면 /mcp에 Bearer 토큰 필수, 없으면 loopback만. */
  mcpToken?: string;
  /** LIC-001: 라이선스 서명 공개키(PEM). 없으면 pro 없음(체험·무료만). */
  licenseKey?: string;
  /** LIC-002: 개발 빌드 전용 등급·페이월 덮어쓰기(.env BITTEN_DEV_TIER·BITTEN_DEV_PAYWALL). 판매 빌드는 무시. */
  devPlan?: DevPlan;
  /** HOST-004: 엔진 주소의 이름 풀이(주소 정책 검사용). 테스트가 바꿔 끼운다. */
  lookup?: LookupFn;
  /** host 자신의 포트(자기 자신을 엔진으로 등록하지 않게). createApp이 채운다. */
  selfPort?: () => number | undefined;
  /** GAL-003: 비밀 폴더 암호화 파일 저장 경로(없으면 메모리). */
  vaultDir?: string;
  /** GAL-003: 테스트용 VaultService 주입. */
  vault?: VaultService;
  /** HOST-003: 디스크 공간 조회 포트. 테스트가 바꿔 끼운다. */
  spaceProbe?: SpaceProbe;
  /** HOST-003: 남은 공간 경고 기준(바이트). */
  lowSpaceBytes?: number;
  /** UI-008: 이 PC의 Tailscale 상태. 테스트·가짜 모드가 바꿔 끼운다. */
  remote?: RemoteProbe;
  /** SHARE-001 13: 이 PC의 tailnet 로그인(주인 판정). 테스트가 바꿔 끼운다. */
  ownerLogin?: OwnerProbe;
  /** SHARE-002 보호 모드: 게스트 노드 실행기. 없으면 unavailable. */
  guestNode?: GuestLauncher;
  /** WF-002: 공식 템플릿 원격 소스. 테스트가 로컬 픽스처로 바꾼다. */
  templateSourceFor?: (engineId: string) => TemplateSource;
  /** WF-002·goal-core/m2: 빠진 모델 받기. 테스트가 가짜 fetch·공간으로 바꿔 끼운다. */
  modelDownloads?: ModelDownloads;
  /** ASSIST-001: 연결 → LLM 포트. 기본은 OpenAI 호환 어댑터, 테스트가 가짜 포트로 바꾼다. */
  assistLlm?: LlmFactory;
}
