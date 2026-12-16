@ASSIST-001
Feature: 함께 쓰는 사람의 AI 도우미(host)

  Background:
    Given 방장이 연결 하나로 도우미를 켰다
    And 방장이 친구에게 Grub을 열었다

  Scenario: 참여자는 켜짐과 모델 이름만 받고 연결 주소·키 표시는 받지 않는다
    When 참여자가 도우미 상태를 물으면
    Then 켜짐과 모델 이름 "m1"만 받는다

  Scenario Outline: 참여자 대화는 기기 사진만 싣고 한도 안에서만 간다
    When 참여자가 <사진>을 실어 대화를 보내면
    Then 결과는 "<결과>"다

    Examples:
      | 사진             | 결과              |
      | 사진 없이        | ok                |
      | 기기 사진        | ok                |
      | 방장 갤러리 사진 | share.notAllowed  |

  Scenario: 한 사람이 1분 한도를 넘기면 그 사람만 기다린다
    Given 참여자 "민지"가 1분 한도만큼 보냈다
    When "민지"가 한 번 더 보내면
    Then 결과는 "assist.busy"다
    And "지수"는 보낼 수 있다

  Scenario Outline: 친구에게 열지 않았거나 방장 도우미가 꺼지면 참여자에게는 없다
    Given <막음>
    When 참여자가 도우미 상태를 물으면
    Then 꺼짐만 받는다
    And 대화를 보내면 결과는 "assist.notShared"다

    Examples:
      | 막음                         |
      | 방장이 친구에게 Grub을 닫았다 |
      | 방장이 도우미를 껐다          |
      | 방장이 그 참여자만 막았다     |

  Scenario: 한 사람만 막아도 다른 사람은 그대로 쓴다
    Given 방장이 "민지"만 막았다
    Then "지수"는 보낼 수 있다
