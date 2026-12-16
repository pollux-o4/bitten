@SHARE-013
Feature: 게시물과 채널

  Scenario: 구성원은 채널을 2개까지 만들고 방장은 제한 없다
    Given 방장과 구성원 "ann"이 있는 방
    When "ann"이 채널을 2개 만들고 3번째를 만들면
    Then 3번째는 409 channel.limit이고 방장은 3개 이상 만들 수 있다

  Scenario: 같은 방에서 대소문자 무시 중복 채널 이름은 409
    Given 방장과 구성원 "ann"이 있는 방
    When "ann"이 "Art" 채널을 만든 뒤 "art" 채널을 만들면
    Then 409 channel.duplicate로 거절된다

  Scenario: 남의 채널 수정과 삭제는 403, 방장은 가능하다
    Given "ann"이 만든 채널과 구성원 "bob", 방장
    When "bob"이 그 채널을 수정하거나 지우면
    Then 403 channel.forbidden이고 방장은 수정과 삭제가 된다

  Scenario: 채널을 지우면 게시물은 전체로 남고 감사 기록이 남는다
    Given "ann"이 만든 채널에 올린 게시물
    When 그 채널을 지우면
    Then 게시물은 채널 없이 남고 감사 기록에 channel.create와 channel.delete가 있다

  Scenario: 나간 사람이 만든 채널은 방장 소유가 된다
    Given "ann"이 만든 채널
    When "ann"이 방을 나가면
    Then 그 채널의 소유자가 방장이 된다

  Scenario: 빈 게시물과 첨부 상한 초과는 400이다
    Given 방장과 구성원 "ann"이 있는 방
    When 본문과 첨부가 모두 비었거나 첨부가 10개를 넘으면
    Then 400으로 거절된다

  Scenario: 여러 첨부와 영상 포스터, 고정, 순서 변경, 레거시 읽기가 동작한다
    Given 방장이 연 HTTP 방
    When 본문과 이미지·영상 포스터를 함께 올리고 고정과 채널 순서를 바꾸면
    Then 첨부·포스터가 인덱스 경로로 내려오고 고정 게시물이 맨 위이며 레거시 항목도 첨부 1개로 읽힌다
