@NOTI-003
Feature: 앱 아이콘 배지와 기기 알림 — 서비스 워커

  Scenario: noti_003_badge_counts_hidden
    Given 앱 창이 보이지 않는다
    When 좋아요 푸시가 같은 그림으로 두 번 오면
    Then 기기 알림은 한 장으로 합쳐 「2」를 말하고 배지는 2다

  Scenario: noti_003_visible_toast
    Given 앱 창이 보인다
    When 생성 완료 푸시가 오면
    Then 기기 알림 대신 앱에 알리고 배지는 그대로다

  Scenario: noti_003_open_clears
    Given 배지가 3이다
    When 앱이 보이게 되면
    Then 배지는 0이다

  Scenario: noti_003_click_routes
    Given 메시지 알림이 떠 있다
    When 알림을 누르면
    Then 열린 앱 창이 앞으로 오고 그 사람과의 대화 주소로 옮긴다
