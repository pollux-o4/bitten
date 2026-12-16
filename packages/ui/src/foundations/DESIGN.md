---

name: bitten
version: 1.0.0
direction: 결과물이 주인공 · 용도 토큰 · 재질은 화면이 고름
themes: [light, dark]
token-source: packages/ui/src/tokens/tokens.ts
token-format: W3C DTCG 2025.10 개념(타입·별칭·테마) · 파일 형식 = TS 객체
---

# bitten 디자인 시스템

- 화면 규칙의 유일한 원본 · 값 원본 = `tokens.ts`(`tokens.css`는 생성물) · 노드 에디터 = ComfyUI 원본(`ADR-0001`)
- 여기엔 검사로 지키는 경계와 접근성만 · 나머지 표현은 화면마다 자유

## 0. 방향

- 주인공 = 결과물(이미지·영상) · UI는 비켜선다
- 색 = 신호 · 평소 무채색, 강조는 와인 하나
- 덜어내기 우선: 새 장식보다 기존 토큰 조합

## 1. 토큰

| 계층      | 예                                                    | 경계                    |
| --------- | ----------------------------------------------------- | ----------------------- |
| Primitive | `--p-wine-700`                                        | 컴포넌트 직접 참조 ✕    |
| Semantic  | `--canvas` `--tile` `--ink` `--tint`                  | 테마가 값을 바꾸는 지점 |
| Surface   | `--control` `--field` `--raise` `--inset` `--glass-*` | ui 부품 안에서만        |

- 이름 = 값 아닌 용도(`--tint` ○ `--wine` ✕) · 두 테마 = 같은 키 집합(타입 강제)
- 크기·간격·모서리·모션 = 테마 무관 `scale`

## 2. 표면

- 층 = 바탕(`--canvas`) < 칸(`--tile`) < 조작부(`--control`) · 입력 칸 = `--field` · 떠 있는 것 = `--glass-*`
- 층은 명도 차 + 1px 선으로 먼저 구분, 그림자(`--raise`)는 떠 있음을 말할 때만
- 재질(평면·유리·입체)은 강제하지 않는다 · 한 요소 = 한 재질
- 공용 동작(`measure/`·`motion/`)은 어느 부품이든 쓴다
- 칩 줄 = 넘기기(`.b-scroll-x`) 또는 줄바꿈 · 줄바꿈 칩 폭 상한 11rem, 넘친 이름은 말줄임 + 전체 이름 title

## 3. 테마

- `light`·`dark` · `<html data-theme>` 강제, 없으면 `prefers-color-scheme`
- 테마 = 토큰 값만 교체 · 컴포넌트 테마 분기 ✕ · 뷰어·그래프 캔버스 = 항상 다크

## 5. 상태와 색

- 강조색 = 와인 · 라이트 `wine-700` · 다크 `wine-500`(글자 `wine-300`) · 위 글자 흰색
- 톤: `active`(`--tint`) · `warning` · `danger` · `success` · 원본 = `StatTone`
- 상태 = 색 + 다른 단서(아이콘·문구·선) 병행 · 비활성 = 투명도
- 모션: 목록 = `UI-006` · 곡선은 뜻으로(나타남 `--ease-out` · 이동 `--ease-in-out` · 시트 `--spring`) · `pnpm motion`이 강제
- 아이콘 = `icons/paths.ts` · `BIcon` · 장식(`aria-hidden`), 이름은 버튼에
- 기다림·오류·끊김·잠김 = `UI-012`(상태 목록 · 되돌리기 우선 · 오류 = 무슨 일 · 할 일)

## 6. 경계 (검사로 강제)

- primitive·임의 색 하드코딩 ✕ · `backdrop-filter` = 떠 있는 표면만, `prefers-reduced-transparency` → 불투명
- ComfyUI 노드·위젯 모양 재정의 ✕
- 접근성: WCAG 2.2 AA · 글자 4.5:1 · 강조·진행 3:1(`tokens.test.ts`) · 터치 44px · 포커스 링 · 키보드
- 스토리: 부품 `Components/<묶음>` · 화면 `App/<기능>` · 라이트·다크 둘 다 · 한 단계 5개 초과 → 하위 묶음(`UI-001`)
- 버전: 토큰 삭제·개명 major · 추가 minor · 값 조정 patch · 반복 지적 = 문장 대신 검사
