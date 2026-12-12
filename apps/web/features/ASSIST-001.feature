@ASSIST-001
Feature: AI 도우미 설정 카드

  Scenario: 선택 칸인 API 키는 필요할 때만 펼친다
    Given 키가 저장되지 않았고 입력도 없다
    Then 키 칸은 접혀 있다
    When 사용자가 키 추가를 누르거나 키가 저장돼 있으면
    Then 키 칸이 보인다

  Scenario: 스위치는 쓸 수 있을 때만 나타난다
    Given 연결 확인 전이고 꺼져 있다
    Then 스위치는 없다
    When 연결이 확인되면
    Then 스위치가 나타난다
