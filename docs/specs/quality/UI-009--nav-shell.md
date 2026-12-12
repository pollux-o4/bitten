# UI-009 · 주요 화면 이동

- 배치는 화면 폭 하나(`SCREEN.desktop`)로 가른다. 좁은 화면은 아래 유리 탭 바(`BGlassBar`), 넓은 화면은 왼쪽 사이드바(`BSideBar`).
- 사이드바는 펼침(아이콘 + 이름)과 레일(아이콘, 이름은 도움말 풍선) 두 상태. 접힘은 기기에 남는다(localStorage `bitten-sidebar`).
- 배치 정본: 셸이 `html[data-nav]`에 `bar`·`side`·`rail`을 적고, `tokens/nav.css`가 자리 토큰(`--side-w`·`--dock`)으로 바꾼다. 떠 있는 표면(알림·토스트·고르기 바·시트·도우미 버튼)은 이 토큰만 읽는다.
- 두 부품은 같은 항목 목록과 같은 키 이동(방향키, 끝에서 처음으로 돈다)을 쓴다.
- 검증: `ui_009_*`, e2e `wf_002_e2e_wide_canvas`.
