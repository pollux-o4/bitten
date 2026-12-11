---

name: bitten
version: 0.12.0
direction: hybrid — bento structure · neumorphic controls · glass surfaces
themes: [light, dark]
token-source: packages/ui/src/tokens/tokens.ts
token-format: W3C DTCG 2025.10 개념(타입·별칭·테마) · 파일 형식 = TS 객체
---

# bitten 디자인 시스템

- 화면 규칙의 유일한 원본 · Storybook `Foundations/DESIGN.md` = 이 파일 렌더 + 실제 컴포넌트 시연
- 토큰 값 원본 = `tokens.ts` · `tokens.css` = 생성물 · 값 옮겨 적기 ✕
- 노드 에디터 = ComfyUI 원본 · 이 시스템 밖(`ADR-0001`)
- 규칙 = 검사로 지키는 경계 + 접근성만 · 나머지 = 방향(판단 여지)

## 0. 방향

- 주인공 = 결과물(이미지·영상) · UI = 담기·만지기·띄우기
- 재질로 역할 구분: 담는 것(벤토) · 만지는 것(뉴모피즘) · 떠 있는 것(글래스)
- 색 = 신호 · 평소 무채색 + 와인 강조
- 무드 참고(선택): 잉크 선화(빈 상태·온보딩) · 세리프 편집 조판(큰 제목) · 번지는 빛(생성 중) · 종이 컷아웃 겹침(편집·비교)

## 1. 토큰

| 계층      | 예                                   | 경계                    |
| --------- | ------------------------------------ | ----------------------- |
| Primitive | `--p-wine-700`                       | 컴포넌트 직접 참조 ✕    |
| Semantic  | `--canvas` `--tile` `--ink` `--tint` | 테마가 값을 바꾸는 지점 |
| Layer     | `--neu-*` `--glass-*` `--tile-*`     | 해당 레이어 안에서만    |

- 크기·간격·모서리·모션 = 테마 무관 `scale`
- 이름 = 값 아닌 용도(`--tint` ○ `--wine` ✕)
- 두 테마 = 같은 키 집합(타입 강제)

## 2. 레이어

- 요소 1개 = 레이어 1개

| 레이어    | 재질         | 역할                         | 공통 표면·대표 컴포넌트                     |
| --------- | ------------ | ---------------------------- | ------------------------------------------- |
| Structure | 벤토 그리드  | 담기 · 칸 크기 = 중요도      | `BBentoGrid` `BTile` `BMediaTile`           |
| Control   | 뉴모피즘     | 만지기 · 돌출·눌림·움푹      | `.neu` `.neu-well` · `BPressButton` `BDial` |
| Surface   | 글래스모피즘 | 이미지 위에 떠서 조작부 운반 | `.glass` · `BGlassBar` `BHud` `BSheet`      |

- 중첩 방향: Structure ⊃ Control · Structure ⊃ Surface(이미지 위) · Surface ⊃ Control(`variant="on-glass"`)
- 경계 검사: `.neu`·`.glass`는 자기 레이어 폴더에서만 import(depcruise)
- 레이어 밖 공용 동작(크기 측정 `measure/`·움직임 `motion/`)은 어느 레이어든 쓰고, 레이어를 import하지 않는다
- 재질 메모
  - 벤토: 4열 기본 · `span` 1~4 · `rows` 1~2 · 사진 격자는 고른 3/6열
  - 뉴모피즘: 바탕과 같은 색 + 그림자 한 쌍(광원 좌상) · 약점 = 낮은 대비 → 강조색 병행
    - 높이 ∝ 크기: 타일 > 큰 조작부 `raised` > 한 줄 조작부 `md` > 홈 안 돌 `sm` · 이웃 그림자가 섞이면 한 단계 낮춤
    - 갈래 고르기 = 홈 하나 + 돌 하나(`BPalette`) · 선택지마다 돌출 ✕
    - 시트(Surface) 위 = 잉크: 그림자 없이 글·선만 · 하나 고르기 = 그림+이름+붓 밑줄(`BSegmented look="ink"`) · 순서는 글보다 그림(작은 원→큰 원) · 여러 개 = 선 길이가 개수인 목록(`BInkList`) · 묶음 = 1px 선 + 한 톤 바탕 칸(간격 6px · 그림자 ✕ · 칸 안의 칸 ✕)
  - 글래스: 반투명 채움 + 배경 흐림 + 밝은 위 테두리 · 단색 바탕 위에선 효과 없음

## 3. 테마

- `light`·`dark` · `<html data-theme>` 강제, 없으면 `prefers-color-scheme`
- 테마 = semantic·layer 토큰 값만 교체 · 컴포넌트 테마 분기 ✕
- 다크 바탕 = 짙은 회색(검정 위 그림자 소실) + 옅은 테두리
- 뷰어·그래프 캔버스 = 항상 다크

## 모션·아이콘

- 무엇이 어떻게 움직이는가 = `UI-006` 목록 · 전환 이름 원본 = `tokens/motion.css` · 길이 `--dur-*`(투명도 `--dur-fade`)
- 곡선은 뜻으로: 나타남·누름 `--ease-out` · 화면 안 이동 `--ease-in-out` · 시트·서랍·끌기 놓음 `--spring` · 색 `ease` · 반복 `linear` — `pnpm motion`이 강제
- 아이콘 원본 = `icons/paths.ts` · `BIcon` · 장식(`aria-hidden`), 이름은 버튼에

## 4. 컴포넌트

- 상태·접근성 계약 = 각 컴포넌트 스토리 · 라이트·다크 둘 다
- 스토리 위치: 부품 `Components/<레이어>/<묶음>` · 조립 화면 `App/<기능>` · 한 단계 5개 초과 → 하위 묶음(`UI-001`)
- 공통: 터치 대상 44px 이상 · 포커스 링 · 키보드 조작 · 역할(role)·이름 노출

## 5. 상태와 색

- 비율 60 · 30 · 10 = 바탕 · 글자·그림자 · 강조 (뷰어·미디어 타일 예외)
- 강조색 = 와인 · 라이트 `wine-700` · 다크 `wine-500` 채움(글자 `wine-300`) · 위 글자 흰색
- 톤: `active`(`--tint`) · `warning` · `danger` · `success` · 원본 = `StatTone`
- 상태 = 색 + 다른 단서(그림자·아이콘·문구) 병행
- 비활성 = 평면 · 눌림 그림자 = 켜짐 전용

## 6. 경계 (검사로 강제)

- primitive·임의 색 하드코딩 ✕
- `backdrop-filter` = Surface만 · `prefers-reduced-transparency` → 불투명
- `prefers-reduced-motion` → 길이 0
- ComfyUI 노드·위젯 모양 재정의 ✕(`ADR-0001`)

## 7. 접근성

- WCAG 2.2 AA · 글자 4.5:1 · 강조색·진행 막대 3:1 · 검사 `tokens.test.ts`

## 8. 운영

- 버전 = 머리말 `version` · 토큰 삭제·개명 major · 추가 minor · 값 조정 patch
- 절 번호 = 고정 ID(`DESIGN.md §N`) · 참조 깨짐 검사 `design-doc.test.ts`
- 반복 지적 = 문장 추가 대신 검사 추가
