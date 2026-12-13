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

  Scenario: 모르는 사람 규칙은 이 PC의 443만 공유받은 사람에게 연다
    Given 이 PC의 tailnet 주소가 "100.64.0.7"이다
    When 믿음 수준 "stranger"를 고르면
    Then 공유받은 사람은 "100.64.0.7:443"에만 닿고 내 기기 규칙은 그대로다

  Scenario: 주소를 모르면 규칙 대신 연결 안내를 보인다
    Given 이 PC의 tailnet 주소를 모른다
    When 믿음 수준 "stranger"를 고르면
    Then 초대는 "가능", 접근 규칙은 "없음"이다

  Scenario Outline: 잘 모르는 사람 초대 흐름은 보호 모드 상태를 따른다
    Given 이 PC의 tailnet 주소가 "100.64.0.7"이다
    And 보호 모드가 "<보호>" 상태다
    When 믿음 수준 "stranger"를 고르면
    Then 안내는 "<안내>", 접근 규칙은 "<규칙>", 초대 단추는 "<초대>"다

    Examples:
      | 보호        | 안내          | 규칙 | 초대 |
      | unavailable | 이 PC 공유    | 있음 | 열림 |
      | off         | 보호 모드 켜기 | 없음 | 잠김 |
      | starting    | 보호 모드 켜기 | 없음 | 잠김 |
      | on          | 보호 모드 켜기 | 없음 | 열림 |
      | stopped     | 보호 모드 켜기 | 없음 | 잠김 |

  Scenario: 보호 모드가 켜지면 초대 링크는 친구용 주소로 간다
    Given 이 PC의 tailnet 주소가 "100.64.0.7"이다
    And 보호 모드가 "https://bitten.guest.ts.net" 주소로 켜졌다
    When 믿음 수준 "stranger"를 고르면
    Then 초대 링크 주소는 "https://bitten.guest.ts.net"이다

  Scenario: 가족에게는 보호 모드와 상관없이 이 PC 주소로 초대한다
    Given 이 PC의 tailnet 주소가 "100.64.0.7"이다
    And 보호 모드가 "https://bitten.guest.ts.net" 주소로 켜졌다
    When 믿음 수준 "close"를 고르면
    Then 초대 링크 주소는 "https://pc.mine.ts.net"이다

  Scenario Outline: 안내 단계는 확인된 사실로만 끝남 표시가 된다
    Given 이 PC의 tailnet 주소가 "100.64.0.7"이다
    And 보호 모드가 "<보호>" 상태다
    When 믿음 수준 "stranger"를 고르고 사람이 할 단계를 "<확인>", 초대 링크를 "<링크>"
    Then 단계 상태는 "<상태>"다

    Examples:
      | 보호 | 확인    | 링크        | 상태              |
      | off  | 안 했다 | 안 만들었다 | current,next,next |
      | on   | 안 했다 | 안 만들었다 | done,current,next |
      | on   | 했다    | 안 만들었다 | done,done,current |
      | on   | 안 했다 | 만들었다    | done,done,done    |
