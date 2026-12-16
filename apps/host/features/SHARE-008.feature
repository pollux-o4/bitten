@SHARE-008
Feature: 참여자 결과 봉인

  Scenario Outline: 출력 노드는 디스크에 쓰지 않는 노드로 바뀌고 연결은 그대로다
    Given 출력 노드가 "<노드>"이고 입력이 "<입력>"인 서버 사본
    When 참여자 실행용으로 바꾸면
    Then 그 노드는 "<스트림>"이고 입력 연결은 그대로다

    Examples:
      | 노드          | 입력   | 스트림             |
      | SaveImage     | images | SaveImageWebsocket |
      | PreviewImage  | images | SaveImageWebsocket |
      | SaveAudio     | audio  | BittenStreamOutput |
      | SaveAudioMP3  | audio  | BittenStreamOutput |
      | PreviewAudio  | audio  | BittenStreamOutput |

  Scenario Outline: 친구 실행 판정은 결과 종류와 엔진에 깔린 노드로 정한다
    Given 결과 노드가 "<노드>"인 워크플로와 bitten 노드가 "<엔진>"인 엔진
    Then 친구 실행 판정은 "<판정>"이다

    Examples:
      | 노드          | 엔진   | 판정        |
      | SaveImage     | 없음   | 가능        |
      | SaveAudio     | 지금판 | 가능        |
      | SaveAudio     | 옛판   | nodeMissing |
      | SaveAudio     | 없음   | nodeMissing |
      | SaveVideo     | 지금판 | unsupported |
      | PreviewAny    | 지금판 | noResult    |

  Scenario: 봉인한 그림은 참여자 키로만 열린다
    Given 참여자 "민지"의 키쌍
    When 그림을 민지 공개키로 봉인하면
    Then 민지 개인키로 열면 원래 그림이다
    And 다른 키로 열면 실패한다
