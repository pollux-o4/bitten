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

  @SHARE-014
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

  @SHARE-014
  Scenario: 기기 공유 링크를 저장하면 공유 단계가 끝난다
    Given 이 PC의 tailnet 주소가 "100.64.0.7"이다
    When 믿음 수준 "stranger"를 고르고 기기 공유 링크를 저장하면
    Then 단계 상태는 "done,current,next"다

  @SHARE-014
  Scenario Outline: 초대는 손님이 따라 할 순서대로 링크를 담는다
    Given 참여 링크가 있고 기기 공유 링크는 "<기기>"다
    When 초대를 만들면
    Then 초대 칸은 "<칸>"이고 한 번에 복사는 "<줄 수>"줄이다

    Examples:
      | 기기                                       | 칸          | 줄 수 |
      | 없음                                       | join        | 1     |
      | https://login.tailscale.com/admin/invite/a | device,join | 2     |

  @SHARE-014
  Scenario Outline: 기기 공유 링크 칸은 Tailscale 링크만 저장한다
    When 기기 공유 링크 칸에 "<입력>"을 넣으면
    Then 저장 가능은 "<저장>"이고 오류 표시는 "<오류>"다

    Examples:
      | 입력                                       | 저장 | 오류 |
      | https://login.tailscale.com/admin/invite/a | 예   | 아니오 |
      | http://login.tailscale.com/admin/invite/a  | 아니오 | 예   |
      | https://evil.example/invite/a              | 아니오 | 예   |
      |                                            | 아니오 | 아니오 |

  @SHARE-014
  Scenario Outline: 참여 링크는 받는 사람이 열 수 있는 주소로만 만든다
    Given host가 연 tailnet 주소는 "<tailnet>"이고 이 화면 주소는 "<화면>"이다
    When 참여 링크 주소를 정하면
    Then 링크 앞 주소는 "<링크>"다

    Examples:
      | tailnet                  | 화면                    | 링크                     |
      | https://pc.ts.net:41873  | http://127.0.0.1:5310   | https://pc.ts.net:41873  |
      | 없음                     | http://127.0.0.1:5310   | 없음                     |
      | 없음                     | https://pc.ts.net:8443  | https://pc.ts.net:8443   |
