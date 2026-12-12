@ASSIST-001
Feature: AI 도우미 설정 카드

  Scenario: 선택 칸인 API 키는 필요할 때만 펼친다
    Given 키가 저장되지 않았고 입력도 없다
    Then 키 칸은 접혀 있다
    When 사용자가 키 추가를 누르거나 키가 저장돼 있으면
    Then 키 칸이 보인다

  Scenario: 스위치는 쓸 수 있을 때만 나타난다
    Given 연결 확인 전이고 꺼져 있다
    Then 스위치는 없다
    When 연결이 확인되면
    Then 스위치가 나타난다

  Scenario Outline: 채팅 중 Grub은 대화 상태를 표정으로 알린다
    Given 대화가 <상태>이다
    Then Grub 표정은 <표정>이다

    Examples:
      | 상태                         | 표정  |
      | 쉬는 중                      | idle  |
      | 첫 글자를 기다리는 중        | think |
      | 사진을 붙인 말에 답을 기다림 | read  |
      | 답을 받는 중                 | chew  |
      | 마지막 답이 실패             | oops  |

  Scenario Outline: 설정 카드의 Grub은 연결 단계를 표정으로 알린다
    Given 연결 단계가 <단계>이다
    Then Grub 표정은 <표정>이다

    Examples:
      | 단계     | 표정    |
      | idle     | sleep   |
      | checking | connect |
      | ok       | yay     |
      | live     | idle    |
      | error    | oops    |

  Scenario: Grub 그림은 같은 색 가로 칸을 한 조각으로 합쳐 그린다
    Given 쉬는 Grub의 첫 그림
    Then 조각 수는 칸 수의 절반 이하이고 덮는 칸 수는 같다
