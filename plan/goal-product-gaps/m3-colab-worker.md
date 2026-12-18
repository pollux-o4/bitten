# M3 Colab을 GPU 제공자(일꾼)로 내 방 엔진에 연결

- 목표: Colab VM은 ComfyUI + RemoteWorker 노드만 실행, 방장 방 하나에서 Colab GPU를 워크플로 단계 일꾼으로 사용
- 근거: Colab 독립 방은 세션 끝에 방과 데이터 소멸, 방 전환 강제(`ADR-0041`)
- 계약: HOST-006 · HOST-007 · ADR-0041
- 검사: host_006_colab_worker_attach, host_007_worker_resource, host_006_e2e_colab_worker_run
- 리팩토링: deploy/colab 노트북 · bitten host 기동 단계 제거와 RemoteWorker 연결 단계 단일화
