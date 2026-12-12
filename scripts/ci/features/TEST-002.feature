@TEST-002
Feature: CI는 관심사별 작업으로 빠르게 실패하고 실패한 것만 다시 돈다

  Scenario: 워크플로 파일은 작업 정의에서 생성한다
    Given 작업 정의
    When 워크플로를 생성하면
    Then 저장된 ci.yml과 같다

  Scenario: 비싼 작업은 정적 검사가 통과해야 시작한다
    Given 작업 정의
    When 작업 사이 선후 관계를 보면
    Then static은 앞선 작업이 없고 나머지는 모두 static을 기다린다

  Scenario: 단위 테스트는 세 OS에서 돈다
    Given 작업 정의
    When unit 작업의 OS 목록을 보면
    Then ubuntu·windows·macos가 모두 있다

  Scenario: 모든 작업은 짧은 시간 상한과 잠금 파일 캐시를 가진다
    Given 작업 정의
    When 작업마다 시간 상한과 캐시 키를 보면
    Then 상한은 15분 이하이고 캐시 키는 OS와 잠금 파일 해시를 담는다

  Scenario: e2e는 프로젝트를 빠짐없이 한 번씩 나눠 돌리고 실패 증거를 남긴다
    Given 작업 정의와 Playwright 프로젝트 목록
    When e2e 작업의 프로젝트 묶음을 모으면
    Then 모든 프로젝트가 정확히 한 묶음에 있고 실패 시 결과를 올린다
