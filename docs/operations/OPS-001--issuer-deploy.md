# OPS-001 · 발급 서버(Cloud Run) 배포·연결

- 대상: `ISS-001` 발급 서버 · 위치: GCP `bitten-cloud-ops` · 서울(`asia-northeast3`) · 서비스 `bitten-issuer`
- 배포는 외부 공개 작업이라 매번 창업자 승인 후 실행한다.

## 비밀값 위치

| 값              | 위치                                                                   |
| --------------- | ---------------------------------------------------------------------- |
| 서명 개인키     | Secret Manager `bitten-issuer-key`(서비스 계정 `bitten-issuer`만 접근) |
| Discord 봇 토큰 | 로컬 `.env`(`DISCORD_BOT_TOKEN`) · 명령 등록에만 사용                  |
| 공개키·ID       | 창업자 Drive 보관 문서 · Cloud Run 환경 변수                           |

## 재배포

1. 최초 한 번 `mise run issuer:login`: `bitten` 전용 gcloud 프로필로 로그인한다. 인증 정보는 사용자 gcloud 설정에 남는다.
2. `mise run issuer:deploy`: 커밋된 `apps/issuer`(HEAD)만 묶어 기존 서비스에 배포한다. 환경 변수·비밀 참조·공개 접근은 서비스 설정을 그대로 쓴다.

## 최초 Discord 연결

1. Discord 개발자 포털 › General Information › Interactions Endpoint URL에 Cloud Run 주소 입력(저장 시 Discord가 PING으로 확인).
2. `pnpm --filter @bitten/issuer register`로 `/license` 등록.

## 확인

- 서명 없는 POST → 401.
- 후원 역할 계정의 `/license` → 본인만 보이는 토큰, 역할 없는 계정 → 거절 안내.
