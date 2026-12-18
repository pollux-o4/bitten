# HOST-006 · Colab 원클릭 호스트

- 상태: draft · 상위: `PRD` 원격 · 연결: `RELAY-001` · 방장 기기: `SHARE-016` · 모델 받기: `WF-002` · 방향: `ADR-0041`

별도 PC 없이 Colab GPU VM을 bitten 호스트로 사용. 노트북 한 번 실행으로 ComfyUI·host를 띄우고, 폰은 중계로만 접속(Colab은 바깥으로 나가는 연결만 가능).

## 계약

1. **노트북**: `deploy/colab/bitten-colab.ipynb`. 순서는 GPU 확인(없으면 멈춤, 받은 GPU 이름·용량 출력) → ComfyUI(+RemoteWorker 노드, 기본 켬, 실패해도 호스트는 기동) → Node·bitten 설치·화면 빌드 → 실행·연결 QR. ComfyUI 원본 수정 없음.
2. **설정 위치**(`CFG-001`): 중계 주소·방 토큰은 Colab 보안 비밀에만. 엔진·폴더·포트는 노트북이 환경 변수로 넘기고 코드 기본값에는 금지. 시험 템플릿 이름은 노트북 매개변수(기본 `image_z_image_turbo`, 작은 모델·높은 호환성).
3. **기동 마무리**(`colab-main`): host가 뜬 뒤 루프백에서 화면과 같은 API만 호출(`ADR-0003`). 단계 `engine → template → models → pair`.
   - engine: `GET health`에서 엔진이 `up`이 될 때까지 대기.
   - template: 공식 템플릿을 워크플로로 가져옴(`WF-002` sync). 없으면 `template` 실패.
   - models: 없는 모델만 템플릿에 적힌 `https` 주소(CDN)에서 VM 모델 폴더로 직접 다운로드. Drive·외부 저장소 경유 금지(Drive 마운트에서 모델을 읽으면 로딩이 느림). 주소 없는 모델은 시작 전 거부, 실패·시간 초과는 `models` 실패.
   - pair: 중계가 설정되어 있으면 1회용 방장 코드(`SHARE-016`, 루프백 전용)와 중계 주소·키로 `<중계>/#pair/<코드>&k=<키>` 링크 생성. 중계가 없으면 `pair` 실패.
4. **결과**: stdout 마지막 줄 `BITTEN_READY <JSON>` — `{ok:true, link, workflow}` 또는 `{ok:false, stage, reason}`. 노트북은 링크를 QR로 그리고 링크를 외부 서비스로 전송 금지.
5. **재발급**: 코드는 2분·1회용이라 노트북의 다시 만들기 칸(체크했을 때만 실행, '모두 실행'에서는 건너뜀)이 실행 칸과 같은 `pair()`를 다시 호출(이미 있는 모델은 다운로드 생략).
6. **Chrome**: 워크플로 읽기(`ADR-0009`)용 Chromium은 VM이 root라 `--no-sandbox` 감싸개를 `BITTEN_BROWSER`로 전달.
7. **세션 종료 알림**: 노트북이 세션 끝 시각을 `BITTEN_SESSION_ENDS_AT`(epoch ms)로 넘기면 host는 `health.session {kind:'colab', endsAt}` 포함. 값이 없거나 숫자가 아니면 생략(일반 PC는 변화 없음).
   - 화면: 남은 시간이 15분 이하이면 상단 알림 한 줄("호스트가 N분 뒤 꺼짐"), 지나면 "호스트 세션 끝남". 남은 시간 계산은 domain `sessionLeft(endsAt, now)` 하나.
   - 세션이 끝난 뒤 새 실행은 판정(`HOST-007`)에서 `no`·`session`, 끝나기 전에 못 마칠 실행은 `no`·`ending`.

## 전환 예정(`ADR-0041`)

- 아래 계약은 현재 구현(Colab = 독립 bitten 방). 목표는 Colab = GPU 제공자(일꾼).
- 바뀔 부분: Colab VM은 ComfyUI + RemoteWorker 노드만 실행하고 방장 방의 엔진에 일꾼으로 연결. bitten host·화면 빌드·방장 코드 발급(3 pair·4·5) 제거 대상.
- 유지 부분: GPU 확인, 모델 CDN 직접 받기, 설정 위치(`CFG-001`), 세션 끝 시각 전달(7).

## 검증

- 시나리오: `apps/host/features/HOST-006.feature`(실제 host + 가짜 엔진·템플릿·다운로드로 링크까지, 중계 없음 실패)
- 단위: `host_006_*`(`apps/host/src/host-006.feature.test.ts`)
- 실기: Colab GPU에서 노트북 실행 → 폰 QR → Z-Image 생성(사람 확인, `GPU-001`)
