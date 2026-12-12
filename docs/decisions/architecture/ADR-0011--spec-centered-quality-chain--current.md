# ADR-0011 · 명세 중심 품질 사슬

- 상태: current
- 관심사: 검증 구조 · AI 속도에서 품질 유지

## 결정

- 정본은 명세 하나. 테스트와 정적 검사는 명세 ID에 매달린다(SDD·CDD).
- 정적 검사는 단일 엔진 `scripts/quality`로 돈다.
  - 규칙(Strategy)은 측정만 한다. 상한 비교·낮추기·오래된 상한 탐지는 엔진(Template Method) 한 곳.
  - 상한은 `scripts/quality/ratchet.json` 한 파일(SSoT). 낮추기만 허용(`--update`).
  - 파일 목록은 git 한 번, 내용은 파일당 한 번 읽는다. 규칙을 늘려도 저장소 읽기 비용은 그대로.
- 구조 품질: 인지 복잡도는 Biome `noExcessiveCognitiveComplexity`(오류, 기준 15)로 막고, 복붙은 jscpd(설정 `.jscpd.json`)를 이 엔진 규칙 `duplication`으로 래칫한다(상한 0). 린터·서버를 더하지 않는다(ESLint·SonarQube 기각: 린터 이중 정본·Local-First).
- 명세 대응: 모든 명세 ID에 `gen_001` 접두 테스트 또는 그 ID를 근거로 둔 검사 규칙이 있어야 한다(`spec-coverage`).

## 기법 진행표(이상향: 명세 ID 하나가 사례·테스트·검사를 모두 묶음)

| 순서 | 기법          | 막는 실패                     | 상태 · 다음 조건                                                                     |
| ---- | ------------- | ----------------------------- | ------------------------------------------------------------------------------------ |
| 0    | SDD·CDD·TDD   | 검증 없는 명세                | 적용 · `spec-coverage`                                                               |
| 1    | 커버리지 래칫 | 검증 없는 코드 증가           | 적용 · `pnpm test:coverage`(check), 하한은 vitest `thresholds.autoUpdate`로 오르기만 |
| 2    | 변이 테스트   | 통과만 하는 빈 테스트         | 적용 · `pnpm mutation`(domain만, 증분, check 밖), 하한 `stryker.config.json` `break` |
| 3    | BDD           | 명세 동작 사례 누락           | 부분 적용 · `apps/*/features/<ID>.feature` + `<id>.feature.test.ts`                  |
| 4    | DDD 용어집    | 같은 개념의 이름 분산         | 적용 · `glossary` 래칫(문구 사전 범위)                                               |
| 5    | EDD 평가셋    | 도우미(ASSIST) 응답 품질 저하 | 대기 · ASSIST 범위만, 유료 모델 호출 승인                                            |

- BDD 정본 규칙: 사례 문장은 `.feature`가 정본이고 명세는 사례 목록 대신 `.feature` ID를 가리킨다. 손대는 명세부터 옮긴다.

- 도구 하한 예외: 커버리지·변이 점수는 테스트 실행이 필요해 `ratchet.json` 엔진 밖, 각 도구 설정의 하한을 정본으로 둔다(업계 표준 위치).

## 대안

- 기법별 도구를 각자 붙이기: 상한·목록이 도구마다 흩어져 정본이 늘어 기각.
- 거킨을 명세 본문에 두기: 실행 테스트와 문장 연결이 수작업이라 `.feature` 분리로 변경. 이중 정본은 위 BDD 정본 규칙으로 막는다.
