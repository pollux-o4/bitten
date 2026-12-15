@WF-002
Feature: 실행 값 패널 머리 — 접으면 전부 접히고, 노드 이동과 접기가 헷갈리지 않는다

  Scenario Outline: wf_002_panel_fold 떠 있는 패널을 접으면 제목과 펼치기만 남는다
    Given 패널이 "<놓임>"이고 접힘이 "<접힘>"이다
    When 머리 부품을 정하면
    Then 보이는 부품은 "<부품>"이다

    Examples:
      | 놓임   | 접힘   | 부품                     |
      | 떠있음 | 아니오 | title,nav,fold,status,go |
      | 떠있음 | 예     | title,fold               |
      | 시트   | 예     | title,nav,status,go      |

  Scenario Outline: wf_002_panel_cell 짧은 숫자만 둘씩 나란히, 나머지는 한 줄 전체
    Given 값이 종류 "<종류>", 값 "<값>", 고르기 "<고르기>"이다
    Then 한 줄 전체 여부는 "<전체>"이다

    Examples:
      | 종류    | 값                  | 고르기 | 전체   |
      | number  | 12                  | 아니오 | 아니오 |
      | number  | 1076966395786493    | 아니오 | 예     |
      | text    | er_sde              | 예     | 예     |
      | boolean | true                | 아니오 | 예     |

  Scenario: wf_002_panel_key_label 주요 값 이름은 겹칠 때만 노드 제목을 붙인다
    Given 주요 값이 "positive_prompt"(노드 A), "seed"(노드 B), "seed"(노드 C)이다
    Then 이름은 "positive_prompt", "seed · B", "seed · C"이다
