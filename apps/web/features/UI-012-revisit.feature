@UI-012
Feature: 다시 온 사진 목록은 기다리지 않는다

  Scenario: ui_012_revisit_stale 새 사진이 들어도 보이던 목록은 그대로 두고 새 것만 푼다
    Given 사진 두 장을 다 푼 내 목록
    When 새 결과가 들어 목록을 다시 부르면
    Then 다시 부르는 동안에도 불러오는 중으로 돌아가지 않고 새 사진 하나만 푼다

  Scenario: ui_012_revisit_kept 한 번 받은 봉인 바이트는 다시 받지 않는다
    Given 봉인 바이트를 한 번 받은 기기
    When 같은 사진을 다시 열면
    Then 망을 다시 타지 않는다
