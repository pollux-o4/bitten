@UI-012
Feature: 기다림 그림

  Scenario: ui_012_loader_boot 앱 코드가 오기 전 첫 화면에 기다림 그림이 있다
    Given 빈 앱 자리를 둔 index.html
    When 첫 HTML을 만들면
    Then 앱 자리에 화면을 덮는 기다림 그림이 있고 그 움직임·토큰이 함께 실린다

  Scenario: ui_012_loader_mark 기다림 그림은 브랜드 마크에서 시작해 가장자리를 베어 먹는다
    Given 브랜드 마크 기하
    When 기다림 그림을 그리면
    Then 마크와 같은 그림 위에 더 베는 입이 몸통 가장자리에, 마크 안쪽 크기로 놓인다

  Scenario: ui_012_loader_reduced_motion 동작 줄이기면 베어 물기를 멈춘다
    Given 기다림 그림의 움직임
    When 동작 줄이기를 켜면
    Then 입·부스러기·몸통의 움직임이 모두 멈춘다
