@WF-003
Feature: WF-003 워크플로 편집 저장(서브그래프 기본값·저장 속도)

  Scenario: 서브그래프 상자에서 바꾼 승격 위젯 기본값은 상자와 안쪽 정의 노드 모두에 저장된다
    Given 상자 노드 57이 안쪽 노드 27의 clip_name 위젯을 승격해 보여 주는 워크플로가 있다
    When "57:27.clip_name" 값을 "p-h3-image_text_encoder_int8.safetensors"로 바꾸어 직렬화하고 적용하면
    Then 직렬화 결과는 상자 "57"과 안쪽 노드 "57:27" 경로로 나온다
    And 저장된 JSON의 상자 노드와 서브그래프 정의 안 노드 27의 widgets_values가 새 값으로 바뀐다

  Scenario: 배치만 바꾼 저장은 워크플로를 다시 해석하지 않고 읽기 캐시를 재사용한다
    Given 한 번 읽어서 캐시에 담긴 워크플로가 있다
    When 노드의 pos와 size 그리고 묶음의 bounding만 바꾼 워크플로를 다시 읽으면
    Then 엔진의 화면 해석은 추가로 호출되지 않고 캐시된 읽기 결과를 돌려준다

  Scenario: 입력 구성을 바꾸지 않는 값 저장은 불필요한 shape 재탐색을 건너뛴다
    Given 일반 위젯만 바꿀 워크플로가 있다
    When shape에 속하지 않는 값만 넣어 widgetValues를 실행하면
    Then 그래프 적재는 한 번만 일어나고 바뀐 노드의 widgets_values만 돌려준다
