@HOST-003
Feature: 디스크 수치

  Scenario: 디스크 수치는 한 곳에서 잰다
    Given 읽을 수 있는 폴더
    When 그 폴더의 디스크를 읽으면
    Then 장치 번호와 전체 크기가 나오고 남은 공간은 0 이상 전체 이하다

  Scenario: 같은 디스크의 엔진은 한 칸
    Given 두 엔진의 모델 폴더가 같은 디스크에 있다
    When 저장소를 읽으면
    Then 디스크 칸은 하나이고 라벨은 두 엔진 이름을 잇는다

  Scenario: 공간이 모자라면 쓰기 전에 거부
    Given 남은 공간이 쓰려는 크기보다 작다
    When 큰 작업을 시작하면
    Then 507 space.insufficient로 거부하고 파일은 하나도 생기지 않는다
