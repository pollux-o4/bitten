@SHARE-012
Feature: 좋아요와 활동(기기 쪽)

  Scenario: share_012_like_optimistic
    Given 좋아요 3개인 남의 그림
    When 하트를 켜면
    Then 답이 오기 전에 4개로 보이고 나 말고 3명이다
    When host가 실패하면
    Then 하트는 꺼지고 3개로 돌아간다

  Scenario: share_012_activity_fresh
    Given 이 기기가 어제까지 활동을 봤다
    When 어제 이전 1개와 오늘 2개가 오면
    Then 새 활동은 2개다
    When 활동을 열어 보면
    Then 새 활동은 0개이고 다시 열어도 0개다

  Scenario: share_012_saves_kept
    Given 이 기기에서 그림 두 장을 차례로 저장했다
    When 앱을 다시 열면
    Then 저장 탭에 최근 저장 순으로 두 장이 있고 좋아요 수는 남기지 않았다
    When 한 장의 저장을 풀면
    Then 다시 열어도 한 장만 남는다

  Scenario: share_012_narrow_feed_nav
    Given 좁은 화면(모바일)에서 피드 화면을 열었다
    Then 상단 동작은 활동 하나만 두고 하단 피드 막대가 열린다
    When 넓은 화면으로 바뀌면
    Then 상단 동작은 올리기·활동·메시지 세 개이고 하단 피드 막대는 닫힌다
