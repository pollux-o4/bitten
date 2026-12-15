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
