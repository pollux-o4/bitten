@SHARE-003
Feature: 역할별 화면 조립

  Scenario Outline: 역할마다 보이는 탭이 정해진다
    When "<역할>"의 탭을 고르면
    Then 탭은 "<탭>"이다

    Examples:
      | 역할   | 탭                              |
      | owner  | home,gallery,workflow,settings  |
      | member | home,gallery,workflow,settings  |

  Scenario Outline: 탭 안의 칸과 손대는 정도
    When "<역할>"의 "<탭>" 칸을 고르면
    Then 칸은 "<칸>"이다

    Examples:
      | 역할   | 탭       | 칸                              |
      | owner  | gallery  | personal:edit,vault:edit        |
      | owner  | workflow | personal:edit,shared:edit       |
      | owner  | settings | personal:edit,shared:edit       |
      | member | home     | personal:edit                   |
      | member | gallery  | personal:edit                   |
      | member | workflow | shared:use                      |
      | member | settings | personal:edit                   |

  Scenario: 참가자는 방 자원을 고칠 수 없다
    When 참가자의 모든 칸을 보면
    Then "shared" 칸 중 "edit"는 없다
