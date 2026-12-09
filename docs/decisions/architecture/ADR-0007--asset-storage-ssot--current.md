# ADR-0007: 자산 저장 정본

- 상태: 승인됨
- 관련: `plan/goal-core/m1-asset-core.md`

## 결정

- 이미지 정본은 bitten 데이터 폴더(`data/`) 하나. ComfyUI `input/`은 실행용 복사본만 둔다(표준 `LoadImage`는 `input/`만 읽는다). ComfyUI `output/`에 생긴 원본은 가져온 뒤에도 그대로 두되, 영구 삭제와 비밀 폴더 이동 때는 함께 지운다(같은 경로·같은 sha256일 때만). 폴더는 `.env`의 `BITTEN_OUTPUT_DIRS`로 알린다(`CFG-001`).
- 위치는 `assets.location: 'library'|'trash'|'vault'` 한 열. 기존 `hidden`은 `hidden=1 → trash`로 이관하고 제거한다.
- bitten 고유 상태(공식 워크플로 manifest·잠금 시도 기록)는 ComfyUI 폴더가 아니라 SQLite에 둔다. ComfyUI 폴더를 오염시키지 않는다.
