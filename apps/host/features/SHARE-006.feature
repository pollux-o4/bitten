@SHARE-006
Feature: 공용 갤러리(원하는 것만 방에 공유)

  Scenario: 동의 없이는 올리지 않는다
    Given 내 결과 하나
    When 동의하지 않고 올리면
    Then 동의가 필요하다고 거절된다

  Scenario Outline: 설정값은 고른 때만 함께 간다
    Given 내 결과 하나
    When 동의하고 설정값 함께를 "<함께>"로 올리면
    Then 사본에 설정값이 "<있음>"

    Examples:
      | 함께 | 있음 |
      | 끔   | 없다 |
      | 켬   | 있다 |

  Scenario Outline: 올린 사람과 방장만 내린다
    Given "ann"이 올린 공용 항목
    When "<누가>"가 내리면
    Then 결과는 "<결과>"다

    Examples:
      | 누가 | 결과 |
      | ann  | 허용 |
      | bob  | 거부 |
      | 방장 | 허용 |
