# GEN-002 · 모델 프리셋

- 상태: superseded · 대체: `ADR-0005`(내장 레시피 없음, 생성·편집은 사용자 워크플로 실행 `WF-002`·`CUS-001`). 아래는 기록용이며 코드에 없다.

- 프리셋 = 워크플로 레시피 한 개(`packages/comfy/src/templates.ts`가 원본). 증류 모델이라 CFG 1, 빈 부정 조건.
- 제공: Z-Image Turbo(8단계), Krea 2 Turbo(10단계), Qwen Image 2.1 Turbo(6단계).
- 엔진에 UNET·CLIP·VAE 파일이 모두 있을 때만 그 엔진의 `models()`에 나온다.
- 크기는 SIZE-001(1MP 고정)을 따른다.
- 검증: `gen_002_*` 그래프 단위 테스트, `BITTEN_GPU=1`이면 프리셋 × 비율 GPU 통합 테스트.
