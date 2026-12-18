@HOST-006
Feature: Colab을 GPU 제공자(일꾼)로 내 방 엔진에 연결

  Scenario: 방장이 Colab 일꾼 주소와 토큰을 등록하면 일꾼으로 보이고 토큰은 드러나지 않는다
    Given 엔진이 없는 방장 host가 있다
    When Colab 노트북이 낸 일꾼 주소와 토큰을 일꾼 역할로 등록하면
    Then 엔진 목록과 상태에 역할 worker로 보이고 토큰은 어느 응답에도 없다
    And 일꾼 연결에는 그 토큰이 전달된다

  Scenario: 일꾼은 bitten 작업 배정 후보에서 빠진다
    Given 켜진 내 엔진 하나와 켜진 Colab 일꾼 하나가 있다
    When 작업 배정 후보를 고르면
    Then 내 엔진만 후보로 남는다

  Scenario: 세션 끝 시각이 있으면 상태에 싣는다
    Given 세션 끝 시각이 정해진 host가 있다
    When 상태를 조회하면
    Then 세션 종류 colab과 끝 시각이 보인다

  Scenario: 세션 끝 시각이 없으면 싣지 않는다
    Given 세션 끝 시각이 없는 host가 있다
    When 상태를 조회하면
    Then 세션 정보가 없다
