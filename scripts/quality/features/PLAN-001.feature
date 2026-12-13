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

  Scenario: 명세가 선언한 검수 화면을 찾는다
    Given "## 화면(검수: `App/설정/방` · `App/홈/초대`)" 줄이 있는 명세
    When 검수 화면을 읽으면
    Then 화면은 "App/설정/방"와 "App/홈/초대"다
    And 본문 줄에서 말한 「검수:」는 화면이 아니다

  Scenario: 끝난 마일스톤은 지울 대상이다
    Given "m1"은 done이고 "m2"는 in-progress다
    When 끝난 마일스톤을 찾으면
    Then 지울 대상은 "m1"뿐이다

  Scenario: 계획 폴더에 없는 목표를 가리키면 낡은 참조다
    Given 계획 폴더에 "goal-pro"만 있다
    When "goal-pro m2와 goal-core/m1 참고" 글을 검사하면
    Then 낡은 참조는 "goal-core"뿐이다

  Scenario Outline: 마일스톤마다 리팩토링 줄이 있어야 한다
    Given 마일스톤 글 "<글>"
    When 리팩토링 줄을 찾으면
    Then 빠짐 여부는 "<빠짐>"이다

    Examples:
      | 글                                   | 빠짐 |
      | - 검사: X-001                         | 예   |
      | - 리팩토링: 실행 경로 · SOLID         | 아니오 |
      | - 리팩토링:                           | 예   |
