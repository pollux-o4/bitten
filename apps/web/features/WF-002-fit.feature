@WF-002
Feature: 공식 템플릿 구동 판정 — 모델 크기와 이 PC의 GPU·RAM만으로 미리 알린다

  Scenario Outline: wf_002_fit 가장 큰 모델은 GPU, 모델 전체는 RAM과 견주어 판정한다
    Given 모델 크기가 "<크기>"GB이고 이 PC가 GPU "<GPU>"GB, RAM "<RAM>"GB이다
    When 구동 판정을 내리면
    Then 판정은 "<판정>"이다

    Examples:
      | 크기     | GPU | RAM | 판정  |
      | 8,4      | 12  | 32  | roomy |
      | 10,4     | 8   | 32  | tight |
      | 10,10    | 24  | 16  | short |
      | 4        | -   | 16  | roomy |
      | 1,?      | 24  | 64  | 없음  |
      | 1        | -   | -   | 없음  |

  Scenario Outline: wf_002_fit_library 모델 라이브러리 줄은 같은 판정으로 빠듯·부족만 표시한다
    Given 파일 크기가 "<크기>"GB이고 그 파일이 있는 엔진의 GPU가 "<GPU>"GB, RAM이 "<RAM>"GB이다
    When 라이브러리 줄을 만들면
    Then 줄의 표시는 "<표시>"이다

    Examples:
      | 크기 | GPU  | RAM | 표시  |
      | 4    | 12   | 32  | 없음  |
      | 11   | 12   | 32  | tight |
      | 40   | 24   | 32  | short |
      | 11   | 12,24 | 32 | 없음  |
      | ?    | 12   | 32  | 없음  |
