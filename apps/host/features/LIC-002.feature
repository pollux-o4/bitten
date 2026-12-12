@LIC-002
Feature: Pro 잠금과 개발자 등급 스위치

  Scenario Outline: 페이월이 켜지면 무료 등급은 Pro 기능을 쓰지 못한다
    Given 페이월은 "<페이월>"이고 등급은 "<등급>"이다
    When 두 번째 ComfyUI를 추가하면
    Then 결과는 "<결과>"다

    Examples:
      | 페이월 | 등급  | 결과 |
      | off    | free  | 허용 |
      | on     | free  | 거부 |
      | on     | trial | 허용 |
      | on     | pro   | 허용 |

  Scenario: 페이월이 켜지면 무료 등급의 MCP 연결은 거부한다
    Given 페이월은 "on"이고 등급은 "free"다
    When MCP로 연결하면
    Then 402 응답과 잠긴 기능 목록에 mcp가 있다

  Scenario: 개발 빌드는 설정에서 등급과 페이월을 바로 바꾼다
    Given 서명 공개키가 없는 개발 빌드다
    When 개발자 스위치로 등급 "pro"와 페이월 "on"을 고르면
    Then 등급은 pro이고 잠긴 기능은 없다

  Scenario: 판매 빌드는 개발자 스위치를 거부한다
    Given 서명 공개키가 들어간 판매 빌드에 .env 개발 등급 "pro"가 있다
    When 등급을 묻거나 개발자 스위치를 쓰면
    Then .env 값은 무시되고 스위치는 403이다
