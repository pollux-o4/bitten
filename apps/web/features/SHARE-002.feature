@SHARE-002
Feature: 믿음 수준별 접속 방식

  Scenario Outline: 믿음 수준이 초대와 접근 규칙을 정한다
    Given 이 PC의 tailnet 주소가 "100.64.0.7"이다
    When 믿음 수준 "<수준>"을 고르면
    Then 초대는 "<초대>", 접근 규칙은 "<규칙>"이다

    Examples:
      | 수준     | 초대 | 규칙 |
      | self     | 없음 | 없음 |
      | close    | 가능 | 없음 |
      | stranger | 가능 | 있음 |

  Scenario: 고르기 전에는 초대할 수 없다
    Given 이 PC의 tailnet 주소가 "100.64.0.7"이다
    When 믿음 수준을 고르지 않으면
    Then 초대는 "없음", 접근 규칙은 "없음"이다

  @SHARE-012
  Scenario: 모르는 사람 규칙은 이 PC의 bitten 전용 포트만 공유받은 사람에게 연다
    Given 이 PC의 tailnet 주소가 "100.64.0.7"이다
    When 믿음 수준 "stranger"를 고르면
    Then 공유받은 사람은 "100.64.0.7:41873"에만 닿고 내 기기 규칙은 그대로다

  Scenario: 주소를 모르면 규칙 대신 연결 안내를 보인다
    Given 이 PC의 tailnet 주소를 모른다
    When 믿음 수준 "stranger"를 고르면
    Then 초대는 "가능", 접근 규칙은 "없음"이다

  Scenario Outline: 안내 단계는 확인된 사실로만 끝남 표시가 된다
    Given 이 PC의 tailnet 주소가 "100.64.0.7"이다
    When 믿음 수준 "stranger"를 고르고 사람이 할 단계를 "<확인>", 초대 링크를 "<링크>"
    Then 단계 상태는 "<상태>"다

    Examples:
      | 확인    | 링크        | 상태              |
      | 안 했다 | 안 만들었다 | current,next,next |
      | 했다    | 안 만들었다 | done,done,current |
      | 안 했다 | 만들었다    | done,done,done    |

  @SHARE-012
  Scenario: 기기 공유 링크를 저장하면 공유 단계가 끝난다
    Given 이 PC의 tailnet 주소가 "100.64.0.7"이다
    When 믿음 수준 "stranger"를 고르고 기기 공유 링크를 저장하면
    Then 단계 상태는 "done,current,next"다
