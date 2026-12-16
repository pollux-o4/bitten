# ASSIST-001 · AI 도우미 채팅

사용자가 가진 OpenAI 호환 LLM 서버 중 쓰는 연결 하나에 붙는 채팅(연결 목록 관리는 `ASSIST-003`). 프롬프트 쓰기·다듬기와 문제 해결을 돕는다. LLM 실행·설치는 범위 밖이며 bitten은 주소만 연결한다(OS 무관). 결정 이유는 `ADR-0019`.

- 화면 이름은 **Grub**(bitten을 한 입 뜯어먹은 애벌레). 캐릭터 `BGrub`이 떠 있는 단추·머리·첫 화면·기다림에 나오고, 기분은 쉼(idle)·생각(think, 첫 글자 전)·받는 중(chew) 셋이다. 코드·API 이름은 `assist`를 유지한다.

## 연결

- 서버 종류에 묶이지 않도록 LLM은 포트(`LlmPort`) 뒤에 두고, 어댑터는 `GET /v1/models`(확인)와 `POST /v1/chat/completions`(대화) 두 경로만 쓴다. Ollama·LM Studio·llama.cpp·vLLM·클라우드가 같은 코드로 붙는다.
- 설정값: `url`(필수), `key`(선택, `Authorization: Bearer`), `model`(선택, 없으면 요청에서 뺀다). 기본값은 꺼짐·주소 없음(`CFG-001`).
- 호출은 host가 대신한다(web → `/api/assist/*` → LLM). 휴대폰은 PC의 localhost에 닿지 않고, 키를 브라우저에 두지 않기 위해서다.
- 키는 host 저장소(`data/`)에만 두고 응답에는 끝 4자 표시 `keyHint`만 싣는다(`ASSIST-003`). 키·대화 내용은 로그에 남기지 않는다.

## 켜기

- 주소의 연결 확인(`/v1/models` 20초 이내 성공)이 있어야만 켜진다. host는 `enabled=true` 저장 직전에 다시 확인하고, 실패하면 409로 거절하고 원인을 코드로 나눈다(`assist.unreachable` · `assist.keyRejected` · `assist.notCompatible`). 대화 중 401/403은 `assist.keyRejected`로 끝낸다.
- 설정 › AI 도우미: 연결 추가(주소 → `연결 확인` 성공 시 저장)로 쓰는 연결이 생기면 스위치가 살아난다. 켜기는 사용자가 스위치로 한다. 쓰는 연결을 지우면 꺼진다.
  - 점진적 공개: 키 칸은 저장된 키·입력·`API 키 추가`가 있을 때만, 스위치는 켤 수 있거나 켜져 있을 때만 보인다(`apps/web/features/ASSIST-001.feature`).
- 꺼져 있으면 떠 있는 단추를 그리지 않고 LLM 호출도 없다. 꺼진 채 대화를 보내면 409 `assist.disabled`.

## 대화

- 응답은 SSE `data: AssistEvent`(`delta` · `thinking` · `done` · `error`). 생각은 표시만 하고 다음 요청에 넣지 않는다. 실패한 답도 다음 요청에서 뺀다.
- 사용자가 멈추거나 창을 닫으면 host가 LLM 요청을 끊는다.
- 답의 코드 블록은 `복사` · `홈에서 쓰기`(홈 프롬프트로 보냄)를 단다. 답 글은 HTML로 넣지 않고 문단·목록·코드·굵게만 그린다.

## 함께 쓰는 사람

- 참여자(`SHARE-001`)에게는 방장이 함께 쓰기에서 `친구도 Grub 쓰기`를 켰을 때만 열린다(기본 꺼짐, 스위치는 `SHARE-001` 13). 같은 연결·같은 Grub 화면을 쓰고, 연결·켜기는 도우미 설정, 누가 쓰는지는 함께 쓰기에서 정한다.
- 허용이 꺼졌거나 방장 도우미가 꺼지면 참여자 상태는 `enabled: false`(단추 없음)이고 대화는 403 `assist.notShared`(스트림 전). 대화 창이 열린 채 막히면 창은 닫힐 때까지 남아 그 사유를 보인다. 참여자 화면은 앱으로 돌아올 때 상태를 다시 읽는다.
- 참여자 설정 › Grub 도우미: 열렸으면 `Grub 단추 보이기` 스위치(이 기기에만 기억, 끄면 단추를 숨김)와 모델 이름, 닫혀 있으면 "아직 쓸 수 없음 · 방장이 열어 주면 여기서 켤 수 있음". 여는 권한은 방장만. Storybook `App/참여자/설정/Grub`.
- 참여자 경로는 `/api/member/assist`(켜짐·모델 이름만, 주소·키 표시 없음) · `/api/member/assist/chat`(대화).
- 참여자 사진은 기기에서 줄인 바이트만 받는다. 갤러리 id(방장 그림)를 실으면 403 `share.notAllowed`.
- 사람마다 1분에 `ASSIST_MEMBER_PER_MINUTE`번까지. 넘치면 429 `assist.busy`(스트림 전).
- 참여자 화면의 `홈에서 쓰기`도 참여자 홈 프롬프트로 보낸다.

## 화면

- 넓은 화면: 오른쪽 아래 떠 있는 단추가 같은 자리에서 카드로 자란다. 좁은 화면: 탭 바 위 단추 → 아래에서 올라오는 시트.
- 뷰어가 열렸거나 host가 끊겼거나 고르기 작업 바가 있으면 단추를 숨긴다.
- 상태: 첫 화면(인사·시작 문장 셋) · 기다림(점 셋) · 생각 중(접힌 생각) · 답 받는 중(끝 점, 보내기 자리가 멈추기) · 실패(위험색 한 줄 + 다시 시도).

## 캐릭터 Grub

- 같은 상태를 글과 함께 표정으로도 알린다(장식, 스크린리더에 읽히지 않음).
- 채팅(떠 있는 단추·패널 머리): 마지막 답이 실패 → `oops` · 답을 기다리고 마지막 말에 사진이 있음 → `read` · 그 밖에 첫 글자 전 → `think` · 답 받는 중 → `chew` · 쉼 → `idle`.
- 설정 연결 상태: 연결 전 → `sleep` · 확인 중 → `connect` · 확인됨 → `yay` · 켜짐 → `idle` · 실패 → `oops`.
- 판정 규칙은 `@bitten/ui`의 `chatMood`·`linkMood` 하나가 정본, 사례는 `apps/web/features/ASSIST-001.feature`.

## 검증

- `assist_001`: 계약(SSE 조각 해석·주소 규칙) · host(켜기 관문·키 비노출, 스트림 조립, JSON 호환·끊김, 참여자 관문 `apps/host/features/ASSIST-001.feature`) · web(대화 규칙, 답 글 나누기).
- Storybook `App/설정/도우미` · `Components/Surface/Sheet/Chat`.
