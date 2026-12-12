# goal-launch m2~m3 구조 점검(SOLID·GoF·SSoT)

- 범위: SHARE-001 · LIC-001 · REP-001 · 품질 검사(trace·spec-coverage) · 함께 쓰기 화면
- 기준: 정본 하나, 변경 이유 하나, 의존 방향 `web → contracts ← host → domain`

## 정본(SSoT)

| 규칙                     | 정본                                                     | 쓰는 곳                                     |
| ------------------------ | -------------------------------------------------------- | ------------------------------------------- |
| 참여 이름 1~20자         | contracts `memberName`                                   | web 참여 화면(입력 막기) · host(400)        |
| 공개 키만 통과           | domain `memberValues`                                    | host 참여 요청                              |
| 등급 판정 pro>trial>free | domain `tierOf`                                          | host `plan` 서비스                          |
| 오류 코드                | contracts `ERROR_CODES`                                  | host 응답 · web 문구 표(빠지면 컴파일 실패) |
| 화면 문구                | ui `ko` 사전(3단 키, 정적 참조)                          | 모든 화면                                   |
| 명세 검증 존재           | 테스트 이름 `gen_001` 또는 `loadFeature('…/ID.feature')` | 품질 검사 spec-coverage                     |

## 책임 분리(SOLID)

- SRP: 등급은 판정(domain) · 서명 확인(host `license`) · 저장·조립(host `plan`)으로 나눈다.
- OCP: 새 API는 라우트 모듈 하나 + 등록 표 한 줄. 가짜 host 스키마 표가 빠진 경로를 컴파일 오류로 잡는다.
- DIP: domain은 시계·네트워크·저장소를 모른다(값만 받는다). 시각·공개키는 host deps로 주입.

## 패턴(GoF)

- Strategy: 공개키 없는 빌드는 늘 거절하는 확인기로 교체(분기 산재 없음).
- Template(라우트): 본문 검증 → 서비스 한 줄. 라우트에 규칙을 두지 않는다.
- Observer: 작업 변경은 store `subscribe` → SSE(기존).

## 복잡도

| 지점                 | 전                    | 후                    |
| -------------------- | --------------------- | --------------------- |
| 공개 키 판정         | O(n·m) `includes`     | O(n+m) `Set`          |
| PRD 연결표 화면 조회 | 행마다 제목 전체 훑기 | 상위 경로 Set, O(1)   |
| 첫 이미지 시각       | 요청마다 자산 전체    | 처음 1회 저장 후 O(1) |

## 남은 위험

- 발급 서버·오류 보고 전송처는 `ADR-0013` 확정 전까지 없음(앱은 확인·동의만).
- `SharePanel`의 워크플로·사람 타입은 화면 지역 타입. host 구현 때 contracts로 올린다(Rule of Three 전).
