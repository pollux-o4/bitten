@ASSIST-003
Feature: AI 도우미 연결 관리(host)

  Scenario: 닿는 연결만 저장하고 첫 연결은 쓰는 연결이 된다
    Given 연결이 없다
    When 닿지 않는 주소로 연결을 추가하면
    Then assist.unreachable로 거절되고 목록은 비어 있다
    When 닿는 주소를 키와 함께 추가하면
    Then 그 연결이 쓰는 연결이 되고 이름은 주소 호스트이며 키는 끝 4자 표시로만 보인다

  Scenario: 켜진 채 연결을 바꾸면 바꿀 연결을 다시 확인한다
    Given 연결 둘 중 첫째로 켜져 있다
    When 닿지 않는 둘째로 바꾸면
    Then assist.unreachable로 거절된다
    When 없는 연결로 바꾸면
    Then assist.linkNotFound로 거절된다

  Scenario: 쓰는 연결을 고치면 다시 확인하고 지우면 도우미가 꺼진다
    Given 연결 하나로 켜져 있다
    When 닿지 않는 주소로 고치면
    Then assist.unreachable로 거절된다
    When 그 연결을 지우면
    Then 도우미는 꺼지고 쓰는 연결과 목록이 비어 있다

  Scenario: 옛 한 벌 설정은 연결 하나로 옮겨진다
    Given 옛 설정에 주소·키·모델이 켜진 채 저장돼 있다
    Then 읽으면 그 값이 쓰는 연결 하나로 보이고 켜짐은 유지된다
