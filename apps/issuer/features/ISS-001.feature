@ISS-001
Feature: 베타 라이선스 발급 봇

  Scenario: 후원 역할이 있으면 앱이 받아 주는 토큰을 준다
    Given 후원 역할이 있는 Discord 사용자
    When 라이선스를 요청하면
    Then 받은 토큰은 앱의 확인기를 통과하고 35일 뒤에 만료된다

  Scenario: 후원 역할이 없으면 주지 않는다
    Given 후원 역할이 없는 Discord 사용자
    When 라이선스를 요청하면
    Then "no-role"로 거절한다

  Scenario: 같은 사람은 하루 세 번까지
    Given 후원 역할이 있는 Discord 사용자
    When 하루에 네 번 요청하면
    Then 네 번째는 "rate"로 거절하고 다음 날은 다시 받는다
