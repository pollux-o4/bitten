# NAV-001: 하이브리드 RESTful 라우팅

- 상태: active · 상위: `PRD` · 결정: `ADR-0037` · 기대: `GAL-001`, `SHARE-009`, `SHARE-011`, `WF-002`

## 계약

1. **영속 리소스 경로**: 갤러리·워크플로·설정의 영속 화면은 History API 기반 계층형 경로(`/gallery/posts/:postId`, `/gallery/authors/:authorId`, `/gallery/messages/:authorId`, `/gallery/activity`, `/workflows/:workflowId`, `/settings/:section`)로 파싱·직렬화한다.
2. **레거시 해시 리다이렉트**: `#gallery/%40host`, `#gallery/dm/<author>`, `#gallery/activity`, `#workflow/<id>`, `#settings/<section>` 진입 시 데이터 손실 없이 대응하는 RESTful 경로로 치환한다.
3. **쿼리·프래그먼트 분리**: 쿼리 파라미터 변경은 히스토리를 쌓지 않고(`replaceState`), `#invite=...` 같은 민감 토큰은 경로에 섞지 않고 프래그먼트에만 유지한다.
4. **호스트 SPA Fallback**: `apps/host`는 `/api/*`, `/__kept/*`, `/comfy/*`, `/assets/*` 및 확장자가 있는 정적 파일을 제외한 `GET`/`HEAD` HTML 요청에 `index.html`을 반환한다.

## 검증

- BDD: `nav_001_` (`apps/web/features/NAV-001.feature`)
- 단위: `HybridRouter invariants` (`apps/web/src/lib/router.test.ts`), `apps/host/src/http/static.test.ts`
- 정적 래칫: `rest.hashAssign` (`scripts/quality/rules/rest.ts`)
