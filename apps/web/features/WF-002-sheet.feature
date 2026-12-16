@WF-002
Feature: 공식 템플릿 시트 — 받기 전에도 필요한 모델을 알고, 누른 대로만 열린다

  Scenario Outline: wf_002_sheet_plan 빠진 모델이 있으면 모델 받기가 주 버튼, 여는 단추는 그 사실을 말한다
    Given 템플릿 상태가 "<상태>"이고 모델이 "<모델>"이다
    When 시트 단추를 정하면
    Then 주 버튼은 "<주>", 여는 단추는 "<열기>"이다

    Examples:
      | 상태    | 모델          | 주      | 열기       |
      | new     | 없음          | 없음    | openNow    |
      | new     | 받을수있음    | 모델1개 | openAnyway |
      | new     | 주소없음      | 없음    | openAnyway |
      | current | 있음          | 없음    | open       |
      | current | 받을수있음    | 모델1개 | openAnyway |
      | update  | 받을수있음    | 모델1개 | update     |

  Scenario Outline: wf_002_sheet_checks 실행 판정과 모델 준비는 따로 결론 내고, 각자 자기 상태로만 색을 정한다
    Given 구동 판정이 "<판정>"이고 모델 준비가 "<준비>"이다
    When 시트 요약을 만들면
    Then 판정 표식은 "<판정색>", 모델 표식은 "<모델색>", 모델 요약은 "<요약>"이다

    Examples:
      | 판정     | 준비 | 판정색 | 모델색 | 요약 |
      | roomy    | 3/3  | ok     | ok     | 3/3  |
      | roomy    | 0/3  | ok     | idle   | 0/3  |
      | short    | 3/3  | warn   | ok     | 3/3  |
      | checking | 1/2  | busy   | idle   | 1/2  |
      | unknown  | 2/2  | idle   | ok     | 2/2  |

  Scenario Outline: wf_002_sheet_auto_open 템플릿을 받은 뒤 자동으로 여는 건 사용자가 다른 일을 시작하지 않았을 때만
    Given 받기가 "<결과>"로 끝났고 그 사이 연결 화면이 "<연결>"이다
    Then 워크플로로 넘어가는지는 "<넘어감>"이다

    Examples:
      | 결과 | 연결   | 넘어감 |
      | 성공 | 닫힘   | 예     |
      | 성공 | 열림   | 아니오 |
      | 실패 | 닫힘   | 아니오 |

  Scenario: wf_002_download_resume_after_reload 화면을 새로 열어도 host가 받는 중인 모델은 진행 중으로 보인다
    Given host가 모델 하나를 받는 중이다
    When 템플릿 화면을 새로 열면
    Then 그 모델은 받는 중으로 보인다
