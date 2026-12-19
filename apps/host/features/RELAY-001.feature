@RELAY-001
Feature: 눈먼 원격 중계(종단간 암호화)

  Scenario: 종단간 터널로 요청과 응답이 왕복한다
    Given PC와 중계가 연결되어 있다
    When 폰이 QR의 키로 터널을 열고 요청을 보내면
    Then PC의 응답이 그대로 돌아오고 원격 표시 헤더가 붙는다

  Scenario: 중계는 암호문만 본다
    Given PC와 중계가 연결되어 있다
    When 폰이 비밀 문구가 담긴 요청을 보내면
    Then 중계가 본 바이트 어디에도 비밀 문구가 없다

  Scenario: QR 키가 틀린 폰은 터널을 열지 못한다
    Given PC와 중계가 연결되어 있다
    When 다른 psk로 터널을 열면
    Then 연결이 실패한다

  Scenario: 주소에 보이는 방 ID로는 PC 행세를 못 한다
    Given PC와 중계가 연결되어 있다
    When 방 ID나 틀린 토큰으로 PC 터널을 열면
    Then 터널이 권한 오류 코드 4401로 닫힌다

  Scenario: 터널이 교체되면 PC가 다시 붙고 폰이 새로 연결된다
    Given 짧은 수명의 PC 터널이 연결되어 있다
    When 중계가 터널을 회전시켜 닫으면
    Then PC가 다시 붙고 새 폰 터널로 요청이 처리된다

  Scenario: 방 연결 호출은 상대 방 중계의 종단간 채널로 오간다(SHARE-018 15)
    Given PC와 중계가 연결되어 있다
    When 다른 방이 relay 도달 주소로 연결 호출을 보내면
    Then 같은 채널로 응답을 받고 PC에는 원격 요청으로 닿는다

  Scenario: 호스터는 설치·등록 없이 제품 중계에 붙는다
    Given 데이터 폴더가 빈 새 PC가 있다
    When host가 중계 설정 없이 기동하면
    Then 스스로 만든 방 토큰으로 제품 중계에 붙고 다시 켜도 같은 방이다
