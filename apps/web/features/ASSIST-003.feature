@ASSIST-003
Feature: AI 도우미 연결 관리(화면)

  Scenario: 연결 목록은 쓰는 연결 하나만 표시한다
    Given 연결 두 개가 있고 두 번째를 쓰는 중이다
    Then 두 번째 행만 쓰는 중으로 표시된다

  Scenario: 연결이 없으면 추가 폼을 바로 연다
    Given 연결이 하나도 없다
    Then 추가 폼이 열려 있다
