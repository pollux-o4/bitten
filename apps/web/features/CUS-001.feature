@CUS-001
Feature: 커스텀 편집 시트

  Scenario Outline: 겹치는 칸 이름은 겹치지 않을 때까지만 자세히 쓴다
    Given 워크플로 칸이 "<칸들>"이다
    When "<화면>" 이름을 정하면
    Then 이름은 "<이름들>"이다

    Examples:
      | 화면 | 칸들                                                   | 이름들                                                                |
      | 홈   | 3:seed:KSampler, 5:steps:KSampler                      | 시드, 단계 수                                                          |
      | 홈   | 3:seed:KSampler, 7:seed:RandomNoise                    | 시드 · KSampler, 시드 · RandomNoise                                   |
      | 설정 | 3:value:PrimitiveInt, 7:value:PrimitiveInt, 9:value:PrimitiveBoolean | value · PrimitiveInt #3, value · PrimitiveInt #7, value · PrimitiveBoolean |

  Scenario Outline: 고친 게 있을 때만 닫기 전에 버릴지 묻는다
    Given 커스텀 "a"가 칸 "p"만 노출한다
    When 이름을 "<이름>"으로, 노출을 "<노출>"로 두고 닫으면
    Then 버릴지 묻는다: "<묻기>"

    Examples:
      | 이름 | 노출 | 묻기   |
      | a    | p    | 아니오 |
      | b    | p    | 예     |
      | a    | p,i  | 예     |
      | a    |      | 예     |
      | a    | p:member | 예 |

  Scenario: 저장은 이름을 다듬고 노출을 그래프 순서로 둔다
    Given 그래프 칸 순서가 "i,p,s"이다
    When 이름 "  새 이름 "과 노출 "s,i"로 저장하면
    Then 저장 값은 이름 "새 이름", 노출 "i,s"이다

  Scenario Outline: 칸마다 누가 바꾸는지 고르면 친구 칸은 늘 내 칸 안에 있다
    Given 그래프 칸 순서가 "p,s,m"이다
    When 칸 범위를 "<범위>"로 저장하면
    Then 내 칸은 "<내 칸>", 친구 칸은 "<친구 칸>"이다

    Examples:
      | 범위                 | 내 칸 | 친구 칸 |
      | p:member,s:owner     | p,s   | p       |
      | p:member,p:fixed     |       |         |
      | m:owner,s:member     | s,m   | s       |

  Scenario: 이름이 비면 저장하지 않는다
    When 이름 "   "과 노출 "p"로 저장하면
    Then 저장하지 않는다

  Scenario Outline: 홈을 여는 이유는 홈을 떠나면 버린다
    Given 승격 직후 홈이 커스텀 편집을 연다
    When "<화면>"으로 가면
    Then 편집 열기가 "<남음>"

    Examples:
      | 화면     | 남음   |
      | home     | 남는다 |
      | workflow | 버려진다 |

  Scenario: 편집 목록은 홈에 보이는 칸을 맨 위 칸 묶음에 두고 나머지는 값 배치 묶음을 따른다
    Given 칸이 "25.s#/0/text:prompt,25.s#/1/text:prompt,27.prompt:prompt,8.steps:sampling"이고 저장된 노출은 "27.prompt"다
    When 편집 목록을 만들면
    Then 묶음별 줄은 "open=27.prompt | key=25.s#/0,25.s#/1 | g-1=8.steps"이다

  Scenario Outline: 줄은 편집본의 지금 값과 범위를 보이고 이미지는 친구 범위를 막는다
    Given 칸이 "<칸>"이고 편집본은 "<편집>"이다
    When 줄 "<줄>"을 보면
    Then 지금 값은 "<값>", 범위는 "<범위>", 친구 고르기는 "<친구>"다

    Examples:
      | 칸                         | 편집                 | 줄        | 값        | 범위  | 친구 |
      | 27.prompt=cat              | 27.prompt=dog        | 27.prompt | dog       | fixed | 됨   |
      | 27.prompt=cat              | 27.prompt=           | 27.prompt | 빈 값     | fixed | 됨   |
      | 27.prompt=cat              | 27.prompt:member     | 27.prompt | cat       | member| 됨   |
      | 3.image:image=a.png        | 3.image:member       | 3.image   | a.png     | owner | 막힘 |
      | 27.prompt=cat,8.steps=20   | 27.prompt:owner      | *         |           | -     | 됨   |

  Scenario Outline: 편집 목록은 칸 이름·지금 값으로 찾는다
    Given 칸이 "27.prompt:prompt=korean cat,8.steps:sampling=20,8.cfg:sampling=7"이다
    When "<찾기>"로 거르면
    Then 남는 줄은 "<남음>"이다

    Examples:
      | 찾기   | 남음                     |
      |        | 27.prompt,8.steps,8.cfg |
      | CFG    | 8.cfg                    |
      | korean | 27.prompt                |
      | 없는말 |                          |

  Scenario: 고정 칸 값을 고치면 저장 값에 들어가고 노출은 그대로다
    Given 편집본에서 고정 칸 "25.s#/0/text"를 ""로 고쳤다
    When 저장 값을 만들면
    Then 저장 값은 "25.s#/0/text="이고 노출은 ""이다
    And 편집본은 고친 것이다

  Scenario Outline: 객체 안 칸은 원소 하나가 한 줄로 묶이고 글 칸만 함께 열린다
    Given 칸이 "<칸>"이다
    When 묶음 "<묶음>"을 "<범위>"로 고르면
    Then 열린 칸은 "<열림>"이다

    Examples:
      | 칸                                                       | 묶음        | 범위   | 열림                  |
      | 9.text,25.s#/0/text,25.s#/0/desc,25.s#/0/x,25.s#/0/type,25.s#/1/type | 25.s#/0 | member | 25.s#/0/text,25.s#/0/desc |
      | 9.text,25.s#/0/text,25.s#/1/text                          | 25.s#/1     | owner  | 25.s#/1/text          |
      | 9.text,25.s#/0/text                                       | 9.text      | member | 9.text                |

  Scenario Outline: 실행 칸에 친 값은 목록이 새로 와도 남는다
    Given 실행 칸 "<칸>"을 "<친 값>"으로 고쳤다
    When 커스텀 목록이 새로 와서 칸을 다시 채운다
    Then "<칸>"의 값은 "<남는 값>"이다

    Examples:
      | 칸     | 친 값  | 남는 값 |
      | 5.text | 고양이 | 고양이  |
      | 없음   | 고양이 | 기본    |

  Scenario Outline: 칸 이름은 엔진이 준 이름, 없으면 bitten 이름, 그것도 없으면 원래 이름이다
    Given 입력이 "<입력>"이고 엔진 이름이 "<엔진>"이다
    Then 칸 이름은 "<이름>"이다

    Examples:
      | 입력                | 엔진       | 이름            |
      | steps               | Steps      | Steps           |
      | steps               |            | 단계 수         |
      | my_knob             |            | my_knob         |
      | editor_state 1 text | 상자 편집 | 상자 편집 1 프롬프트 |

  Scenario Outline: 이미지가 여럿이면 캐러셀 카드에 제 묶음 스위치가 붙고, 꺼지면 자리를 지킨 채 흐려진다
    Given 홈 칸이 이미지 "51.image"·"61.image"와 "61"을 거느린 묶음 스위치 "img4"이다
    When 묶음 스위치를 "<스위치>"로 둔다
    Then 카드는 "51.image,61.image"이고 "61.image" 카드에 스위치가 붙는다
    And 흐린 칸은 "<흐린 칸>"이다

    Examples:
      | 스위치 | 흐린 칸  |
      | 켬     |          |
      | 끔     | 61.image |
