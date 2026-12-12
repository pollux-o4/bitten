@SHARE-002
Feature: 보호 모드 게스트 노드

  Scenario Outline: 게스트 노드는 참여자 경로만 host로 넘긴다
    When 손님이 "<경로>"를 부르면
    Then 결과는 "<결과>"다

    Examples:
      | 경로                       | 결과 |
      | /api/share/join            | 중계 |
      | /api/member/me             | 중계 |
      | /api/member/runs           | 중계 |
      | /                          | 거절 |
      | /api/assets                | 거절 |
      | /api/vault/unlock          | 거절 |
      | /api/share/invites         | 거절 |
      | /api/share/joinx           | 거절 |
      | /api/member/../assets      | 거절 |
      | /api/member/%2e%2e/assets  | 거절 |

  Scenario: 주인인 척하는 머리글은 버리고 실제 출발지를 붙인다
    When 손님이 주인 로그인 머리글을 붙여 "/api/member/me"를 부르면
    Then host에는 주인 로그인 없이 손님 주소만 전달된다
