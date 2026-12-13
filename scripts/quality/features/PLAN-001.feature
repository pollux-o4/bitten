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

  Scenario Outline: 마일스톤은 머리 필드만 두고 설계 글은 명세·ADR에 둔다
    Given 본문이 "<본문>"인 마일스톤
    When 형식을 검사하면
    Then 설명 글 줄은 <개수>개다

    Examples:
      | 본문                                   | 개수 |
      | - 목표: 셸에서 엔진을 켠다\n- 검사: HOST-001 | 0    |
      | - 검사: HOST-001\n\n## 범위\n- /workflow로 제공 | 2    |

  Scenario: 화면 줄에 적은 검수 화면도 있어야 done이다
    Given 검사 줄이 "gal_001"이고 화면 줄이 "`App/갤러리/공용`"인 마일스톤
    And 저장소 테스트 이름에 "gal_001_list"가 있고 그 화면은 없다
    When 상태를 계산하면
    Then 상태는 "in-progress"이고 남은 검사는 "App/갤러리/공용"이다

  Scenario: 화면 줄이 없는 마일스톤은 거부한다
    Given 화면 줄 없이 검사 줄만 있는 마일스톤
    When 형식을 검사하면
    Then 화면 줄 없음이다
