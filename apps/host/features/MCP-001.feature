@MCP-001
Feature: host 요청 신뢰 경계

  Scenario: 루프백·tailnet이 아닌 Host 이름은 받지 않는다
    Given host가 떠 있다
    When Host가 evil.example인 요청을 보내면
    Then 421로 거절된다

  Scenario: 다른 사이트에서 온 쓰기 요청은 받지 않는다
    Given host가 떠 있다
    When 허용 목록 밖 Origin으로 엔진을 추가하면
    Then 403으로 거절된다

  Scenario: 브라우저와 프록시를 거친 MCP 요청은 받지 않는다
    Given host가 떠 있다
    When Origin이 있거나 프록시 헤더가 붙은 MCP 요청을 보내면
    Then 모두 403으로 거절된다

  Scenario: 토큰 없는 직접 loopback MCP 요청은 도구를 부를 수 있다
    Given host가 떠 있다
    When loopback에서 MCP로 엔진 목록 도구를 부르면
    Then 오류 없는 결과를 받는다
