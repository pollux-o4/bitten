# M1 모델 라이브러리 고도화(새 모델 알림)

- 목표: GPU 적합도 기반 새 모델 알림 구현
- 근거: 저장소 정리 및 카탈로그 기초는 구현 완료되었으나 새 모델 알림·콘텐츠 기준은 명세 및 구현 전
- 계약: LIB-001 · NOTI-001
- 검사: LIB-001, wf_002_fit_library, lib_new_model_notify
- 리팩토링: apps/web lib/modelLibrary · 엔진별 GPU·RAM 조회를 store 한 곳으로(템플릿 판정과 공유)
