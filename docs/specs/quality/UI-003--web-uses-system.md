# UI-003 · 앱 화면은 디자인 시스템만 쓴다

- 범위: `apps/web/src/**/*.vue`.
- 규칙: 색은 semantic 토큰, 레이어 전용 토큰(`--neu-*` `--glass-*` `--tile-*` `--meter-*`)·`backdrop-filter`·`!important`는 쓰지 않는다. 버튼·입력·링크 버튼은 Control 부품(`BPressButton`·`BChip`·`BWell` 등)으로만 만든다.
- 필요한 모양이 부품에 없으면 web에서 흉내 내지 않고 `packages/ui`에 변형과 스토리를 더한다(`DESIGN.md` §6).
- 검증: `ui_003_*`.
