# JOB-003 · 작업·에셋 영속화

- 저장소: `BITTEN_DATA_DIR/bitten.db`(SQLite, `node:sqlite`). 이미지 파일은 같은 폴더의 `<assetId>.png`.
- 재시작 후
  - 끝난 작업과 에셋이 그대로 보인다.
  - 끝나지 않은 작업은 저장된 엔진 prompt id로 폴링을 이어 간다(엔진이 결과를 갖고 있으면 done).
- 이전 `assets.json`이 있으면 첫 실행에 가져오고 `assets.json.migrated`로 이름을 바꾼다.
- 테스트는 같은 구현을 `:memory:`로 쓴다(구현 하나).
- 검증: `job_003_*`.
