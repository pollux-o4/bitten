@LIC-003
Feature: Pro 기능 목록(함께 쓰기 포함)

  Scenario Outline: 페이월이 켜지면 무료 등급은 새 초대를 만들지 못한다
    Given 페이월은 "<페이월>"이고 등급은 "<등급>"이다
    When 새 초대를 만들면
    Then 결과는 "<결과>"다

    Examples:
      | 페이월 | 등급  | 결과 |
      | off    | free  | 허용 |
      | on     | free  | 거부 |
      | on     | trial | 허용 |

  Scenario: 잠긴 기능 목록에 함께 쓰기가 있다
    Given 페이월은 "on"이고 등급은 "free"다
    When 등급을 물으면
    Then 잠긴 기능 목록에 share가 있다
