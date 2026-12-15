@WF-003
Feature: 지도 길잡이 — 확대와 미니맵은 오른쪽 아래 한 덩어리

  Scenario Outline: wf_003_nav_parts 화면 폭·높이·보이는 범위에 따라 길잡이 부품을 정한다
    Given 좁은 화면 "<좁음>", 높이 여유 "<여유>", 지도 다 보임 "<다봄>"이다
    Then 길잡이 부품은 "<부품>"이다

    Examples:
      | 좁음   | 여유   | 다봄   | 부품         |
      | 아니오 | 예     | 아니오 | fit,zoom,mini |
      | 아니오 | 예     | 예     | fit,zoom      |
      | 아니오 | 아니오 | 아니오 | fit,zoom      |
      | 예     | 예     | 아니오 | fit,mini      |
      | 예     | 예     | 예     | fit           |

  Scenario Outline: wf_003_tool_label 좁은 화면의 보조 버튼은 아이콘만, 주 동작은 글자를 남긴다
    Given 좁은 화면 "<좁음>", 주 동작 "<주>"이다
    Then 글자 표시는 "<글자>"이다

    Examples:
      | 좁음   | 주     | 글자   |
      | 예     | 아니오 | 아니오 |
      | 예     | 예     | 예     |
      | 아니오 | 아니오 | 예     |
