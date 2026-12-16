@GEN-001
Feature: 뷰어 프롬프트 보기 — 요청은 늘 보이고, 실제 들어간 글이 다를 때만 골라 본다

  Scenario Outline: gen_001_prompt_views 다듬어진 글이 있을 때만 두 가지로 나뉜다
    Given 요청이 "<요청>"이고 실제 들어간 글이 "<실제>"인 결과가 있다
    When 프롬프트 보기를 만들면
    Then 고를 수 있는 보기는 "<보기>"다

    Examples:
      | 요청        | 실제             | 보기         |
      | 돗자리 여성 | A woman on a mat | asked,used   |
      | 돗자리 여성 |                  | asked        |
      | 돗자리 여성 | 돗자리 여성      | asked        |
