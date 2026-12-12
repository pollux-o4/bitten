@HOST-001
Feature: 엔진 초기값

  Scenario: 환경변수 엔진은 첫 실행에 한 번만 들어가고 이후엔 사용자 것이다
    Given BITTEN_ENGINES에 엔진 하나가 있고 저장소는 비어 있다
    When host가 시작하면
    Then 그 엔진이 저장소에 들어간다
    When 사용자가 그 엔진을 지우고 host가 다시 시작하면
    Then 그 엔진은 다시 들어가지 않는다
