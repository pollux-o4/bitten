@GAL-001
Feature: GAL-001 6 참여자 정리(즐겨찾기·휴지통)

  Scenario: gal_001_shelf_owned 남의 결과가 하나라도 섞이면 아무것도 바꾸지 않는다
    Given 참여자 결과 "a,b"
    When "a,x"를 "favorite"하면
    Then 404이고 즐겨찾기는 ""다

  Scenario: gal_001_shelf_cycle 즐겨찾기·휴지통·복구는 정리 상태만 바꾼다
    Given 참여자 결과 "a,b"
    When "a,b"를 "favorite"하면
    And "a"를 "trash"하면
    Then 즐겨찾기는 "a,b"이고 휴지통은 "a"다
    When "a"를 "restore"하면
    Then 즐겨찾기는 "a,b"이고 휴지통은 ""다

  Scenario: gal_001_shelf_purge 영구 삭제는 휴지통 항목만 지우고 30일 지난 것은 읽을 때 지운다
    Given 참여자 결과 "a,b,c"
    When "a,b"를 "trash"하면
    And "a,c"를 "purge"하면
    Then 지울 봉인본은 "a"이고 휴지통은 "b"다
    When 31일 뒤 정리 상태를 읽으면
    Then 지울 봉인본은 "b"이고 휴지통은 ""다

  Scenario Outline: gal_001_media_kind 결과 종류는 확장자가 아니라 머리 바이트로 정한다
    Given 결과 바이트 머리가 "<머리>"다
    Then 자산 종류는 "<종류>"이고 길이는 "<길이>"다

    Examples:
      | 머리      | 종류      | 길이 |
      | WAV 0.5초 | audio/wav | 0.5  |
      | OggS      | audio/ogg | 없음 |
      | 모름      | 그림      | 없음 |

  Scenario: gal_001_view_rendition 뷰어 판은 원본 해상도 그대로 원본보다 훨씬 가볍다
    Given 1024×1024 PNG 결과가 있다
    When 뷰어 판을 만들면
    Then 폭은 1024 그대로이고 바이트는 원본의 절반 이하다
