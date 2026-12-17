# M1 원클릭 ComfyUI 자동 설치·GPU 런타임 감지

- 목표: 새 PC에서 클릭만으로 GPU 런타임을 감지하고 ComfyUI 엔진을 자동 설치·기동
- 근거: 로컬 호스트·다중 ComfyUI 엔진 연동 및 데스크톱 Tauri 셸 골격은 동작하나 신규 PC 자동 설치·GPU 런타임 감지 흐름 미완
- 계약: DESK-001 · DESK-002 · CFG-001
- 검사: DESK-001, host_004_gpu_runtime_detect, host_005_comfy_autoinstall, host_005_install_wired
- 승인: 대용량 런타임·모델 다운로드 및 GPU 실행 시 사용자 사전 승인(GPU-001)
- 리팩토링: apps/desktop 설치 오케스트레이터 · 플랫폼별 GPU 감지와 엔진 부트스트랩 분리
