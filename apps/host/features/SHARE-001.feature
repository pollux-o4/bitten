@SHARE-001
Feature: 함께 쓰기 1차 — 허용한 것만

  Scenario: 참여자는 공개된 바꿀 값만 보낸다
    Given 제공자가 프롬프트·시드를 공개하고 단계 수를 고정했다
    When 참여자가 프롬프트만 보내면
    Then 프롬프트와 제공자 고정값이 함께 실린다

  Scenario Outline: 공개하지 않은 키가 하나라도 섞이면 통째로 거절한다
    Given 제공자가 프롬프트·시드를 공개하고 단계 수를 고정했다
    When 참여자가 "<키>"를 섞어 보내면
    Then 그 키만 거절 사유로 돌아온다

    Examples:
      | 키           |
      | 4.ckpt_name  |
      | 3.steps      |

  Scenario Outline: 친구가 바꿀 칸은 방장이 친구에게 연 칸뿐이다
    Given 방장이 바꿀 칸이 "6.text,3.seed,4.ckpt,10.image"이다
    When 친구에게 "<친구 칸>"을 열면
    Then 친구가 바꿀 칸은 "<결과>"다

    Examples:
      | 친구 칸     | 결과                |
      | 6.text      | 6.text              |
      | 정하지 않음 | 6.text,3.seed,4.ckpt |
      | 9.text      |                     |
      | 10.image    |                     |

  Scenario Outline: 참여는 이름 하나만 묻는다
    When 참여자가 이름 "<입력>"을 넣으면
    Then 결과는 "<결과>"다

    Examples:
      | 입력      | 결과   |
      | 공백민지  | 민지   |
      | 공백만    | empty  |
      | 21자      | long   |
      | 이모지20  | 20글자 |

  Scenario: 초대 링크는 한 번만 쓸 수 있다
    Given 제공자가 초대 링크를 하나 만들었다
    When 두 사람이 같은 링크로 들어오면
    Then 먼저 온 사람만 들어가고 다른 사람은 "409"를 받는다

  Scenario: 방장이 1시간·3회 초대를 만들면 세 명까지 들어오고 네 번째는 거절된다
    Given 방장이 기한 60분·인원 3명으로 초대 링크를 만들었다
    When 네 사람이 같은 링크로 들어오면
    Then 앞선 세 명은 들어가고 네 번째는 "409"를 받는다

  Scenario: 내보낸 참여자의 세션은 더 이상 쓸 수 없다
    Given 참여자 한 명이 들어와 있다
    When 제공자가 그 사람을 내보내면
    Then 그 세션의 다음 요청은 "401"이다

  Scenario Outline: 참여자 쿠키가 없으면 이 PC 주인인지 tailnet 로그인으로 가린다
    Given 이 PC의 tailnet 로그인이 "owner@example.com"이다
    When "<주소>"로 로그인 머리글 "<로그인>"을 달고 오면
    Then 판정은 "<판정>"이다

    Examples:
      | 주소                | 로그인            | 판정  |
      | 127.0.0.1:7860      | 없음              | owner |
      | pc.tail1.ts.net     | owner@example.com | owner |
      | pc.tail1.ts.net     | friend@example.com | guest |
      | pc.tail1.ts.net     | 없음              | guest |

  Scenario: 손님은 초대 참여만 할 수 있다
    Given 참여자 쿠키도 주인 로그인도 없는 요청이다
    When 설정을 읽으려 하면
    Then 응답은 "401"이고 초대 참여 경로는 열려 있다


  Scenario Outline: 방 이름표는 영문·숫자 1~3자만 받는다
    When 제공자가 방 이름표 "<입력>"을 넣으면
    Then 이름표 결과는 "<결과>"다

    Examples:
      | 입력  | 결과    |
      | KKA   | KKA     |
      | 공백K | K       |
      | KKAB  | invalid |
      | 민수  | invalid |
      | 공백만 | invalid |

  Scenario: 처음 켜면 무작위 이름표가 생기고 다시 켜도 그대로다
    When 제공자가 함께 쓰기를 처음 켜면
    Then 이름표는 영문·숫자 3자이고 껐다 켜도 바뀌지 않는다

  Scenario Outline: 홈 화면 이름은 주인에게 bitten, 그 밖에는 bitten-이름표다
    Given 방 이름표가 "KKA"다
    When "<누구>"가 앱 정보를 받으면
    Then 홈 화면 이름은 "<이름>"이다

    Examples:
      | 누구   | 이름       |
      | owner  | bitten     |
      | member | bitten-KKA |
      | guest  | bitten-KKA |

  Scenario Outline: 결과를 만들지 않는 워크플로는 친구에게 보이지 않는다
    Given 공개한 워크플로의 결과 노드가 "<노드>"이다
    Then 친구 목록에 "<보임>"

    Examples:
      | 노드               | 보임   |
      | SaveImage          | 보인다 |
      | PreviewImage       | 보인다 |
      | SaveImageWebsocket | 보인다 |
      | SaveAudio          | 보인다 |
      | PreviewAny         | 없다   |
