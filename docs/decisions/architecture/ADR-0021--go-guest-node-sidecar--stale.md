# 게스트 노드는 Go tsnet 사이드카로 분리한다

- ID: `ADR-0021` · 상태: stale(대체: `ADR-0017` 기기 공유 단일 경로) · 범위: 함께 쓰기 보호 모드 노드 · 계약: `SHARE-002` · 근거: `ADR-0017`

## 맥락

- 보호 모드는 게스트 전용 tailnet에 bitten 노드 하나만 넣는다. 앱 안에 tailnet 노드를 넣는 공식 라이브러리는 Tailscale `tsnet`(Go)뿐이다.

## 대안 비교

| 대안                                 | 판단                                                      |
| ------------------------------------ | --------------------------------------------------------- |
| Rust + `libtailscale`(C)             | 안이 Go 런타임이라 무게·승인 부담 같고 빌드만 복잡 → 기각 |
| 비공식 순수 Rust 구현                | 실험 단계, 보안 경계에 부적합 → 기각                      |
| **Go tsnet 사이드카(별도 프로세스)** | 공식, Tauri 빌드와 분리, `Supervisor`로 재시작 → **채택** |

## 결정

- `apps/guest-node`(Go 모듈)로 둔다. 판정 정본은 host, 노드는 경로 접두만 거르는 중계.
- 품질 도구는 하나만 더한다: golangci-lint(린트·`unused`·`gocognit` 15, 설정 `.golangci.yml`). 복붙은 공통 jscpd, 테스트는 `go test`. 버전은 `mise.toml`이 정본.
- 접두 목록은 contracts가 정본이고 Vitest 교차 검사로 어긋남을 막는다.

## 재검토 조건

- Tailscale이 Go 밖 공식 임베드 라이브러리를 낼 때.
