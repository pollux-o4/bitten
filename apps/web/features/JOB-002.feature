@JOB-002
Feature: 홈 무대 — 입력 다음 상태, 그다음 결과

  Scenario Outline: 그림 비율이 무대 모양 하나를 정한다
    When 그림 비율이 <비율>이면
    Then 무대는 "<축>" 축으로 상태 "<상태>" · 결과 "<결과>" 칸이다

    Examples:
      | 비율 | 축 | 상태      | 결과          |
      | 0.75 | x  | 2x2       | 2x2@0.75      |
      | 1    | x  | 2x2       | 2x2@1         |
      | 1.78 | y  | 4x1       | 4x1@1.33      |
      | 없음 | x  | 2x2       | 2x2@1         |

  Scenario: 상태가 결과보다 먼저 온다
    When 무대 칸 순서를 보면
    Then 순서는 "status,result"이다
