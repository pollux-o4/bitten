# LIC-002 · Pro 잠금과 개발자 등급 스위치

- 상태: draft · 상위: `LIC-001` 이용 등급 · 근거: Pro 범위·페이월 초안(창업자 결정 전)

## 잠금

1. 잠글 기능 목록의 정본은 domain `PRO_FEATURES`(지금: 엔진 2개 이상 `multiEngine`, MCP `mcp`). 체험은 Pro와 같다.
2. 페이월 기본값은 domain `PAYWALL`. 베타는 `off`(잠금 없음), 정식 출시 결정 때 `on`.
3. 데이터는 잠그지 않고 실행을 잠근다. 잠긴 기능은 쓸 때마다 402 `plan.proRequired`: 두 번째 엔진 추가(`POST /api/engines`)와 두 번째 이후 엔진(등록 순서, `HOST-002`)에서의 실행, MCP 연결(`/mcp`). 그림·설정·워크플로의 보기·받기·지우기·백업은 등급과 무관하게 언제나 된다. 첫 엔진 실행은 늘 무료.
4. `GET /api/plan`의 `locked`가 지금 잠긴 기능 목록이다.

## 개발자 스위치

5. 개발 빌드(서명 공개키 `BITTEN_LICENSE_KEY` 없음)만: `.env`의 `BITTEN_DEV_TIER`(free·trial·pro)·`BITTEN_DEV_PAYWALL`(on·off)로 시작값, 설정 > 이용 등급의 「개발자: 등급 바꾸기」로 재시작 없이 전환(메모리에만).
6. 판매 빌드는 `.env` 값을 무시하고 `PUT /api/plan {dev}`를 403 `plan.devOnly`로 거부한다. 응답에 `dev`가 없으면 화면 메뉴도 없다.

검증: `apps/host/features/LIC-002.feature`, `lic_002_wiring`, `lic_002_run_lock`(구독 끝난 뒤 두 번째 엔진 실행 402·첫 엔진 200).
