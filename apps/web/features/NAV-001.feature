@NAV-001
Feature: NAV-001 하이브리드 RESTful 갤러리 라우팅과 레거시 해시 리다이렉트

  Scenario Outline: nav_001_gallery_routes 하이브리드 RESTful 갤러리 경로를 파싱하고 직렬화한다
    Given 경로가 "<경로>"이다
    When 라우터가 URL을 파싱한다
    Then 뷰는 "<뷰>"이고 자원 종류는 "<종류>"이며 식별자는 "<식별자>"다

    Examples:
      | 경로                    | 뷰      | 종류     | 식별자 |
      | /gallery                | gallery | root     |        |
      | /gallery/posts/p-123    | gallery | post     | p-123  |
      | /gallery/authors/host   | gallery | author   | host   |
      | /gallery/messages/jisu  | gallery | message  | jisu   |
      | /gallery/activity       | gallery | activity |        |

  Scenario Outline: nav_001_legacy_hash_redirect 레거시 해시 URL을 RESTful 경로로 손실 없이 리다이렉트한다
    Given 레거시 해시 "<해시>"가 주어졌다
    When 라우터가 레거시 해시를 정규화한다
    Then 리다이렉트 경로는 "<경로>"다

    Examples:
      | 해시                  | 경로                  |
      | #gallery/%40host      | /gallery/authors/host |
      | #gallery/dm/jisu      | /gallery/messages/jisu |
      | #gallery/dm%2Fhost    | /gallery/messages/host |
      | #gallery/activity     | /gallery/activity     |

  Scenario: nav_001_query_and_fragment 쿼리 상태는 유지하고 민감한 토큰은 프래그먼트에만 격리한다
    Given 경로 "/gallery/authors/host?sort=recent&tab=posts#invite=secret-token"가 주어졌다
    When 라우터가 URL을 파싱하고 다시 직렬화한다
    Then 경로 부분은 "/gallery/authors/host"이고 쿼리는 "sort=recent&tab=posts"이며 프래그먼트는 "#invite=secret-token"이다
