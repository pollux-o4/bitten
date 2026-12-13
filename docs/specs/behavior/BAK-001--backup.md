# BAK-001 · 백업·내보내기·되살리기

- 상태: active · 목표: `goal-backup/m1` · 계약: `packages/contracts/src/backup.ts`

## 동작

1. **전체 백업** (`POST /api/backup?vault=0|1`)
   - `AssetService`로 라이브러리·휴지통 자산을 읽고, `vault=1`이고 잠금 해제된 경우에만 비밀 폴더 암호문을 포함한다(기본 제외).
   - `manifest.json` (`version: 1`, `createdAt`, `assets`, `customs`, `models`)과 `images/<id>.png`를 `ZipBuilder`로 묶어 `bitten-백업-YYYY-MM-DD.bitten` 첨부 파일로 내려준다.
   - 시작 전 `ensureSpace`로 여유 공간을 확인한다.

2. **미리보기** (`POST /api/backup/preview`)
   - zip CRC32와 `manifest.json` 버전을 검증해 `BackupPreviewDto`를 반환한다. 저장소는 변경하지 않는다.
   - 손상된 zip이나 알 수 없는 버전은 `400 backup.invalid`로 거부한다.

3. **되살리기** (`POST /api/backup/restorations?mode=merge|replace`)
   - `sha256`이 이미 있으면 건너뛰고 새 자산만 `store.assets.put`으로 넣는다.
   - 중간 실패 시 Command 목록을 역순 실행해 이번에 들인 것을 되돌린다.

4. **사진 내보내기** (`POST /api/assets/exports`)
   - `YYYY-MM 생성/YYYY-MM-DD_HH-MM_모델.png` 경로로 zip을 만든다.
   - PNG `IEND` 앞에 `tEXt` 청크(`workflow`, `prompt`)를 넣어 ComfyUI(`getWorkflowDataFromFile`)에서 바로 읽히게 한다.
