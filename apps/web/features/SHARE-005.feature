@SHARE-005
Feature: 방 계정 만들기·로그인 화면 연결

  Scenario: share_005_login_wiring 계정을 만들고 다른 기기에서 로그인하다 잠긴다
    Given 초대 링크로 온 기기와 계정을 받는 가짜 host
    When "민지"와 비밀번호 "secret1"로 계정을 만들면
    Then 화면은 "in"이고 host에 간 본문에 비밀번호와 복구 비밀번호가 없다
    When 로그아웃하고 비밀번호를 틀리면
    Then 화면은 "signin"이고 알림은 "error.share.signinFailed"이다
    When host가 3분 잠금으로 답하면
    Then 알림은 "error.share.signinLocked"이고 남은 시간은 3분이다

  Scenario: share_005_device_switch 한 기기에서 계정을 바꾸면 앞 계정 열쇠로 열지 않는다
    Given 계정 "A"로 참여해 열쇠가 열린 기기
    When 같은 계정 "A"로 다시 로그인하면
    Then 열쇠는 그대로 열려 있다
    When 다른 계정 "B"로 로그인하면
    Then 열쇠는 잠기고 "B"의 감싼 사본을 들고 복구 비밀번호를 기다린다
