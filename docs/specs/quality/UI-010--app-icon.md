# UI-010 · 앱 아이콘

- 마크: 단색 원 · 한 입 · 떨어져 나온 둥근 사각 조각 하나. 그라디언트·그림자·여러 톤을 쓰지 않는다.
- 정본: 마크 기하·아이콘 표는 `apps/web/scripts/app-icons.ts`, 색은 `@bitten/ui/tokens`의 `brand`. 파비콘·PNG는 여기서 생성한다(`pnpm --filter @bitten/web icons`). manifest는 contracts `appManifest`가 정본이고 host가 내려준다(`SHARE-001` 12).
- 자리별 규칙: 탭·데스크톱은 투명 바탕 마크, 홈 화면(iOS·안드로이드 maskable)은 브랜드 판 + 흰 마크, 안드로이드 테마 아이콘은 흰 실루엣.
- maskable 판 위 마크는 안전 영역(가운데 지름 80%) 안에 둔다.
- 검증: `ui_010`(`apps/web/features/UI-010.feature`) — 저장본이 생성 결과와 같고, manifest가 아이콘 표와 같고, 판 위 마크가 안전 영역 안.
