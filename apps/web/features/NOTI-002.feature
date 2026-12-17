@NOTI-002
Feature: 알림 권한 — 필요한 순간에 한 번만 묻는다

  Scenario: noti_002_state_from_device
    Given 기기 조건이 여러 가지다
    When 알림 상태를 판정하면
    Then 푸시 없음은 unsupported, 홈 화면 앱이 아닌 iOS는 needs-install, 거부는 denied, 허용과 구독이면 on, 그 밖은 off다

  Scenario: noti_002_ask_once_per_entry
    Given 알림이 꺼져 있고 아직 묻지 않았다
    When 생성 버튼을 누른 뒤 질문에 「알림 받기」를 누르면
    Then 브라우저 권한 창이 그 손짓 안에서 한 번 열리고 생성 지점에서는 다시 묻지 않는다

  Scenario: noti_002_later_rests
    Given 알림이 꺼져 있고 피드에 처음 들어왔다
    When 질문에 「나중에」를 누르면
    Then 7일 동안 어느 지점에서도 묻지 않고 7일 뒤 다른 지점에서는 묻는다

  Scenario: noti_002_denied_never_asks
    Given 브라우저 권한이 거부돼 있다
    When 생성·피드·초대 지점에 들어가면
    Then 앱 안 질문을 띄우지 않고 설정은 해제 방법을 보여 준다

  Scenario: noti_002_kinds_saved
    Given 알림이 켜져 있다
    When 설정에서 좋아요를 끄면
    Then 같은 구독을 좋아요 뺀 종류로 다시 등록한다
