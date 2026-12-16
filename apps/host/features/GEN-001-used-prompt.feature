@GEN-001
Feature: 요청 프롬프트와 실제 들어간 프롬프트 — 어떤 워크플로든 다듬어진 글을 함께 남긴다

  Scenario Outline: gen_001_probe 긍정 프롬프트가 계산된 글을 받을 때만 탐침을 단다
    Given "<모양>" 워크플로가 있다
    When 실행 그래프에 탐침을 달면
    Then 탐침은 "<탐침>"이다

    Examples:
      | 모양                      | 탐침        |
      | 요청을 LLM으로 다듬어 넣음 | 18:34:0     |
      | 글 상자를 바로 넣음        | 없음        |
      | 위젯에 직접 씀             | 없음        |
      | 부정 칸만 다듬음           | 없음        |
      | 두 인코더가 같은 글을 받음 | 18:34:0     |

  Scenario Outline: gen_001_used_prompt 실제 글이 요청과 다를 때만 남긴다
    Given 요청이 "<요청>"이고 탐침이 받은 글이 "<받은 글>"이다
    When 실제 프롬프트를 정하면
    Then 남는 실제 프롬프트는 "<실제>"다

    Examples:
      | 요청       | 받은 글                 | 실제               |
      | 돗자리 여성 | A woman on a mat        | A woman on a mat   |
      | 돗자리 여성 | 돗자리 여성             | 없음               |
      | 돗자리 여성 |                         | 없음               |
      | 돗자리 여성 | A woman\|A woman\|A cat | A woman\n\nA cat   |
