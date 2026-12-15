@SHARE-012
Feature: 공용 그림 좋아요와 활동

  Scenario: share_012_like_idempotent
    Given ann이 공용 그림을 올렸다
    When bob이 좋아요를 두 번 켜고 다시 끄면
    Then 두 번 켜도 1이고 끄면 0이며 목록의 likes와 liked에 반영된다

  Scenario: share_012_unpublish_cascade
    Given ann의 그림에 좋아요가 눌려 있다
    When ann이 그림을 내리면
    Then 좋아요도 함께 지워진다

  Scenario: share_012_activity_others_only
    Given ann의 그림에 ann과 bob과 방장이 좋아요와 댓글을 남겼다
    When ann이 활동을 조회하면
    Then 남의 좋아요와 댓글만 최신 순으로 나오고 참여 id는 없다

  Scenario: share_012_activity_follows_source
    Given ann의 그림에 bob이 댓글을 달았다
    When bob이 그 댓글을 지우면
    Then ann의 활동에서도 빠진다

  Scenario: share_012_release_removes_likes
    Given ann의 그림에 bob이 좋아요를 눌렀다
    When bob을 anonymize 모드로 내보내면
    Then bob의 좋아요는 지워진다
