# m4 · 이미지 재활용 (ComfyUI 호환)

- 목표: `goal-gallery` · 선행: `goal-core/m1`, `m1` · 계약: `EDIT-002` 갱신 · 기준: `ADR-0001`(새로 만들지 않고 UIUX만)
- 검사: gal_004

## 범위

- 이미 엔진 `input/`에 있는 사진은 다시 올리지 않고 그 이름을 쓴다
- 생성 결과를 다음 생성의 입력으로: 갤러리 상세 "입력으로 쓰기" → 편집·워크플로 실행 화면의 이미지 입력에 연결
- 이미지 고르기(BImagePick) 출처 탭: 기기 사진 · 갤러리 · 엔진 input

## 설계 (`goal-core/m1` 위)

- 경로는 `input/` 하나(표준 `LoadImage`). output 참조 분기 없음.
- Strategy `ImageSource.resolve() → ImageRef`, 세 출처 공통. 업로드는 `ensureInput(engine, assetOrBytes)` 헬퍼 하나로 모으고 `jobs.ts`·`workflows.ts`가 공유한다.
  - 저장된 `sha256`으로 엔진별 업로드 기록(SQLite) 조회 → 적중이면 `ComfyPort.inputExists(name)`로 실제 존재 확인 → 없으면 다시 올림.
  - 한 요청 안에서는 같은 이미지를 한 번만 올린다(지금 `count`장마다 반복 업로드하는 문제 해결).
- `contracts`의 `ImageInput`에 `{ engineInput: name }` 변형 추가.
- 출처 목록은 데이터로 받는다(OCP: 출처 추가 시 UI 수정 없음).

## 완료 조건

- Vitest(가짜 ComfyPort): 같은 이미지 두 번 선택 → 업로드 1회, `count=4` → 업로드 1회, 엔진에서 파일이 사라졌으면 재업로드, 결과→입력 변환이 실행 가능한 프롬프트
- Playwright: 갤러리 상세 "입력으로 쓰기" → 편집 화면 입력에 표시
