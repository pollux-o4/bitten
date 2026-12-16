@JOB-001
Feature: 작업 상태 전이 — 엔진이 정본

  Scenario: 관측 사이에 엔진에서 바로 실패한 작업은 대기 중에 머물지 않고 실패와 까닭이 보인다
    Given 대기 중인 작업이 있다
    When 엔진이 실행 중을 보이기 전에 "UNETLoader" 노드 오류로 끝났다고 알린다
    Then 작업은 실패로 기록되고 까닭은 "UNETLoader: OOM"이다

  Scenario: 예전에 엔진 원문 그대로 저장된 실패 까닭도 한 줄로 읽힌다
    Given 엔진 메시지를 이어 붙인 원문 까닭으로 실패한 작업이 저장돼 있다
    When 작업 목록을 내보낸다
    Then 까닭은 "UNETLoader: OOM"이다
