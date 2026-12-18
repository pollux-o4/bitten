@HOST-007
Feature: 자원 사용량과 실행 가능 판정

  Scenario: 사람별 사용량을 작업 기록에서 모은다
    Given 방장 작업 2건과 참여자 작업 1건이 끝났고 참여자 작업 1건이 진행 중이다
    When 사용량을 조회하면
    Then 방장은 2회, 참여자는 1회와 진행 중 1건으로 보이고 GPU 시간이 합산된다

  Scenario: VRAM이 모자라면 불가로 판정한다
    Given 가장 큰 모델이 엔진 VRAM보다 큰 워크플로가 있다
    When 실행 가능 여부를 물으면
    Then no와 이유 vram, 필요 용량이 나온다

  Scenario: 대기열이 있으면 예상 대기 시간과 함께 대기로 판정한다
    Given 평균 10초 걸린 기록이 있는 엔진에 대기 작업 3건이 있다
    When 실행 가능 여부를 물으면
    Then wait와 예상 대기 30초가 나온다

  Scenario: 엔진이 꺼져 있거나 세션이 끝나면 불가로 판정한다
    Given 꺼진 엔진과 세션이 끝난 host가 있다
    When 실행 가능 여부를 물으면
    Then 각각 down과 session 이유로 no가 나온다

  Scenario: 세션이 끝나기 전에 못 마칠 작업은 불가로 판정한다
    Given 평균 10초 걸린 기록이 있는 엔진에 대기 작업 3건이 있고 세션이 35초 남았다
    When 실행 가능 여부를 물으면
    Then ending 이유로 no와 남은 35초가 나온다

  Scenario: 워크플로별 사용량과 예상 시간은 그 워크플로 기록을 쓴다
    Given 워크플로 w1이 4초, w2가 20초 걸린 기록이 있다
    When 사용량을 조회하면
    Then 워크플로별 표에 w1과 w2가 1회씩 보인다

  Scenario: 엔진과 같은 기기면 GPU 사용률이 실린다
    Given 루프백 엔진과 원격 엔진이 있고 GPU 사용률 실행기가 37을 돌려준다
    When 상태를 조회하면
    Then 루프백 엔진에는 gpuUtil 37이 실리고 원격 엔진에는 생략된다
