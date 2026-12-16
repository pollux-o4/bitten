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
