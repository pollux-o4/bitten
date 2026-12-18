@HOST-006
Feature: Colab 원클릭 호스트 마무리

  Scenario: 엔진이 뜨면 시험 템플릿과 모델을 준비하고 방장 연결 링크를 낸다
    Given Colab host에 엔진과 중계가 설정되어 있다
    When 기동 마무리를 실행하면
    Then 시험 템플릿이 워크플로로 들어오고 없는 모델만 템플릿 주소에서 받는다
    And 중계 주소와 1회용 방장 코드가 담긴 링크가 나온다

  Scenario: 중계가 없으면 링크 단계에서 멈춘다
    Given Colab host에 엔진만 있고 중계가 없다
    When 기동 마무리를 실행하면
    Then pair 단계 실패로 끝난다

  Scenario: 세션 끝 시각이 있으면 상태에 싣는다
    Given 세션 끝 시각이 정해진 host가 있다
    When 상태를 조회하면
    Then 세션 종류 colab과 끝 시각이 보인다

  Scenario: 세션 끝 시각이 없으면 싣지 않는다
    Given 세션 끝 시각이 없는 host가 있다
    When 상태를 조회하면
    Then 세션 정보가 없다
