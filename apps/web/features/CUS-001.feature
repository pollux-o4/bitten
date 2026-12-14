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

  Scenario: 편집 목록은 자주 바꾸는 칸을 먼저 둔다
    Given 칸 역할이 그래프 순서로 "x:etc,w:size,t:prompt,s:seed"이다
    When 편집 목록을 만들면
    Then 칸 순서는 "t,s,x,w"이다

  Scenario Outline: 객체 안 칸은 원소 하나가 한 줄로 묶이고 글 칸만 함께 열린다
    Given 칸이 "<칸>"이다
    When 묶음 "<묶음>"을 "<범위>"로 고르면
    Then 열린 칸은 "<열림>"이다

    Examples:
      | 칸                                                       | 묶음        | 범위   | 열림                  |
      | 9.text,25.s#/0/text,25.s#/0/desc,25.s#/0/x,25.s#/0/type,25.s#/1/type | 25.s#/0 | member | 25.s#/0/text,25.s#/0/desc |
      | 9.text,25.s#/0/text,25.s#/1/text                          | 25.s#/1     | owner  | 25.s#/1/text          |
      | 9.text,25.s#/0/text                                       | 9.text      | member | 9.text                |

  Scenario Outline: 친구 프롬프트보다 결과를 정하는 고정 글이 있으면 같이 열자고 권한다
    Given 칸 역할이 "9.text:prompt,25.s#/0/text:prompt,25.s#/1/text:prompt"이다
    When 범위가 "<범위>"이면
    Then 권하는 묶음은 "<권함>"이다

    Examples:
      | 범위                       | 권함            |
      | 9.text:member              | 25.s#/0,25.s#/1 |
      | 9.text:member,25.s#/0/text:member | 25.s#/1  |
      | 9.text:owner               |                 |
      | 9.text:member,25.s#/0/text:member,25.s#/1/text:member |  |

  Scenario Outline: 고정 글이 프롬프트보다 그림을 더 정하면 상태를 알린다
    Given 칸이 "9.text=,25.s#/0/text=MOSS,26.seed=1"이고 프롬프트 역할은 "9.text,25.s#/0/text"이다
    When 바꿀 칸이 "<바꿀 칸>"이면
    Then 고정 글 상태는 "<상태>"이다

    Examples:
      | 바꿀 칸             | 상태 |
      | 9.text              | 알림 |
      | 9.text,25.s#/0/text | 없음 |
      | 26.seed             | 없음 |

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
