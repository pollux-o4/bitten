---

name: bitten
version: 0.5.0
direction: hybrid — bento structure · neumorphic controls · glass surfaces
themes: [light, dark]
token-source: packages/ui/src/tokens/tokens.ts
---

# bitten 디자인 시스템

이 문서는 규칙(경계·역할·상태)의 원본이다. 토큰 값의 원본은 `tokens.ts`이고 `tokens.css`는 그 생성물이다(값을 여기 옮겨 적지 않는다, 일치는 `tokens.test.ts`가 검사). 구현과 상태별 예시는 `packages/ui` Storybook. 노드 에디터는 ComfyUI 원본 토큰을 쓰며 이 시스템 밖이다(`ADR-0001`).

## 1. 토큰 계층

| 계층      | 이름 예                                          | 누가 쓰나              | 규칙                                       |
| --------- | ------------------------------------------------ | ---------------------- | ------------------------------------------ |
| Primitive | `--p-orange-500`                                 | semantic 토큰만        | 컴포넌트가 직접 참조 금지                  |
| Semantic  | `--canvas` `--tile` `--ink` `--tint`             | 모든 컴포넌트          | 테마(light/dark)가 값을 바꾸는 유일한 지점 |
| Layer     | `--neu-*` `--glass-*` `--tile-*` `--meter-track` | 해당 레이어 컴포넌트만 | 다른 레이어에서 쓰면 경계 위반             |

## 2. 레이어 경계 (핵심 규칙)

하나의 요소는 정확히 하나의 레이어에 속한다. 레이어를 겹치지 않는다.

| 레이어    | 스타일       | 역할                                   | 해당 컴포넌트                                    | 쓰는 곳                                       | 쓰지 않는 곳                        |
| --------- | ------------ | -------------------------------------- | ------------------------------------------------ | --------------------------------------------- | ----------------------------------- |
| Structure | 벤토 그리드  | 정보를 담고 배치한다. 크기 = 중요도    | `BBentoGrid` `BTile` `BMetricTile` `BMediaTile`  | 홈 대시보드, 갤러리, 뷰어 정보                | 누르는 조작 자체                    |
| Control   | 뉴모피즘     | 손으로 만지는 조작. 눌림·돌림이 보인다 | `BPressButton` `BDial` `BChip` `BToggle` `BWell` | 생성 버튼, 비율·장수·스텝, 필터, 스위치, 입력 | 이미지 위, 정보 표시용 상자         |
| Surface   | 글래스모피즘 | 이미지 위에 떠서 조작부를 운반한다     | `BGlassBar` `BHud` `BSheet` `BGlassTag`          | 탭 바, 진행 HUD, 뷰어 툴바·시트, 썸네일 태그  | 단색 배경 위(유리 효과가 의미 없음) |

부모-자식 허용 관계(이 방향만 허용):

- Structure ⊃ Control: 타일 안에 다이얼·버튼을 둔다.
- Structure ⊃ Surface: `BMediaTile` 안에만 `BHud`·`BGlassTag`를 둔다(이미지가 있을 때).
- Surface ⊃ Control: 시트·툴바 안의 버튼은 Control이며, 유리 위에서는 `variant="on-glass"`(평면·테두리)로 그린다.
- 금지: Control ⊃ 다른 레이어, Surface 위에 Surface 3겹 초과, 뉴모피즘 그림자를 유리 위에 겹치기.

## 3. 테마

- `light`·`dark` 두 테마. `<html data-theme="light|dark">`로 강제하고, 속성이 없으면 `prefers-color-scheme`을 따른다.
- 테마가 바꾸는 것은 semantic·layer 토큰 값뿐이다. 컴포넌트는 테마별 분기를 갖지 않는다.
- 두 테마 모두 뉴모피즘이다. 바탕·타일·조작부는 같은 색이고 입체는 그림자 한 쌍(어두운 그림자 + 옅은 빛)만 만든다.
- 다크 바탕은 검정이 아니라 짙은 회색이다. 검정 위에서는 어두운 그림자가 보이지 않기 때문이다. 경계 대비는 아주 옅은 테두리(`--neu-edge`·`--tile-edge`)로 보강한다.
- 글자 대비: `--ink`·`--ink-muted`는 두 테마 바탕 위에서 4.5:1 이상(`tokens.test.ts`가 검사).
- 뷰어 이미지 영역은 테마와 무관하게 검정 배경.

## 레이어 공통 표면

- Control: `control/neu.css`의 `.neu`(돌출·눌림)·`.neu-well`(움푹). Surface: `surface/glass.css`의 `.glass`. 각 파일은 자기 레이어 폴더에서만 import한다(depcruise `ui-neu-control-only`·`ui-glass-surface-only`).
- 컴포넌트는 공통 표면 클래스를 쓰고, 자기 파일에는 크기·배치만 둔다.

