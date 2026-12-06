---

name: bitten
version: 0.2.0
direction: hybrid — bento structure · neumorphic controls · glass surfaces
themes: [light, dark]
primitives:
orange-500: "#ff6a3d"
orange-400: "#ff7a4d"
green-500: "#30d158"
green-600: "#34c759"
red-500: "#ff453a"
gray-50: "#e6e9ef"
gray-900: "#1d2026"
gray-850: "#24272e"
gray-800: "#2a2e36"
gray-950: "#181a1f"
semantic:
light:
canvas: "{gray-50}"
tile: "{gray-50}"
ink: "#1c1c1e"
ink-muted: "#6b7280"
tint: "{orange-500}"
success: "{green-600}"
danger: "#ff3b30"
neu-light: "#ffffff"
neu-dark: "#b9bfca"
glass-fill: "rgba(255,255,255,.55)"
glass-edge: "rgba(255,255,255,.70)"
dark:
canvas: "{gray-900}"
tile: "{gray-850}"
ink: "#f2f2f7"
ink-muted: "#9aa0aa"
tint: "{orange-400}"
success: "{green-500}"
danger: "{red-500}"
neu-edge: "rgba(255,255,255,.12)"
neu-well: "{gray-950}"
glass-fill: "rgba(30,32,38,.50)"
glass-edge: "rgba(255,255,255,.14)"
typography:
font-sans: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', system-ui, 'Apple SD Gothic Neo', 'Pretendard', sans-serif"
font-mono: "'SF Mono', ui-monospace, Menlo, monospace"
scale: { caption: 11, footnote: 12, body: 15, title: 17, metric: 24, large-title: 30 }
spacing: { unit: 4, gap-tile: 12, pad-tile: 14, pad-screen: 14 }
radius: { control: 16, tile: 24, sheet: 32, pill: 9999 }
elevation:
neu-raised: "6px 6px 14px neu-dark, -6px -6px 14px neu-light"
neu-pressed: "inset 4px 4px 8px neu-dark, inset -4px -4px 8px neu-light"
glass-blur: "blur(20px) saturate(170%)"
motion: { fast: 120ms, base: 240ms, spring: "cubic-bezier(.32,.72,0,1)" }
touch-target-min: 44
---

# bitten 디자인 시스템

DESIGN.md 형식(YAML 토큰 + 서술 명세). 토큰의 원본은 이 front matter, 구현은 `packages/ui`(`tokens.css` · 컴포넌트 · Storybook). 노드 에디터는 ComfyUI 원본 토큰을 쓰며 이 시스템 밖이다(`ADR-0001`).

## 1. 토큰 계층

| 계층      | 이름 예                              | 누가 쓰나              | 규칙                                       |
| --------- | ------------------------------------ | ---------------------- | ------------------------------------------ |
| Primitive | `--p-orange-500`                     | semantic 토큰만        | 컴포넌트가 직접 참조 금지                  |
| Semantic  | `--canvas` `--tile` `--ink` `--tint` | 모든 컴포넌트          | 테마(light/dark)가 값을 바꾸는 유일한 지점 |
| Layer     | `--neu-raised` `--glass-fill`        | 해당 레이어 컴포넌트만 | 다른 레이어에서 쓰면 경계 위반             |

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
- 다크에서 뉴모피즘 그림자는 보이지 않으므로 `--neu-raised`를 얇은 밝은 테두리, `--neu-pressed`를 어두운 안쪽 음영으로 치환한다(토큰에서 처리).
- 뷰어 이미지 영역은 테마와 무관하게 검정 배경.

## 4. 컴포넌트 명세

| 컴포넌트       | 레이어    | 상태                                             | 접근성                                 |
| -------------- | --------- | ------------------------------------------------ | -------------------------------------- |
| `BTile`        | Structure | 기본 · 선택 가능(`interactive`)                  | `interactive`면 button 역할, 포커스 링 |
| `BMetricTile`  | Structure | 값 · 진행 막대(선택)                             | 값은 텍스트로 노출                     |
| `BMediaTile`   | Structure | 이미지 · 로딩 · 영상(길이 태그)                  | `alt` 필수                             |
| `BPressButton` | Control   | raised · pressed(active) · disabled · `on-glass` | 최소 44px, 강조색으로 상태 이중 표시   |
| `BDial`        | Control   | 값 · 단위 · 포커스                               | `role="spinbutton"`, ↑/↓ 키            |
| `BChip`        | Control   | off · on                                         | `aria-pressed`                         |
| `BToggle`      | Control   | off · on · disabled                              | `role="switch"`                        |
| `BWell`        | Control   | 빈 값 · 입력 중                                  | 실제 `textarea`                        |
| `BGlassBar`    | Surface   | 항목 · 현재 항목                                 | `nav` + `aria-current`                 |
| `BHud`         | Surface   | 진행률 · 남은 시간                               | `role="status"`                        |
| `BSheet`       | Surface   | 열림(손잡이)                                     | `role="dialog"`                        |

## 5. 상태 표시 규칙

- 눌림·선택은 그림자만으로 표시하지 않는다. 항상 `--tint` 글자색이나 채움을 함께 쓴다(WCAG 1.4.1 색 외 단서 + 1.4.11 비텍스트 대비).
- 진행 중은 `BHud`의 링, 완료는 결과 이미지 자체, 실패는 `--danger` + 복구 동작.

## 6. Do / Don't

- Do: 새 컴포넌트는 먼저 레이어를 정하고 해당 폴더(`structure/` `control/` `surface/`)에 둔다.
- Do: Storybook에 라이트·다크 모두의 상태별 스토리를 둔다.
- Don't: primitive 토큰·임의 색을 컴포넌트에 하드코딩하지 않는다.
- Don't: ComfyUI 노드·위젯 모양을 재정의하지 않는다(`ADR-0001`).
- Don't: `backdrop-filter`를 Surface 레이어 밖에서 쓰지 않는다. `prefers-reduced-transparency`에서는 불투명 대체.
