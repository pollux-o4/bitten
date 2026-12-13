@SHARE-002
Feature: 보호 모드 켜기·끄기

  Scenario Outline: 주인이 보호 모드를 켜고 끈다
    Given 게스트 노드가 "<준비>" 상태다
    When 주인이 보호 모드를 "<요청>"
    Then 보호 모드 상태는 "<상태>"다

    Examples:
      | 준비 | 요청 | 상태    |
      | 준비됨 | 켠다 | starting |
      | 준비됨 | 끈다 | off     |
      | 준비 안 됨 | 켠다 | unavailable |

  Scenario: 노드가 스스로 멈추면 멈춤으로 보인다
    Given 게스트 노드가 "준비됨" 상태다
    When 주인이 보호 모드를 "켠다"
    And 노드 프로세스가 끝나면
    Then 보호 모드 상태는 "stopped"다

  Scenario: 노드가 친구용 주소를 알리기 전까지는 연결 중이다
    Given 게스트 노드가 "준비됨" 상태다
    When 주인이 보호 모드를 "켠다"
    Then 보호 모드 상태는 "starting"다
    When 노드가 "https://bitten.guest.ts.net" 주소를 알리면
    Then 보호 모드 상태는 "on"이고 주소는 "https://bitten.guest.ts.net"다

  Scenario Outline: 실행 파일·인증 키·참가자 화면 묶음이 모두 있어야 준비된다
    Given 환경 값 "<빠진 값>"이 비어 있다
    Then 게스트 노드 실행기는 "<준비>"이다

    Examples:
      | 빠진 값               | 준비       |
      | 없음                  | 준비됨     |
      | BITTEN_GUEST_NODE_BIN | 준비 안 됨 |
      | BITTEN_GUEST_AUTHKEY  | 준비 안 됨 |
      | BITTEN_GUEST_WEB_DIR  | 준비 안 됨 |

  Scenario Outline: 게스트 노드 이름은 이 PC 이름을 tailnet 규칙에 맞춘 것이다
    When PC 이름이 "<PC 이름>"이면
    Then 게스트 노드 이름은 "<노드 이름>"이다

    Examples:
      | PC 이름        | 노드 이름    |
      | Pollux-Desktop | pollux-desktop |
      | 지훈의 PC      | pc           |
      | 한글           | bitten       |
