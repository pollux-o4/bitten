@SHARE-006 @SHARE-008
Feature: 공용 갤러리·봉인 열기 화면 연결

  Scenario: share_006_gallery_screen 봉인본을 이 기기에서 풀어 보고, 방이 닫히면 알린다
    Given 이 기기 키로 봉인한 그림 하나를 주는 가짜 host
    When 열쇠가 없는 새 기기에서 내 그림을 열면
    Then 목록은 "locked"이다
    When 복구 비밀번호로 열쇠를 풀면
    Then 목록은 "ready"이고 그림이 풀린 주소로 보인다
    When 방장의 Pro가 끝난 뒤 공용 갤러리를 열면
    Then 공용 목록은 "closed"이다

  Scenario: share_006_shared_feed 공용 피드는 올린 사람을 한 규칙으로 부르고, 고른 때만 프롬프트를 보낸다
    Given 내 것 하나, 방장 것 하나, 민지 것 하나가 올라온 공용 목록
    Then 올린 사람은 차례로 "나,방장,민지"이고 요약은 3장 3명이다
    When 「내가 올린」으로 거르면
    Then host에 "only=mine"으로 묻는다
    When 프롬프트 "노을"인 그림을 설정값 없이 올리면
    Then 본문에 설정값이 없다
    When 같은 그림을 설정값과 함께 올리면
    Then 본문의 설정값은 프롬프트 "노을"뿐이다

  Scenario: share_006_feed_reactions 피드는 사람마다 서클 한 칸을 두고, 반응은 그림마다 따로며 빈 댓글은 막는다
    Given "민지,방장,민지,나" 순으로 올라온 피드
    Then 서클 줄은 "민지,방장,나"이다
    When 첫 그림에 하트를 켜면
    Then 둘째 그림 하트는 꺼져 있다
    When 빈 댓글과 "멋져"를 달면
    Then 댓글은 "멋져" 하나다
