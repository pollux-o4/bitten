# ComfyUI(GPL)와는 별도 프로세스·HTTP로만 닿고, 확장 코드는 GPL로 공개한다

- ID: `ADR-0012` · 상태: current · 범위: 배포물 구성·ComfyUI 확장 · 따름: `ADR-0001` `ADR-0009` · 소스 공개 범위는 `ADR-0014`

## 맥락

- ComfyUI 본체와 frontend는 GPL-3.0. 엔진은 사용자 PC의 별도 프로세스, bitten은 HTTP로만 호출하고 ComfyUI 화면은 엔진이 서빙한 것을 연다(사본·번들 없음).

## 결정

- 배포물에 ComfyUI·frontend 사본을 넣지 않는다. 설치는 공식 출처의 미수정 원본을 사용자 PC로 직접 받는 방식만(자체 미러·캐시·패치 금지). 설치 전 별도 GPL 프로그램임을 고지하고 동의를 받으며, 기존 설치본 연결도 지원한다.
- bitten ↔ ComfyUI는 프로세스 경계 + HTTP(공개 API)로만 통신한다. ComfyUI 내부 모듈 import 금지.
- ComfyUI 화면을 띄운 웹뷰에 bitten JS·CSS를 주입하지 않는다. bitten UI는 별도 웹뷰·창에 둔다. 화면 안 기능은 확장 API로만.
- `app.registerExtension` 확장 코드는 GPL 호환으로 공개한다.

## 대안

- frontend 번들: GPL 사본 전달과 대응 소스 제공 의무가 생기고 구조가 결합된다 → 기각.
