@REP-001
Feature: 동의 기반 오류 보고

  Scenario: 동의 전에는 한 건도 보내지 않는다
    Given 오류 보고 동의를 묻지 않았다
    When 오류가 나고 나중에 동의하면
    Then 보낸 것은 0건이다

  Scenario: 동의는 저장되고 기본은 묻지 않음이다
    Given 새로 설치한 host
    When 오류 보고에 동의하면
    Then 다시 물어도 동의 상태다

  Scenario: 동의하면 코드·버전·시각만 보낸다
    Given 오류 보고에 동의했다
    When 프롬프트가 담긴 오류가 두 번 나면
    Then 한 번만 보내고 내용은 코드·버전·시각뿐이다

  Scenario: 보내기 실패는 앱을 막지 않는다
    Given 오류 보고에 동의했고 보내기가 실패한다
    When 오류가 나면
    Then 보고는 조용히 끝난다
