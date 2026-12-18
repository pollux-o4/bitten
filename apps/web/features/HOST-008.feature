@HOST-008
Feature: 호스트 목록

  Scenario: 연결에 성공한 호스트가 목록에 쌓이고 같은 주소는 하나로 고쳐진다
    Given 내 PC 항목이 있는 목록이 있다
    When Colab 호스트에 연결하고 다시 내 PC에 연결하면
    Then 목록에는 내 PC와 내 Colab 두 개만 있고 내 PC의 마지막 본 시각이 고쳐진다

  Scenario: 끝 시각이 지난 Colab은 빨강으로 보인다
    Given 끝 시각이 지난 Colab 항목이 있다
    When 상태를 보면
    Then 끝남으로 보인다

  Scenario: 다른 호스트를 고르면 그 주소로 이동한다
    Given 내 PC와 친구 Colab이 목록에 있다
    When 친구 Colab을 고르면
    Then 친구 Colab 주소로 이동한다
