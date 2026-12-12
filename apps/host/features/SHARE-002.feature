@SHARE-002
Feature: 보호 모드 켜기·끄기

  Scenario Outline: 주인이 보호 모드를 켜고 끈다
    Given 게스트 노드가 "<준비>" 상태다
    When 주인이 보호 모드를 "<요청>"
    Then 보호 모드 상태는 "<상태>"다

    Examples:
      | 준비 | 요청 | 상태    |
      | 준비됨 | 켠다 | on      |
      | 준비됨 | 끈다 | off     |
      | 준비 안 됨 | 켠다 | unavailable |

  Scenario: 노드가 스스로 멈추면 멈춤으로 보인다
    Given 게스트 노드가 "준비됨" 상태다
    When 주인이 보호 모드를 "켠다"
    And 노드 프로세스가 끝나면
    Then 보호 모드 상태는 "stopped"다
