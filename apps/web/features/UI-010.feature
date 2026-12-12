@UI-010
Feature: 앱 아이콘

  Scenario: 아이콘과 브라우저 색은 브랜드 토큰 하나에서 나온다
    Given 브랜드 토큰과 마크 기하
    When 저장된 파비콘·manifest·index.html을 읽으면
    Then 파비콘은 마크를 그대로 그린 것이고 색은 모두 브랜드 토큰과 같다

  Scenario: 설치 아이콘은 아이콘 표를 그대로 싣는다
    Given 아이콘 표
    When manifest를 읽으면
    Then 설치용 아이콘이 표 순서·용도 그대로 있고 파일도 모두 있다

  Scenario: 플랫폼이 모양을 잘라도 마크는 남는다
    Given 판 위에 마크를 얹는 아이콘들
    When 마크가 판에서 차지하는 크기를 재면
    Then 마크는 안전 영역(지름 80%) 안에 들어간다
