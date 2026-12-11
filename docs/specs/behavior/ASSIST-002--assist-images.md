# ASSIST-002 · 도우미 사진 질문

`ASSIST-001` 채팅에 사진을 붙여 묻는다. 결정 이유는 `ADR-0010`.

## 계약

- 사진은 사용자 말에만, 갤러리 `{kind:'asset', id}` 또는 PNG·JPEG·WebP `{kind:'data', url}`. 원격 주소는 거절. 한 요청 합계 4장(`ASSIST_IMAGE`).
- host는 모든 사진을 긴 변 1024px 이하·1MiB 이하 JPEG로 맞춰 글 뒤에 순서대로 `image_url`로 보낸다. 그림이 아니거나 없는 id면 LLM 호출 전에 400 `assist.image`.
- web은 최근 말부터 4장 예산으로 이전 사진을 다시 보낸다. 사진만 있는 말도 보낼 수 있다.

## 화면

- 채팅 입력 줄 왼쪽 사진 단추 · 붙여넣기 · 끌어 놓기. 보낼 사진은 입력 줄 위 작은 칸(빼기 단추), 4장이 차면 단추를 막고 한 줄 안내.
- 뷰어 도구 줄 `도우미에게 묻기`: 켜져 있고 갤러리(비밀 폴더 제외) 사진일 때만. 누르면 사진을 붙이고 채팅을 연다.

## 검증

- `assist_002`: 계약(형식·역할·합계) · host(정규화·전달, 잘못된 그림 거절) · web(사진 예산).
- Storybook `Components/Surface/Sheet/Chat` › Conversation.
