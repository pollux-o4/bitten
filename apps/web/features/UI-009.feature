@UI-009
Feature: 주요 화면 이동 — 폭에 따라 탭 바·사이드바·레일

  Scenario Outline: ui_009_nav_mode 화면 폭과 접힘이 배치를 정한다
    Given 넓은 화면 "<넓음>", 접힘 "<접힘>"이다
    Then 배치는 "<배치>"이다

    Examples:
      | 넓음   | 접힘   | 배치 |
      | 아니오 | 예     | bar  |
      | 예     | 아니오 | side |
      | 예     | 예     | rail |

  Scenario: ui_009_nav_step 방향키 이동은 끝에서 처음으로 돈다
    Given 항목 4개 중 마지막 항목이 지금 화면이다
    When 아래 방향키를 누르면
    Then 첫 항목으로 간다

  Scenario: ui_009_peek 접은 직후엔 마크가 펼치기 단추로 바뀌지 않는다
    Given 펼친 사이드바
    When 접기를 누르면
    Then 레일이 되고 마크 자리 바꾸기는 꺼진다
    And 다시 펼치면
    And 펼침이 되고 바꾸기는 켜진다

  Scenario Outline: ui_009_tip_side 레일 도움말은 아이콘 옆에, 자리가 없으면 반대쪽에 뜬다
    Given 화면 폭 1000의 x "<앵커x>"에 있는 44px 아이콘
    When 폭 120 풍선을 옆에 띄우면
    Then 풍선은 아이콘의 "<쪽>"에 세로 가운데로 뜬다

    Examples:
      | 앵커x | 쪽     |
      | 20    | 오른쪽 |
      | 900   | 왼쪽   |
