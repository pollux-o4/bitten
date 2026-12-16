@SHARE-013
Feature: 게시물과 채널 화면

  Scenario: share_013_attach_many 첨부 여러 개는 상한을 넘기 전에 막고, 고른 순서대로 영상 포스터와 함께 싣는다
    Given 첨부 8개가 이미 있는 글
    When 이미지 "a.png", 영상 "b.mp4", 너무 큰 영상 "huge.mov", 이미지 "c.png"를 고른다
    Then 넣은 파일은 "a.png,b.mp4"이고 "huge.mov"가 크다는 안내가 나온다
    And 보낼 첨부는 고른 순서이고 영상에만 포스터가 붙는다

  Scenario: share_013_channel_filter 채널 칩으로 거르면 서버에서 그 채널 게시물만 받고, 고정 게시물이 먼저 나온다
    Given 채널 "풍경"에 일반 "p1"·"p2", 고정 "p3"이 있고 채널 없는 "p4"가 있다
    Then 「전체」는 "p3,p4,p2,p1" 순이다
    And "풍경" 칩은 서버에 채널 "풍경"을 넘겨 "p3,p2,p1"만 받는다

  Scenario: share_013_channel_quota 채널 만들기는 남은 개수를 알려 주고, 다 쓰면 한도 안내로 바뀌며 방장은 제한이 없다
    Then 남은 개수 1이면 만들기 칸과 "1개 더 만들 수 있음"이 보인다
    And 남은 개수 0이면 만들기 칸 대신 "한 사람당 2개까지" 안내가 보인다
    And 방장은 제한 없이 만들 수 있다
