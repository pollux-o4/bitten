# M1 모델 라이브러리 고도화(새 모델 알림·LoRA 자동 분류)

- 목표: GPU 적합도 기반 새 모델 알림과 safetensors 헤더·해시 조회 기반 LoRA 자동 분류·제안 구현
- 근거: 저장소 정리 및 카탈로그 기초는 구현 완료되었으나 새 모델 알림·LoRA 자동 분류·콘텐츠 기준은 명세 및 구현 전
- 계약: LIB-001 · NOTI-001
- 검사: LIB-001, lib_new_model_gpu_fit_notify, lib_lora_safetensors_classify
- 리팩토링: packages/domain 모델 메타데이터 파서 · safetensors 헤더 판독을 순수 도메인 모듈로 격리
