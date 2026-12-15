@SHARE-009
Feature: 서클 프로필(내 공간)

  Scenario: share_009_avatar_own
    Given ann과 bob이 각각 공용 그림을 올렸다
    When ann이 자기 그림과 bob의 그림을 아바타로 고르면
    Then 자기 그림은 아바타가 되고 남의 그림은 403이다

  Scenario: share_009_avatar_fallback
    Given ann이 공용 그림을 아바타로 설정했다
    When ann이 그 공용 그림을 내리면
    Then 프로필 avatar가 비고 posts가 줄어든다

  Scenario: share_009_bio_limit
    Given ann이 프로필을 고친다
    When 소개를 81자와 80자로 각각 저장하면
    Then 81자는 400이고 80자는 저장된다

  Scenario: share_009_author_hidden
    Given ann이 공용 그림 두 개를 올렸다
    Then 두 항목의 author는 참여 id를 포함하지 않고 서로 같다
