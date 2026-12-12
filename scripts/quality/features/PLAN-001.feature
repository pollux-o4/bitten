@PLAN-001
Feature: 계획 상태는 코드에서 계산한다

  Scenario Outline: 검사 줄의 테스트가 얼마나 있는지로 상태를 정한다
    Given 검사 줄이 "<검사>"인 마일스톤
    And 저장소 테스트 이름에 "gal_001_list"와 "gal_002_trash"가 있다
    When 상태를 계산하면
    Then 상태는 "<상태>"다

    Examples:
      | 검사                | 상태        |
      | gal_001, gal_002    | done        |
      | gal_001, share_001  | in-progress |
      | share_001           | todo        |

  Scenario: 검사 줄이 있으면 손으로 쓴 상태 줄은 두 번째 정본이라 거부한다
    Given 검사 줄과 "상태: todo" 줄이 함께 있는 마일스톤
    When 상태를 계산하면
    Then 이중 정본 오류다

  Scenario: 검사로 못 재는 마일스톤은 손으로 쓴 상태를 그대로 쓴다
    Given 검사 줄 없이 "상태: in-progress"만 있는 마일스톤
    When 상태를 계산하면
    Then 상태는 "in-progress"이고 출처는 수동이다
