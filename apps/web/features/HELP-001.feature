@HELP-001
Feature: 앱 안 도움말

  Scenario: 도움말은 docs/tutorials 파일을 그대로 싣는다
    Given docs/tutorials의 튜토리얼 파일들
    When 앱의 도움말 목록을 읽으면
    Then 파일마다 제목·시작 화면·단계가 파일 내용과 같다

  Scenario: 단계 속 「이름」은 화면 이름으로 표시한다
    Given "「홈」에서 「생성」을 누른다" 단계
    When 단계를 나누면
    Then "홈"과 "생성"이 이름 조각이고 나머지는 글 조각이다

  Scenario: 설정에서 도움말을 열 수 있다
    Given 화면 목록
    When 도움말 주소를 읽으면
    Then 도움말 화면이 열린다
