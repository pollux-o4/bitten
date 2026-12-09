# m1 · 공통 핵심: 보관함 정본·정문·안전 이동

- 목표: `goal-core` · 상태: todo · 선행: 없음 · 후행: `m2` `goal-gallery/m2~m5` `goal-onboarding/m5` `goal-backup/m1` · 계약: 신규 `ADR-0007`(자산 저장 정본), `GAL-001` 갱신

## 왜 (파레토)

삭제·비밀 폴더·재활용·공식 워크플로·백업은 같은 세 연산의 조합이다. 셋을 먼저 일반화하면 각 기능은 얇은 조합만 남는다.

| 핵심 연산                       | 쓰는 곳                                                     |
| ------------------------------- | ----------------------------------------------------------- |
| ① 안전 이동 `relocate(ref, to)` | 삭제(→trash), 비밀(→vault), 복구, 휴지통 비우기             |
| ② 내용 주소 `sha256`            | 재활용 중복 제거, 공식 워크플로 수정 감지, 모델·백업 무결성 |
| ③ 정문 `AssetService`           | 목록·파일·수정·삭제·복원·생성 입력·MCP·SSE·백업             |

## 결정 (`ADR-0007`)

- 이미지 정본은 bitten 데이터 폴더(`data/`) 하나. ComfyUI `input/`은 실행용 복사본만 둔다(표준 `LoadImage`는 `input/`만 읽는다). ComfyUI `output/`에 생긴 원본은 가져온 뒤 정리 규칙은 `goal-gallery/m5`가 정한다.
- 위치는 `assets.location: 'library'|'trash'|'vault'` 한 열. 기존 `hidden`은 `hidden=1 → trash`로 이관하고 제거한다.
- bitten 고유 상태(공식 워크플로 manifest·잠금 시도 기록)는 ComfyUI 폴더가 아니라 SQLite에 둔다. ComfyUI 폴더를 오염시키지 않는다.

## 설계

- **데이터(SSoT)**: `assets`에 `location`·`sha256`·`source_id`·`pending_location` 열과 `sha256`·`source_id`·`(location, created_at)` 색인. 해시는 저장 시 1회 계산해 다시 읽지 않는다. 같은 해시 여러 행 허용(1:N).
- **포트(DIP·ISP)**: domain에 `BlobStore`(put/move/remove/exists/stat), `AssetRepo`(get/list/patch/setLocation), `Clock`(now). 지금의 거대한 `Store`는 역할별 포트로 나눈다(jobs·customs·engines·assets).
- **정문(Proxy + Specification)**: 모든 자산 접근은 `AssetService` 하나를 지난다. 내부에서 `visible(scope, session)` 조건 하나와 `VaultGuard`를 적용. 라우트·jobs·MCP는 `Store`의 자산 메서드를 직접 부르지 못한다(depcruise 규칙).
- **파일 응답**: `/api/assets/:id/file`도 정문 경유, 캐시는 `private, no-cache` + ETag(sha256)로 바꿔 숨긴·잠긴 사진이 브라우저 캐시에 남지 않게 한다.
- **안전 이동(Command + Memento + 기록)**: ① 행에 `pending_location` 기록 → ② 대상에 쓰기·fsync → ③ 행 `location` 확정 → ④ 원본 삭제. 재시작 시 `pending_location`이 남은 행을 다시 진행하거나 되돌린다. 일괄 작업은 Composite: 모든 대상 쓰기가 끝난 뒤 원본을 일괄 삭제(실패 보상 시 역복사 없음). 다른 볼륨이면 시작 전 여유 공간 확인.
- **변경 알림**: 위치·메타가 바뀌면 SSE `asset.changed` 한 종류로 알려 휴대폰·PC 화면이 같이 갱신된다(동시 사용 대비).
- **복잡도**: 해시 조회 O(log n)(SQLite 색인), 같은 볼륨 이동은 `rename` O(1), 휴지통 만료 청소 O(만료 건수 + log n), 계보 확인 `EXISTS(source_id=?)` O(log n).

## 완료 조건

- Vitest(임시 폴더·임시 SQLite·가짜 Clock): `core_` relocate 왕복 후 해시 동일, ②·③ 사이 크래시 주입 후 재시작 복구로 파일·행 일치, 같은 볼륨 이동 복사 0회
- Vitest: 마이그레이션 — 기존 `hidden=0/1` 행·`assets.json`이 `location`으로 무손실 이관, `hidden` 사용처 0건
- Vitest: `visible('normal')`가 trash·vault 0건, 잠긴 상태에서 파일·수정·복원·생성 입력·MCP 모두 거부
- depcruise: `AssetService` 밖에서 자산 저장소 직접 import 시 실패
- Vitest: 파일 응답 헤더에 `immutable` 없음
