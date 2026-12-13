@MCP-001
Feature: MCP 안내 화면 연결
  주소·설정 글·연결 상태는 host가 준 값에서 나오고, 토큰 값은 화면에 그리지 않는다.

  Scenario: mcp_001_guide_wiring Claude Desktop이 3분 전에 연결한 PC의 안내 칸
    Given 토큰이 있고 Claude Desktop이 3분 전에 연결했다고 답하는 가짜 host
    When 이 PC에서 설정의 MCP 칸을 열면
    Then 상태 줄은 "Claude Desktop에서 3분 전 연결함"이다
    And 이 PC 주소와 Claude Desktop 설정 글이 보이고 글에는 토큰 자리만 있다

  Scenario: 무료 등급이면 MCP 묶음은 잠김 표시 하나다
    Given host가 MCP가 잠긴 무료 등급을 준다
    When 설정의 MCP 묶음을 그리면
    Then "Pro에서 쓸 수 있음"와 "Pro 켜기"만 보이고 주소는 없다
