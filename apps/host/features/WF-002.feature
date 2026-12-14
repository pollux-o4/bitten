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
