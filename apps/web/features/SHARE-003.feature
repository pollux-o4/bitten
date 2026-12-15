@SHARE-003
Feature: 역할별 화면 조립

  Scenario Outline: 역할마다 보이는 탭이 정해진다
    When "<역할>"의 탭을 고르면
    Then 탭은 "<탭>"이다

    Examples:
      | 역할   | 탭                              |
      | owner  | home,gallery,workflow,settings  |
      | member | home,gallery,workflow,settings  |

  Scenario Outline: 탭 안의 칸과 손대는 정도
    When "<역할>"의 "<탭>" 칸을 고르면
    Then 칸은 "<칸>"이다

    Examples:
      | 역할   | 탭       | 칸                              |
      | owner  | gallery  | personal:edit,vault:edit        |
      | owner  | workflow | personal:edit,shared:edit       |
      | owner  | settings | personal:edit,shared:edit       |
      | member | home     | personal:edit                   |
      | member | gallery  | personal:edit                   |
      | member | workflow | shared:use                      |
      | member | settings | personal:edit                   |

  Scenario: 참가자는 방 자원을 고칠 수 없다
    When 참가자의 모든 칸을 보면
    Then "shared" 칸 중 "edit"는 없다

  Scenario Outline: 홈 골조는 역할·그림 유무와 무관하고 연결 안내만 방장 몫이다
    When "<역할>"의 홈이 엔진 등록 <등록>개·켜짐 <켜짐>개로 열리면
    Then 연결 안내 "<안내>" · 결과 자리 "<결과>" · 엔진 꺼짐 "<꺼짐>"이다

    Examples:
      | 역할   | 등록 | 켜짐 | 안내 | 결과 | 꺼짐 |
      | owner  | 2    | 2    | no   | yes  | no   |
      | member | 2    | 2    | no   | yes  | no   |
      | owner  | 0    | 0    | yes  | no   | no   |
      | member | 0    | 0    | no   | yes  | yes  |
      | owner  | 1    | 0    | no   | yes  | yes  |

  Scenario Outline: 결과 자리와 「최근」은 그림을 겹치지 않게 나눈다
    When 그림 "<그림>"이 있고 만드는 중 "<만드는중>"이면
    Then 결과 자리는 "<결과>" · 최근은 "<최근>"이다

    Examples:
      | 그림  | 만드는중 | 결과 | 최근  |
      | a,b,c | no       | a    | b,c   |
      | a,b,c | yes      |      | a,b,c |
      | a     | no       | a    |       |
      |       | no       |      |       |

  Scenario: 참여자 내비게이션과 설정 칸은 방장과 구분된다
    When 참여자 내비게이션과 설정 칸을 고르면
    Then 내비게이션 탭은 "home,gallery,workflow,settings"이고 설정 칸에 "look,install"이 포함된다
