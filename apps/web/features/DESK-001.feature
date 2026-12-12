@DESK-001
Feature: 연결이 끊겼을 때 다시 시작

  Scenario Outline: 실행 환경에 따라 끊김 줄의 동작이 다르다
    Given 화면이 "<환경>"에서 열렸다
    When host 연결이 끊기면
    Then 끊김 줄의 동작은 "<동작>"이다

    Examples:
      | 환경     | 동작       |
      | 설치형 앱 | 다시 시작  |
      | 브라우저 | 앱 열기 안내 |
