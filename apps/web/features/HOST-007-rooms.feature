@HOST-007
Feature: 연결된 방 자원과 사용량

  Scenario: 연결된 방 GPU가 내 엔진 목록 아래 방 이름과 함께 GPU·VRAM·대기로 보인다
    Given 활성 연결 "나래 방"의 자원 응답
    When 자원 화면을 열면
    Then 내 엔진 목록 아래 "나래 방" 이름과 GPU·VRAM·대기가 보이고 주소는 없다

  Scenario: 사용량 사람별 표에서 room 줄은 방 이름 옆에 연결된 방 표지가 붙는다
    Given 사용량에 kind room인 "나래 방" 줄
    When 사람별 사용량 표를 보면
    Then "나래 방" 옆에 "연결된 방" 표지가 보인다
