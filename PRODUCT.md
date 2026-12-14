# Product

디자인 도구(impeccable)가 읽는 제품 요약. 정본은 `PRD`·ADR이며 이 파일은 ID로 가리키기만 한다. 내용이 어긋나면 정본을 따르고 이 파일을 고친다.

## Platform

adaptive — PWA(`apps/web`)를 데스크톱 앱(Tauri)과 휴대폰 홈 화면에서 같은 화면으로 쓴다. 세로 휴대폰(360px)이 기준 폭(`UI-002`).

## Stack

Vue·Vite PWA · Node host 데몬 · ComfyUI 엔진(정본) · 공용 UI `packages/ui` · Storybook 검수(`ADR-0002`). 의존 방향은 `AGENTS.md` 구조 경계.

## Users

`PRD` 사용자 표: 처음 쓰는 사람 · 기존 ComfyUI 사용자 · AI 에이전트 사용자. 함께 쓰기(Pro)는 방장 · GPU 제공자 · 참여자(휴대폰), 역할 이름은 `GLOSSARY`.

## Product Purpose

앱 하나로 ComfyUI 준비부터 생성까지 클릭으로 끝내고 휴대폰에서도 쓴다(`PRD` 한 줄 정의).

## Positioning

ComfyUI가 정본, bitten은 조작면. 원형 90% 유지 + 고유 UI/UX 10%(`ADR-0001`). 차별점은 바꿀 값만 홈에 올리기(`ADR-0003`)와 지인 단위 함께 쓰기(`ADR-0024`).

## Operating Context

집 PC 한 대 + tailnet 안 휴대폰. GPU 한 대를 여러 사람이 나눠 쓰므로 대기·점유가 흔하다(`JOB-002`). 사용자는 포트·주소를 보지 않는다.

## Capabilities and Constraints

- 범위 밖: 추론 엔진, 결제 처리, 원격 접속망(`PRD` 범위).
- 개인정보: 남의 작업은 누가·단계만, 미리보기·결과는 봉인(`SHARE-008`, `ADR-0025`).
- 기기 중립 기본값(`ADR-0004`, `CFG-001`). 공개 인터넷 노출 금지.

## Brand Commitments

문구는 두괄식 명사형 종결, 한·영 문구 키(`packages/ui/src/copy`). 시각 규칙은 Storybook `Foundations/DESIGN.md`.

## Evidence on Hand

실사용 데이터 없음(출시 전). 근거는 S20·Z Flip 실기 확인과 Storybook 극한 시드(`apps/web/src/stories/extremes.ts`)뿐.

## Product Principles

`PRD` 제품 원칙: ComfyUI가 정본 · 앱 하나로 끝 · 기기·OS·숙련도 무관 · 연결은 주소 하나 · 확장은 MCP까지.

## Accessibility & Inclusion

동작 줄이기 존중(모프는 제자리 전환) · 터치 크기 · 긴 이름은 말줄임 대신 줄바꿈 · 한국어·영어.
