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
