@SHARE-010
Feature: 공용 그림 댓글

  Scenario: share_010_text_limit
    Given ann이 공용 그림을 올렸다
    When 공백과 301자와 300자 댓글을 각각 달면
    Then 공백과 301자는 400이고 300자는 저장된다

  Scenario: share_010_delete_permission
    Given ann의 그림에 ann이 댓글을 달았다
    When bob과 방장이 각각 그 댓글을 지우려 하면
    Then bob은 403이고 방장은 지운다

  Scenario: share_010_cascade_unpublish
    Given ann의 그림에 댓글이 달려 있다
    When ann이 그림을 내리면
    Then 댓글도 함께 지워진다

  Scenario: share_010_author_hidden
    Given ann이 공용 그림에 댓글을 달았다
    Then 댓글의 author는 참여 id를 포함하지 않는다
