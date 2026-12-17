# ADR-0037: 하이브리드 RESTful 라우팅

- ID: `ADR-0037` · 상태: current · 관심사: 아키텍처·내비게이션 · 계약: `NAV-001`

## 맥락

기존 `#view/item` 2단 해시 라우팅은 게시물·프로필(`@host`)·DM(`dm/<author>`)·활동(`activity`)을 단일 `item` 문자열에 혼재시키고 전체에 `encodeURIComponent`를 적용해 `#gallery/%40host`처럼 경로가 깨지며 예약어·식별자 충돌 위험이 있었다.

## 결정

- **영속 리소스(Path, RESTful)**: History API 기반 계층형 경로(`/gallery`, `/gallery/posts/:postId`, `/gallery/authors/:authorId`, `/gallery/messages`, `/gallery/messages/:authorId`, `/gallery/activity`, `/workflows/:workflowId`, `/settings/:section`) 사용, 세그먼트 단위 인코딩 적용.
- **뷰 상태(Query)**: 정렬·필터 등 뷰 상태는 쿼리 파라미터로 분리하고 `replaceState`로 갱신.
- **민감 토큰(Fragment)**: `#invite=...` 등 서버 로그·Referer 노출을 피해야 하는 진입 토큰은 프래그먼트에만 격리.
- **어댑터 분리(GoF Strategy/Adapter)**: 운영은 `HistoryAdapter`, Storybook·단위 테스트는 `HashOrMemoryAdapter`로 분리하고 라우트 테이블은 O(1) `Map` 룩업 유지.
- **호환·강제**: 앱 부팅 시 구 `#view/item` 주소를 신 경로로 무손실 리다이렉트하고, `apps/host`에 O(1) SPA fallback을 둔다. 직접 `location.hash =` 대입은 `rest.hashAssign` 래칫으로 차단한다.

## 결과

- 프론트엔드·백엔드 리소스 명칭 대칭 및 딥링크 가독성 확보.
- 외부 라우터 라이브러리 의존성 0 유지.
