# m3 · OS 무관 동작

- 목표: `goal-onboarding` · 선행: 없음(m1과 병행 가능) · 계약: `CFG-001` 규칙 5
- 검사: host_003_models_and_tasks_normalize_windows_separators, cfg_001_forbids_proc_in_product, cfg_001_ci_three_os

## 범위

- 엔진이 준 모델 경로 비교 전 `\` → `/` 정규화(`packages/comfy` 보유 판정)
- 제품 코드의 OS 전용 의존 제거: `gpu-guard`의 `/proc/meminfo`는 읽기 실패 시 `os.freemem()`으로 대체
- `pnpm device-neutral`에 제품 코드의 `/proc/`·`child_process` 셸 호출 패턴 추가
- CI에 Windows·macOS 러너로 `pnpm test` 실행(설치형 앱 전 단계)

## 완료 조건

- Vitest: Windows 형식(`a\\b.safetensors`) `object_info` 픽스처로 보유 판정 통과
- `pnpm device-neutral`이 제품 코드에 `/proc/`를 넣으면 실패(시험 파일로 확인)
- CI 매트릭스(ubuntu·windows·macos)에서 `pnpm test` 녹색
