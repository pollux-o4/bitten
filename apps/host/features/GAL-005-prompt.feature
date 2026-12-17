@GAL-005
Feature: 가져온 결과·옛 결과의 프롬프트 — 그래프에서 사용자가 보낸 요청 글을 찾는다

  Scenario Outline: gal_005_requested_prompt 그래프에서 요청 글만 고른다
    Given 그래프 "<그래프>"가 있다
    When 요청 프롬프트를 찾으면
    Then 글은 "<글>"이다

    Examples:
      | 그래프   | 글                  |
      | 글상자   | 사막 위 붉은 달     |
      | 잇기     | 사막 위 붉은 달     |
      | 인핸서   | 사막 위 붉은 달     |
      | 부정만   |                     |

  Scenario Outline: gal_005_repair 깨진 옛 프롬프트만 파일 속 그래프로 고친다
    Given 저장된 프롬프트가 "<저장>"이다
    When 시작할 때 프롬프트를 고치면
    Then 프롬프트는 "<결과>"이다

    Examples:
      | 저장           | 결과            |
      | $              | 사막 위 붉은 달 |
      | 그래프 원문    | 사막 위 붉은 달 |
      | 눈 덮인 기차역 | 눈 덮인 기차역  |
