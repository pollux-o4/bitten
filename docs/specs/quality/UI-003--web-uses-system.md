# UI-003 · 앱 화면은 디자인 시스템만 쓴다

- 범위: `apps/web/src/**/*.vue`.
- 규칙: 색은 semantic 토큰, 레이어 전용 토큰(`--neu-*` `--glass-*` `--tile-*` `--meter-*`)·`backdrop-filter`·`!important`는 쓰지 않는다. 버튼·입력·링크 버튼은 Control 부품(`BPressButton`·`BChip`·`BWell` 등)으로만 만든다.
- 스크롤: 막대는 어디에도 그리지 않고 막대 자리도 두지 않는다(`base.css` 한 곳, 컴포넌트는 막대 모양·자리를 정하지 않음). 가로 스크롤은 `b-scroll-x`로만 만든다. web은 `overflow: auto|scroll`을 직접 쓰지 않는다.
- 스크롤 사슬: 넘침 전파는 가장 바깥 세로 스크롤 칸(`b-scroll-y`)만 막는다. 그 안의 칸(입력 칸·안쪽 목록)은 끝이나 접힘 상태에서 휠·터치를 바깥 칸으로 넘긴다 — 포인터가 어디 있든 패널이 내려간다.
- 필요한 모양이 부품에 없으면 web에서 흉내 내지 않고 `packages/ui`에 변형과 스토리를 더한다(`DESIGN.md` §6).
- 검증: `ui_003_*`.
