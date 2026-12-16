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

  Scenario: 내려도 내 봉인본은 그대로다
    Given 봉인본이 있는 내 결과를 올린 공용 항목
    When 내가 내리면
    Then 공용 갤러리에서 사라지고 봉인본은 남는다

  Scenario: 방장 Pro가 끝나면 보기·올리기는 402, 사본은 남는다
    Given Pro 방에 올린 공용 항목
    When 방장의 Pro가 끝나면
    Then 보기와 올리기는 402다
    And 다시 Pro가 되면 그 항목이 그대로 보인다

  Scenario: 그림은 protobuf 바이트 그대로 받는다
    Given 내 결과 하나
    When 동의하고 protobuf 본문으로 올리면
    Then 사본 그림이 보낸 바이트와 같다

  Scenario: protobuf가 아닌 본문은 거절한다
    Given 내 결과 하나
    When JSON 본문으로 올리면
    Then 형식이 맞지 않는다고 415로 거절된다

  Scenario Outline: 민감한 콘텐츠 표시는 목록에 그대로 실린다
    Given 내 결과 하나
    When 민감한 콘텐츠를 "<민감>"으로 protobuf 본문으로 올리면
    Then 목록의 그 항목은 민감 표시가 "<표시>"

    Examples:
      | 민감 | 표시 |
      | 끔   | 없다 |
      | 켬   | 있다 |

  Scenario: share_006_author_page 프로필 격자는 그 사람 글만 한 쪽씩 받는다
    Given "ann"이 공용 항목 3개를 올리고 방장도 하나 올린 방
    When "ann"의 열쇠로 2개짜리 쪽을 두 번 이어 받으면
    Then 받은 것은 모두 "ann"의 글 3개이고 겹침이 없다
    And 모르는 열쇠로 받으면 빈 목록이다
