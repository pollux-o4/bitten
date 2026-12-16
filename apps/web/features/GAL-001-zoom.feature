@GAL-001
Feature: GAL-001 8 뷰어 확대

  Background:
    Given 무대 400x600 에 사진 400x300 이 맞춰져 있다

  Scenario: gal_001_zoom_focal 확대해도 손가락 아래 점은 제자리다
    When 중심에서 (100, 50) 지점을 3배로 확대하면
    Then 그 지점은 화면에서 (100, 50) 그대로다

  Scenario: gal_001_zoom_double_tap 두 번 탭은 그 점 확대, 다시 두 번 탭은 원래대로
    When (120, 0) 지점을 두 번 탭하면
    Then 배율은 2.5 다
    When 다시 두 번 탭하면
    Then 배율은 1 이고 가운데다

  Scenario: gal_001_zoom_edges 끌어도 사진 가장자리는 무대 안쪽으로 들어오지 않는다
    Given 2배로 확대했다
    When 오른쪽으로 1000 끌고 놓으면
    Then 사진 왼쪽 끝이 무대 왼쪽 끝에 붙는다

  Scenario: gal_001_zoom_rubber 끄는 동안 한계 밖은 고무줄처럼 덜 따라온다
    Given 2배로 확대했다
    When 오른쪽으로 1000 끄는 중이면
    Then 한계보다 멀리 가지만 무대 폭보다 덜 넘친다

  Scenario: gal_001_zoom_floor 1배보다 작게 줄였다 놓으면 원래대로
    When 중심을 0.8배로 줄이고 놓으면
    Then 배율은 1 이고 가운데다

  Scenario: gal_001_zoom_max 최대 배율을 넘지 않는다
    When 중심을 10배로 확대하면
    Then 배율은 4 다
