@WF-002
Feature: 그래프 지도 노드 모양

  Scenario Outline: 위젯 종류마다 ComfyUI와 같은 칸으로 펼친다
    Given 노드 위젯이 "<위젯>"이다
    When 노드 본문을 펼치면
    Then 칸 종류는 "<종류>"이다

    Examples:
      | 위젯                                           | 종류                    |
      | text:textarea=,seed:number=1,sampler:combo=e  | textarea,number,combo   |
      | on=true,n=3,note=a\nb,name=x                   | toggle,number,textarea,text |
      | width:number=1024~,steps:number=12             | number                  |

  Scenario: 선 꽂힌 위젯은 값 칸 대신 입력 소켓 줄이 되고 선은 같은 타입 소켓에 붙는다
    Given 입력 소켓 "ref:IMAGE", 출력 "IMAGE:IMAGE", 선 꽂힌 위젯 "width"인 노드
    When 노드 본문을 펼치면
    Then 입력 소켓은 "ref,width", 출력 소켓은 "IMAGE"이다
    And IMAGE 선의 끝은 출력 소켓 높이다

  Scenario: 같은 타입 입력이 둘이면 선은 칸 번호대로 붙는다
    Given 입력 소켓 "positive:CONDITIONING", "negative:CONDITIONING"인 노드
    When 두 번째 칸으로 CONDITIONING 선이 들어오면
    Then 선의 끝은 negative 소켓 높이다
