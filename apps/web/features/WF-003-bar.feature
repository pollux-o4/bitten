@WF-003
Feature: 편집 막대 전환 — 같은 받침이 단추에서 막대로 펼쳐지고 지도는 그 자리

  Scenario Outline: wf_003_bar_clip 큰 면을 작은 면 크기만 남기도록 자른다(왼쪽 위 기준, 알약 끝)
    Given 작은 면 <작은폭>x<작은높이>, 큰 면 <큰폭>x<큰높이>이다
    Then 자르기는 "<자르기>"이다

    Examples:
      | 작은폭 | 작은높이 | 큰폭 | 큰높이 | 자르기                          |
      | 86     | 54       | 500  | 54     | inset(0 414px 0px 0 round 27px) |
      | 86     | 54       | 300  | 102    | inset(0 214px 48px 0 round 27px) |
      | 100    | 54       | 80   | 54     | inset(0 0px 0px 0 round 27px)   |
