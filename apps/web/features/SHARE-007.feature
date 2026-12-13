@SHARE-007
Feature: 방에서 나가기 화면 연결
  나가기는 비밀번호를 인증값으로만 보내고, 고른 것만 남긴다.

  Scenario: share_007_leave_screen 그림을 남기고 나가다 비밀번호를 한 번 틀린다
    Given "민지"로 들어와 있는 기기와 나가기를 받는 가짜 host
    When 비밀번호를 틀려 host가 거절하면
    Then 화면은 그대로이고 알림은 "error.share.signinFailed"이다
    When "내 그림 남겨 두기"만 고르고 맞는 비밀번호로 나가면
    Then host에 간 본문은 인증값과 keepOutcomes만 참이고 비밀번호 평문이 없다
    And 이 기기의 들어온 기억을 지우고 알림은 "share.leave.done"이다
