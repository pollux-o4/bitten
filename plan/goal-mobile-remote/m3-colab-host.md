# M3 Colab 원클릭 호스트

- 목표: Colab 노트북 한 번 실행으로 ComfyUI·bitten 호스트·RemoteWorker 노드 기동, 모델은 CDN 직접 내려받기, 중계 QR로 폰·PC 연결
- 선행: m2-phone-field-test
- 근거: 별도 PC 없이 클라우드 GPU를 호스트로 쓰는 경로 부재. 연결은 Colab 아웃바운드만 가능한 중계(`RELAY-001`)로 한정
- 계약: HOST-006 · RELAY-001 · HOST-003
- 검사: HOST-006, host_006_colab_boot, host_006_cdn_model_fetch, host_006_relay_pair_flow, host_006_session_end_notice
- 리팩토링: apps/host 기동 경로 · 로컬 PC·Colab 기동 차이를 런타임 프로필 하나로 분리
