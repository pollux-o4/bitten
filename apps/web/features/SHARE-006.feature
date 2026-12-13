@SHARE-006 @SHARE-008
Feature: 공용 갤러리·봉인 열기 화면 연결

  Scenario: share_006_gallery_screen 봉인본을 이 기기에서 풀어 보고, 동의해 방에 올리고, 방이 닫히면 알린다
    Given 이 기기 키로 봉인한 그림 하나를 주는 가짜 host
    When 열쇠가 없는 새 기기에서 내 그림을 열면
    Then 목록은 "locked"이다
    When 복구 비밀번호로 열쇠를 풀면
    Then 목록은 "ready"이고 그림이 풀린 주소로 보인다
    When 설정값 없이 동의해 방에 올리면
    Then host에 간 본문은 풀린 그림이고 설정값이 없다
    When 방장의 Pro가 끝난 뒤 공용 갤러리를 열면
    Then 공용 목록은 "closed"이다
