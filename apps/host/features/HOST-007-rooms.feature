@HOST-007
Feature: 연결된 방 자원과 방별 사용량(ADR-0041)

  Scenario: 연결된 방이 내 GPU로 돌린 작업은 사용량 표에 방 이름 한 줄로 모인다
    Given 연결 "나래 방"이 내 GPU에서 작업 2개를 마친 방장 host
    When 사용량을 조회하면
    Then 사람별 표에 kind room "나래 방" 줄이 실행 2로 있고 봉인 값은 없다

  Scenario: 연결된 방의 GPU를 내 자원 옆에 본다
    Given 대기 1인 GPU를 가진 연결된 방
    When 방장이 그 연결의 자원을 조회하면
    Then GPU 이름·VRAM·대기 수만 보이고 주소·엔진 id·토큰은 없다

  Scenario: 일꾼은 연결된 방 자원에 나오지 않는다
    Given 일꾼 엔진을 가진 연결된 방
    When 방장이 그 연결의 자원을 조회하면
    Then 일꾼은 목록에 없다
