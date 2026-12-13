@ASSIST-003
Feature: AI 도우미 연결 관리(화면)

  Scenario: 연결 목록은 쓰는 연결 하나만 표시한다
    Given 연결 두 개가 있고 두 번째를 쓰는 중이다
    Then 두 번째 행만 쓰는 중으로 표시된다

  Scenario: 연결이 없으면 추가 폼을 바로 연다
    Given 연결이 하나도 없다
    Then 추가 폼이 열려 있다

  Scenario: 고치기 폼은 저장된 모델을 바로 보인다
    Given 모델 "deepseek"로 저장된 연결을 고친다
    Then 모델 칸에 "deepseek"가 바로 보인다

  Scenario: 저장된 모델이 목록에 있으면 유지한다
    Given 저장된 모델이 "b"이고 서버 목록이 "a,b,c"다
    Then 고른 모델은 "b"이고 선택 칸이 열린다

  Scenario: 저장된 모델이 목록에 없으면 첫 모델을 고른다
    Given 저장된 모델이 "x"이고 서버 목록이 "a"다
    Then 고른 모델은 "a"이고 선택 칸은 닫힌다
