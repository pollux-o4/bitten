@UI-002
Feature: 상단 설치 안내

  Scenario: 개발용 앱에서 상단 안내를 끄고 다시 켠다
    Given 상단 설치 안내가 떠 있다
    When 개발용 패널에서 안내를 끄면
    Then 안내는 사라지고 다시 켜면 또 뜬다

  Scenario Outline: 설정 항목은 제목·현재 값·관련어로 찾는다
    Given 방장 설정 목록
    When "<검색어>"로 찾으면
    Then 첫 결과는 "<항목>"이다

    Examples:
      | 검색어   | 항목    |
      | 다크     | look    |
      | GPU      | engine  |
      | ㄱㅇㅈㅂ | privacy |
      | 2대      | engine  |

  Scenario: 제목이 맞는 항목이 관련어만 맞는 항목보다 앞선다
    Given 방장 설정 목록
    When "엔진"으로 찾으면
    Then 첫 결과는 "engine"이다

  Scenario: 맞는 항목이 없으면 결과가 비어 있다
    Given 방장 설정 목록
    When "없는말xyz"로 찾으면
    Then 결과가 없다

  Scenario: 참여자 설정도 같은 방법으로 찾는다
    Given 참여자 설정 목록
    When "로그아웃"으로 찾으면
    Then 첫 결과는 "signout"이다

  Scenario Outline: 설치 안내는 둘러보는 화면에만 뜨고 작업 화면 머리는 가리지 않는다
    Given 지금 화면이 "<화면>"이다
    Then 설치 안내 자리 여부는 "<뜸>"이다

    Examples:
      | 화면     | 뜸     |
      | home     | 예     |
      | workflow | 아니오 |
      | install  | 아니오 |
