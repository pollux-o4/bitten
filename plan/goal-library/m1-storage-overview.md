# m1 · 모델 저장소 현황·정리 제안

- 목표: `goal-library` · 선행: 없음 · 근거: `PRD` 모델 라이브러리 「저장소 현황」
- 검사: lib_001_duplicate_by_hash, lib_001_unused_models, lib_001_broken_files, lib_001_cleanup_goes_to_trash

## 범위

- 엔진이 보고한 모델 폴더만(`CFG-001`) 훑어 같은 해시 중복·워크플로에서 안 쓰는 모델·깨진 파일을 보여 준다.
- 정리는 동의 후 휴지통 우선. 명세 `LIB-001`을 먼저 쓴다.

## 완료 조건

- 검사 줄의 테스트 통과(임시 폴더·가짜 ComfyPort). 해시 계산은 크기 같은 파일끼리만(시간 절약).
