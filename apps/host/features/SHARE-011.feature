@SHARE-011
Feature: 서클 1:1 메시지

  Scenario: share_011_recipient_404
    Given ann과 나간 bob이 있다
    When ann이 자기 자신과 bob에게 메시지를 보내면
    Then 둘 다 404이다

  Scenario: share_011_envelope_check
    Given ann과 bob이 열쇠를 등록했다
    When ann이 남의 열쇠 from과 상대 지문이 빠진 봉투를 보내면
    Then 둘 다 400이다

  Scenario: share_011_no_plaintext
    Given ann과 bob이 열쇠를 등록했다
    When ann이 bob에게 봉투 메시지를 보내면
    Then 저장소에 평문 secret-text가 없다

  Scenario: share_011_read_on_open
    Given bob이 ann에게 메시지를 보냈다
    When ann이 목록을 보고 대화를 열면
    Then 열기 전 unread는 1이고 연 뒤에는 0이다

  Scenario: share_011_thread_order
    Given ann이 bob과 host에게 순서대로 메시지를 보냈다
    When ann이 대화 목록을 조회하면
    Then 마지막 글이 최근인 순서로 나온다

  Scenario: share_011_release_deletes
    Given ann과 bob 사이에 메시지가 있다
    When bob이 방을 나가면
    Then ann의 대화 목록에서 bob 대화가 지워진다
