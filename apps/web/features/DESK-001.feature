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

  Scenario: 다시 시작은 host를 다시 띄운 뒤 다시 연결한다
    Given 화면이 "설치형 앱"에서 열렸다
    When 끊김 줄에서 다시 시작을 누르면
    Then 앱에 host 다시 시작을 요청하고 그 뒤에 다시 연결한다
