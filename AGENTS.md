# bitten 작업 기준

공통 규칙은 RULE ID로 참조(`RULE-CORE` 지침 계층). 이 파일에는 프로젝트 값과 진입점만.

## 제품

- 한 줄 정의: 앱 하나로 ComfyUI 준비부터 생성까지 클릭으로 끝나고 휴대폰에서도 쓰는 유료 Local-First 앱. ComfyUI가 정본, bitten은 조작면 → `PRD`.
- 기준: ComfyUI 노드 워크플로·모델 설정은 원형 유지(90%), bitten 고유 UI/UX는 그 위에 추가(10%) → `ADR-0001`.
- 범위 밖: 추론 엔진(ComfyUI 본체), 결제 처리, 원격 접속망(Tailscale). 중계는 암호문만 옮기는 얇은 서버로 한정. 확장은 MCP와 ComfyUI 공식 확장 API까지.

## 문서 지도

| 관심사    | 위치                                              | 원본 범위               | 탐색 키                                                    |
| --------- | ------------------------------------------------- | ----------------------- | ---------------------------------------------------------- |
| 제품      | `docs/product/PRD.md`                             | 정의·사용자·범위·성공   | `PRD`                                                      |
| 용어      | `docs/product/GLOSSARY.md`                        | 도메인 용어·코드 이름   | `GLOSSARY`                                                 |
| 구조      | `docs/architecture/`                              | C1~C3(C4는 코드 경로)   | `C1` · `C2` · `C3`                                         |
| 계약      | `docs/specs/{behavior,data,quality}/`             | 동작·데이터·품질        | `GEN-` `EDIT-` `GAL-` `HOST-` `MCP-` `CFG-` `BAK-` `PRIV-` |
| 선택 이유 | `docs/decisions/<관심사>/`                        | ADR                     | `--current.md`                                             |
| 비공개    | `docs/private/`(본 저장소 미추적 · 별도 로컬 Git) | 사업 근거·비공개 ADR    | `ADR-P` · `PRIV-001`                                       |
| 운영      | `docs/operations/`                                | 재사용 절차             | `OPS-`                                                     |
| 문제 기록 | `docs/troubleshooting/`                           | 승인된 TRB              | `TRB-`                                                     |
| 계획      | `plan/goal-<관심사>/m<번호>-<관심사>.md`          | 목표·마일스톤·완료 조건 | `goal-` · `m1-`                                            |
| 화면 규칙 | Storybook `Foundations/DESIGN.md`                 | 디자인 규칙·토큰 시연   | `DESIGN.md §`                                              |
| 작업 기억 | `MEMORY.md`                                       | 현재 초점·미결 질문     | `Now`                                                      |
| AI 팀     | `.claude/agents/bitten-*.md`                      | 역할 에이전트 정의      | `docs/private`(비공개) · `bitten-`                         |

- 원본: 구현 값은 코드, 계약은 명세, 선택 이유는 ADR.
- 문서 문체: 명사형 종결 개조체, 서술어미 금지(`DOC-002`). 고친 문서는 그 커밋에서 0으로 정리(보이스카우트). 상위 문서 변경 시 하위 문서 정합성 확인.
- 계획 상태는 수기 금지: 마일스톤의 `- 검사:` 줄(테스트 이름 접두·명세 ID)에서 계산, `pnpm plan`으로 확인(`PLAN-001`). 검사로 못 재는 사람 일만 `상태:` 기재.

## 구조 경계

- 배치: `apps/web`(PWA 셸) · `apps/host`(로컬 데몬) · `packages/{domain,comfy,contracts,ui}`. ComfyUI 화면은 엔진이 서빙한 화면을 그대로 사용(사본·번들 없음, `ADR-0009`).
- 의존 방향: `web → contracts ← host → domain ← comfy` · `domain`은 외부 패키지 import 금지.
- ComfyUI 확장은 공식 확장 API(`app.registerExtension`)로만. ComfyUI 원본 수정 금지.
- 강제 수단: `C2` 도구 표 · 반복 교정은 이 검사로 이관.

## 실행·검증

- 환경·실행: mise + pnpm 워크스페이스 · 1회 세팅: `mise install && pnpm install`
- 작업 중 검사: `pnpm check:changed` · 완료 전 검사: `mise run verify` · 부채 갚기: `pnpm debt` → 고친 뒤 `pnpm debt --retry`(`TEST-003`) · 선택·시간 기준: `TEST-001`
- 빌드 산출물 TTL: 7일(`mise run clean:build`, verify 끝에 자동, `RULE-BUILD`)
- GPU 실행 규칙: `GPU-001`(승인·최소 단위·사이 정리·실패 시 중단). (Biome · tsc · knip · depcruise · Vitest · Playwright)
- 기법 사슬(SDD·TDD·BDD·DDD·EDD) 진행표: `ADR-0011`. BDD 사례는 `apps/*/features/<ID>.feature`.
- 명세 ID ↔ 테스트 이름: `GEN-001` → `gen_001` 접두
- 테스트 격리: 가짜 ComfyPort(GPU 불필요) · 임시 SQLite · 격리 브라우저 · 운영 데이터 사용 금지
- UI 검증: Storybook(컴포넌트 상태) · Playwright 데스크톱 전체 + 모바일은 화면 폭·터치에 따라 달라지는 `@layout` 태그만

## 승인·보안

- 승인 필요 작업: GPU 추론 실행, 대용량 모델 다운로드, 유료 LLM API 호출, Tailscale·외부 노출 설정 변경, 배포·발행.
- 원격 접속: Tailscale tailnet 안에서만 노출(`tailscale serve`), 공개 인터넷(funnel) 노출 금지. 예외는 종단간 암호화 중계(`RELAY-001`)뿐.
- 기본값은 기기 중립(`CFG-001`): 이 PC의 엔진·포트·경로는 `.env`에만, 코드·명세 기본값에는 금지.
- 비밀값·개인 데이터 위치: `.env*`, `data/`, 라이선스 캐시 · 출력·문서·커밋 금지.

## Git

- 흐름: `main` + 짧은 기능 브랜치 · 커밋은 관심사별 · 요청 없이 푸시하지 않음
