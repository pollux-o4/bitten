@LIC-001
Feature: 이용 등급 화면 연결
  등급·잠김·유예 표시는 host가 준 PlanDto 하나에서 나온다.

  Scenario: lic_001_grace_wiring 결제 유예 중이면 앱 위 배너와 Pro 포함 목록이 뜬다
    Given host가 유예 2일 남은 Pro 등급을 준다
    When 앱이 이용 등급을 불러오면
    Then 앱 위에 "결제 확인 필요" 배너와 "새 토큰 받기"가 보인다
    And 설정 이용 칸에 Pro 기능 3개가 잠김 없이 보인다

  Scenario: 무료 등급이면 잠긴 Pro 기능에 자물쇠가 붙는다
    Given host가 Pro 기능이 모두 잠긴 무료 등급을 준다
    When 앱이 이용 등급을 불러오면
    Then 앱 위 배너는 없다
    And 설정 이용 칸의 Pro 기능 3개가 모두 잠김으로 보인다
