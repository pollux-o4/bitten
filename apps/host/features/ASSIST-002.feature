@ASSIST-002
Feature: 도우미 대화에 기기 사진 싣기(protobuf 본문)

  Scenario: 기기 사진 바이트가 그대로 도우미 서버까지 간다
    Given 켜진 도우미
    When 기기 사진 한 장을 protobuf 본문으로 보내면
    Then 도우미 서버는 같은 그림을 받는다
