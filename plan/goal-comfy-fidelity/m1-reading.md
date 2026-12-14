# m1 · 엔진 화면이 읽어 준 칸 모양

- 목표: `goal-comfy-fidelity` · 계약: `WF-002` · 근거: `ADR-0001`(원형 유지) · `ADR-0009`(해석은 ComfyUI 프론트엔드)
- 검사: wf_002_widget_kind, wf_002_widget_sockets
- 리팩토링: 위젯 종류·연결·소켓을 in-page 읽기 한곳에서 · SOLID·SSoT·GoF·복잡도, 테스트는 핵심만
