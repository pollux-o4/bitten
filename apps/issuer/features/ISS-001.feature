@ISS-001
Feature: 베타 라이선스 발급 봇

  Scenario: 후원 역할이 있으면 앱이 받아 주는 토큰을 준다
    Given 후원 역할이 있는 Discord 사용자
    When 라이선스를 요청하면
    Then 받은 토큰은 앱의 확인기를 통과하고 31일 뒤에 만료된다

  Scenario: 후원 역할이 없으면 주지 않는다
    Given 후원 역할이 없는 Discord 사용자
    When 라이선스를 요청하면
    Then "no-role"로 거절한다

  Scenario: 같은 사람은 하루 세 번까지
    Given 후원 역할이 있는 Discord 사용자
    When 하루에 네 번 요청하면
    Then 네 번째는 "rate"로 거절하고 다음 날은 다시 받는다

  Scenario: 발급 서버를 다시 시작해도 횟수가 이어진다
    Given 오늘 세 번 받은 사용자
    When 발급 서버가 다시 시작된 뒤 요청하면
    Then "rate"로 거절한다

  Scenario: Discord 서명이 맞지 않는 요청은 거부한다
    Given Discord 키로 서명하지 않은 요청
    When 발급 서버가 받으면
    Then 401로 거부한다

  Scenario: Discord 연결 확인(PING)에 응답한다
    Given Discord 키로 서명한 PING 요청
    When 발급 서버가 받으면
    Then PONG으로 답한다

  Scenario: /license 답은 본인만 보이고 토큰을 담는다
    Given 후원 역할이 있는 사용자의 서명된 /license 요청
    When 발급 서버가 받으면
    Then 본인만 보이는 답에 앱이 받아 주는 토큰이 들어 있다

  Scenario: .env 한 줄 키(base64 DER)로 발급한 토큰도 앱이 받아 준다
    Given keygen이 출력한 한 줄 키 한 쌍
    When 그 개인키로 라이선스를 발급하면
    Then 같은 쌍의 한 줄 공개키로 확인이 통과한다
