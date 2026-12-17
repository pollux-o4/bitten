@JOB-005
Feature: 실행 전 대기열 보기

  Scenario: 엔진 대기열에서 bitten 작업을 빼 바깥 작업만 센다
    Given 엔진 대기열 5건 중 bitten 작업이 진행 1건·대기 1건
    When 대기열을 요약하면
    Then 바깥 작업 3건, 전체 5건이다

  Scenario: 줄은 진행 중 먼저, 같은 상태는 넣은 순이다
    Given bitten 작업이 대기(2)·진행(3)·대기(1)
    When 대기열을 요약하면
    Then 줄 순서는 진행(3)·대기(1)·대기(2)다

  Scenario: 엔진이 아직 못 본 작업이 있어도 음수가 되지 않는다
    Given 엔진 대기열 0건에 bitten 대기 1건
    When 대기열을 요약하면
    Then 바깥 작업 0건, 전체 1건이다
