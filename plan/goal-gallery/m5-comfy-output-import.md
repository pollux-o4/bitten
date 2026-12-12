# m5 · ComfyUI에서 만든 사진도 갤러리로

- 목표: `goal-gallery` · 선행: `goal-core/m1`, `m1` · 기준: `ADR-0001`(ComfyUI가 정본)
- 검사: gal_005

## 범위

- ComfyUI 편집기에서 직접 만든 결과도 bitten 갤러리에 자동으로 들어온다. 사용자는 어디서 만들었는지 신경 쓰지 않는다
- 출처 표시(작은 배지 "ComfyUI에서 만듦"), 생성 정보는 PNG 안 `workflow`·`prompt`에서 읽어 "다시 만들기"가 된다

## 설계

- 엔진 history(`/history`) 또는 웹소켓 `executed` 이벤트를 `ComfyPort`가 구독 → bitten 작업이 아닌 결과만 가져온다. 이미 있는 것은 sha256으로 건너뜀(중복 0).
- 가져온 뒤 엔진 `output/` 원본은 그대로 둔다(ComfyUI 화면과 충돌 없음). 단 영구 삭제와 비밀 폴더 이동 때는 `output/` 원본도 지운다(삭제 후 원본이 남으면 다음 가져오기·ComfyUI 화면에 되살아나고, 비밀 사진은 평문으로 남는다 → `goal-gallery/m3` 누출 방지). 영구 삭제 확인 창이 이를 안내한다.
- 원본 위치: `.env`의 `BITTEN_OUTPUT_DIRS`(엔진별 `output/`). 같은 상대 경로에 sha256이 같은 파일만 지운다(다른 엔진의 동명 파일 보호).
- 재시작 시 마지막으로 본 history 위치부터 이어서 가져온다(O(새 항목)).

## 완료 조건

- Vitest(가짜 ComfyPort): bitten 밖 실행 결과 1건 → 갤러리 1건, 같은 결과 재수신 시 0건, 재시작 후 놓친 항목 이어 가져옴, 영구 삭제·비밀 이동 시 `output/` 원본 제거(`gal_005_purge_removes_engine_output`·`gal_005_vault_move_removes_engine_output`)
- Playwright: 가져온 사진에 출처 배지, "다시 만들기" 동작
