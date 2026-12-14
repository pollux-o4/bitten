# UI-006 · 상호작용 모션 목록

- 범위: `apps/web`·`packages/ui`의 모든 전환·애니메이션. 이 표가 "무엇이 어떻게 움직이는가"의 정본이고, 값은 토큰(`DESIGN.md §모션`)이 정본이다. 지표 숫자는 `UI-004`가 정한다.
- 사전 조건: 새 움직임은 이 표에 줄을 먼저 더하고 `검증`에 그 움직임을 확인하는 테스트 이름(접두)을 적는다. 없으면 `미검증`. 공용 전환 이름(`v-*`)은 표에 없으면 검사가 실패한다.
- 사후 조건: 아래 규칙을 어긴 코드는 `pnpm motion`(래칫)이 막는다. 자주 쓰는 동작일수록 짧거나 없다.

## 판단 규칙

1. 빈도 먼저: 키보드로 시작하는 동작은 움직이지 않는다. 하루 수십 번 보는 화면 진입은 짧게(≤ `--dur-base`), 가끔 여는 겹침 화면만 표준 길이.
2. 곡선은 뜻으로 고른다: 나타남·누름·피드백 = `--ease-out` · 화면 안 이동(표시줄·재배치) = `--ease-in-out` · 시트·서랍·끌기 놓음 = `--spring` · 색 변화 = `ease` · 반복 연출 = `linear`. `ease-in`과 `transition: all`은 쓰지 않는다.
3. 사라짐은 나타남보다 빠르다(`--dur-fast`).
4. 끊을 수 있어야 한다: 상태 전환은 `transition`(도중에 방향을 바꾼다), `@keyframes`는 처음 등장·반복 연출에만.
5. 움직임은 `transform`·`opacity`만(레이아웃 재계산 없음). 흐림(`filter`)은 드문 연출에만.
6. 움직임 줄이기 설정은 따로 다루지 않는다(`ADR-0027`).
7. 마우스 올림 효과는 `@media (hover: hover)` 안에서만(터치에서 눌림이 남지 않게).

## 목록

