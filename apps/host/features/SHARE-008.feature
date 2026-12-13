@SHARE-008
Feature: 참여자 결과 봉인

  Scenario Outline: 출력 노드는 디스크에 쓰지 않는 노드로 바뀌고 연결은 그대로다
    Given 출력 노드가 "<노드>"인 서버 사본
    When 참여자 실행용으로 바꾸면
    Then 그 노드는 "SaveImageWebsocket"이고 입력 연결은 그대로다

    Examples:
      | 노드         |
      | SaveImage    |
      | PreviewImage |

  Scenario: 봉인한 그림은 참여자 키로만 열린다
    Given 참여자 "민지"의 키쌍
    When 그림을 민지 공개키로 봉인하면
    Then 민지 개인키로 열면 원래 그림이다
    And 다른 키로 열면 실패한다
