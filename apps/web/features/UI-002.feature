@UI-002
Feature: 상단 설치 안내

  Scenario: 개발용 앱에서 상단 안내를 끄고 다시 켠다
    Given 상단 설치 안내가 떠 있다
    When 개발용 패널에서 안내를 끄면
    Then 안내는 사라지고 다시 켜면 또 뜬다