| 상호작용                      | 시작      | 빈도     | 목적            | 패턴                                                                                | 곡선·길이                                                        | 끊기              | 정본 위치                                    | 검증                                                                     |
| ----------------------------- | --------- | -------- | --------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ----------------- | -------------------------------------------- | ------------------------------------------------------------------------ |
| 탭 이동(화면 전환)            | 탭·키     | 수십/일  | 전환 알림       | `v-view` 들어옴 8px·나감 페이드                                                     | `--ease-out` · `--dur-base`/`--dur-fast`                         | 예                | `App.vue`                                    | `ui_006_view_swap`                                                       |
| 격자 첫 등장(갤러리·홈)       | 화면 진입 | 수십/일  | 갑작스러움 방지 | 차례 등장 8px, 6칸까지                                                              | `--ease-out` · `--dur-enter` · `--stagger`                       | 아니오(첫 등장만) | `BBentoGrid`                                 | `ui_006_grid_enter`                                                      |
| 격자 항목 추가·제거·이동      | 생성·삭제 | 수십/일  | 공간 일관성     | `v-tile`                                                                            | 들어옴 `--ease-out` · 이동 `--ease-in-out`                       | 예                | `BBentoGrid`                                 | `ui_006_tile_add`                                                        |
| 칸·행·버튼 누름               | 탭        | 수백/일  | 피드백          | `scale(.97~.98)`                                                                    | `--ease-out` · `--dur-fast`                                      | 예                | `BTile`·`BListRow`·`neu.css`                 | `ui_006_press`                                                           |
| 뷰어 열기                     | 칸 탭     | 수십/일  | 공간 일관성     | 공유 요소(썸네일 → 전체)                                                            | `--spring` · `--dur-slow`                                        | 예                | `useSharedEnter`·`v-zoom`                    | `ui_006_viewer_zoom`                                                     |
| 뷰어 다음·이전(키)            | ←·→       | 수십/일  | —               | 움직이지 않음                                                                       | 없음                                                             | —                 | `ViewerOverlay`                              | `gal_001_viewer`                                                         |
| 뷰어 끌기(넘김·닫기)          | 끌기      | 수십/일  | 손가락 따라감   | 끄는 동안 1:1, 놓으면 복귀                                                          | `--spring` · `--dur-base` · 빠르게 튕기면 거리와 무관하게 넘김   | 예                | `ViewerOverlay`                              | `ui_006_far_drag` · `ui_006_quick_flick`                                 |
| 뷰어 정보 숨김·보임           | 사진 탭   | 수십/일  | 사진 보기 집중  | 자리를 둔 채 옅어지며 16px 아래로(사진 크기 불변)                                   | `--ease-out` · 옅어짐 `--dur-fade` · 이동 `--dur-base`           | 예                | `ViewerOverlay`                              | `gal_001_viewer_steady`                                                  |
| 긴 글 펼침·접힘               | 탭        | 가끔     | 공간 일관성     | 같은 상자의 최대 높이만 바뀜(글꼴·줄 위치 불변)                                     | `--ease-in-out` · `--dur-base`                                   | 예                | `BClampText`                                 | `gal_001_viewer_steady`                                                  |
| 폴더·워크플로 들어가기·나오기 | 탭        | 수십/일  | 공간 일관성     | `v-push-fwd`·`v-push-back` 가는 방향에서 16px · 시트 키 고정                        | `--ease-out` · `--dur-base` · 나감 `--dur-fast`                  | 예                | `ModelLinkPicker`·`WorkflowView`             | `ui_006_link_picker_push`                                                |
| 옆 시트·토스트                | 탭        | 가끔     | 겹침 화면       | `v-rise` 16px 위로                                                                  | 들어옴 `--spring` `--dur-base` · 나감 `--dur-fast`               | 예                | `BSheet`·`BToast`                            | `ui_006_toast_rise`                                                      |
| 상단 알림                     | 접속·탭   | 가끔     | 갑작스러움 방지 | `v-drop` 16px 아래로                                                                | `--ease-out` · 들어옴 `--dur-base` · 나감 `--dur-fast`           | 예                | `BNotice`                                    | `ui_006_notice_drop`                                                     |
| 겹침 시트·확인 시트           | 탭·끌기   | 가끔     | 겹침 화면       | `v-sheet` 제 키만큼 위로 · 넓은 화면은 버튼 쪽에서 `scale(.96)`                     | `--spring` `--dur-base` · 나감 `--dur-fade` · 끄는 동안 1:1      | 예                | `BModalSheet`·`BConfirm`                     | `ui_006_sheet_close` · `ui_006_popover` · `wf_002_template_filter_sheet` |
| 세그먼트·탭 바 표시줄         | 탭·←→     | 수십/일  | 상태 표시       | 표시줄 이동                                                                         | `--ease-in-out` · `--dur-base`                                   | 예                | `BSegmented`·`BGlassBar`                     | `ui_006_indicator`                                                       |
| 팔레트 고르기(분류)           | 탭        | 수십/일  | 상태 표시       | 돌 이동 · 고른 아이콘 선을 다시 그음(24px, 레이아웃 없음)                           | 이동 `--ease-in-out` `--dur-base` · 선 `--ease-out` `--dur-slow` | 예                | `BPalette`                                   | `ui_006_palette`                                                         |
| 잉크 목록 고르기(필터)        | 탭        | 수십/일  | 상태 표시       | 체크·아이콘 선을 그음(`b-ink`) · 개수 선 길이 변화 `scaleX`                         | 선 `--ease-out` `--dur-slow` · 길이 `--ease-in-out` `--dur-base` | 예                | `BInkList`                                   | `ui_006_ink_list`                                                        |
| 토글                          | 탭·Space  | 가끔     | 상태 표시       | 손잡이 이동                                                                         | `--ease-out` · `--dur-base`                                      | 예                | `BToggle`                                    | `ui_006_toggle`                                                          |
| 펼침 화살표                   | 탭        | 가끔     | 상태 표시       | 회전                                                                                | `--ease-out` · `--dur-fast`                                      | 예                | `BDisclosure`·`BCombo`                       | `ui_006_disclosure`                                                      |
| 펼침 내용·한 줄 알림          | 탭        | 가끔     | 갑작스러움 방지 | `v-fold` 4px 아래로 · 접힘은 즉시                                                   | `--ease-out` · `--dur-base`                                      | 예                | `BListGroup`·`BDisclosure`·`BCombo`·`BError` | `ui_006_fold`                                                            |
| 도움말 풍선                   | 마우스·키 | 가끔     | 정보 보충       | `scale(.97)` + 페이드, 이어서 옮기면 즉시                                           | `--ease-out` · `--dur-fast`                                      | 예                | `BTooltip`                                   | `ui_006_tooltip_only_when_useful`                                        |
| 불러오는 자리                 | 시스템    | 가끔     | 진행 알림       | `BSkeleton` 숨쉬듯 옅어짐                                                           | `linear` · `--dur-loop`                                          | —                 | `BSkeleton`                                  | `ui_006_skeleton`                                                        |
| 생성 중 표시                  | 시스템    | 생성마다 | 진행 알림       | 빛 고리·광택·흐림 걷힘                                                              | `linear` · `--dur-loop`                                          | —                 | `BMediaTile`·`BHud`                          | `ui_006_generating`                                                      |
| 사진 불러옴                   | 시스템    | 수백/일  | 갑작스러움 방지 | 페이드 + 1.02 → 1                                                                   | `--ease-out` · `--dur-slow`                                      | 예                | `BMediaTile`                                 | `gal_001_progressive`                                                    |
| 대기 그림(분할 막)            | 시스템    | 가끔     | 쉼 표시         | 녹은 빛 하나가 모양을 바꿈 · 구슬 뜸 · 조각 떠돎. 두 벌은 한 장면·한 시계           | 윤곽 매 프레임(사인 합) · 반복 `ease-in-out`                     | —                 | `BIdleArt`·`structure/idle/`                 | `ui_006_idle`                                                            |
| 분할 무대(대기 ↔ 실행)        | 시스템    | 실행마다 | 공간 일관성     | 한 사각형이 두 조각 창으로 갈라져 칸 자리로 · 단계는 전환 끝 신호(`settled`)로 진행 | `--ease-in-out` · `--dur-stage` · 칸 내용은 절반 뒤 `--ease-out` | 예(되돌림)        | `BSplitStage`·`useStageSequence`             | `ui_006_split` · `ui_006_split_seam`                                     |
| 테마 전환                     | 설정      | 드묾     | 전환 알림       | 화면 교차 페이드                                                                    | `ease` · `--dur-slow`                                            | —                 | `motion.css`                                 | `ui_006_theme_fade`                                                      |

## 공용 전환 이름

`v-view` · `v-fold` · `v-rise` · `v-drop` · `v-sheet` · `v-zoom` · `v-tile` · `v-push-fwd` · `v-push-back` — 정의는 `tokens/motion.css` 하나.

## 검증

- 정적: `pnpm motion`(`scripts/quality/rules/motion.ts`) — `transition: all`·`ease-in` 0건, 토큰 밖 길이·`--spring` 사용 수 상한(래칫), 코드의 `v-*` 이름이 이 표와 `motion.css`에 모두 있음, 마우스 올림 효과는 `hover` 미디어 쿼리 안, 표의 `검증` 이름이 실제 테스트에 있음, `미검증` 줄 수 상한(래칫·올리려면 사용자 승인).
- 단위: `ui_006_*`(뷰어 빠른 튕김 넘김, 대기 그림).
