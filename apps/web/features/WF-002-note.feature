@WF-002
Feature: 워크플로 노트 — 작성자가 쓴 마크다운을 ComfyUI처럼 읽기 좋게

  Scenario: wf_002_note_table 노트의 표는 머리행과 칸으로 나뉜 표로 보인다
    Given 노트에 다음 마크다운이 있다
      """
      Size: pick the ratio.
      | Selector ratio | Size |
      | --- | --- |
      | 1:1 (Square) | `2912×2912` |
      | 4:3 (Standard) | 3360×2496 |
      Sampling is 8 steps.
      """
    Then 블록은 "p,table,p" 순서다
    And 표는 머리행이 있고 "Selector ratio|Size", "1:1 (Square)|2912×2912", "4:3 (Standard)|3360×2496" 3줄이다
    And 칸 안의 `2912×2912`는 코드 조각이다
