# C1 · 시스템 맥락

- 상위: `PRD` · 하위: `C2`

```mermaid
flowchart LR
  user[사용자<br/>데스크톱·휴대폰 브라우저]
  agent[AI 에이전트<br/>MCP 클라이언트]
  guest[참여자<br/>함께 쓰기 초대]
  bitten[bitten<br/>데스크톱 앱·web·host]
  issuer[라이선스 발급<br/>Discord 봇]
  comfy[ComfyUI 엔진 0..N<br/>이 PC 또는 LAN]
  ts[Tailscale tailnet]
  user -->|PWA| bitten
  user -.->|원격| ts -.-> bitten
  guest -.->|게스트 tailnet| bitten
  agent -->|MCP| bitten
  user -->|후원 확인| issuer -.->|서명 토큰| bitten
  bitten -->|HTTP·WS| comfy
```

- ComfyUI가 정본(워크플로·모델·노드). bitten은 조작면이다(`ADR-0001`).
- 엔진은 0대에서 시작한다(`CFG-001`, `HOST-004`). 원격은 tailnet 안에서만, 공개 인터넷 노출 없음.
- 범위 밖: 추론 엔진, 결제, 원격 접속망 자체.