## 모션·아이콘

- 모션: 전환 이름은 `tokens/motion.css`가 원본(`v-view` 화면, `v-rise` 아래에서 올라오는 표면, `v-zoom` 뷰어, `v-tile` 격자 항목). 길이는 `--dur-*`, 곡선은 `--spring`만 쓴다. `prefers-reduced-motion`에서는 길이 토큰이 0이 된다.
- 진행률처럼 자주 바뀌는 값은 `@property`로 등록해 보간한다(`BHud`).
- 아이콘: `icons/paths.ts`가 원본, `BIcon`으로만 그린다. 유니코드 기호를 아이콘으로 쓰지 않는다. 아이콘은 장식(`aria-hidden`)이고 이름은 버튼이 갖는다.
- 뷰어는 테마와 무관하게 `data-theme="dark"`로 그린다.

## 4. 컴포넌트 명세

| 컴포넌트       | 레이어    | 상태                                                   | 접근성                                 |
| -------------- | --------- | ------------------------------------------------------ | -------------------------------------- |
| `BTile`        | Structure | 기본 · 선택 가능(`interactive`)                        | `interactive`면 button 역할, 포커스 링 |
| `BMetricTile`  | Structure | 값 · 진행 막대(선택)                                   | 값은 텍스트로 노출                     |
| `BMediaTile`   | Structure | 이미지 · 로딩 · 잠재 미리보기(진행에 따라 선명) · 영상 | `alt` 필수, 미리보기는 장식            |
| `BPressButton` | Control   | raised · pressed(active) · disabled · `on-glass`       | 최소 44px, 강조색으로 상태 이중 표시   |
| `BDial`        | Control   | 값 · 단위 · 포커스                                     | `role="spinbutton"`, ↑/↓ 키            |
| `BSegmented`   | Control   | 선택 · 넘침 시 스냅 스크롤                             | `radiogroup`, ←/→ 키                   |
| `BChip`        | Control   | off · on                                               | `aria-pressed`                         |
| `BToggle`      | Control   | off · on · disabled                                    | `role="switch"`                        |
| `BWell`        | Control   | 빈 값 · 입력 중                                        | 실제 `textarea`                        |
| `BGlassBar`    | Surface   | 항목 · 현재 항목                                       | `nav` + `aria-current`                 |
| `BHud`         | Surface   | 진행률 · 남은 시간                                     | `role="status"`                        |
| `BSheet`       | Surface   | 열림(손잡이)                                           | `role="dialog"`                        |
| `BToast`       | Surface   | 메시지 · 복구 동작                                     | `role="status"`, 포인터·포커스 중 멈춤 |

## 5. 상태 표시 규칙

- 눌림·선택은 그림자만으로 표시하지 않는다. 항상 `--tint-ink` 글자색이나 `--tint` 채움을 함께 쓴다(WCAG 1.4.1 색 외 단서 + 1.4.11 비텍스트 대비).
- 강조색은 역할별 토큰 둘: `--tint`는 채움(그 위 글자는 `--on-tint`), `--tint-ink`는 바탕 위 글자. 대비는 `tokens.test.ts`가 검사한다.
- 비활성은 평면(그림자 없음)으로 그린다. 눌림(inset)은 '켜짐' 문법이므로 비활성에 쓰지 않는다. 주 버튼 비활성은 옅은 강조색 평면으로 위계를 유지한다.
- 색은 신호다. 평소엔 무채색이고 의미가 생길 때만 톤을 켠다: `active`(지금 작업 중, `--tint`) · `warning`(사용률 75% 초과·켜는 중) · `danger`(90% 초과·꺼짐·실패) · `success`(완료). 톤 이름의 원본은 `Stat`의 `StatTone`, 단계 경계는 web 어댑터(`metrics`)가 정한다.
- 진행 중은 `BHud`의 링, 완료는 결과 이미지 자체, 실패는 `--danger` + 복구 동작.

## 6. Do / Don't

- Do: 새 컴포넌트는 먼저 레이어를 정하고 해당 폴더(`structure/` `control/` `surface/`)에 둔다.
- Do: Storybook에 라이트·다크 모두의 상태별 스토리를 둔다.
- Do: 스토리는 독자별 입구에 둔다. 부품 상태는 `Components/<레이어>/<묶음>`, 조립된 화면의 사용자 상황은 `App/<기능>`(명세 ID·`review` 태그). 한 단계가 5개를 넘으면 하위 묶음으로 쪼갠다(`UI-001`).
- Don't: primitive 토큰·임의 색을 컴포넌트에 하드코딩하지 않는다.
- Don't: ComfyUI 노드·위젯 모양을 재정의하지 않는다(`ADR-0001`).
- Don't: `backdrop-filter`를 Surface 레이어 밖에서 쓰지 않는다. `prefers-reduced-transparency`에서는 불투명 대체.
