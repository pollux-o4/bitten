@LIC-003
Feature: Pro 기능 목록(함께 쓰기 포함)

  Scenario Outline: 페이월이 켜지면 무료 등급은 새 초대를 만들지 못하고 잠긴 기능에 함께 쓰기가 보인다
    Given 페이월은 "<페이월>"이고 등급은 "<등급>"이다
    When 새 초대를 만들면
    Then 결과는 "<결과>"이고 잠긴 기능 목록의 share는 "<잠김>"이다

    Examples:
      | 페이월 | 등급  | 결과 | 잠김 |
      | off    | free  | 허용 | 없음 |
      | on     | free  | 거부 | 있음 |
      | on     | trial | 허용 | 없음 |
