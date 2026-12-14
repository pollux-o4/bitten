@WF-002
Feature: 워크플로 옵션 — ComfyUI가 고칠 수 있는 값은 모두 칸이 된다

  Scenario: 객체 값 안의 글·숫자도 칸이 된다
    Given 박스 편집 노드 25의 editor_state에 박스 하나 "MOSS"가 있다
    And editor_state는 ComfyUI 전용 편집 칸이다
    When 옵션을 뽑으면
    Then 칸 "25.editor_state#/__value__/0/metadata/text"의 값은 "MOSS"다
    And 칸 "25.editor_state#/__value__/0/x"의 값은 0이다

  Scenario: 객체 안 칸에 값을 넣으면 그 자리만 바뀌고 원본은 그대로다
    Given 박스 편집 노드 25의 editor_state에 박스 하나 "MOSS"가 있다
    When 칸 "25.editor_state#/__value__/0/metadata/text"에 "CAT"을 넣으면
    Then 새 그래프의 박스 글은 "CAT"이고 박스 위치는 그대로다
    And 원본 그래프의 박스 글은 "MOSS"다

  Scenario: 같은 값을 비춰 든 입력은 칸을 만들지 않고 값 넣기에도 그대로다
    Given 박스 편집 노드 25의 editor_state에 박스 하나 "MOSS"가 있다
    And last_incoming이 editor_state와 같은 값을 들고 있다
    When 칸 "25.editor_state#/__value__/0/metadata/text"에 "CAT"을 넣으면
    Then last_incoming 칸은 따로 없다
    And last_incoming의 박스 글은 "MOSS" 그대로다

  Scenario: 객체 안 칸 이름은 입력·순번·끝 이름만 쓴다
    Given 박스 편집 노드 25의 editor_state에 박스 하나 "MOSS"가 있다
    When 옵션을 뽑으면
    Then 칸 "25.editor_state#/__value__/0/metadata/text"의 이름은 "editor_state 1 text"다

  Scenario Outline: 그림 이름은 보낸 프롬프트, 없으면 주 프롬프트다
    Given 프롬프트 역할 칸이 "25.s#/0/text=MOSS,27.prompt=<그래프 값>"이다
    When "<보낸 칸>"을 보내 실행한다
    Then 그림 이름은 "<이름>"이다

    Examples:
      | 그래프 값        | 보낸 칸   | 이름             |
      | korean apartment | 27.prompt | korean apartment |
      | korean apartment |           | korean apartment |

  Scenario Outline: 보낸 칸만 바뀌고 보내지 않은 칸은 워크플로 값 그대로다
    Given 주 프롬프트 "27.prompt"의 글이 "poster"이고 박스 입력 "25.s"에 글 "MOSS"가 있다
    When "<보낸 값>"으로 실행한다
    Then 주 프롬프트는 "<프롬프트>"이고 박스 글은 "<박스>"이다

    Examples:
      | 보낸 값                                  | 프롬프트   | 박스   |
      | 27.prompt=korean cat                     | korean cat | MOSS   |
      | 25.s#/0/text=고양이                      | poster     | 고양이 |
      | 27.prompt=korean cat,25.s#/0/text=고양이 | korean cat | 고양이 |
