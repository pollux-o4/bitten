@NOTI-002
Feature: 웹 푸시 전달 — 사건이 받을 사람의 기기로 간다

  Scenario: noti_002_job_owner
    Given 방장 기기가 생성 완료 알림을 구독했다
    When 방장 작업이 끝나면
    Then 그 기기로 종류와 작업 id만 담긴 푸시가 한 번 간다

  Scenario: noti_002_job_member_only
    Given 방장과 bob이 각자 기기로 구독했다
    When bob의 작업이 실패하면
    Then bob에게만 실패 알림이 가고 방장에게는 가지 않는다

  Scenario: noti_002_social_recipient
    Given ann과 방장의 그림이 있고 셋 다 구독했다
    When bob이 두 그림에 댓글을 달고 ann 그림에 좋아요를 켜고 ann도 자기 그림에 댓글을 달면
    Then 방장에게 댓글 하나, ann에게 댓글과 좋아요 하나씩만 가고 bob과 자기 사건은 가지 않는다

  Scenario: noti_002_kinds_off
    Given ann이 좋아요만 끈 채로 구독했다
    When bob이 ann의 그림에 좋아요를 켜면
    Then ann에게 아무 푸시도 가지 않는다

  Scenario: noti_002_gone_unsubscribes
    Given 방장 기기 구독의 푸시 서버가 410으로 답한다
    When 방장 작업이 끝나면
    Then 그 구독은 지워지고 다음 사건부터 보내지 않는다

  Scenario: noti_002_endpoint_allowlist
    Given 참여자가 푸시 서버가 아닌 주소로 구독을 등록하려 한다
    When host가 요청을 받으면
    Then 400으로 거절하고 아무것도 저장하지 않는다

  Scenario: noti_002_released_member
    Given bob이 구독한 채 방에서 내보내졌다
    When bob이 쓴 그림에 댓글이 달리면
    Then bob의 구독은 이미 지워져 있어 아무 푸시도 가지 않는다
